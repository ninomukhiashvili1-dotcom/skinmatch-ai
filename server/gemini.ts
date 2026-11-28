import {
  GoogleGenAI,
  ThinkingLevel,
  Type,
  type GenerateContentParameters,
  type GenerateContentResponse,
} from '@google/genai';
import type {
  ComparisonIngredientItem,
  SafetyLevel,
  StandardizedIngredient,
  Step1ProductResult,
  Step2ProductResult,
  TargetIngredientAnalysis,
} from '../src/types/skincare.ts';
import { verifyIngredientsWithObfTaxonomy } from './openBeautyFacts.ts';

const SERVER_MODEL_CHAIN: Array<{
  model: string;
  thinkingLevel?: ThinkingLevel;
}> = [
  { model: 'gemini-2.5-flash-lite' },
  { model: 'gemini-2.5-flash' },
  { model: 'gemini-3.1-flash-lite', thinkingLevel: ThinkingLevel.MINIMAL },
  { model: 'gemini-4-hydrogen', thinkingLevel: ThinkingLevel.LOW },
];

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY_MISSING');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function isRateLimitError(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return (
    msg.includes('429') ||
    msg.includes('resource_exhausted') ||
    msg.includes('overloaded')
  );
}

function isModelNotFoundError(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return msg.includes('404') || msg.includes('not_found');
}

function isTransientError(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return (
    msg.includes('503') ||
    msg.includes('unavailable') ||
    msg.includes('overloaded')
  );
}

async function generateWithModelFallback(
  ai: GoogleGenAI,
  buildParams: (
    model: string,
    thinkingLevel?: ThinkingLevel
  ) => GenerateContentParameters
): Promise<GenerateContentResponse> {
  const maxRetries = 3;
  let lastErr: unknown;

  for (const entry of SERVER_MODEL_CHAIN) {
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        return await ai.models.generateContent(
          buildParams(entry.model, entry.thinkingLevel)
        );
      } catch (err) {
        lastErr = err;
        if (isModelNotFoundError(err)) {
          break;
        }
        if (isTransientError(err) || isRateLimitError(err)) {
          if (attempt < maxRetries) {
            const baseMs = 1000 * Math.pow(2, attempt);
            const jitterMs = Math.floor(Math.random() * 250);
            await new Promise((resolve) => setTimeout(resolve, baseMs + jitterMs));
            continue;
          }
          break;
        }
        throw err;
      }
    }
    console.warn(
      `Model (${entry.model}) unavailable/overloaded; trying next fallback model.`
    );
  }

  throw lastErr;
}

