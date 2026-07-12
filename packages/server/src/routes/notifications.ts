import { Router } from 'express';
import { db } from '../db';
import { notifications } from '../db/schema';
import { eq, desc } from 'drizzle-orm';

const router = Router();

router.get('/', async (_req, res) => {
  try {
    const rows = await db
      .select()
      .from(notifications)
      .orderBy(desc(notifications.createdAt))
      .limit(100);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

router.patch('/:id/read', async (req, res) => {
  try {
    await db
      .update(notifications)
      .set({ read: true })
      .where(eq(notifications.id, Number(req.params.id)));
    res.status(204).send();
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

router.post('/read-all', async (_req, res) => {
  try {
    await db.update(notifications).set({ read: true });
    res.status(204).send();
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

export default router;
