import type { Page } from 'puppeteer';

// Thrown when stock is insufficient — caller handles cart cleanup + error status
export class InsufficientStockError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InsufficientStockError';
  }
}

async function waitNav(page: Page): Promise<void> {
  await page.waitForNavigation({ waitUntil: 'networkidle2', timeout: 30000 });
}

export async function performCheckout(page: Page, productId: string): Promise<void> {
  // ── Passo 1: Adicionar ao carrinho ────────────────────────────────────────
  await page.goto(
    `https://www.cssbuy.com/web/cart/addCssdeals?productId=${productId}&quantity=1`,
    { waitUntil: 'networkidle2', timeout: 30000 }
  );

  // Marcar checkbox do produto
  const checkbox = '.cartdiv > .tr:first-child > .td1:first-child > input[type="checkbox"]';
  await page.waitForSelector(checkbox, { timeout: 10000 });
  await page.click(checkbox);

  // Aguarda a atualização dos valores de pagamento após marcar o checkbox
  await page.waitForNetworkIdle({ idleTime: 800, timeout: 10000 });

  // Clicar em checkout
  const checkoutBtn = '.pricediv > .button';
  await page.waitForSelector(checkoutBtn, { timeout: 10000 });
  await Promise.all([waitNav(page), page.click(checkoutBtn)]);

  // ── Passo 2: Verificar erro de estoque ────────────────────────────────────
  const stockErrorLayer = '#layui-layer1';
  try {
    await page.waitForSelector(stockErrorLayer, { timeout: 5000 });
    const layerText = await page.$eval(stockErrorLayer, (el) => (el as HTMLElement).innerText);

    if (layerText.includes('Insufficient stock')) {
      // Fechar modal de aviso
      await page.click('.layui-layer-btn0');

      // Remover produto do carrinho
      await page.waitForSelector(checkbox, { timeout: 10000 });
      await page.click(checkbox);

      const removeBtn = '.buttondiv > a.button:first-child';
      await page.waitForSelector(removeBtn, { timeout: 10000 });
      await page.click(removeBtn);

      // Confirmar remoção se aparecer modal
      try {
        await page.waitForSelector('.layui-layer-btn0', { timeout: 3000 });
        await page.click('.layui-layer-btn0');
      } catch {
        // Modal de confirmação não apareceu, ok
      }

      throw new InsufficientStockError(`Estoque insuficiente: ${layerText.trim()}`);
    }
  } catch (err) {
    if (err instanceof InsufficientStockError) throw err;
    // Nenhum modal de erro — segue para o próximo passo
  }

  // ── Passo 3: Selecionar país (Brazil) e pagar ─────────────────────────────

  // Abrir o seletor de países clicando no input de texto
  const countryInput = '#addOder > div.pricediv > div.left.bk1b > div:nth-child(1) > div > input[type=text]';
  await page.waitForSelector(countryInput, { timeout: 5000 });
  await page.click(countryInput);

  // Clicar na aba que contém o Brasil para exibir a lista
  const brazilTab = '#addOder > div.pricediv > div.left.bk1b > div.area_countent.bk1b > ul.area_list.bk1b > li:nth-child(2)';
  await page.waitForSelector(brazilTab, { timeout: 5000 });
  await page.click(brazilTab);

  // Selecionar Brasil na lista
  const brazilSelector = '#addOder > div.pricediv > div.left.bk1b > div.area_countent.bk1b > ul.area_cate.bk1b > li:nth-child(32)';
  await page.waitForSelector(brazilSelector, { timeout: 5000 });
  await page.click(brazilSelector);

  // Aceitar os termos
  const acceptTermsCheckbox = '#tyin';
  await page.waitForSelector(acceptTermsCheckbox, { timeout: 5000 });
  await page.click(acceptTermsCheckbox);

  // Clicar em PAGAR AGORA
  const payNowBtn = '.right > span.button';
  await page.waitForSelector(payNowBtn, { timeout: 5000 });
  await Promise.all([waitNav(page), page.click(payNowBtn)]);

  // ── Passo 4: Confirmar pedido ─────────────────────────────────────────────
  const confirmBtn = '.pricediv > p.button';
  await page.waitForSelector(confirmBtn, { timeout: 5000 });
  await Promise.all([waitNav(page), page.click(confirmBtn)]);
}

export async function detectPurchaseResult(
  page: Page
): Promise<{ success: boolean; message: string }> {
  try {
    const url = page.url();
    if (url.includes('/web/order')) {
      return { success: true, message: 'Compra realizada com sucesso' };
    }
    return { success: false, message: `Resultado inconclusivo — URL final: ${url}` };
  } catch (err) {
    return { success: false, message: String(err) };
  }
}