function sanitizeErrorDetails(raw: string): string {
  return raw
    .replace(/AIza[0-9A-Za-z_-]{20,}/g, '[REDACTED]')
    .replace(/(api[_-]?key\s*[:=]\s*)[^\s&"']+/gi, '$1[REDACTED]')
    .trim()
    .slice(0, 320);
}

export function mapGeminiErrorToGeorgian(err: unknown): {
  status: number;
  code: string;
  message: string;
  details: string;
} {
  const rawMsg = err instanceof Error ? err.message : String(err);
  const details = sanitizeErrorDetails(rawMsg);

  if (
    rawMsg === 'GEMINI_API_KEY_MISSING' ||
    rawMsg.includes('API_KEY_INVALID') ||
    rawMsg.includes('PERMISSION_DENIED')
  ) {
    return {
      status: 500,
      code: 'AUTH_OR_KEY_ERROR',
      message:
        'AI სერვისის გასაღები არ არის კონფიგურირებული ან არასწორია. გთხოვთ შეამოწმოთ Settings > Secrets პანელი.',
      details,
    };
  }
  if (isRateLimitError(err)) {
    return {
      status: 429,
      code: 'RATE_LIMIT',
      message:
        'AI მოთხოვნების ლიმიტი დროებით ამოიწურა. გთხოვთ სცადოთ რამდენიმე წამში.',
      details,
    };
  }
  if (isModelNotFoundError(err)) {
    return {
      status: 502,
      code: 'MODEL_NOT_FOUND',
      message:
        'AI მოდელი დროებით მიუწვდომელია. გთხოვთ სცადოთ მოგვიანებით.',
      details,
    };
  }
  if (rawMsg.includes('INVALID_ARGUMENT') || rawMsg.includes('400')) {
    return {
      status: 400,
      code: 'INVALID_ARGUMENT',
      message:
        'AI სერვისმა ვერ დაამუშავა მოთხოვნილი მონაცემები. გთხოვთ გადაამოწმოთ ფოტო ან ინგრედიენტების ტექსტი.',
      details,
    };
  }
  return {
    status: 502,
    code: err instanceof SyntaxError ? 'JSON_PARSE_ERROR' : 'UPSTREAM_ERROR',
    message:
      'AI ანალიზის დროს დაფიქსირდა ტექნიკური ხარვეზი. გთხოვთ სცადოთ თავიდან.',
    details,
  };
}

function parseModelJson<T>(rawText: string | undefined): T {
  const cleaned = (rawText ?? '{}')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '')
    .trim();
  return JSON.parse(cleaned || '{}') as T;
}

export interface VisionOcrOutput {
  isReadable: boolean;
  unreadableReasonKa: string;
  detectedProductName: string;
  rawText: string;
  extractedList: string[];
}

export async function extractIngredientsFromImage(
  imageBase64: string,
  mimeType: string,
  slotLabel: string
): Promise<VisionOcrOutput> {
  const ai = getGeminiClient();

  const response = await generateWithModelFallback(ai, (model, thinkingLevel) => ({
    model,
    contents: {
      parts: [
        {
          inlineData: {
            mimeType,
            data: imageBase64,
          },
        },
        {
          text: `You are an expert cosmetic chemist performing INCI ingredient label OCR for "${slotLabel}".
Inspect the uploaded image carefully:
1. Determine if an ingredient list (INCI / "Ingredients:" / "შემადგენლობა:") is clearly visible and legible enough to read accurately.
2. If the image is too blurry, out of focus, heavily cropped, glare-obscured, or does not show a product ingredient list at all, set isReadable = false and write a clear, polite explanation in Georgian in unreadableReasonKa asking the user to upload a clearer photo focused on the ingredient label.
3. If readable (isReadable = true), extract:
   - detectedProductName: product/brand name if visible on the label, otherwise empty string.
   - rawText: exact verbatim ingredient section text read from the label.
   - extractedList: ordered array of individual ingredients strictly preserving the exact INCI order on the label (highest to lowest concentration). Strip leading "Ingredients:" prefix and percentage footnotes if separate, keep each ingredient clean.`,
        },
      ],
    },
    config: {
      ...(thinkingLevel ? { thinkingConfig: { thinkingLevel } } : {}),
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          isReadable: { type: Type.BOOLEAN },
          unreadableReasonKa: { type: Type.STRING },
          detectedProductName: { type: Type.STRING },
          rawText: { type: Type.STRING },
          extractedList: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
        },
        required: [
          'isReadable',
          'unreadableReasonKa',
          'detectedProductName',
          'rawText',
          'extractedList',
        ],
      },
    },
  }));

  const parsed = parseModelJson<Partial<VisionOcrOutput>>(response.text);

  const extractedList = Array.isArray(parsed.extractedList)
    ? parsed.extractedList.map((s) => String(s).trim()).filter(Boolean)
    : [];

  if (!parsed.isReadable || extractedList.length === 0) {
    return {
      isReadable: false,
      unreadableReasonKa:
        parsed.unreadableReasonKa?.trim() ||
        'ეტიკეტზე ინგრედიენტების სია მკაფიოდ არ იკითხება. გთხოვთ ატვირთოთ უფრო მკაფიო, ახლო ფოტო ინგრედიენტების სექციაზე.',
      detectedProductName: parsed.detectedProductName?.trim() || '',
      rawText: parsed.rawText?.trim() || '',
      extractedList: [],
    };
  }

  return {
    isReadable: true,
    unreadableReasonKa: '',
    detectedProductName: parsed.detectedProductName?.trim() || '',
    rawText: parsed.rawText?.trim() || extractedList.join(', '),
    extractedList,
  };
}

export interface CombinedAnalysisOutput {
  productA: Step2ProductResult;
  productB: Step2ProductResult;
  targetAnalysis: TargetIngredientAnalysis;
  sharedIngredients: ComparisonIngredientItem[];
  uniqueToA: ComparisonIngredientItem[];
  uniqueToB: ComparisonIngredientItem[];
  summaryKa: string;
}

