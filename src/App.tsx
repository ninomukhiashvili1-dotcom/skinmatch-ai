import { useRef, useState } from 'react';
import { ArrowRight, Info } from 'lucide-react';
import {
  AgentProgressStepper,
  type AgentProgressState,
} from './components/AgentProgressStepper';
import { HeroSection } from './components/HeroSection';
import { HowItWorksStrip } from './components/HowItWorksStrip';
import { Navbar } from './components/Navbar';
import { ProductInputCard } from './components/ProductInputCard';
import { ResultsDashboard } from './components/ResultsDashboard';
import { TargetIngredientSection } from './components/TargetIngredientSection';
import type {
  AnalysisResult,
  ProductInputState,
  Step1ProductResult,
} from './types/skincare';
import {
  extractIngredientsClientSide,
  getClientGeminiApiKey,
} from './utils/clientVisionOcr';

const INITIAL_PRODUCT_STATE: ProductInputState = {
  mode: 'image',
  customName: '',
  imageBase64: null,
  imageMimeType: null,
  imagePreviewUrl: null,
  imageFileName: null,
  selectedObf: null,
};

function isProductReady(product: ProductInputState): boolean {
  if (product.mode === 'image') {
    return Boolean(product.imageBase64 && product.imageMimeType);
  }
  return Boolean(product.selectedObf && product.selectedObf.hasIngredients);
}

async function readJsonSafe<T>(
  response: Response
): Promise<{ data: (T & { error?: string; code?: string; details?: string }) | null; rawText: string }> {
  const rawText = await response.text();
  if (!rawText) {
    return { data: null, rawText: '' };
  }
  try {
    return {
      data: JSON.parse(rawText) as T & { error?: string; code?: string; details?: string },
      rawText,
    };
  } catch {
    return { data: null, rawText };
  }
}

function splitObfInciClient(raw: string): string[] {
  const cleaned = raw
    .replace(/^(ingredients|ინგრედიენტები|შემადგენლობა)\s*[:：-]?\s*/i, '')
    .replace(/\r?\n/g, ' ')
    .trim();
  if (!cleaned) return [];
  const tokens: string[] = [];
  let current = '';
  let depth = 0;
  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (ch === '(' || ch === '[') {
      depth += 1;
      current += ch;
    } else if (ch === ')' || ch === ']') {
      depth = Math.max(0, depth - 1);
      current += ch;
    } else if ((ch === ',' || ch === ';') && depth === 0) {
      const trimmed = current.trim().replace(/\.$/, '');
      if (trimmed) tokens.push(trimmed);
      current = '';
    } else {
      current += ch;
    }
  }
  const tail = current.trim().replace(/\.$/, '');
  if (tail) tokens.push(tail);
  return tokens.filter(Boolean);
}

function buildErrorDetails(
  response: Response,
  data: { code?: string; details?: string } | null,
  rawText: string
): string {
  const parts: string[] = [`HTTP ${response.status}${response.statusText ? ` ${response.statusText}` : ''}`];
  if (data?.code) {
    parts.push(data.code);
  }
  if (data?.details) {
    parts.push(data.details);
  } else if (!data && rawText) {
    parts.push(rawText.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 180));
  }
  return parts.join(' — ');
}

