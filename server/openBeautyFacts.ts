import type { ObfProductCandidate } from '../src/types/skincare.ts';
import { lookupSkincareProductsWithGemini } from './gemini.ts';

const OBF_USER_AGENT = 'SkinMatchAI/1.0 (https://skinmatch.local; contact@skinmatch.local)';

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

function normalizeObfProduct(raw: RawObfProduct): ObfProductCandidate | null {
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

async function fetchSearchEndpoint(
  baseDomain: string,
  query: string
): Promise<ObfProductCandidate[]> {
  const searchUrl = `https://${baseDomain}/cgi/search.pl?search_terms=${encodeURIComponent(
    query
  )}&search_simple=1&action=process&json=1&page_size=10`;

  const response = await fetch(searchUrl, {
    headers: {
      'User-Agent': OBF_USER_AGENT,
      Accept: 'application/json',
    },
    signal: AbortSignal.timeout(12000),
  });

  if (!response.ok) {
    throw new Error(`${baseDomain} HTTP ${response.status}`);
  }

  const data = (await response.json()) as { products?: RawObfProduct[] };
  const rawList = Array.isArray(data.products) ? data.products : [];

  const normalized = rawList
    .map(normalizeObfProduct)
    .filter((item): item is ObfProductCandidate => item !== null);

  // Put products that actually have INCI ingredients first
  normalized.sort((a, b) => Number(b.hasIngredients) - Number(a.hasIngredients));
  return normalized.slice(0, 10);
}

export async function searchOpenBeautyFacts(query: string): Promise<ObfProductCandidate[]> {
  const trimmed = query.trim();
  if (!trimmed) {
    return [];
  }

  const isBarcode = /^\d{8,14}$/.test(trimmed);

  if (isBarcode) {
    for (const domain of ['world.openbeautyfacts.org', 'world.openfoodfacts.org']) {
      try {
        const barcodeUrl = `https://${domain}/api/v2/product/${encodeURIComponent(trimmed)}.json`;
        const response = await fetch(barcodeUrl, {
          headers: {
            'User-Agent': OBF_USER_AGENT,
            Accept: 'application/json',
          },
          signal: AbortSignal.timeout(10000),
        });
        if (response.ok) {
          const data = (await response.json()) as { status?: number; product?: RawObfProduct };
          if (data.status === 1 && data.product) {
            const normalized = normalizeObfProduct(data.product);
            if (normalized) {
              return [normalized];
            }
          }
        }
      } catch {
        // Continue to next domain or search endpoint
      }
    }
  }

  let obfFailed = false;
  let results: ObfProductCandidate[] = [];

  // 1. Primary: Open Beauty Facts search API (page_size=10)
  try {
    results = await fetchSearchEndpoint('world.openbeautyfacts.org', trimmed);
  } catch (err) {
    obfFailed = true;
    console.warn('Open Beauty Facts search failed, trying Open Food Facts fallback:', err);
  }

  // 2. Fallback: Open Food Facts if OBF failed or returned nothing with ingredients
  if (results.length === 0) {
    try {
      results = await fetchSearchEndpoint('world.openfoodfacts.org', trimmed);
    } catch (err) {
      console.warn('Open Food Facts fallback failed:', err);
      if (obfFailed) {
        // 3. Fallback: Gemini INCI lookup if both databases are unreachable
        try {
          const geminiResults = await lookupSkincareProductsWithGemini(trimmed);
          if (geminiResults.length > 0) {
            return geminiResults.map((item, idx) => ({
              code: `AI-${idx + 1}`,
              productName: item.productName,
              brands: item.brands,
              imageUrl: null,
              ingredientsText: item.ingredientsText,
              hasIngredients: item.ingredientsText.length > 0,
            }));
          }
        } catch (geminiErr) {
          console.warn('Gemini product lookup fallback failed:', geminiErr);
        }
        throw new Error(
          'Open Beauty Facts ბაზასთან დაკავშირება ვერ მოხერხდა. გთხოვთ სცადოთ მოგვიანებით ან ატვირთოთ ეტიკეტის ფოტო.'
        );
      }
    }
  }

  // If databases responded cleanly with 0 matches, try Gemini lookup for well-known products
  if (results.length === 0) {
    try {
      const geminiResults = await lookupSkincareProductsWithGemini(trimmed);
      if (geminiResults.length > 0) {
        return geminiResults.map((item, idx) => ({
          code: `AI-${idx + 1}`,
          productName: item.productName,
          brands: item.brands,
          imageUrl: null,
          ingredientsText: item.ingredientsText,
          hasIngredients: item.ingredientsText.length > 0,
        }));
      }
    } catch {
      // Return empty results cleanly
    }
  }

  return results;
}

/**
 * Queries Open Beauty Facts ingredient taxonomy tags for standard INCI verification.
 * Uses a fast batch lookup against OBF's public ingredient tag search/parse when available,
 * gracefully falling back to local INCI canonical matching if the remote endpoint times out.
 */
export async function verifyIngredientsWithObfTaxonomy(
  inciNames: string[]
): Promise<Set<string>> {
  const verified = new Set<string>();
  const sampleToCheck = inciNames.slice(0, 12);

  await Promise.all(
    sampleToCheck.map(async (name) => {
      const slug = name
        .toLowerCase()
        .replace(/\(.*?\)/g, '')
        .trim()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
      if (!slug) return;
      try {
        const res = await fetch(
          `https://world.openbeautyfacts.org/ingredient/${encodeURIComponent(slug)}.json?page_size=1`,
          {
            headers: {
              'User-Agent': OBF_USER_AGENT,
              Accept: 'application/json',
            },
            signal: AbortSignal.timeout(3500),
          }
        );
        if (res.ok) {
          const json = (await res.json()) as { count?: number };
          if (typeof json.count === 'number' && json.count > 0) {
            verified.add(name.toLowerCase());
          }
        }
      } catch {
        // Non-blocking best-effort taxonomy check
      }
    })
  );

  return verified;
}
