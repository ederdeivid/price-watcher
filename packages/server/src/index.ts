import express from 'express';
import cors from 'cors';
import { initDb } from './db';
import productsRouter from './routes/products';
import settingsRouter from './routes/settings';
import notificationsRouter from './routes/notifications';
import eventsRouter from './routes/events';
import buyerRouter from './routes/buyer';
import { startPolling, runImmediateForNewProducts } from './polling/worker';
import { launchBrowser } from './buyer';

const app = express();
const PORT = process.env.PORT ?? 3001;

app.use(cors({ origin: 'http://localhost:5173' }));
app.use(express.json());

app.use('/api/products', productsRouter);
app.use('/api/settings', settingsRouter);
app.use('/api/notifications', notificationsRouter);
app.use('/api/events', eventsRouter);
app.use('/api/buyer', buyerRouter);

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, ts: new Date().toISOString() });
});

async function main() {
  initDb();
  console.log('[server] Banco de dados inicializado');

  await runImmediateForNewProducts();
  console.log('[server] Coleta inicial concluída');

  await startPolling();
  console.log('[server] Worker de polling iniciado');

  launchBrowser().catch((err) => {
    console.warn('[server] Browser não iniciado automaticamente:', err.message);
    console.warn('[server] Use POST /api/buyer/login para abrir o browser manualmente');
  });

  app.listen(PORT, () => {
    console.log(`[server] API rodando em http://localhost:${PORT}`);
  });
}

main().catch((err) => {
  console.error('[server] Erro fatal:', err);
  process.exit(1);
});
