import { GoogleGenAI, Type } from '@google/genai';
import type { ObfProductCandidate } from '../types/skincare';
import { getClientGeminiApiKey } from './clientVisionOcr';

interface RawObfProduct {
  code?: string;
  product_name?: string;
  product_name_en?: string;
  product_name_ka?: string;
  brands?: string;
  image_front_small_url?: string;
  image_small_url?: string;
  image_url?: string;
  ingredients_text?: string;
  ingredients_text_en?: string;
}

function normalizeCandidate(raw: RawObfProduct): ObfProductCandidate | null {
  const code = (raw.code ?? '').trim();
  const productName = (
    raw.product_name_ka ||
    raw.product_name_en ||
    raw.product_name ||
    ''
  ).trim();
  const brands = (raw.brands ?? '').trim();
  const ingredientsText = (
    raw.ingredients_text_en ||
    raw.ingredients_text ||
    ''
  ).trim();
  const imageUrl =
    raw.image_front_small_url || raw.image_small_url || raw.image_url || null;

  if (!code && !productName) {
    return null;
  }

  return {
    code: code || 'უცნობი',
    productName: productName || 'უსახელო პროდუქტი',
    brands: brands || 'უცნობი ბრენდი',
    imageUrl,
    ingredientsText,
    hasIngredients: ingredientsText.length > 0,
  };
}

async function fetchDirectSearch(
  domain: 'world.openbeautyfacts.org' | 'world.openfoodfacts.org',
  query: string
): Promise<ObfProductCandidate[]> {
  const url = `https://${domain}/cgi/search.pl?search_terms=${encodeURIComponent(
    query
  )}&search_simple=1&action=process&json=1&page_size=10`;

  const response = await fetch(url, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(12000),
  });

  if (!response.ok) {
    throw new Error('ბაზიდან მონაცემების წამოღება ვერ მოხერხდა.');
  }

  const data = (await response.json()) as { products?: RawObfProduct[] };
  const rawList = Array.isArray(data.products) ? data.products : [];

  const normalized = rawList
    .map(normalizeCandidate)
    .filter((item): item is ObfProductCandidate => item !== null);

  normalized.sort((a, b) => Number(b.hasIngredients) - Number(a.hasIngredients));
  return normalized.slice(0, 10);
}

async function fetchDirectBarcode(barcode: string): Promise<ObfProductCandidate[]> {
  for (const domain of ['world.openbeautyfacts.org', 'world.openfoodfacts.org'] as const) {
    try {
      const url = `https://${domain}/api/v2/product/${encodeURIComponent(barcode)}.json`;
      const response = await fetch(url, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(10000),
      });
      if (response.ok) {
        const data = (await response.json()) as { status?: number; product?: RawObfProduct };
        if (data.status === 1 && data.product) {
          const item = normalizeCandidate(data.product);
          if (item) return [item];
        }
      }
    } catch {
      // Try next domain
    }
  }
  return [];
}

async function lookupClientProductsWithGemini(
  query: string
): Promise<ObfProductCandidate[]> {
  const apiKey = getClientGeminiApiKey();
  if (!apiKey) return [];

  const ai = new GoogleGenAI({ apiKey });
  const models = [
    'gemini-2.5-flash-lite',
    'gemini-2.5-flash',
    'gemini-3.1-flash-lite',
    'gemini-4-hydrogen',
  ];

  for (const model of models) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: `Find up to 3 real commercial skincare products matching "${query}" whose standard INCI ingredient list is known. Return empty array if unknown.`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              products: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    productName: { type: Type.STRING },
                    brands: { type: Type.STRING },
                    ingredientsText: { type: Type.STRING },
                  },
                  required: ['productName', 'brands', 'ingredientsText'],
                },
              },
            },
            required: ['products'],
          },
        },
      });

      const cleaned = (response.text ?? '{}')
        .trim()
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/, '')
        .trim();
      const parsed = JSON.parse(cleaned || '{}') as {
        products?: Array<{
          productName?: string;
          brands?: string;
          ingredientsText?: string;
        }>;
      };

      if (Array.isArray(parsed.products) && parsed.products.length > 0) {
        return parsed.products
          .filter((p) => p.productName && p.ingredientsText)
          .map((p, idx) => ({
            code: `AI-${idx + 1}`,
            productName: String(p.productName).trim(),
            brands: String(p.brands || 'უცნობი ბრენდი').trim(),
            imageUrl: null,
            ingredientsText: String(p.ingredientsText).trim(),
            hasIngredients: true,
          }));
      }
      return [];
    } catch {
      // Try next fallback model
    }
  }
  return [];
}

export async function searchSkincareProducts(
  query: string
): Promise<ObfProductCandidate[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  // 1. Try backend proxy first (includes OBF + OFF + server Gemini fallback)
  try {
    const res = await fetch(`/api/products/search?q=${encodeURIComponent(trimmed)}`);
    const contentType = res.headers.get('content-type') || '';
    if (res.ok && contentType.includes('application/json')) {
      const data = (await res.json()) as { products?: ObfProductCandidate[] };
      if (Array.isArray(data.products)) {
        return data.products;
      }
    }
    // If backend returned a deliberate 400/502 JSON error from Express (not a 404 static miss)
    if (res.status !== 404 && contentType.includes('application/json')) {
      const errData = (await res.json()) as { error?: string };
      if (errData.error) {
        throw new Error(errData.error);
      }
    }
  } catch (err) {
    // Only rethrow if it's already a Georgian domain message; otherwise fall through to direct OBF fetch
    if (
      err instanceof Error &&
      /[\u10A0-\u10FF]/.test(err.message)
    ) {
      throw err;
    }
  }

  // 2. Direct browser fallback (for static deployments like Vercel where /api/* returns 404)
  if (/^\d{8,14}$/.test(trimmed)) {
    const barcodeHits = await fetchDirectBarcode(trimmed);
    if (barcodeHits.length > 0) {
      return barcodeHits;
    }
  }

  let obfFailed = false;
  try {
    const obfResults = await fetchDirectSearch('world.openbeautyfacts.org', trimmed);
    if (obfResults.length > 0) {
      return obfResults;
    }
  } catch {
    obfFailed = true;
  }

  // 3. Fallback to Open Food Facts
  let offFailed = false;
  try {
    const offResults = await fetchDirectSearch('world.openfoodfacts.org', trimmed);
    if (offResults.length > 0) {
      return offResults;
    }
  } catch {
    offFailed = true;
  }

  // 4. Fallback to client Gemini ingredient lookup if available
  const geminiResults = await lookupClientProductsWithGemini(trimmed);
  if (geminiResults.length > 0) {
    return geminiResults;
  }

  if (obfFailed && offFailed) {
    throw new Error(
      'Open Beauty Facts ბაზასთან დაკავშირება ვერ მოხერხდა. გთხოვთ სცადოთ მოგვიანებით ან ატვირთოთ ეტიკეტის ფოტო.'
    );
  }

  return [];
}
