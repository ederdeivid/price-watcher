import { Router } from 'express';
import { sseHub } from '../sse/hub';
import { randomUUID } from 'crypto';

const router = Router();

router.get('/', (req, res) => {
  const clientId = randomUUID();
  sseHub.addClient(clientId, res);
});

export default router;
