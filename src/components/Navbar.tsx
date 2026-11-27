import React from 'react';

export const Navbar: React.FC = () => {
  return (
    <header className="sticky top-0 z-30 border-b border-[#E5E0D5]/90 bg-[#F7F5F0]/90 backdrop-blur-md">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Brand Title + Botanical Emblem */}
        <a
          href="#"
          className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 text-[#18241E]"
        >
          <span
            aria-hidden="true"
            className="w-9 h-9 rounded-xl bg-[#1F3A2E] text-white flex items-center justify-center shrink-0"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              className="w-5 h-5"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z" />
              <path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12" />
            </svg>
          </span>
          <span className="font-serif text-lg font-semibold tracking-tight">
            SkinMatch AI
          </span>
        </a>

        {/* Zone 2: Single-line Anchor Navigation */}
        <nav
          aria-label="მთავარი ნავიგაცია"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-[#526058]"
        >
          <a
            href="#how-it-works"
            className="hover:text-[#1F3A2E] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 py-1"
          >
            როგორ მუშაობს
          </a>
          <a
            href="#compare-tool"
            className="hover:text-[#1F3A2E] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 py-1"
          >
            AI შედარება
          </a>
          <a
            href="#sources"
            className="hover:text-[#1F3A2E] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 py-1"
          >
            წყაროები
          </a>
        </nav>

        {/* Zone 3: Primary CTA */}
        <div className="flex items-center shrink-0">
          <a
            href="#compare-tool"
            className="inline-flex items-center justify-center px-4 py-2.5 rounded-xl bg-[#1F3A2E] text-white text-xs sm:text-sm font-medium hover:bg-[#162B22] transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
          >
            დაიწყე შედარება
          </a>
        </div>
      </div>
    </header>
  );
};
