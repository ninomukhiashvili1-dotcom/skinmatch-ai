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
      failedStep: null,
    });

    let step3Timer: number | null = null;
    let activeStep: 1 | 2 | 3 = 1;

    try {
      const step1StartedAt = Date.now();

      // Step 1: Vision OCR for uploaded photos only; Open Beauty Facts text is parsed directly without Gemini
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

      const step1Data = (await step1Response.json()) as {
        productA?: Step1ProductResult;
        productB?: Step1ProductResult;
        error?: string;
      };

      if (!step1Response.ok || !step1Data.productA || !step1Data.productB) {
        setAgentState({
          status: 'error',
          currentStep: 1,
          failedStep: 1,
          errorMessage:
            step1Data.error ||
            'ეტიკეტებიდან ინგრედიენტების ამოკითხვა ვერ მოხერხდა. გთხოვთ ატვირთოთ უფრო მკაფიო ფოტო.',
        });
        return;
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
          productA: step1Data.productA,
          productB: step1Data.productB,
          targetIngredient: targetIngredient.trim(),
        }),
      });

      if (step3Timer !== null) {
        window.clearTimeout(step3Timer);
        step3Timer = null;
      }

      const combinedData = (await combinedResponse.json()) as AnalysisResult & {
        error?: string;
      };

      if (!combinedResponse.ok || !combinedData.productA || !combinedData.productB) {
        setAgentState({
          status: 'error',
          currentStep: activeStep,
          failedStep: activeStep,
          errorMessage:
            combinedData.error ||
            'პროდუქტების სტანდარტიზაცია და შედარება ვერ დასრულდა.',
        });
        return;
      }

      // Briefly display Step 3 active if the combined API call finished under 1.5s
      if (activeStep === 2) {
        setAgentState({
          status: 'running',
          currentStep: 3,
          errorMessage: null,
          failedStep: null,
        });
        await new Promise((resolve) => setTimeout(resolve, 320));
      }

      setAgentState({
        status: 'completed',
        currentStep: 3,
        errorMessage: null,
        failedStep: null,
      });
      setAnalysisResult(combinedData);

      setTimeout(() => {
        resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 120);
    } catch {
      if (step3Timer !== null) {
        window.clearTimeout(step3Timer);
      }
      setAgentState({
        status: 'error',
        currentStep: activeStep,
        failedStep: activeStep,
        errorMessage:
          'ქსელის შეფერხება სერვერთან დაკავშირებისას. გთხოვთ შეამოწმოთ კავშირი და სცადოთ თავიდან.',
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
