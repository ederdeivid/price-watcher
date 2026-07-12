import { BrowserRouter, Routes, Route, NavLink, useNavigate } from 'react-router-dom';
import { useSSE } from './hooks/useSSE';
import { useEffect, useRef, useState } from 'react';
import { api, type Settings, type Notification } from './api';
import ProductsPage from './pages/ProductsPage';
import AddProductPage from './pages/AddProductPage';
import ProductDetailPage from './pages/ProductDetailPage';
import NotificationsPage from './pages/NotificationsPage';
import SettingsPage from './pages/SettingsPage';

const typeLabels: Record<string, { label: string; color: string }> = {
  good_price: { label: 'Preço ótimo', color: 'text-blue-400' },
  purchase_success: { label: 'Compra realizada', color: 'text-green-400' },
  purchase_failed: { label: 'Falha na compra', color: 'text-red-400' },
};

function NotificationBell() {
  const { lastNotification, unreadCount, setUnreadCount } = useSSE();
  const [open, setOpen] = useState(false);
  const [recent, setRecent] = useState<Notification[]>([]);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  const loadRecent = () =>
    api.notifications.list()
      .then((ns) => setRecent(ns.slice(0, 5)))
      .catch(console.error);

  useEffect(() => { loadRecent(); }, []);
  useEffect(() => { if (lastNotification) loadRecent(); }, [lastNotification]);

  // Close dropdown on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const handleOpen = () => {
    setOpen((v) => !v);
  };

  const handleMarkAllRead = async () => {
    await api.notifications.markAllRead();
    setUnreadCount(0);
    loadRecent();
  };

  const handleShowAll = () => {
    setOpen(false);
    navigate('/notifications');
  };

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        onClick={handleOpen}
        className="relative p-2 rounded-full hover:bg-gray-700 transition-colors"
        aria-label="Notificações"
      >
        <svg className="w-5 h-5 text-gray-200" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6 6 0 10-12 0v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
        </svg>
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 bg-red-500 text-white text-[10px] font-bold w-4 h-4 flex items-center justify-center rounded-full">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-10 w-80 bg-white rounded-xl shadow-xl border z-50 overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b">
            <span className="text-sm font-semibold text-gray-800">Notificações</span>
            {unreadCount > 0 && (
              <button onClick={handleMarkAllRead} className="text-xs text-blue-600 hover:underline">
                Marcar todas como lidas
              </button>
            )}
          </div>

          {recent.length === 0 ? (
            <p className="text-sm text-gray-400 text-center py-8">Nenhuma notificação ainda</p>
          ) : (
            <ul className="divide-y max-h-72 overflow-y-auto">
              {recent.map((n) => {
                const t = typeLabels[n.type] ?? { label: n.type, color: 'text-gray-500' };
                return (
                  <li key={n.id} className={`px-4 py-3 ${!n.read ? 'bg-blue-50' : ''}`}>
                    <div className="flex justify-between items-center mb-0.5">
                      <span className={`text-xs font-semibold ${t.color}`}>{t.label}</span>
                      <span className="text-[10px] text-gray-400">
                        {new Date(n.createdAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}
                      </span>
                    </div>
                    <p className="text-xs text-gray-700 line-clamp-2">{n.message}</p>
                  </li>
                );
              })}
            </ul>
          )}

          <button
            onClick={handleShowAll}
            className="w-full text-sm text-blue-600 hover:bg-gray-50 py-3 border-t font-medium transition-colors"
          >
            Mostrar mais notificações
          </button>
        </div>
      )}
    </div>
  );
}

function Header() {
  const { pollingStatus } = useSSE();
  const [settings, setSettings] = useState<Settings | null>(null);

  useEffect(() => {
    api.settings.get().then(setSettings).catch(console.error);
  }, []);

  const togglePromo = async () => {
    if (!settings) return;
    const updated = await api.settings.update({ promoModeEnabled: !settings.promoModeEnabled });
    setSettings(updated);
  };

  useEffect(() => {
    if (Notification.permission === 'default') {
      Notification.requestPermission().catch(console.error);
    }
  }, []);

  return (
    <header className="bg-gray-900 text-white px-4 py-3 flex items-center justify-between gap-4 flex-wrap">
      <div className="flex items-center gap-3">
        <span className="text-lg font-bold">CSS Price Watcher</span>
        {pollingStatus === 'searching' ? (
          <span className="bg-blue-600 text-xs px-2 py-1 rounded-full animate-pulse">
            Buscando promoções...
          </span>
        ) : (
          <span className="bg-green-700 text-xs px-2 py-1 rounded-full">
            Aguardando próximo ciclo
          </span>
        )}
      </div>

      <div className="flex items-center gap-2">
        <button
          onClick={togglePromo}
          className={`text-sm px-3 py-1 rounded-full border transition-colors ${
            settings?.promoModeEnabled
              ? 'bg-orange-500 border-orange-400 text-white'
              : 'border-gray-500 text-gray-300 hover:bg-gray-700'
          }`}
        >
          {settings?.promoModeEnabled ? 'Modo Promoção ON' : 'Modo Promoção OFF'}
        </button>
        <NotificationBell />
      </div>
    </header>
  );
}

function Nav() {
  const { unreadCount } = useSSE();

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    `px-3 py-2 text-sm font-medium rounded-md transition-colors ${
      isActive ? 'bg-gray-200 text-gray-900' : 'text-gray-600 hover:bg-gray-100'
    }`;

  return (
    <nav className="bg-white border-b px-4 py-2 flex gap-2">
      <NavLink to="/" end className={linkClass}>Produtos</NavLink>
      <NavLink to="/add" className={linkClass}>+ Cadastrar</NavLink>
      <NavLink to="/notifications" className={linkClass}>
        <span className="flex items-center gap-1.5">
          Notificações
          {unreadCount > 0 && (
            <span className="bg-red-500 text-white text-[10px] font-bold min-w-[16px] h-4 px-1 flex items-center justify-center rounded-full">
              {unreadCount > 99 ? '99+' : unreadCount}
            </span>
          )}
        </span>
      </NavLink>
      <NavLink to="/settings" className={linkClass}>Configurações</NavLink>
    </nav>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <div className="min-h-screen bg-gray-50 flex flex-col">
        <Header />
        <Nav />
        <main className="flex-1 p-4">
          <Routes>
            <Route path="/" element={<ProductsPage />} />
            <Route path="/add" element={<AddProductPage />} />
            <Route path="/products/:id" element={<ProductDetailPage />} />
            <Route path="/notifications" element={<NotificationsPage />} />
            <Route path="/settings" element={<SettingsPage />} />
          </Routes>
        </main>
      </div>
    </BrowserRouter>
  );
}
