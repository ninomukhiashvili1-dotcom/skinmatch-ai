import { GoogleGenAI, Type } from '@google/genai';
import type { Step1ProductResult } from '../types/skincare';

interface ClientOcrJson {
  isReadable: boolean;
  unreadableReasonKa: string;
  detectedProductName: string;
  rawText: string;
  extractedList: string[];
}

export function getClientGeminiApiKey(): string {
  const key = import.meta.env.VITE_GEMINI_API_KEY;
  return typeof key === 'string' ? key.trim() : '';
}

function parseJsonSafe<T>(rawText: string | undefined): T {
  const cleaned = (rawText ?? '{}')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '')
    .trim();
  return JSON.parse(cleaned || '{}') as T;
}

function isRetryableOrOverloadError(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return (
    msg.includes('503') ||
    msg.includes('unavailable') ||
    msg.includes('429') ||
    msg.includes('resource_exhausted') ||
    msg.includes('overloaded')
  );
}

function isModelNotFoundError(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return msg.includes('404') || msg.includes('not_found');
}

async function sleepWithBackoff(retryIndex: number): Promise<void> {
  const baseMs = 1000 * Math.pow(2, retryIndex);
  const jitterMs = Math.floor(Math.random() * 250);
  await new Promise((resolve) => setTimeout(resolve, baseMs + jitterMs));
}

export async function extractIngredientsClientSide(
  slot: 'A' | 'B',
  imageBase64: string,
  mimeType: string,
  customName?: string
): Promise<Step1ProductResult> {
  const apiKey = getClientGeminiApiKey();
  if (!apiKey) {
    throw new Error('VITE_GEMINI_API_KEY is not configured.');
  }

  const slotLabelKa = slot === 'A' ? 'პროდუქტი 1' : 'პროდუქტი 2';
  const ai = new GoogleGenAI({ apiKey });

  const cleanBase64 = imageBase64
    .trim()
    .replace(/^data:image\/[a-z+]+;base64,/i, '');

  const modelsToTry = [
    'gemini-2.5-flash',
    'gemini-2.5-flash-lite',
    'gemini-4-hydrogen',
    'gemini-3.1-flash-lite',
  ];
  const maxRetriesPerModel = 3;
  let lastErr: unknown;
  let responseText: string | undefined;

  for (let m = 0; m < modelsToTry.length; m++) {
    const model = modelsToTry[m];
    let succeeded = false;

    for (let attempt = 0; attempt <= maxRetriesPerModel; attempt++) {
      try {
        const response = await ai.models.generateContent({
          model,
          contents: {
            parts: [
              {
                inlineData: {
                  mimeType,
                  data: cleanBase64,
                },
              },
              {
                text: `You are an expert cosmetic chemist performing INCI ingredient label OCR for "${slotLabelKa}".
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
        });

        responseText = response.text;
        lastErr = undefined;
        succeeded = true;
        break;
      } catch (err) {
        lastErr = err;
        if (isModelNotFoundError(err)) {
          // Immediately fall back to next model if this model alias is unavailable
          break;
        }
        if (isRetryableOrOverloadError(err)) {
          if (attempt < maxRetriesPerModel) {
            await sleepWithBackoff(attempt);
            continue;
          }
          // Exhausted retries for this model -> fall back to next model
          break;
        }
        // Non-retryable client/argument error
        throw err;
      }
    }

    if (succeeded) {
      break;
    }
  }

  if (lastErr) {
    throw lastErr;
  }

  const parsed = parseJsonSafe<Partial<ClientOcrJson>>(responseText);
  const extractedList = Array.isArray(parsed.extractedList)
    ? parsed.extractedList.map((s) => String(s).trim()).filter(Boolean)
    : [];

  if (!parsed.isReadable || extractedList.length === 0) {
    return {
      productSlot: slot,
      sourceType: 'image',
      productName: customName?.trim() || parsed.detectedProductName?.trim() || slotLabelKa,
      rawText: parsed.rawText?.trim() || '',
      extractedList: [],
      isReadable: false,
      unreadableReasonKa: `${slotLabelKa}: ${
        parsed.unreadableReasonKa?.trim() ||
        'ეტიკეტზე ინგრედიენტების სია მკაფიოდ არ იკითხება. გთხოვთ ატვირთოთ უფრო მკაფიო ფოტო.'
      }`,
    };
  }

  return {
    productSlot: slot,
    sourceType: 'image',
    productName: customName?.trim() || parsed.detectedProductName?.trim() || slotLabelKa,
    rawText: parsed.rawText?.trim() || extractedList.join(', '),
    extractedList,
    isReadable: true,
  };
}
