export interface CssDealsProduct {
  id: string;
  title: string;
  imageUrl: string;
  productUrl: string;
  price: number;
}

interface CssDealsApiResponse {
  data: {
    id: string;
    title: string;
    images: Array<{ url: string }>;
    skus: Array<{ price: number }>;
  };
}

export async function fetchProduct(productId: string): Promise<CssDealsProduct> {
  const url = `https://cssdeals.com/api/product/${productId}`;
  const res = await fetch(url, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
    },
  });

  if (!res.ok) {
    throw new Error(`cssdeals API error: ${res.status} ${res.statusText}`);
  }

  const json = (await res.json()) as CssDealsApiResponse;
  const { data } = json;

  return {
    id: data.id,
    title: data.title,
    imageUrl: data.images?.[0]?.url ?? '',
    productUrl: `https://cssdeals.com/item/${data.id}`,
    price: data.skus?.[0]?.price ?? 0,
  };
}

export function extractProductId(input: string): string {
  const trimmed = input.trim();
  const urlMatch = trimmed.match(/\/item\/(\d+)/);
  if (urlMatch) return urlMatch[1];
  if (/^\d+$/.test(trimmed)) return trimmed;
  throw new Error(`Não foi possível extrair o productId de: "${input}"`);
}
