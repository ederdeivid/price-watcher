import { Router } from 'express';
import { db } from '../db';
import { settings } from '../db/schema';
import { restartPollingNow } from '../polling/worker';

const router = Router();

router.get('/', async (_req, res) => {
  try {
    const [s] = await db.select().from(settings).limit(1);
    res.json(s ?? {});
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

router.patch('/', async (req, res) => {
  try {
    const {
      pollingIntervalNormalMs,
      pollingIntervalPromoMs,
      promoModeEnabled,
    } = req.body as {
      pollingIntervalNormalMs?: number;
      pollingIntervalPromoMs?: number;
      promoModeEnabled?: boolean;
    };

    const [current] = await db.select().from(settings).limit(1);

    const updates: Partial<typeof settings.$inferInsert> = {};
    if (pollingIntervalNormalMs !== undefined)
      updates.pollingIntervalNormalMs = pollingIntervalNormalMs;
    if (pollingIntervalPromoMs !== undefined)
      updates.pollingIntervalPromoMs = pollingIntervalPromoMs;
    if (promoModeEnabled !== undefined)
      updates.promoModeEnabled = promoModeEnabled;

    await db.update(settings).set(updates);

    const [updated] = await db.select().from(settings).limit(1);
    res.json(updated);

    // Troca de modo (normal/promoção) interrompe o ciclo agendado e já inicia o novo
    if (promoModeEnabled !== undefined && promoModeEnabled !== current?.promoModeEnabled) {
      restartPollingNow();
    }
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

export default router;