interface RawGeminiCombinedResponse {
  productAIngredients?: Array<{
    position: number;
    originalName: string;
    inciName: string;
    roleKa: string;
    safetyLevel: string;
    safetyNoteKa: string;
  }>;
  productBIngredients?: Array<{
    position: number;
    originalName: string;
    inciName: string;
    roleKa: string;
    safetyLevel: string;
    safetyNoteKa: string;
  }>;
  targetAnalysis?: TargetIngredientAnalysis;
  sharedIngredients?: Array<{
    inciName: string;
    roleKa: string;
    positionA: number;
    positionB: number;
    safetyLevel: string;
  }>;
  uniqueToA?: Array<{
    inciName: string;
    roleKa: string;
    positionA: number;
    safetyLevel: string;
  }>;
  uniqueToB?: Array<{
    inciName: string;
    roleKa: string;
    positionB: number;
    safetyLevel: string;
  }>;
  summaryKa?: string;
}

function normalizeStandardizedList(
  rawItems: RawGeminiCombinedResponse['productAIngredients'],
  fallbackRawList: string[]
): StandardizedIngredient[] {
  const items = Array.isArray(rawItems) ? rawItems : [];
  const source =
    items.length > 0
      ? items
      : fallbackRawList.map((orig, idx) => ({
          position: idx + 1,
          originalName: orig,
          inciName: orig,
          roleKa: 'დამხმარე კომპონენტი',
          safetyLevel: 'safe',
          safetyNoteKa: 'სტანდარტული კოსმეტიკური ინგრედიენტი',
        }));

  return source.map((item, idx) => {
    const level: SafetyLevel =
      item.safetyLevel === 'irritant' || item.safetyLevel === 'caution'
        ? item.safetyLevel
        : 'safe';
    return {
      position:
        typeof item.position === 'number' && item.position > 0
          ? item.position
          : idx + 1,
      originalName: item.originalName || fallbackRawList[idx] || item.inciName,
      inciName: item.inciName || item.originalName || fallbackRawList[idx] || '',
      roleKa: item.roleKa || 'დამხმარე კომპონენტი',
      safetyLevel: level,
      safetyNoteKa:
        item.safetyNoteKa || 'ინფორმაცია სტანდარტიზებულია INCI სიით',
      obfVerified: false,
    };
  });
}