export default function App() {
  const [productA, setProductA] = useState<ProductInputState>({
    ...INITIAL_PRODUCT_STATE,
  });
  const [productB, setProductB] = useState<ProductInputState>({
    ...INITIAL_PRODUCT_STATE,
  });
  const [targetIngredient, setTargetIngredient] = useState('');

  const [agentState, setAgentState] = useState<AgentProgressState>({
    status: 'idle',
    currentStep: 1,
    errorMessage: null,
    errorDetails: null,
    failedStep: null,
  });
  const [analysisResult, setAnalysisResult] = useState<AnalysisResult | null>(null);

  const resultsRef = useRef<HTMLDivElement>(null);

  const isRunning = agentState.status === 'running';
  const canAnalyze =
    !isRunning && isProductReady(productA) && isProductReady(productB);

  const handleAnalyze = async () => {
    if (!canAnalyze) return;

    setAnalysisResult(null);
    setAgentState({
      status: 'running',
      currentStep: 1,
      errorMessage: null,
      errorDetails: null,
      failedStep: null,
    });

    let step3Timer: number | null = null;
    let activeStep: 1 | 2 | 3 = 1;

    try {
      const step1StartedAt = Date.now();
      let step1A: Step1ProductResult;
      let step1B: Step1ProductResult;

      const clientApiKey = getClientGeminiApiKey();

      if (clientApiKey) {
        // Call Gemini Vision OCR directly from client using VITE_GEMINI_API_KEY
        // (avoids serverless payload/timeout limits); parse OBF text directly without API call.
        const resolveClientStep1 = async (
          slot: 'A' | 'B',
          input: ProductInputState
        ): Promise<Step1ProductResult> => {
          const slotLabelKa = slot === 'A' ? 'პროდუქტი 1' : 'პროდუქტი 2';
          if (input.mode === 'image') {
            if (!input.imageBase64 || !input.imageMimeType) {
              throw new Error(`${slotLabelKa}: სურათი არ არის ატვირთული.`);
            }
            return extractIngredientsClientSide(
              slot,
              input.imageBase64,
              input.imageMimeType,
              input.customName
            );
          }
          const rawText = (input.selectedObf?.ingredientsText ?? '').trim();
          const extractedList = splitObfInciClient(rawText);
          const productName =
            input.customName.trim() ||
            input.selectedObf?.productName ||
            slotLabelKa;
          if (extractedList.length === 0) {
            return {
              productSlot: slot,
              sourceType: 'obf',
              productName,
              rawText,
              extractedList: [],
              isReadable: false,
              unreadableReasonKa: `${slotLabelKa}: Open Beauty Facts პროდუქტს არ აქვს ინგრედიენტების სია.`,
            };
          }
          return {
            productSlot: slot,
            sourceType: 'obf',
            productName,
            rawText,
            extractedList,
            isReadable: true,
          };
        };

        step1A = await resolveClientStep1('A', productA);
        step1B = await resolveClientStep1('B', productB);

        if (!step1A.isReadable || !step1B.isReadable) {
          const errors = [step1A, step1B]
            .filter((r) => !r.isReadable)
            .map((r) => r.unreadableReasonKa)
            .filter(Boolean);
          setAgentState({
            status: 'error',
            currentStep: 1,
            failedStep: 1,
            errorMessage:
              errors.join(' ') ||
              'ეტიკეტებიდან ინგრედიენტების ამოკითხვა ვერ მოხერხდა.',
            errorDetails: null,
          });
          return;
        }
      } else {
        // Fallback to server-side Step 1 when VITE_GEMINI_API_KEY is not set in browser env
        const step1Response = await fetch('/api/analyze/step1-extract', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            productA: {
              mode: productA.mode,
              customName: productA.customName,
              imageBase64: productA.imageBase64,
              imageMimeType: productA.imageMimeType,
              obfProductName: productA.selectedObf?.productName ?? null,
              obfIngredientsText: productA.selectedObf?.ingredientsText ?? null,
            },
            productB: {
              mode: productB.mode,
              customName: productB.customName,
              imageBase64: productB.imageBase64,
              imageMimeType: productB.imageMimeType,
              obfProductName: productB.selectedObf?.productName ?? null,
              obfIngredientsText: productB.selectedObf?.ingredientsText ?? null,
            },
          }),
        });

        const { data: step1Data, rawText: step1Raw } = await readJsonSafe<{
          productA?: Step1ProductResult;
          productB?: Step1ProductResult;
        }>(step1Response);

        if (!step1Response.ok || !step1Data?.productA || !step1Data?.productB) {
          const detailText = buildErrorDetails(step1Response, step1Data, step1Raw);
          setAgentState({
            status: 'error',
            currentStep: 1,
            failedStep: 1,
            errorMessage: step1Data?.error || detailText,
            errorDetails: detailText,
          });
          return;
        }

        step1A = step1Data.productA;
        step1B = step1Data.productB;
      }

      // Ensure Step 1 is briefly legible when both products came from Open Beauty Facts
      const step1Elapsed = Date.now() - step1StartedAt;
      if (step1Elapsed < 380) {
        await new Promise((resolve) => setTimeout(resolve, 380 - step1Elapsed));
      }

      // Step 2 -> Step 3: Single combined Gemini call for standardization + comparison
      activeStep = 2;
      setAgentState({
        status: 'running',
        currentStep: 2,
        errorMessage: null,
        errorDetails: null,
        failedStep: null,
      });

      step3Timer = window.setTimeout(() => {
        activeStep = 3;
        setAgentState((prev) =>
          prev.status === 'running' ? { ...prev, currentStep: 3 } : prev
        );
      }, 1500);

      const combinedResponse = await fetch('/api/analyze/step2-3-analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productA: step1A,
          productB: step1B,
          targetIngredient: targetIngredient.trim(),
        }),
      });

      if (step3Timer !== null) {
        window.clearTimeout(step3Timer);
        step3Timer = null;
      }

      const { data: combinedData, rawText: combinedRaw } =
        await readJsonSafe<AnalysisResult>(combinedResponse);

      if (!combinedResponse.ok || !combinedData?.productA || !combinedData?.productB) {
        const detailText = buildErrorDetails(combinedResponse, combinedData, combinedRaw);
        setAgentState({
          status: 'error',
          currentStep: activeStep,
          failedStep: activeStep,
          errorMessage: combinedData?.error || detailText,
          errorDetails: detailText,
        });
        return;
      }

      // Briefly display Step 3 active if the combined API call finished under 1.5s
      if (activeStep === 2) {
        setAgentState({
          status: 'running',
          currentStep: 3,
          errorMessage: null,
          errorDetails: null,
          failedStep: null,
        });
        await new Promise((resolve) => setTimeout(resolve, 320));
      }

      setAgentState({
        status: 'completed',
        currentStep: 3,
        errorMessage: null,
        errorDetails: null,
        failedStep: null,
      });
      setAnalysisResult(combinedData);

      setTimeout(() => {
        resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 120);
    } catch (err) {
      if (step3Timer !== null) {
        window.clearTimeout(step3Timer);
      }
      const errMsg = err instanceof Error ? err.message : String(err);
      setAgentState({
        status: 'error',
        currentStep: activeStep,
        failedStep: activeStep,
        errorMessage: errMsg || 'Unknown API error',
        errorDetails: errMsg || null,
      });
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F5F0] text-[#18241E] flex flex-col">
      <Navbar />

      <main className="flex-1">
        <HeroSection />
        <HowItWorksStrip />

        {/* Main AI Comparison Workspace */}
        <section
          id="compare-tool"
          aria-label="პროდუქტების AI შედარება"
          className="pb-14 sm:pb-16"
        >
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 flex flex-col gap-6">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 pt-2 border-t border-[#E5E0D5]">
              <div className="pt-6">
                <p className="text-xs font-medium text-[#6B8E78]">
                  ინგრედიენტების ანალიზატორი
                </p>
                <h2 className="font-serif text-xl sm:text-2xl font-semibold text-[#18241E] mt-0.5">
                  ორი სქინქეარ პროდუქტის AI შედარება
                </h2>
              </div>
              <p className="text-xs text-[#526058]">
                წყარო: ეტიკეტის ფოტოები · Open Beauty Facts API
              </p>
            </div>

            {/* Two Side-by-Side Product Cards */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
              <ProductInputCard
                title="პროდუქტი 1"
                slotLabel="1"
                value={productA}
                onChange={setProductA}
                disabled={isRunning}
              />
              <ProductInputCard
                title="პროდუქტი 2"
                slotLabel="2"
                value={productB}
                onChange={setProductB}
                disabled={isRunning}
              />
            </div>

            {/* Target Ingredient Input */}
            <TargetIngredientSection
              value={targetIngredient}
              onChange={setTargetIngredient}
              disabled={isRunning}
            />

            {/* Primary Action Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-1">
              <p className="text-xs sm:text-sm text-[#526058]">
                {!isProductReady(productA) || !isProductReady(productB)
                  ? 'შედარების დასაწყებად შეავსეთ ორივე პროდუქტის მონაცემები (ფოტო ან Open Beauty Facts).'
                  : 'ორივე პროდუქტი მზადაა AI ინგრედიენტების ანალიზისთვის.'}
              </p>

              <button
                type="button"
                disabled={!canAnalyze}
                onClick={handleAnalyze}
                className="inline-flex items-center justify-center gap-2.5 px-7 py-3.5 rounded-2xl bg-[#1F3A2E] text-white text-sm sm:text-base font-semibold hover:bg-[#162B22] transition-colors disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap shrink-0 min-h-[50px]"
              >
                <span>
                  {isRunning
                    ? 'მიმდინარეობს ანალიზი...'
                    : 'ინგრედიენტების შედარება (AI ანალიზი)'}
                </span>
                <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
              </button>
            </div>

            {/* Multi-Step AI Agent Workflow Progress */}
            <AgentProgressStepper state={agentState} />

            {/* Results Dashboard */}
            {analysisResult && (
              <div ref={resultsRef}>
                <ResultsDashboard result={analysisResult} />
              </div>
            )}
          </div>
        </section>
      </main>

      {/* Sources & Dermatological Disclaimer Footer */}
      <footer
        id="sources"
        aria-label="წყაროები და გაფრთხილება"
        className="border-t border-[#E5E0D5] bg-white/60 py-8"
      >
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 flex flex-col gap-3 text-xs text-[#526058]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="font-serif text-sm font-semibold text-[#18241E]">
              SkinMatch AI
            </span>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span>მონაცემთა წყაროები: ეტიკეტის ფოტოები (Gemini Vision OCR)</span>
              <span aria-hidden="true">·</span>
              <span>Open Beauty Facts API</span>
              <span aria-hidden="true">·</span>
              <span>სტანდარტიზებული INCI ნომენკლატურა</span>
            </div>
          </div>

          <p className="flex items-start gap-2 leading-relaxed pt-2 border-t border-[#E5E0D5]/70">
            <Info className="w-4 h-4 shrink-0 mt-0.5 text-[#6B8E78]" aria-hidden="true" />
            <span>
              პასუხისმგებლობის შეზღუდვა: SkinMatch AI-ის ანალიზი ატარებს მხოლოდ საინფორმაციო ხასიათს და არ ცვლის დერმატოლოგის პროფესიულ კონსულტაციას. კანის ალერგიული ან სპეციფიკური რეაქციების შემთხვევაში მიმართეთ ექიმ-დერმატოლოგს.
            </span>
          </p>
        </div>
      </footer>
    </div>
  );
}
