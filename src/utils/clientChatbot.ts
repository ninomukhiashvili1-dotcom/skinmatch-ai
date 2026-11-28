import { GoogleGenAI } from '@google/genai';
import type { AnalysisResult, ProductInputState } from '../types/skincare';
import { getClientGeminiApiKey } from './clientVisionOcr';

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
}

export interface ChatContextData {
  analysisResult: AnalysisResult | null;
  productA: ProductInputState;
  productB: ProductInputState;
  targetIngredient: string;
}

const CHAT_MODELS = [
  'gemini-2.5-flash-lite',
  'gemini-2.5-flash',
  'gemini-3.1-flash-lite',
  'gemini-4-hydrogen',
];

function isRetryableError(err: unknown): boolean {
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

function isAuthError(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return (
    msg.includes('api_key_invalid') ||
    msg.includes('api key not valid') ||
    msg.includes('permission_denied') ||
    msg.includes('401') ||
    msg.includes('403')
  );
}

async function sleepWithBackoff(attempt: number): Promise<void> {
  const baseMs = 900 * Math.pow(2, attempt);
  const jitterMs = Math.floor(Math.random() * 200);
  await new Promise((resolve) => setTimeout(resolve, baseMs + jitterMs));
}

export function buildSkincareSystemInstruction(context: ChatContextData): string {
  const sections: string[] = [
    `You are "SkinMatch AI კონსულტანტი", an expert, concise skincare ingredient and cosmetic formulation assistant.`,
    `RULES:
1. Always respond concisely, helpfully, and accurately in natural Georgian (ქართული).
2. Ground ingredient explanations in INCI nomenclature and Open Beauty Facts (OBF) standards where relevant.
3. Never invent ingredients, percentages, clinical claims, or facts about a product that are not present in the provided context or established cosmetic chemistry. If specific concentration % is not disclosed on a label, clearly note that INCI order indicates relative rank rather than exact percentage.
4. Keep answers focused, well-structured, and easy to scan (2-4 short sentences or a compact list).
5. Write clean plain text using simple line breaks or hyphens (-), without raw markdown syntax like **bold** or * asterisks.
6. Include a brief reminder to consult a dermatologist only when the user asks about severe reactions, medical skin conditions, or allergies.`,
  ];

  const { analysisResult, productA, productB, targetIngredient } = context;

  if (analysisResult) {
    const formatIngredients = (
      items: AnalysisResult['productA']['ingredients']
    ) =>
      items
        .slice(0, 45)
        .map(
          (ing) =>
            `${ing.position}. ${ing.inciName} (${ing.roleKa}, უსაფრთხოება: ${ing.safetyLevel}${
              ing.obfVerified ? ', OBF' : ''
            })`
        )
        .join('; ');

    sections.push(`CURRENTLY ANALYZED & COMPARED PRODUCTS CONTEXT:
- Target ingredient checked: "${analysisResult.targetAnalysis.hasQuery ? analysisResult.targetAnalysis.query : 'არ არის მითითებული'}"
- Target verdict: ${analysisResult.targetAnalysis.comparisonVerdictKa}
- Product 1: "${analysisResult.productA.productName}" (source: ${analysisResult.productA.sourceType}, OBF verified count: ${analysisResult.productA.obfTaxonomyMatches}/${analysisResult.productA.ingredients.length})
  Ingredients (INCI order): ${formatIngredients(analysisResult.productA.ingredients)}
- Product 2: "${analysisResult.productB.productName}" (source: ${analysisResult.productB.sourceType}, OBF verified count: ${analysisResult.productB.obfTaxonomyMatches}/${analysisResult.productB.ingredients.length})
  Ingredients (INCI order): ${formatIngredients(analysisResult.productB.ingredients)}
- Shared ingredients (${analysisResult.sharedIngredients.length}): ${analysisResult.sharedIngredients
      .slice(0, 25)
      .map((i) => i.inciName)
      .join(', ')}
- Unique to Product 1 (${analysisResult.uniqueToA.length}): ${analysisResult.uniqueToA
      .slice(0, 20)
      .map((i) => i.inciName)
      .join(', ')}
- Unique to Product 2 (${analysisResult.uniqueToB.length}): ${analysisResult.uniqueToB
      .slice(0, 20)
      .map((i) => i.inciName)
      .join(', ')}
- Analysis summary: ${analysisResult.summaryKa}`);
  } else {
    const draftNotes: string[] = [];
    if (productA.mode === 'obf' && productA.selectedObf) {
      draftNotes.push(
        `Product 1 (selected from Open Beauty Facts, not yet analyzed): "${productA.customName || productA.selectedObf.productName}" by ${productA.selectedObf.brands}. Raw ingredients: ${productA.selectedObf.ingredientsText.slice(0, 800)}`
      );
    } else if (productA.mode === 'image' && productA.imagePreviewUrl) {
      draftNotes.push(
        `Product 1: photo uploaded ("${productA.customName || productA.imageFileName || 'label image'}"), comparison not run yet.`
      );
    }

    if (productB.mode === 'obf' && productB.selectedObf) {
      draftNotes.push(
        `Product 2 (selected from Open Beauty Facts, not yet analyzed): "${productB.customName || productB.selectedObf.productName}" by ${productB.selectedObf.brands}. Raw ingredients: ${productB.selectedObf.ingredientsText.slice(0, 800)}`
      );
    } else if (productB.mode === 'image' && productB.imagePreviewUrl) {
      draftNotes.push(
        `Product 2: photo uploaded ("${productB.customName || productB.imageFileName || 'label image'}"), comparison not run yet.`
      );
    }

    if (targetIngredient.trim()) {
      draftNotes.push(`Selected target ingredient input: "${targetIngredient.trim()}".`);
    }

    if (draftNotes.length > 0) {
      sections.push(`DRAFT PRODUCT INPUT CONTEXT:\n${draftNotes.join('\n')}`);
    } else {
      sections.push(`CURRENT PRODUCT CONTEXT: No products have been scanned or compared yet.`);
    }
  }

  return sections.join('\n\n');
}

export async function sendSkincareChatMessage(
  history: ChatMessage[],
  userText: string,
  context: ChatContextData
): Promise<string> {
  const trimmed = userText.trim();
  if (!trimmed) {
    throw new Error('გთხოვთ შეიყვანოთ შეკითხვა.');
  }

  const systemInstruction = buildSkincareSystemInstruction(context);
  const recentHistory = history
    .filter((msg) => msg.text.trim().length > 0)
    .slice(-10);

  const contents = [
    ...recentHistory.map((msg) => ({
      role: msg.role === 'user' ? ('user' as const) : ('model' as const),
      parts: [{ text: msg.text }],
    })),
    {
      role: 'user' as const,
      parts: [{ text: trimmed }],
    },
  ];

  const apiKey = getClientGeminiApiKey();

  if (apiKey) {
    const ai = new GoogleGenAI({ apiKey });
    const maxRetries = 3;
    let lastErr: unknown;

    for (const model of CHAT_MODELS) {
      for (let attempt = 0; attempt <= maxRetries; attempt++) {
        try {
          const response = await ai.models.generateContent({
            model,
            contents,
            config: {
              systemInstruction,
              temperature: 0.4,
            },
          });

          const text = response.text?.trim();
          if (text) {
            return text;
          }
          throw new Error('AI ასისტენტმა ცარიელი პასუხი დააბრუნა.');
        } catch (err) {
          lastErr = err;
          if (isAuthError(err)) {
            throw new Error(
              'Gemini API გასაღები არასწორია ან წვდომა შეზღუდულია. გთხოვთ შეამოწმოთ VITE_GEMINI_API_KEY.'
            );
          }
          if (isModelNotFoundError(err)) {
            break;
          }
          if (isRetryableError(err)) {
            if (attempt < maxRetries) {
              await sleepWithBackoff(attempt);
              continue;
            }
            break;
          }
          throw err;
        }
      }
    }

    const detail = lastErr instanceof Error ? lastErr.message : String(lastErr);
    throw new Error(
      `AI კონსულტანტი დროებით გადატვირთულია. გთხოვთ სცადოთ რამდენიმე წამში. (${detail})`
    );
  }

  // Fallback for local Express dev server when VITE_GEMINI_API_KEY is not set in browser env
  try {
    const res = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction,
        contents,
      }),
    });

    const contentType = res.headers.get('content-type') || '';
    if (res.ok && contentType.includes('application/json')) {
      const data = (await res.json()) as { reply?: string; error?: string };
      if (data.reply?.trim()) {
        return data.reply.trim();
      }
      if (data.error) {
        throw new Error(data.error);
      }
    }

    if (res.status !== 404 && contentType.includes('application/json')) {
      const errData = (await res.json()) as { error?: string };
      if (errData.error) {
        throw new Error(errData.error);
      }
    }
  } catch (err) {
    if (err instanceof Error && /[\u10A0-\u10FF]/.test(err.message)) {
      throw err;
    }
  }

  throw new Error(
    'ჩატბოტის გამოსაყენებლად საჭიროა VITE_GEMINI_API_KEY კონფიგურაცია.'
  );
}
