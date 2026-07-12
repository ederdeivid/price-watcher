import { useEffect, useState } from 'react';
import { api, type Settings } from '../api';

export default function SettingsPage() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [form, setForm] = useState({
    pollingIntervalNormalMs: '1800000',
    pollingIntervalPromoMs: '300000',
  });
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    api.settings.get().then((s) => {
      setSettings(s);
      setForm({
        pollingIntervalNormalMs: String(s.pollingIntervalNormalMs),
        pollingIntervalPromoMs: String(s.pollingIntervalPromoMs),
      });
    });
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const updated = await api.settings.update({
      pollingIntervalNormalMs: Number(form.pollingIntervalNormalMs),
      pollingIntervalPromoMs: Number(form.pollingIntervalPromoMs),
    });
    setSettings(updated);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  const handleTogglePromo = async () => {
    if (!settings) return;
    const updated = await api.settings.update({ promoModeEnabled: !settings.promoModeEnabled });
    setSettings(updated);
  };

  const handleLoginBrowser = async () => {
    const res = await api.buyer.login();
    alert(res.message);
  };

  if (!settings) return <div className="text-center py-12 text-gray-400">Carregando...</div>;

  const promoMs = Number(form.pollingIntervalPromoMs);

  return (
    <div className="max-w-lg mx-auto space-y-6">
      <h1 className="text-xl font-bold text-gray-800">Configurações</h1>

      <form onSubmit={handleSave} className="bg-white rounded-xl shadow-sm border p-6 space-y-5">
        <h2 className="font-semibold text-gray-700">Intervalos de polling</h2>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Modo normal (ms)
          </label>
          <input
            type="number"
            min={1000}
            step={1000}
            value={form.pollingIntervalNormalMs}
            onChange={(e) => setForm({ ...form, pollingIntervalNormalMs: e.target.value })}
            className="w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <p className="text-xs text-gray-400 mt-1">
            = {(Number(form.pollingIntervalNormalMs) / 60000).toFixed(1)} min
          </p>
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Modo promoção (ms)
          </label>
          <input
            type="number"
            min={1000}
            step={1000}
            value={form.pollingIntervalPromoMs}
            onChange={(e) => setForm({ ...form, pollingIntervalPromoMs: e.target.value })}
            className="w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <p className="text-xs text-gray-400 mt-1">
            = {(Number(form.pollingIntervalPromoMs) / 60000).toFixed(1)} min
          </p>
        </div>

        <button
          type="submit"
          className="w-full bg-blue-600 text-white py-2 rounded-lg font-medium hover:bg-blue-700 transition-colors"
        >
          {saved ? 'Salvo!' : 'Salvar intervalos'}
        </button>
      </form>

      <div className="bg-white rounded-xl shadow-sm border p-6 space-y-4">
        <h2 className="font-semibold text-gray-700">Modo Promoção</h2>
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm text-gray-600">
              Quando ativo, usa o intervalo de promoção ({(promoMs / 60000).toFixed(1)} min)
            </p>
            <p className="text-xs text-gray-400">Atualmente: modo {settings.promoModeEnabled ? 'promoção' : 'normal'}</p>
          </div>
          <button
            onClick={handleTogglePromo}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
              settings.promoModeEnabled
                ? 'bg-orange-500 text-white hover:bg-orange-600'
                : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
            }`}
          >
            {settings.promoModeEnabled ? 'ON' : 'OFF'}
          </button>
        </div>
      </div>

      <div className="bg-white rounded-xl shadow-sm border p-6 space-y-4">
        <h2 className="font-semibold text-gray-700">Sessão do cssbuy</h2>
        <p className="text-sm text-gray-600">
          Abre o browser Puppeteer para fazer login manualmente no cssbuy via Google.
          A sessão fica salva e é reutilizada nas próximas execuções.
        </p>
        <button
          onClick={handleLoginBrowser}
          className="bg-gray-800 text-white text-sm px-4 py-2 rounded-lg hover:bg-gray-900 transition-colors"
        >
          Abrir browser para login
        </button>
      </div>
    </div>
  );
}
