import React, { useState } from 'react';
import { ArrowDownRight, Check, FlaskConical, ScanLine } from 'lucide-react';

const HERO_FLATLAY_IMG = '/src/assets/images/hero_skincare_flatlay_1795805270552.jpg';
const HERO_SERUM_IMG = '/src/assets/images/hero_serum_detail_1795805271587.jpg';

function CollageImage({
  src,
  alt,
  className,
  fallbackTitle,
}: {
  src: string;
  alt: string;
  className: string;
  fallbackTitle: string;
}) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`${className} bg-gradient-to-br from-[#EAE5DA] to-[#DDE5DF] border border-[#E5E0D5] flex flex-col items-center justify-center p-6 text-center`}
      >
        <FlaskConical className="w-8 h-8 text-[#1F3A2E] mb-2" aria-hidden="true" />
        <span className="text-xs font-medium text-[#526058]">{fallbackTitle}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

export const HeroSection: React.FC = () => {
  return (
    <section
      aria-label="SkinMatch AI შესავალი"
      className="pt-8 pb-10 sm:pt-12 sm:pb-14 border-b border-[#E5E0D5]"
    >
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
        {/* Left: Editorial Copy & Trust Metadata */}
        <div className="lg:col-span-6 flex flex-col gap-6">
          <p className="text-xs sm:text-sm font-medium text-[#6B8E78] tracking-wide">
            ბოტანიკური სქინქეარის ინტელექტუალური ანალიზი
          </p>

          <h1 className="font-serif text-[clamp(2rem,3.6vw,3.15rem)] font-semibold text-[#18241E] leading-[1.16] tracking-tight text-balance">
            აღარ დახარჯო ფული შემთხვევით შერჩეულ პროდუქტებზე
          </h1>

          <p className="text-[15px] sm:text-base text-[#526058] leading-relaxed max-w-xl">
            შეადარე ორი სქინქეარ პროდუქტის სრული INCI შემადგენლობა ეტიკეტის ფოტოებით ან Open Beauty Facts ბაზით. გაიგე აქტიური ინგრედიენტების ზუსტი რიგითობა, კონცენტრაცია და პოტენციური გამაღიზიანებლები წამებში.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <a
              href="#compare-tool"
              className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-2xl bg-[#1F3A2E] text-white text-sm sm:text-base font-semibold hover:bg-[#162B22] transition-colors whitespace-nowrap min-h-[48px]"
            >
              <span>დაიწყე შედარება</span>
              <ArrowDownRight className="w-4 h-4 shrink-0" aria-hidden="true" />
            </a>
            <a
              href="#how-it-works"
              className="inline-flex items-center justify-center px-5 py-3.5 rounded-2xl bg-white border border-[#E5E0D5] text-[#18241E] text-sm font-medium hover:border-[#6B8E78] transition-colors whitespace-nowrap min-h-[48px]"
            >
              როგორ მუშაობს
            </a>
          </div>

          {/* Unboxed clean trust metadata */}
          <div className="pt-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs sm:text-sm text-[#526058]">
            <span className="inline-flex items-center gap-1.5 font-medium text-[#18241E]">
              <ScanLine className="w-4 h-4 text-[#6B8E78]" aria-hidden="true" />
              <span>Vision OCR</span>
            </span>
            <span aria-hidden="true" className="text-[#C8C0B2]">·</span>
            <span className="inline-flex items-center gap-1.5 font-medium text-[#18241E]">
              <Check className="w-4 h-4 text-[#6B8E78]" aria-hidden="true" />
              <span>Open Beauty Facts API</span>
            </span>
            <span aria-hidden="true" className="text-[#C8C0B2]">·</span>
            <span className="inline-flex items-center gap-1.5 font-medium text-[#18241E]">
              <FlaskConical className="w-4 h-4 text-[#6B8E78]" aria-hidden="true" />
              <span>INCI ანალიზი</span>
            </span>
          </div>
        </div>

        {/* Right: Luxury Skincare Collage + Floating Glassmorphism UI Cards */}
        <div className="lg:col-span-6 relative">
          <div className="relative mx-auto max-w-lg lg:max-w-none">
            <div className="grid grid-cols-12 gap-4 items-end">
              <div className="col-span-8">
                <div className="rounded-3xl overflow-hidden border border-[#E5E0D5] bg-[#EAE5DA] aspect-[3/4]">
                  <CollageImage
                    src={HERO_FLATLAY_IMG}
                    alt="მინიმალისტური შრატის ბოთლი და დამატენიანებელი კრემი ტრავერტინის ქვაზე"
                    className="w-full h-full object-cover"
                    fallbackTitle="Skincare Flat-Lay"
                  />
                </div>
              </div>
              <div className="col-span-4 pb-6">
                <div className="rounded-2xl overflow-hidden border border-[#E5E0D5] bg-[#EAE5DA] aspect-square">
                  <CollageImage
                    src={HERO_SERUM_IMG}
                    alt="ბოტანიკური სახის ესენციის შუშის ფლაკონი სალბის ფოთოლთან ერთად"
                    className="w-full h-full object-cover"
                    fallbackTitle="Botanical Essence"
                  />
                </div>
              </div>
            </div>

            {/* Floating Glassmorphism Card 1: Match Score */}
            <div className="absolute top-5 right-2 sm:right-4 bg-white/85 backdrop-blur-md border border-white/90 shadow-sm rounded-2xl px-4 py-3 max-w-[200px]">
              <p className="text-[11px] font-medium text-[#526058]">
                ფორმულის პროფილი
              </p>
              <p className="text-base sm:text-lg font-semibold text-[#1F3A2E] tabular-nums mt-0.5">
                96% Match
              </p>
              <p className="text-[11px] text-[#6B8E78] font-medium mt-0.5">
                სურნელის გარეშე · ნაზი ბარიერი
              </p>
            </div>

            {/* Floating Glassmorphism Card 2: Target Ingredient INCI Rank */}
            <div className="absolute bottom-4 left-3 sm:left-5 bg-white/88 backdrop-blur-md border border-white/90 shadow-sm rounded-2xl px-4 py-3">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-[#1F3A2E] text-white font-mono text-xs font-semibold flex items-center justify-center tabular-nums shrink-0">
                  #3
                </div>
                <div>
                  <p className="text-xs sm:text-sm font-semibold text-[#18241E]">
                    Niacinamide #3
                  </p>
                  <p className="text-[11px] text-[#526058]">
                    მაღალი კონცენტრაცია INCI სიაში
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
