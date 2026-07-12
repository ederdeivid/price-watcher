import { useEffect, useState } from 'react';
import { api, type Notification } from '../api';
import { useSSE } from '../hooks/useSSE';


const typeLabels: Record<string, { label: string; color: string }> = {
  good_price: { label: 'Preço ótimo', color: 'text-blue-600' },
  purchase_success: { label: 'Compra realizada', color: 'text-green-600' },
  purchase_failed: { label: 'Falha na compra', color: 'text-red-600' },
};

export default function NotificationsPage() {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const { lastNotification, setUnreadCount } = useSSE();

  const load = () => api.notifications.list().then(setNotifications).catch(console.error);

  useEffect(() => { load(); }, []);
  useEffect(() => { if (lastNotification) load(); }, [lastNotification]);

  // Zero badge when this page is open
  useEffect(() => { setUnreadCount(0); }, [notifications]);

  const markAllRead = async () => {
    await api.notifications.markAllRead();
    load();
  };

  const unread = notifications.filter((n) => !n.read).length;

  return (
    <div className="max-w-2xl mx-auto">
      <div className="flex justify-between items-center mb-4">
        <h1 className="text-xl font-bold text-gray-800">
          Notificações {unread > 0 && <span className="text-sm text-gray-400">({unread} não lidas)</span>}
        </h1>
        {unread > 0 && (
          <button onClick={markAllRead} className="text-sm text-blue-600 hover:underline">
            Marcar todas como lidas
          </button>
        )}
      </div>

      {notifications.length === 0 && (
        <p className="text-center text-gray-400 py-12">Nenhuma notificação ainda</p>
      )}

      <div className="space-y-2">
        {notifications.map((n) => {
          const t = typeLabels[n.type] ?? { label: n.type, color: 'text-gray-600' };
          return (
            <div
              key={n.id}
              className={`bg-white rounded-lg border p-4 ${!n.read ? 'border-l-4 border-l-blue-500' : ''}`}
            >
              <div className="flex justify-between items-start">
                <span className={`text-xs font-semibold ${t.color}`}>{t.label}</span>
                <span className="text-xs text-gray-400">
                  {new Date(n.createdAt).toLocaleString('pt-BR')}
                </span>
              </div>
              <p className="text-sm text-gray-700 mt-1">{n.message}</p>
              <p className="text-xs text-gray-400 mt-1">ID do produto: {n.productId}</p>
            </div>
          );
        })}
      </div>
    </div>
  );
}
