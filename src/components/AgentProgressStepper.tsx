import React from 'react';
import { AlertCircle, Check, Circle, Loader2 } from 'lucide-react';

export type AgentStepNumber = 1 | 2 | 3;

export interface AgentProgressState {
  status: 'idle' | 'running' | 'completed' | 'error';
  currentStep: AgentStepNumber;
  errorMessage?: string | null;
  errorDetails?: string | null;
  failedStep?: AgentStepNumber | null;
}

const AGENT_STEPS: Array<{ step: AgentStepNumber; label: string }> = [
  {
    step: 1,
    label: 'ნაბიჯი 1/3: ეტიკეტებიდან ინგრედიენტების ამოკითხვა (Vision OCR)...',
  },
  {
    step: 2,
    label: 'ნაბიჯი 2/3: მონაცემების გადამოწმება Open Beauty Facts სტანდარტით...',
  },
  {
    step: 3,
    label: 'ნაბიჯი 3/3: პროდუქტების შედარება და სამიზნე ინგრედიენტის ანალიზი...',
  },
];

export const AgentProgressStepper: React.FC<{ state: AgentProgressState }> = ({
  state,
}) => {
  if (state.status === 'idle') return null;

  return (
    <section
      aria-live="polite"
      aria-label="AI აგენტის პროგრესი"
      className="bg-white border border-[#E5E0D5] rounded-3xl p-5 sm:p-6"
    >
      <div className="flex items-center justify-between gap-4 mb-4">
        <h2 className="font-serif text-base font-semibold text-[#18241E]">
          {state.status === 'running'
            ? 'AI აგენტი მუშაობს...'
            : state.status === 'completed'
            ? 'ანალიზი წარმატებით დასრულდა'
            : 'ანალიზი შეჩერდა'}
        </h2>
        <span className="text-xs font-mono tabular-nums text-[#526058]">
          {state.status === 'completed'
            ? '3 / 3'
            : `${state.currentStep} / 3`}
        </span>
      </div>

      <ol className="flex flex-col gap-3">
        {AGENT_STEPS.map(({ step, label }) => {
          const isCompleted =
            state.status === 'completed' ||
            (state.status === 'running' && step < state.currentStep) ||
            (state.status === 'error' &&
              state.failedStep !== null &&
              state.failedStep !== undefined &&
              step < state.failedStep);

          const isActive = state.status === 'running' && step === state.currentStep;
          const isFailed = state.status === 'error' && step === state.failedStep;

          return (
            <li
              key={step}
              className={`flex items-center gap-3 rounded-2xl px-4 py-3.5 border transition-colors ${
                isActive
                  ? 'bg-gradient-to-r from-[#EBF2ED] to-[#F7F5F0] border-[#6B8E78]/50 text-[#18241E]'
                  : isCompleted
                  ? 'bg-[#F7F5F0] border-[#E5E0D5] text-[#18241E]'
                  : isFailed
                  ? 'bg-[#FDF0EE] border-[#F0C7C3] text-[#9E332B]'
                  : 'bg-white border-[#E5E0D5]/70 text-[#78857E]'
              }`}
            >
              <div className="shrink-0">
                {isActive && (
                  <Loader2
                    className="w-4 h-4 text-[#1F3A2E] animate-spin"
                    aria-hidden="true"
                  />
                )}
                {isCompleted && (
                  <Check className="w-4 h-4 text-[#1F3A2E]" aria-hidden="true" />
                )}
                {isFailed && (
                  <AlertCircle className="w-4 h-4 text-[#9E332B]" aria-hidden="true" />
                )}
                {!isActive && !isCompleted && !isFailed && (
                  <Circle className="w-4 h-4 text-[#CFC8BA]" aria-hidden="true" />
                )}
              </div>
              <span className="text-xs sm:text-sm font-medium leading-snug">
                {label}
              </span>
            </li>
          );
        })}
      </ol>

      {state.status === 'error' && state.errorMessage && (
        <div
          role="alert"
          className="mt-4 rounded-2xl bg-[#FDF0EE] border border-[#F0C7C3] p-4 text-sm text-[#9E332B] leading-relaxed flex flex-col gap-2"
        >
          <p className="font-medium">{state.errorMessage}</p>
          {state.errorDetails && (
            <p className="text-xs font-mono text-[#7D2620] bg-white/70 border border-[#F0C7C3] rounded-xl px-3 py-2 break-words">
              დეტალები: {state.errorDetails}
            </p>
          )}
        </div>
      )}
    </section>
  );
};