export async function standardizeAndCompareProducts(
  step1A: Step1ProductResult,
  step1B: Step1ProductResult,
  targetIngredient: string
): Promise<CombinedAnalysisOutput> {
  const ai = getGeminiClient();
  const trimmedTarget = targetIngredient.trim();

  const formatRawList = (items: string[]) =>
    items.map((ing, i) => `${i + 1}. ${ing}`).join('\n');

  const ingredientSchema = {
    type: Type.ARRAY,
    items: {
      type: Type.OBJECT,
      properties: {
        position: { type: Type.INTEGER },
        originalName: { type: Type.STRING },
        inciName: { type: Type.STRING },
        roleKa: { type: Type.STRING },
        safetyLevel: { type: Type.STRING },
        safetyNoteKa: { type: Type.STRING },
      },
      required: [
        'position',
        'originalName',
        'inciName',
        'roleKa',
        'safetyLevel',
        'safetyNoteKa',
      ],
    },
  };

  const response = await generateWithModelFallback(ai, (model, thinkingLevel) => ({
    model,
    contents: `You are a cosmetic chemist and skincare analyst. Perform INCI standardization AND full comparison of these two products in a single structured JSON response.
All natural-language explanations, roles, safety notes, and summaries MUST be in natural, accurate Georgian (ქართული).

PRODUCT 1 ("${step1A.productName}", ${step1A.extractedList.length} ingredients in INCI order):
${formatRawList(step1A.extractedList)}

PRODUCT 2 ("${step1B.productName}", ${step1B.extractedList.length} ingredients in INCI order):
${formatRawList(step1B.extractedList)}

TARGET INGREDIENT TO CHECK: "${trimmedTarget || 'არ არის მითითებული'}"

INSTRUCTIONS:
1. Standardize both lists (productAIngredients and productBIngredients) according to Open Beauty Facts / EU INCI standards, preserving the EXACT 1-based order and count:
   - position: 1-based integer matching input order.
   - originalName: exact input string.
   - inciName: canonical INCI name (e.g., "Aqua / Water / Eau" -> "Aqua (Water)", "Parfum / Fragrance" -> "Parfum (Fragrance)", fix minor OCR typos).
   - roleKa: concise role in Georgian (e.g., "გამხსნელი", "დამატენიანებელი", "ბარიერის აღმდგენი", "ანტიოქსიდანტი", "აქერცვლის აგენტი", "დამამშვიდებელი", "ემოლიენტი", "ემულგატორი", "კონსერვანტი", "pH რეგულატორი", "სურნელი / არომატიზატორი", "სტაბილიზატორი", "UV ფილტრი").
   - safetyLevel: strictly "safe", "caution", or "irritant" ("irritant" for fragrances/Parfum/drying alcohols/harsh sulfates/essential oil allergens like Limonene, Linalool, Alcohol Denat; "caution" for potent actives/acids/retinoids/preservatives; "safe" for gentle standard ingredients).
   - safetyNoteKa: brief safety note in Georgian (max 12 words).
2. Target Ingredient Analysis (targetAnalysis):
   - If target ingredient is provided (not empty / not "არ არის მითითებული"), check both products carefully matching exact INCI name OR recognized cosmetic synonym/derivative (e.g. Fragrance <-> Parfum (Fragrance), Water <-> Aqua (Water), Vitamin B3 <-> Niacinamide, Vitamin C <-> Ascorbic Acid, Hyaluronic Acid <-> Sodium Hyaluronate, Alcohol Denat <-> Alcohol Denat.).
   - Report exact 1-based position if found, or 0 if not found, and matchedInciName (exact INCI name from list if found, or "" if not found).
   - State concentrationTierKa in Georgian (e.g. "მაღალი კონცენტრაცია (სიის ზედა ნაწილში)", "საშუალო კონცენტრაცია", "დაბალი კონცენტრაცია (სიის ბოლოში)", or "არ ფიქსირდება").
   - Write explanationKa in Georgian for each product and comparisonVerdictKa comparing both products for the target ingredient.
   - If target ingredient is empty, set hasQuery = false, found = false for both, position = 0, matchedInciName = "", and explain briefly in comparisonVerdictKa.
3. Shared & Unique Ingredients:
   - Match equivalent INCI ingredients across Product 1 and Product 2 (e.g., Aqua (Water) in both -> shared).
   - sharedIngredients: ingredients present in BOTH products (with canonical inciName, roleKa, positionA, positionB, safetyLevel).
   - uniqueToA: ingredients ONLY in Product 1 (with inciName, roleKa, positionA, safetyLevel).
   - uniqueToB: ingredients ONLY in Product 2 (with inciName, roleKa, positionB, safetyLevel).
4. summaryKa:
   - Write a practical 3-4 sentence comparison summary in Georgian covering key actives, hydration/barrier support, potential irritants, and skin-type suitability.`,
    config: {
      ...(thinkingLevel ? { thinkingConfig: { thinkingLevel } } : {}),
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          productAIngredients: ingredientSchema,
          productBIngredients: ingredientSchema,
          targetAnalysis: {
            type: Type.OBJECT,
            properties: {
              query: { type: Type.STRING },
              hasQuery: { type: Type.BOOLEAN },
              productA: {
                type: Type.OBJECT,
                properties: {
                  found: { type: Type.BOOLEAN },
                  position: { type: Type.INTEGER },
                  totalIngredients: { type: Type.INTEGER },
                  matchedInciName: { type: Type.STRING },
                  concentrationTierKa: { type: Type.STRING },
                  explanationKa: { type: Type.STRING },
                },
                required: [
                  'found',
                  'position',
                  'totalIngredients',
                  'matchedInciName',
                  'concentrationTierKa',
                  'explanationKa',
                ],
              },
              productB: {
                type: Type.OBJECT,
                properties: {
                  found: { type: Type.BOOLEAN },
                  position: { type: Type.INTEGER },
                  totalIngredients: { type: Type.INTEGER },
                  matchedInciName: { type: Type.STRING },
                  concentrationTierKa: { type: Type.STRING },
                  explanationKa: { type: Type.STRING },
                },
                required: [
                  'found',
                  'position',
                  'totalIngredients',
                  'matchedInciName',
                  'concentrationTierKa',
                  'explanationKa',
                ],
              },
              comparisonVerdictKa: { type: Type.STRING },
            },
            required: [
              'query',
              'hasQuery',
              'productA',
              'productB',
              'comparisonVerdictKa',
            ],
          },
          sharedIngredients: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                inciName: { type: Type.STRING },
                roleKa: { type: Type.STRING },
                positionA: { type: Type.INTEGER },
                positionB: { type: Type.INTEGER },
                safetyLevel: { type: Type.STRING },
              },
              required: [
                'inciName',
                'roleKa',
                'positionA',
                'positionB',
                'safetyLevel',
              ],
            },
          },
          uniqueToA: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                inciName: { type: Type.STRING },
                roleKa: { type: Type.STRING },
                positionA: { type: Type.INTEGER },
                safetyLevel: { type: Type.STRING },
              },
              required: ['inciName', 'roleKa', 'positionA', 'safetyLevel'],
            },
          },
          uniqueToB: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                inciName: { type: Type.STRING },
                roleKa: { type: Type.STRING },
                positionB: { type: Type.INTEGER },
                safetyLevel: { type: Type.STRING },
              },
              required: ['inciName', 'roleKa', 'positionB', 'safetyLevel'],
            },
          },
          summaryKa: { type: Type.STRING },
        },
        required: [
          'productAIngredients',
          'productBIngredients',
          'targetAnalysis',
          'sharedIngredients',
          'uniqueToA',
          'uniqueToB',
          'summaryKa',
        ],
      },
    },
  }));

  const parsed = parseModelJson<RawGeminiCombinedResponse>(response.text);

  const normalizedA = normalizeStandardizedList(
    parsed.productAIngredients,
    step1A.extractedList
  );
  const normalizedB = normalizeStandardizedList(
    parsed.productBIngredients,
    step1B.extractedList
  );

  // Cross-check standardized INCI names with Open Beauty Facts public taxonomy (zero Gemini quota)
  const [verifiedA, verifiedB] = await Promise.all([
    verifyIngredientsWithObfTaxonomy(normalizedA.map((i) => i.inciName)),
    verifyIngredientsWithObfTaxonomy(normalizedB.map((i) => i.inciName)),
  ]);

  let matchesA = 0;
  for (const item of normalizedA) {
    if (verifiedA.has(item.inciName.toLowerCase())) {
      item.obfVerified = true;
      matchesA += 1;
    }
  }

  let matchesB = 0;
  for (const item of normalizedB) {
    if (verifiedB.has(item.inciName.toLowerCase())) {
      item.obfVerified = true;
      matchesB += 1;
    }
  }

  const productA: Step2ProductResult = {
    productSlot: 'A',
    sourceType: step1A.sourceType,
    productName: step1A.productName,
    rawText: step1A.rawText,
    ingredients: normalizedA,
    obfTaxonomyMatches: matchesA,
  };

  const productB: Step2ProductResult = {
    productSlot: 'B',
    sourceType: step1B.sourceType,
    productName: step1B.productName,
    rawText: step1B.rawText,
    ingredients: normalizedB,
    obfTaxonomyMatches: matchesB,
  };

  const sanitizeLevel = (lvl: string): SafetyLevel =>
    lvl === 'irritant' || lvl === 'caution' ? lvl : 'safe';

  return {
    productA,
    productB,
    targetAnalysis: {
      query: trimmedTarget,
      hasQuery: Boolean(trimmedTarget),
      productA: {
        found: Boolean(parsed.targetAnalysis?.productA?.found),
        position:
          parsed.targetAnalysis?.productA?.found &&
          typeof parsed.targetAnalysis?.productA?.position === 'number' &&
          parsed.targetAnalysis.productA.position > 0
            ? parsed.targetAnalysis.productA.position
            : null,
        totalIngredients: productA.ingredients.length,
        matchedInciName:
          parsed.targetAnalysis?.productA?.found &&
          parsed.targetAnalysis?.productA?.matchedInciName
            ? parsed.targetAnalysis.productA.matchedInciName
            : null,
        concentrationTierKa:
          parsed.targetAnalysis?.productA?.concentrationTierKa ||
          (parsed.targetAnalysis?.productA?.found
            ? 'დაფიქსირდა სიაში'
            : 'არ ფიქსირდება'),
        explanationKa:
          parsed.targetAnalysis?.productA?.explanationKa || 'შემოწმება დასრულდა.',
      },
      productB: {
        found: Boolean(parsed.targetAnalysis?.productB?.found),
        position:
          parsed.targetAnalysis?.productB?.found &&
          typeof parsed.targetAnalysis?.productB?.position === 'number' &&
          parsed.targetAnalysis.productB.position > 0
            ? parsed.targetAnalysis.productB.position
            : null,
        totalIngredients: productB.ingredients.length,
        matchedInciName:
          parsed.targetAnalysis?.productB?.found &&
          parsed.targetAnalysis?.productB?.matchedInciName
            ? parsed.targetAnalysis.productB.matchedInciName
            : null,
        concentrationTierKa:
          parsed.targetAnalysis?.productB?.concentrationTierKa ||
          (parsed.targetAnalysis?.productB?.found
            ? 'დაფიქსირდა სიაში'
            : 'არ ფიქსირდება'),
        explanationKa:
          parsed.targetAnalysis?.productB?.explanationKa || 'შემოწმება დასრულდა.',
      },
      comparisonVerdictKa:
        parsed.targetAnalysis?.comparisonVerdictKa ||
        (trimmedTarget
          ? 'სამიზნე ინგრედიენტის შედარება დასრულდა.'
          : 'სამიზნე ინგრედიენტი არ იყო მითითებული.'),
    },
    sharedIngredients: (parsed.sharedIngredients ?? []).map((item) => ({
      ...item,
      safetyLevel: sanitizeLevel(item.safetyLevel),
    })),
    uniqueToA: (parsed.uniqueToA ?? []).map((item) => ({
      ...item,
      safetyLevel: sanitizeLevel(item.safetyLevel),
    })),
    uniqueToB: (parsed.uniqueToB ?? []).map((item) => ({
      ...item,
      safetyLevel: sanitizeLevel(item.safetyLevel),
    })),
    summaryKa: parsed.summaryKa || 'პროდუქტების შედარება წარმატებით დასრულდა.',
  };
}

