import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Loader2,
  MessageCircle,
  RotateCcw,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import type { AnalysisResult, ProductInputState } from '../types/skincare';
import {
  sendSkincareChatMessage,
  type ChatMessage,
} from '../utils/clientChatbot';

interface SkincareChatbotProps {
  analysisResult: AnalysisResult | null;
  productA: ProductInputState;
  productB: ProductInputState;
  targetIngredient: string;
}

const WELCOME_MESSAGE: ChatMessage = {
  id: 'welcome',
  role: 'assistant',
  text: 'გამარჯობა! მკითხე ნებისმიერი ინგრედიენტის, კანის ტიპის ან შედარებული პროდუქტების შესახებ.',
};

const QUICK_PROMPTS = [
  'რომელი ინგრედიენტები არ შეიძლება ერთად?',
  'რა არის Niacinamide?',
  'როგორ შევარჩიო დამატენიანებელი?',
];

export const SkincareChatbot: React.FC<SkincareChatbotProps> = ({
  analysisResult,
  productA,
  productB,
  targetIngredient,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([WELCOME_MESSAGE]);
  const [inputValue, setInputValue] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isSending, isOpen]);

  useEffect(() => {
    if (isOpen) {
      const timer = window.setTimeout(() => {
        inputRef.current?.focus();
      }, 80);
      return () => window.clearTimeout(timer);
    }
  }, [isOpen]);

  const hasAnalyzedContext = Boolean(analysisResult);
  const hasDraftObfContext =
    !hasAnalyzedContext &&
    (Boolean(productA.selectedObf) || Boolean(productB.selectedObf));

  const handleSend = async (rawText?: string) => {
    const text = (rawText ?? inputValue).trim();
    if (!text || isSending) return;

    const userMessage: ChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      text,
    };

    const historySnapshot = messages.filter((m) => m.id !== 'welcome');
    setMessages((prev) => [...prev, userMessage]);
    if (!rawText) {
      setInputValue('');
    }
    setErrorMsg(null);
    setIsSending(true);

    try {
      const reply = await sendSkincareChatMessage(historySnapshot, text, {
        analysisResult,
        productA,
        productB,
        targetIngredient,
      });

      setMessages((prev) => [
        ...prev,
        {
          id: `assistant-${Date.now()}`,
          role: 'assistant',
          text: reply,
        },
      ]);
    } catch (err) {
      const errText =
        err instanceof Error
          ? err.message
          : 'პასუხის მიღება ვერ მოხერხდა. გთხოვთ სცადოთ თავიდან.';
      setErrorMsg(errText);
    } finally {
      setIsSending(false);
    }
  };

  const handleReset = () => {
    if (isSending) return;
    setMessages([WELCOME_MESSAGE]);
    setErrorMsg(null);
    setInputValue('');
  };

  const showQuickPrompts = messages.length <= 1 && !isSending;

  return (
    <div className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-40 flex flex-col items-end gap-3">
      {isOpen && (
        <section
          role="dialog"
          aria-label="AI კონსულტანტი ჩატი"
          className="w-[calc(100vw-2rem)] sm:w-[390px] max-h-[min(560px,calc(100vh-5.5rem))] bg-[#F8F7F4] border border-[#E5E0D5] rounded-3xl shadow-2xl shadow-[#1B3B2B]/15 flex flex-col overflow-hidden"
        >
          {/* Header */}
          <header className="bg-[#1B3B2B] text-white px-4 py-3.5 flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                aria-hidden="true"
                className="w-8 h-8 rounded-xl bg-white/12 flex items-center justify-center shrink-0"
              >
                <Sparkles className="w-4 h-4 text-[#DDE7E0]" />
              </span>
              <div className="min-w-0">
                <h2 className="font-serif text-sm sm:text-base font-semibold leading-tight truncate">
                  AI კონსულტანტი
                </h2>
                <p className="text-[11px] text-[#CBE0D3] truncate mt-0.5">
                  {hasAnalyzedContext
                    ? `კონტექსტი: ${analysisResult?.productA.productName} & ${analysisResult?.productB.productName}`
                    : hasDraftObfContext
                    ? 'კონტექსტი: არჩეული პროდუქტები'
                    : 'სქინქეარ და INCI ასისტენტი'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {messages.length > 1 && (
                <button
                  type="button"
                  onClick={handleReset}
                  disabled={isSending}
                  title="ახალი საუბარი"
                  aria-label="ახალი საუბარი"
                  className="p-2 rounded-xl text-white/80 hover:text-white hover:bg-white/10 transition-colors cursor-pointer disabled:opacity-40"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="ჩატის დახურვა"
                className="p-2 rounded-xl text-white/85 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </header>

          {/* Messages Area */}
          <div className="flex-1 overflow-y-auto px-4 py-4 flex flex-col gap-3 min-h-[260px]">
            {messages.map((msg) => {
              const isUser = msg.role === 'user';
              return (
                <div
                  key={msg.id}
                  className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[85%] px-3.5 py-2.5 text-xs sm:text-[13px] leading-relaxed whitespace-pre-wrap break-words ${
                      isUser
                        ? 'bg-[#1B3B2B] text-white rounded-2xl rounded-br-sm'
                        : 'bg-white text-[#18241E] border border-[#E5E0D5] rounded-2xl rounded-bl-sm'
                    }`}
                  >
                    {msg.text}
                  </div>
                </div>
              );
            })}

            {/* 3 Quick-Prompt Chips */}
            {showQuickPrompts && (
              <div className="flex flex-col gap-1.5 pt-1">
                <p className="text-[11px] font-medium text-[#526058] px-0.5">
                  სწრაფი კითხვები:
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => handleSend(prompt)}
                      className="text-left text-xs px-3 py-1.5 rounded-xl bg-white border border-[#E5E0D5] text-[#1B3B2B] hover:border-[#1B3B2B] hover:bg-[#EFF4F0] transition-colors cursor-pointer leading-snug"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {isSending && (
              <div className="flex justify-start">
                <div className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-2xl rounded-bl-sm bg-white border border-[#E5E0D5] text-xs text-[#526058]">
                  <Loader2
                    className="w-3.5 h-3.5 text-[#1B3B2B] animate-spin shrink-0"
                    aria-hidden="true"
                  />
                  <span>პასუხი მზადდება...</span>
                </div>
              </div>
            )}

            {errorMsg && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-2xl bg-[#FDF0EE] border border-[#F0C7C3] px-3 py-2.5 text-xs text-[#9E332B] leading-relaxed"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Input Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSend();
            }}
            className="bg-white border-t border-[#E5E0D5] p-3 flex items-center gap-2 shrink-0"
          >
            <input
              ref={inputRef}
              type="text"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              disabled={isSending}
              placeholder="დაწერეთ შეკითხვა ინგრედიენტზე..."
              aria-label="შეკითხვა AI კონსულტანტთან"
              className="flex-1 min-w-0 bg-[#F8F7F4] border border-[#E5E0D5] rounded-xl px-3 py-2.5 text-xs sm:text-sm text-[#18241E] placeholder:text-[#78857E] focus:border-[#1B3B2B] focus:outline-none disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={isSending || !inputValue.trim()}
              aria-label="გაგზავნა"
              className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-[#1B3B2B] text-white hover:bg-[#142D20] transition-colors disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer shrink-0"
            >
              <Send className="w-4 h-4" aria-hidden="true" />
            </button>
          </form>
        </section>
      )}

      {/* Floating Launcher Button */}
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        aria-label={isOpen ? 'AI კონსულტანტის დახურვა' : 'AI კონსულტანტის გახსნა'}
        className="inline-flex items-center gap-2.5 px-5 py-3.5 rounded-full bg-[#1B3B2B] text-white text-sm font-semibold shadow-lg shadow-[#1B3B2B]/25 hover:bg-[#142D20] transition-colors cursor-pointer min-h-[48px] border border-white/10"
      >
        {isOpen ? (
          <X className="w-4 h-4 shrink-0" aria-hidden="true" />
        ) : (
          <span className="inline-flex items-center gap-1 shrink-0" aria-hidden="true">
            <MessageCircle className="w-4 h-4" />
            <Sparkles className="w-3.5 h-3.5 text-[#CBE0D3]" />
          </span>
        )}
        <span className="whitespace-nowrap">AI კონსულტანტი</span>
      </button>
    </div>
  );
};
