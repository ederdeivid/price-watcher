import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { api, type Product, type PriceHistory, type PurchaseHistory } from '../api';

function PriceChart({ history }: { history: PriceHistory[] }) {
  if (history.length === 0) return <p className="text-gray-400 text-sm">Sem histórico ainda</p>;

  const prices = history.map((h) => h.price);
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const range = max - min || 1;

  return (
    <div className="space-y-1">
      {history.slice(0, 20).map((h) => {
        const pct = ((h.price - min) / range) * 100;
        return (
          <div key={h.id} className="flex items-center gap-3 text-xs">
            <span className="text-gray-400 w-32 shrink-0">
              {new Date(h.checkedAt).toLocaleString('pt-BR')}
            </span>
            <div className="flex-1 bg-gray-100 rounded-full h-2">
              <div
                className="bg-blue-500 h-2 rounded-full"
                style={{ width: `${Math.max(pct, 4)}%` }}
              />
            </div>
            <span className="w-16 text-right font-medium">¥{h.price}</span>
          </div>
        );
      })}
    </div>
  );
}

export default function ProductDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [data, setData] = useState<{
    product: Product;
    history: PriceHistory[];
    purchases: PurchaseHistory[];
  } | null>(null);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ averagePrice: '', discountPercent: '' });

  const load = async () => {
    if (!id) return;
    const d = await api.products.get(id);
    setData(d);
    setForm({
      averagePrice: String(d.product.averagePrice),
      discountPercent: String(d.product.discountPercent),
    });
  };

  useEffect(() => { load(); }, [id]);

  if (!data) return <div className="text-center py-12 text-gray-400">Carregando...</div>;

  const { product, history, purchases } = data;

  const handleSave = async () => {
    await api.products.update(product.id, {
      averagePrice: Number(form.averagePrice),
      discountPercent: Number(form.discountPercent),
    });
    setEditing(false);
    load();
  };

  const handleReactivate = async () => {
    await api.products.update(product.id, { autoBuyEnabled: true, status: 'watching' });
    load();
  };

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <button onClick={() => navigate(-1)} className="text-sm text-blue-600 hover:underline">
        ← Voltar
      </button>

      <div className="bg-white rounded-xl shadow-sm border overflow-hidden">
        <div className="flex gap-4 p-4">
          {product.imageUrl && (
            <img src={product.imageUrl} alt={product.title} className="w-28 h-28 object-cover rounded-lg shrink-0" />
          )}
          <div className="flex-1 min-w-0">
            <h1 className="font-bold text-gray-800 text-lg leading-tight">{product.title}</h1>
            <a
              href={product.productUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs text-blue-600 hover:underline mt-1 block"
            >
              Ver no cssdeals ↗
            </a>

            <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
              <span className="text-gray-500">Preço atual</span>
              <span className="font-bold">{product.currentPrice != null ? `¥${product.currentPrice}` : '—'}</span>
              <span className="text-gray-500">Menor visto</span>
              <span>{product.lowestPriceSeen != null ? `¥${product.lowestPriceSeen}` : '—'}</span>
              <span className="text-gray-500">Status</span>
              <span className={product.status === 'purchased' ? 'text-green-600 font-bold' : ''}>
                {product.status === 'purchased' ? 'COMPRADO' : product.status === 'paused' ? 'Pausado' : 'Monitorando'}
              </span>
              {product.purchasedAt && (
                <>
                  <span className="text-gray-500">Comprado em</span>
                  <span>{new Date(product.purchasedAt).toLocaleString('pt-BR')}</span>
                  <span className="text-gray-500">Preço pago</span>
                  <span>¥{product.purchasedPrice}</span>
                </>
              )}
            </div>
          </div>
        </div>

        {product.status === 'purchased' && (
          <div className="px-4 pb-4">
            <button
              onClick={handleReactivate}
              className="bg-green-600 text-white text-sm px-4 py-2 rounded-lg hover:bg-green-700"
            >
              Reativar monitoramento
            </button>
          </div>
        )}
      </div>

      <div className="bg-white rounded-xl shadow-sm border p-4">
        <div className="flex justify-between items-center mb-3">
          <h2 className="font-semibold text-gray-700">Configurações</h2>
          {!editing ? (
            <button onClick={() => setEditing(true)} className="text-sm text-blue-600 hover:underline">
              Editar
            </button>
          ) : (
            <div className="flex gap-2">
              <button onClick={handleSave} className="text-sm bg-blue-600 text-white px-3 py-1 rounded">Salvar</button>
              <button onClick={() => setEditing(false)} className="text-sm text-gray-500 hover:underline">Cancelar</button>
            </div>
          )}
        </div>

        {editing ? (
          <div className="space-y-3">
            <div>
              <label className="text-sm text-gray-600">Valor médio (¥)</label>
              <input
                type="number"
                value={form.averagePrice}
                onChange={(e) => setForm({ ...form, averagePrice: e.target.value })}
                className="w-full border rounded px-2 py-1 text-sm mt-1"
              />
            </div>
            <div>
              <label className="text-sm text-gray-600">Desconto mínimo (%)</label>
              <input
                type="number"
                value={form.discountPercent}
                onChange={(e) => setForm({ ...form, discountPercent: e.target.value })}
                className="w-full border rounded px-2 py-1 text-sm mt-1"
              />
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-x-4 text-sm">
            <span className="text-gray-500">Valor médio</span>
            <span>¥{product.averagePrice}</span>
            <span className="text-gray-500">Desconto mínimo</span>
            <span>{product.discountPercent}%</span>
            <span className="text-gray-500">Gatilho</span>
            <span>¥{(product.averagePrice * (1 - product.discountPercent / 100)).toFixed(0)}</span>
            <span className="text-gray-500">Auto-buy</span>
            <span>{product.autoBuyEnabled ? 'Ativo' : 'Inativo'}</span>
          </div>
        )}
      </div>

      <div className="bg-white rounded-xl shadow-sm border p-4">
        <h2 className="font-semibold text-gray-700 mb-3">Histórico de preços</h2>
        <PriceChart history={history} />
      </div>

      {purchases.length > 0 && (
        <div className="bg-white rounded-xl shadow-sm border p-4">
          <h2 className="font-semibold text-gray-700 mb-3">Histórico de compras</h2>
          <div className="space-y-2">
            {purchases.map((p) => (
              <div key={p.id} className="flex justify-between text-sm border-b pb-2 last:border-0">
                <div>
                  <span className={`font-medium ${p.status === 'success' ? 'text-green-600' : 'text-red-600'}`}>
                    {p.status === 'success' ? 'Sucesso' : 'Falha'}
                  </span>
                  {p.notes && <p className="text-xs text-gray-400">{p.notes}</p>}
                </div>
                <div className="text-right">
                  <p className="font-bold">¥{p.pricePaid}</p>
                  <p className="text-xs text-gray-400">{new Date(p.purchasedAt).toLocaleString('pt-BR')}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