export async function lookupSkincareProductsWithGemini(
  query: string
): Promise<Array<{ productName: string; brands: string; ingredientsText: string }>> {
  const ai = getGeminiClient();

  const response = await generateWithModelFallback(ai, (model, thinkingLevel) => ({
    model,
    contents: `Find up to 3 real, well-known commercial skincare/cosmetic products matching the search query: "${query}".
Only include products whose standard INCI ingredient list you are confident about. If the query is nonsensical or unknown, return an empty array.
Return each product with:
- productName: official product name
- brands: brand name
- ingredientsText: comma-separated standard INCI ingredient list.`,
    config: {
      ...(thinkingLevel ? { thinkingConfig: { thinkingLevel } } : {}),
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
  }));

  const parsed = parseModelJson<{
    products?: Array<{
      productName?: string;
      brands?: string;
      ingredientsText?: string;
    }>;
  }>(response.text);

  if (!Array.isArray(parsed.products)) return [];
  return parsed.products
    .filter((p) => p.productName && p.ingredientsText)
    .map((p) => ({
      productName: String(p.productName).trim(),
      brands: String(p.brands || 'უცნობი ბრენდი').trim(),
      ingredientsText: String(p.ingredientsText).trim(),
    }))
    .slice(0, 3);
}

export async function chatSkincareAssistant(
  systemInstruction: string,
  contents: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }>
): Promise<string> {
  const ai = getGeminiClient();
  const response = await generateWithModelFallback(ai, (model, thinkingLevel) => ({
    model,
    contents,
    config: {
      ...(thinkingLevel ? { thinkingConfig: { thinkingLevel } } : {}),
      systemInstruction,
      temperature: 0.4,
    },
  }));
  const reply = response.text?.trim();
  if (!reply) {
    throw new Error('AI ასისტენტმა ცარიელი პასუხი დააბრუნა.');
  }
  return reply;
}


