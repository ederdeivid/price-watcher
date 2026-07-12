# Spec — CSS Deals Price Watcher & Auto-Buyer

## 1. Visão geral

Aplicação local (monorepo) que monitora preços de uma lista pré-definida de
produtos no **cssdeals.com**, e quando encontra um preço X% abaixo do valor
médio configurado pelo usuário, compra automaticamente o item no
**cssbuy.com** usando uma sessão de navegador persistente (Puppeteer),
logada via Google, pagando com o saldo/wallet já pré-carregado na conta.

Um único comando sobe: API, worker de polling, automação Puppeteer e
frontend.

---

## 2. Stack

| Camada | Tecnologia |
|---|---|
| Monorepo | npm workspaces + `concurrently` (um comando roda tudo) |
| Backend/API | Node.js + TypeScript + Express (ou Fastify) |
| Banco | SQLite (via `better-sqlite3` + `drizzle-orm` ou `kysely`) |
| Automação | Puppeteer (com `userDataDir` persistente) |
| Realtime | SSE (Server-Sent Events) nativo do Express |
| Frontend | Vite + React (ou vanilla) + Tailwind + `fetch` |
| Push | Web Push API (Notification API + Service Worker) |

Estrutura do monorepo:

```
css-price-watcher/
├── package.json                # workspaces root, script "dev" sobe tudo
├── packages/
│   ├── server/                 # API + SSE + orquestração
│   │   ├── src/
│   │   │   ├── index.ts
│   │   │   ├── db/             # schema + migrations SQLite
│   │   │   ├── routes/         # /products, /settings, /notifications
│   │   │   ├── sse/            # hub de eventos SSE
│   │   │   ├── cssdeals/       # cliente da API do cssdeals
│   │   │   ├── polling/        # worker/scheduler
│   │   │   └── buyer/          # módulo Puppeteer (login + compra)
│   │   └── data/app.db
│   └── web/                    # frontend Vite/Tailwind
│       ├── src/
│       └── public/sw.js        # service worker p/ Web Push
└── browser-profile/            # userDataDir persistente do Puppeteer (gitignored)
```

Comando único: `npm run dev` na raiz → sobe API+worker+Puppeteer manager e o
Vite dev server juntos (via `concurrently`).

---

## 3. Modelo de dados (SQLite)

### `products`
| campo | tipo | descrição |
|---|---|---|
| id | TEXT (PK) | mesmo `productId` do cssdeals |
| title | TEXT | vindo da API |
| image_url | TEXT | primeira imagem de `images[]` |
| product_url | TEXT | link do cssdeals |
| average_price | REAL | valor "médio" informado pelo usuário (JPY/¥) |
| discount_percent | REAL | % mínima de desconto p/ disparar compra |
| current_price | REAL | último preço coletado |
| lowest_price_seen | REAL | menor preço já visto (derivado do histórico) |
| status | TEXT | `watching` \| `purchased` \| `paused` |
| auto_buy_enabled | INTEGER (bool) | desliga automaticamente após compra |
| purchased_at | DATETIME NULL | |
| purchased_price | REAL NULL | preço pago na última compra |
| created_at | DATETIME | |
| updated_at | DATETIME | |

### `price_history`
| campo | tipo |
|---|---|
| id | INTEGER PK autoincrement |
| product_id | TEXT (FK) |
| price | REAL |
| checked_at | DATETIME |

### `purchase_history`
| campo | tipo |
|---|---|
| id | INTEGER PK |
| product_id | TEXT (FK) |
| price_paid | REAL |
| purchased_at | DATETIME |
| status | TEXT (`success` \| `failed`) |
| notes | TEXT NULL |

### `notifications`
| campo | tipo |
|---|---|
| id | INTEGER PK |
| product_id | TEXT (FK) |
| type | TEXT (`good_price` \| `purchase_success` \| `purchase_failed`) |
| price | REAL |
| message | TEXT |
| created_at | DATETIME |
| read | INTEGER (bool) |

