import React from 'react';

const STEPS = [
  {
    number: '01',
    title: 'ატვირთე ეტიკეტი ან მოძებნე ბაზაში',
    description:
      'გადაიღე ინგრედიენტების სიის ფოტო ან მოძებნე სასურველი პროდუქტი Open Beauty Facts ბაზაში.',
    icon: (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        className="w-5 h-5"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <rect x="3" y="5" width="18" height="14" rx="3" />
        <circle cx="12" cy="12" r="3" />
        <path d="M8 5l1.5-2h5L16 5" />
      </svg>
    ),
  },
  {
    number: '02',
    title: 'AI კითხულობს და ამოწმებს INCI სიას',
    description:
      'Vision OCR კითხულობს შემადგენლობას, ასწორებს სახელებს და ამოწმებს Open Beauty Facts სტანდარტით.',
    icon: (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        className="w-5 h-5"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M9 3h6" />
        <path d="M10 3v5l-4.5 7.6A2 2 0 0 0 7.2 19h9.6a2 2 0 0 0 1.7-3.4L14 8V3" />
        <path d="M8.5 14h7" />
      </svg>
    ),
  },
  {
    number: '03',
    title: 'მიიღე ზუსტი შედარება წამებში',
    description:
      'ნახე საერთო და უნიკალური კომპონენტები, სამიზნე ინგრედიენტის პოზიცია და უსაფრთხოების პროფილი.',
    icon: (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        className="w-5 h-5"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M12 3v18" />
        <path d="M5 7h14" />
        <path d="M3 14l2-7 2 7a2 2 0 0 1-4 0Z" />
        <path d="M17 14l2-7 2 7a2 2 0 0 1-4 0Z" />
      </svg>
    ),
  },
];

export const HowItWorksStrip: React.FC = () => {
  return (
    <section
      id="how-it-works"
      aria-label="როგორ მუშაობს"
      className="py-10 sm:py-12"
    >
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-6">
          <div>
            <p className="text-xs font-medium text-[#6B8E78]">პროცესი</p>
            <h2 className="font-serif text-xl sm:text-2xl font-semibold text-[#18241E] mt-0.5">
              როგორ მუშაობს SkinMatch AI
            </h2>
          </div>
          <p className="text-xs sm:text-sm text-[#526058]">
            სამი მარტივი ნაბიჯი ეტიკეტის ანალიზისთვის
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {STEPS.map((item) => (
            <article
              key={item.number}
              className="bg-white border border-[#E5E0D5] rounded-2xl p-6 flex flex-col gap-4 transition-colors hover:border-[#6B8E78]/60"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#F7F5F0] border border-[#E5E0D5] text-[#1F3A2E] flex items-center justify-center shrink-0">
                  {item.icon}
                </div>
                <span className="font-mono text-xs font-medium text-[#6B8E78] tabular-nums">
                  {item.number}
                </span>
              </div>
              <div>
                <h3 className="text-base font-semibold text-[#18241E] leading-snug">
                  {item.title}
                </h3>
                <p className="text-xs sm:text-sm text-[#526058] leading-relaxed mt-1.5">
                  {item.description}
                </p>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
};
