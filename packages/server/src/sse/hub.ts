import { Response } from 'express';

type SSEClient = {
  id: string;
  res: Response;
};

class SSEHub {
  private clients: Map<string, SSEClient> = new Map();

  addClient(id: string, res: Response) {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();

    res.write(': connected\n\n');

    this.clients.set(id, { id, res });

    res.on('close', () => {
      this.clients.delete(id);
    });
  }

  send(event: string, data: unknown) {
    const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
    for (const client of this.clients.values()) {
      try {
        client.res.write(payload);
      } catch {
        this.clients.delete(client.id);
      }
    }
  }

  sendPollingStatus(status: 'searching' | 'idle') {
    this.send('polling_status', { status });
  }

  sendNotification(data: {
    productId: string;
    type: string;
    price: number;
    title: string;
    message?: string;
  }) {
    this.send('notification', data);
  }

  get clientCount() {
    return this.clients.size;
  }
}

export const sseHub = new SSEHub();