### `settings` (linha única / key-value)
| campo | descrição |
|---|---|
| polling_interval_normal_minutes | intervalo fora de promoção |
| polling_interval_promo_minutes | intervalo em modo promoção |
| promo_mode_enabled | boolean (toggle manual) |
| currency | fixo `JPY` |

---

## 4. Integração com cssdeals (somente API, sem scraping de HTML)

```
GET https://cssdeals.com/api/product/{productId}
```

Resposta relevante:
```json
{
  "data": {
    "id": "201654839159353345",
    "title": "...",
    "images": [{ "url": "..." }],
    "skus": [{ "price": 30, ... }]
  }
}
```

- Preço usado: `data.skus[0].price` (produtos cadastrados sempre com 1 SKU).
- Imagem usada: `data.images[0].url`.
- Ao cadastrar um produto (por link ou itemid), o backend chama esse
  endpoint para preencher `title`, `image_url` e o `current_price` inicial.

---

## 5. Worker de polling

- Loop contínuo com dois modos de intervalo (`polling_interval_normal_minutes`
  e `polling_interval_promo_minutes`), controlado pelo toggle
  `promo_mode_enabled` nas settings.
- A cada ciclo, para cada produto com `status = watching`:
  1. Busca preço atual via API do cssdeals.
  2. Insere linha em `price_history`.
  3. Atualiza `current_price` e `lowest_price_seen` em `products`.
  4. Calcula gatilho: `current_price <= average_price * (1 - discount_percent/100)`.
  5. Se disparar **e** `auto_buy_enabled = true`:
     - Emite notificação `good_price` (SSE + Web Push).
     - Aciona o módulo `buyer` para comprar.
- Emite via SSE o status geral: `searching` (ciclo rodando) ou `idle`
  (aguardando próximo intervalo) — é isso que aparece no topo da tela.
- **Primeira execução**: se o produto não tem nenhuma linha em
  `price_history`, o worker roda a coleta imediatamente ao subir o servidor
  (não espera o primeiro intervalo).

---

## 6. Módulo `buyer` (Puppeteer)

### 6.1 Sessão persistente
- `puppeteer.launch({ headless: false, userDataDir: './browser-profile' })`.
- Login no cssbuy via Google feito manualmente pelo usuário na primeira vez
  (o browser abre visível); a sessão fica salva no `userDataDir` e é
  reaproveitada em execuções seguintes (fechar/abrir o app mantém login).
- Uma função `ensureLoggedIn()` verifica se a sessão ainda está válida antes
  de cada compra (ex: navega para uma página que exige login e checa se foi
  redirecionado pro login) e, se não estiver, deixa o browser aberto/parado
  aguardando o usuário logar manualmente de novo.

### 6.2 Fluxo de compra
1. Navega para:
   `https://www.cssbuy.com/web/cart/addCssdeals?productId={productId}&quantity=1`
2. **[A MAPEAR JUNTO]** Segue o checkout: selecionar país → confirmar
   pagamento com saldo/wallet → concluir. Sem etapa de endereço.
3. Captura resultado (sucesso/erro) via seletor de confirmação da página.
4. Registra em `purchase_history`, atualiza `products` (`status=purchased`,
   `auto_buy_enabled=false`, `purchased_price`, `purchased_at`).
5. Emite notificação `purchase_success` ou `purchase_failed` via SSE + Web
   Push.

> Os seletores exatos do checkout do cssbuy (país, botão de confirmar
> pagamento, mensagem de sucesso) serão implementados de forma isolada
> num arquivo próprio (`buyer/checkout-steps.ts`), para serem ajustados
> facilmente conforme você for me passando screenshots/HTML reais durante
> os testes.

### 6.3 Execução
- Roda sempre em modo visível (não-headless), conforme decidido.
- Fila serializada: uma compra por vez (evita concorrência no mesmo browser).

---

## 7. API HTTP (backend)

