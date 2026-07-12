import { Router } from 'express';
import { launchBrowser } from '../buyer';

const router = Router();

router.post('/login', async (_req, res) => {
  try {
    await launchBrowser();
    res.json({ message: 'Browser aberto — faça login no cssbuy via Google' });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

export default router;
