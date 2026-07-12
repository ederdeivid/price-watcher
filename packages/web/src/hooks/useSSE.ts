import { useEffect, useRef, useState } from 'react';
import { api } from '../api';

export type PollingStatus = 'searching' | 'idle';

export interface SSENotification {
  productId: string;
  type: string;
  price: number;
  title: string;
  message?: string;
}

export function useSSE() {
  const [pollingStatus, setPollingStatus] = useState<PollingStatus>('idle');
  const [lastNotification, setLastNotification] = useState<SSENotification | null>(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const esRef = useRef<EventSource | null>(null);

  useEffect(() => {
    api.notifications.list()
      .then((ns) => setUnreadCount(ns.filter((n) => !n.read).length))
      .catch(console.error);
  }, []);

  useEffect(() => {
    if (lastNotification) setUnreadCount((c) => c + 1);
  }, [lastNotification]);

  useEffect(() => {
    const es = new EventSource('/api/events');
    esRef.current = es;

    es.addEventListener('polling_status', (e) => {
      const data = JSON.parse(e.data) as { status: PollingStatus };
      setPollingStatus(data.status);
    });

    es.addEventListener('notification', (e) => {
      const data = JSON.parse(e.data) as SSENotification;
      setLastNotification(data);

      if (Notification.permission === 'granted') {
        new Notification(`CSS Price Watcher — ${data.title}`, {
          body: data.message ?? `¥${data.price}`,
          icon: '/favicon.svg',
        });
      }
    });

    es.onerror = () => {
      setTimeout(() => {
        es.close();
      }, 5000);
    };

    return () => {
      es.close();
    };
  }, []);

  return { pollingStatus, lastNotification, unreadCount, setUnreadCount };
}
