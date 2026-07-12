import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, type Product } from '../api';
import { useSSE } from '../hooks/useSSE';

function ProductCard({ product, onRefresh }: { product: Product; onRefresh: () => void }) {
  const threshold = product.averagePrice * (1 - product.discountPercent / 100);
  const isBelowThreshold =
    product.currentPrice !== null && product.currentPrice <= threshold;

  const handleDelete = async () => {
    if (!confirm(`Remover "${product.title}"?`)) return;
    await api.products.delete(product.id);
    onRefresh();
  };

  const handleToggleAuto = async () => {
    await api.products.update(product.id, { autoBuyEnabled: !product.autoBuyEnabled });
    onRefresh();
  };

  const handleToggleStatus = async () => {
    if (product.status === 'buying') return;
    const next = product.status === 'paused' || product.status === 'error' ? 'watching' : 'paused';
    await api.products.update(product.id, { status: next });
    onRefresh();
  };

  return (
    <div className="bg-white rounded-xl shadow-sm border overflow-hidden hover:shadow-md transition-shadow">
      <div className="relative">
        {product.imageUrl && (
          <img
            src={product.imageUrl}
            alt={product.title}
            className="w-full h-40 object-cover"
          />
        )}
        {product.status === 'purchased' && (
          <span className="absolute top-2 right-2 bg-green-500 text-white text-xs font-bold px-2 py-1 rounded-full">
            COMPRADO
          </span>
        )}
        {product.status === 'buying' && (
          <span className="absolute top-2 right-2 bg-blue-500 text-white text-xs font-bold px-2 py-1 rounded-full animate-pulse">
            COMPRANDO...
          </span>
        )}
        {product.status === 'paused' && (
          <span className="absolute top-2 right-2 bg-gray-400 text-white text-xs font-bold px-2 py-1 rounded-full">
            PAUSADO
          </span>
        )}
        {product.status === 'error' && (
          <span className="absolute top-2 right-2 bg-red-500 text-white text-xs font-bold px-2 py-1 rounded-full">
            ERRO
          </span>
        )}
        {isBelowThreshold && product.status === 'watching' && (
          <span className="absolute top-2 left-2 bg-orange-500 text-white text-xs font-bold px-2 py-1 rounded-full">
            ABAIXO DA MÉDIA
          </span>
        )}
      </div>

      <div className="p-3">
        <Link
          to={`/products/${product.id}`}
          className="font-semibold text-gray-800 hover:text-blue-600 line-clamp-2 text-sm"
        >
          {product.title}
        </Link>

        <div className="mt-2 space-y-1 text-xs text-gray-500">
          <div className="flex justify-between">
            <span>Preço atual</span>
            <span className={`font-bold ${isBelowThreshold ? 'text-green-600' : 'text-gray-800'}`}>
              {product.currentPrice != null ? `¥${product.currentPrice}` : '—'}
            </span>
          </div>
          <div className="flex justify-between">
            <span>Média</span>
            <span>¥{product.averagePrice}</span>
          </div>
          <div className="flex justify-between">
            <span>Gatilho ({product.discountPercent}%)</span>
            <span>¥{threshold.toFixed(0)}</span>
          </div>
          {product.lowestPriceSeen != null && (
            <div className="flex justify-between">
              <span>Menor já visto</span>
              <span className="text-blue-600">¥{product.lowestPriceSeen}</span>
            </div>
          )}
        </div>

        <div className="mt-3 flex gap-2 flex-wrap">
          {product.status !== 'buying' && product.status !== 'purchased' && (
            <button
              onClick={handleToggleStatus}
              className="text-xs px-2 py-1 rounded border border-gray-300 hover:bg-gray-100"
            >
              {product.status === 'paused' || product.status === 'error' ? 'Retomar' : 'Pausar'}
            </button>
          )}
          <button
            onClick={handleToggleAuto}
            className={`text-xs px-2 py-1 rounded border transition-colors ${
              product.autoBuyEnabled
                ? 'border-green-400 text-green-700 bg-green-50'
                : 'border-gray-300 text-gray-500'
            }`}
          >
            Auto-buy: {product.autoBuyEnabled ? 'ON' : 'OFF'}
          </button>
          <button
            onClick={handleDelete}
            className="text-xs px-2 py-1 rounded border border-red-300 text-red-600 hover:bg-red-50 ml-auto"
          >
            Remover
          </button>
        </div>
      </div>
    </div>
  );
}

export default function ProductsPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const { lastNotification } = useSSE();

  const load = async () => {
    try {
      const data = await api.products.list();
      setProducts(data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);
  useEffect(() => { if (lastNotification) load(); }, [lastNotification]);

  if (loading) return <div className="text-center py-12 text-gray-500">Carregando...</div>;

  if (products.length === 0) {
    return (
      <div className="text-center py-16 text-gray-400">
        <p className="text-4xl mb-3">📦</p>
        <p className="text-lg font-medium">Nenhum produto cadastrado</p>
        <Link to="/add" className="mt-4 inline-block bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700">
          Cadastrar produto
        </Link>
      </div>
    );
  }

  return (
    <div>
      <div className="flex justify-between items-center mb-4">
        <h1 className="text-xl font-bold text-gray-800">Produtos monitorados</h1>
        <span className="text-sm text-gray-500">{products.length} produto(s)</span>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {products.map((p) => (
          <ProductCard key={p.id} product={p} onRefresh={load} />
        ))}
      </div>
    </div>
  );
}