| Método | Rota | Descrição |
|---|---|---|
| GET | `/api/products` | lista produtos + preço atual + status |
| POST | `/api/products` | cadastra produto (itemid/link + average_price + discount_percent) |
| GET | `/api/products/:id` | detalhe: dados + histórico de preços + última atualização |
| PATCH | `/api/products/:id` | edita average_price, discount_percent, auto_buy_enabled, status |
| DELETE | `/api/products/:id` | remove produto |
| GET | `/api/settings` | intervalos de polling + modo promoção |
| PATCH | `/api/settings` | atualiza intervalos / toggle promo |
| GET | `/api/notifications` | histórico de notificações |
| GET | `/api/events` | **SSE** — status do polling + eventos de notificação em tempo real |
| POST | `/api/buyer/login` | dispara abertura do browser visível p/ login manual no cssbuy |

### Eventos SSE (`/api/events`)
```
event: polling_status
data: { "status": "searching" | "idle" }

event: notification
data: { "productId": "...", "type": "good_price", "price": 25, "title": "..." }
```

---

## 8. Frontend (Vite + Tailwind)

### Telas
1. **Topo (global, em todas as telas)**: badge de status do polling
   ("🔍 Buscando promoções…" / "✅ Finalizado, aguardando próximo ciclo"),
   alimentado via SSE. Toggle "Modo Promoção".
2. **Lista de produtos**: cards com imagem, título, preço atual, badge
   `COMPRADO` quando aplicável, indicador de "abaixo da média" quando o
   preço atual já bate a regra.
3. **Cadastro de produto**: campo de link/itemid do cssdeals, campo de
   valor médio (¥), campo de % de desconto mínima. Busca automaticamente
   título/imagem/preço via backend ao colar o link.
4. **Detalhe do produto**: gráfico/lista de histórico de preços, data da
   última atualização, preço de compra da última vez (se houver), botões
   para reativar `auto_buy_enabled` após uma compra.
5. **Configurações**: intervalos de polling (normal/promoção).
6. **Notificações**: histórico com produto, valor, data/hora.

### Realtime
- Conecta em `/api/events` via `EventSource`.
- Atualiza badge de status e dispara toast + Web Push quando chega
  `notification`.
- Service worker (`public/sw.js`) registra permissão de notificação do
  navegador e exibe `Notification` mesmo com a aba em background.

---

## 9. Configurações do usuário (todas editáveis na interface)

- Intervalo de polling — modo normal (minutos/horas).
- Intervalo de polling — modo promoção (minutos/horas).
- Toggle "Modo Promoção" (ON/OFF manual).
- Por produto: valor médio (¥), % de desconto mínima, ativar/desativar
  compra automática.

---

## 10. Regras de negócio (resumo)

- Gatilho de compra: `preço_atual ≤ valor_médio × (1 − %desconto/100)`.
- Compra automática só ocorre se `auto_buy_enabled = true`.
- Após comprar: `status = purchased`, `auto_buy_enabled = false`,
  badge "COMPRADO" na lista. Reativação é manual.
- Sem limite global de gasto (confia na regra 1x-por-produto).
- Sem checagem automática de "dia de promoção" — é 100% manual via toggle.
- Moeda: Ienes (¥ / JPY) em toda a interface.
- Produtos sempre com 1 SKU (sem variação de cor/tamanho).

---

## 11. Pontos em aberto / a mapear durante o desenvolvimento

1. **Seletores do checkout do cssbuy** (tela de país + confirmação de
   pagamento com saldo) — vamos mapear juntos com screenshots/HTML reais.
2. Mensagens de sucesso/erro exatas do cssbuy pós-compra, para o parser de
   resultado da compra.
3. Comportamento exato de expiração de sessão do Google/cssbuy (para saber
   quando pedir novo login manual).

---

## 12. Como rodar (planejado)

```bash
npm install          # instala tudo (workspaces)
npm run dev           # sobe API + worker + Puppeteer manager + Vite dev server
```

Primeira execução:
1. Abre o browser Puppeteer visível → você loga manualmente no cssbuy via
   Google.
2. Backend detecta que não há histórico de preços → roda coleta inicial de
   todos os produtos cadastrados e salva no banco.
3. Frontend abre em `http://localhost:5173` já mostrando os produtos.
