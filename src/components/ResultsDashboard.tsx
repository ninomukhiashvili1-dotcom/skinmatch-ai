import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Info,
  Search,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import type {
  AnalysisResult,
  ComparisonIngredientItem,
  SafetyLevel,
  StandardizedIngredient,
  TargetIngredientProductMatch,
} from '../types/skincare';

interface ResultsDashboardProps {
  result: AnalysisResult;
}

function SafetyLabel({ level }: { level: SafetyLevel }) {
  if (level === 'irritant') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#9E332B] whitespace-nowrap">
        <ShieldAlert className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>პოტენციური გამაღიზიანებელი</span>
      </span>
    );
  }
  if (level === 'caution') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#8A5A19] whitespace-nowrap">
        <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>საყურადღებო</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1F3A2E] whitespace-nowrap">
      <ShieldCheck className="w-3.5 h-3.5 text-[#6B8E78] shrink-0" aria-hidden="true" />
      <span>უსაფრთხო</span>
    </span>
  );
}

function getRankBadgeStyle(position: number | null, total: number): {
  bgClass: string;
  barClass: string;
  label: string;
} {
  if (!position || total <= 0) {
    return {
      bgClass: 'bg-[#F1EFEA] text-[#526058] border-[#E5E0D5]',
      barClass: 'bg-[#CFC8BA]',
      label: 'არ ფიქსირდება',
    };
  }
  const ratio = position / total;
  if (position <= 5 || ratio <= 0.3) {
    return {
      bgClass: 'bg-[#1F3A2E] text-white border-[#1F3A2E]',
      barClass: 'bg-[#1F3A2E]',
      label: 'მაღალი რანგი',
    };
  }
  if (ratio <= 0.65) {
    return {
      bgClass: 'bg-[#E9F0EC] text-[#1F3A2E] border-[#6B8E78]/40',
      barClass: 'bg-[#6B8E78]',
      label: 'საშუალო რანგი',
    };
  }
  return {
    bgClass: 'bg-[#FDF6EA] text-[#8A5A19] border-[#EEDBB8]',
    barClass: 'bg-[#B58942]',
    label: 'დაბალი რანგი',
  };
}

function TargetProductBox({
  label,
  productName,
  match,
}: {
  label: string;
  productName: string;
  match: TargetIngredientProductMatch;
}) {
  const concentrationPercent =
    match.found && match.position && match.totalIngredients > 0
      ? Math.max(
          12,
          Math.round(
            ((match.totalIngredients - match.position + 1) /
              match.totalIngredients) *
              100
          )
        )
      : 0;

  const rankStyle = getRankBadgeStyle(match.position, match.totalIngredients);

  return (
    <div className="rounded-2xl bg-gradient-to-br from-[#FBF9F5] to-[#F2F5F2] border border-[#E5E0D5] p-5 flex flex-col gap-3.5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-[#526058]">{label}</p>
          <p className="text-sm sm:text-base font-semibold text-[#18241E] truncate mt-0.5">
            {productName}
          </p>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap shrink-0 px-3 py-1 rounded-full border ${
            match.found
              ? 'bg-[#E9F0EC] text-[#1F3A2E] border-[#6B8E78]/40'
              : 'bg-white text-[#526058] border-[#E5E0D5]'
          }`}
        >
          {match.found ? (
            <>
              <CheckCircle2 className="w-3.5 h-3.5 text-[#1F3A2E]" aria-hidden="true" />
              <span>ნაპოვნია</span>
            </>
          ) : (
            <>
              <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
              <span>არ ფიქსირდება</span>
            </>
          )}
        </span>
      </div>

      {match.found && match.position !== null && (
        <div className="flex flex-col gap-2 bg-white/80 rounded-xl p-3.5 border border-[#E5E0D5]">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="text-[#526058] font-medium">INCI კონცენტრაციის რანგი</span>
            <div className="flex items-center gap-2">
              <span
                className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${rankStyle.bgClass}`}
              >
                {rankStyle.label}
              </span>
              <span className="font-mono tabular-nums font-semibold text-[#18241E]">
                #{match.position} / {match.totalIngredients}
              </span>
            </div>
          </div>
          <div className="h-2 w-full rounded-full bg-[#E5E0D5] overflow-hidden">
            <div
              className={`h-full rounded-full transition-all ${rankStyle.barClass}`}
              style={{ width: `${concentrationPercent}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-[11px] text-[#526058]">
            <span>{match.concentrationTierKa}</span>
            {match.matchedInciName && (
              <span className="font-mono text-[#18241E] truncate max-w-[190px]">
                {match.matchedInciName}
              </span>
            )}
          </div>
        </div>
      )}

      <p className="text-xs sm:text-sm text-[#18241E] leading-relaxed">
        {match.explanationKa}
      </p>
    </div>
  );
}

function ComparisonListColumn({
  title,
  accentClass,
  items,
  emptyText,
  mode,
}: {
  title: string;
  accentClass: string;
  items: ComparisonIngredientItem[];
  emptyText: string;
  mode: 'shared' | 'A' | 'B';
}) {
  return (
    <div className="bg-white border border-[#E5E0D5] rounded-3xl overflow-hidden flex flex-col">
      <div className={`px-5 py-4 border-b border-[#E5E0D5] flex items-baseline justify-between gap-2 ${accentClass}`}>
        <h3 className="text-sm font-semibold text-[#18241E]">{title}</h3>
        <span className="text-xs font-mono tabular-nums font-semibold text-[#1F3A2E]">
          {items.length}
        </span>
      </div>

      <div className="p-5 flex-1">
        {items.length === 0 ? (
          <p className="text-xs text-[#78857E] py-4">{emptyText}</p>
        ) : (
          <ul className="flex flex-col divide-y divide-[#F1EFEA] max-h-80 overflow-y-auto pr-1">
            {items.map((item, idx) => (
              <li
                key={`${item.inciName}-${idx}`}
                className="py-2.5 first:pt-0 last:pb-0 flex items-start justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="text-xs sm:text-sm font-medium text-[#18241E] leading-snug">
                    {item.inciName}
                  </p>
                  <p className="text-xs text-[#526058] mt-0.5">{item.roleKa}</p>
                </div>
                <span className="text-[11px] font-mono tabular-nums text-[#526058] shrink-0 pt-0.5">
                  {mode === 'shared'
                    ? `#${item.positionA ?? '-'} / #${item.positionB ?? '-'}`
                    : mode === 'A'
                    ? `#${item.positionA ?? '-'}`
                    : `#${item.positionB ?? '-'}`}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

export const ResultsDashboard: React.FC<ResultsDashboardProps> = ({ result }) => {
  const [tableFilterProduct, setTableFilterProduct] = useState<'all' | 'A' | 'B'>('all');
  const [tableSearch, setTableSearch] = useState('');
  const [showRawText, setShowRawText] = useState(false);

  const combinedRows = useMemo(() => {
    const rowsA = result.productA.ingredients.map((ing) => ({
      slot: 'A' as const,
      productLabel: 'პროდუქტი 1',
      productName: result.productA.productName,
      ...ing,
    }));
    const rowsB = result.productB.ingredients.map((ing) => ({
      slot: 'B' as const,
      productLabel: 'პროდუქტი 2',
      productName: result.productB.productName,
      ...ing,
    }));

    const selected =
      tableFilterProduct === 'A'
        ? rowsA
        : tableFilterProduct === 'B'
        ? rowsB
        : [...rowsA, ...rowsB];

    const q = tableSearch.trim().toLowerCase();
    if (!q) return selected;

    return selected.filter(
      (r) =>
        r.inciName.toLowerCase().includes(q) ||
        r.originalName.toLowerCase().includes(q) ||
        r.roleKa.toLowerCase().includes(q) ||
        r.safetyNoteKa.toLowerCase().includes(q)
    );
  }, [result, tableFilterProduct, tableSearch]);

  const formattedTimestamp = useMemo(() => {
    try {
      return new Intl.DateTimeFormat('ka-GE', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(result.analyzedAt));
    } catch {
      return result.analyzedAt;
    }
  }, [result.analyzedAt]);

  const sourceLabel = (sourceType: 'image' | 'obf') =>
    sourceType === 'image'
      ? 'ატვირთული ფოტო (Gemini Vision OCR)'
      : 'Open Beauty Facts API';

  return (
    <div className="flex flex-col gap-6 mt-2">
      {/* 1. Dermatological Target Ingredient Highlight Report */}
      <section
        aria-label="სამიზნე ინგრედიენტის ანალიზი"
        className="bg-white border border-[#E5E0D5] rounded-3xl p-5 sm:p-7"
      >
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 pb-5 mb-5 border-b border-[#E5E0D5]">
          <div>
            <p className="text-xs font-medium text-[#6B8E78]">
              დერმატოლოგიური შედარების რეპორტი · სამიზნე ინგრედიენტი
            </p>
            <h2 className="font-serif text-xl sm:text-2xl font-semibold text-[#18241E] mt-1">
              {result.targetAnalysis.hasQuery
                ? result.targetAnalysis.query
                : 'სამიზნე ინგრედიენტი არ იყო მითითებული'}
            </h2>
          </div>
          <p className="text-xs text-[#526058]">
            INCI წესით: რაც მცირეა რიგითი ნომერი (#), მით მაღალია კონცენტრაცია
          </p>
        </div>

        {result.targetAnalysis.hasQuery ? (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <TargetProductBox
                label="პროდუქტი 1"
                productName={result.productA.productName}
                match={result.targetAnalysis.productA}
              />
              <TargetProductBox
                label="პროდუქტი 2"
                productName={result.productB.productName}
                match={result.targetAnalysis.productB}
              />
            </div>

            <div className="mt-4 rounded-2xl bg-gradient-to-r from-[#EBF2ED] to-[#F7F5F0] border border-[#6B8E78]/25 p-4 sm:p-5 text-sm text-[#18241E] leading-relaxed">
              {result.targetAnalysis.comparisonVerdictKa}
            </div>
          </>
        ) : (
          <p className="text-sm text-[#526058]">
            კონკრეტული ინგრედიენტის კონცენტრაციის შესამოწმებლად, ჩაწერეთ ინგრედიენტი ზემოთ მოცემულ ველში და ხელახლა გაუშვით შედარება.
          </p>
        )}
      </section>

      {/* 2. Side-by-Side Comparison Summary */}
      <section aria-label="პროდუქტების შედარების შეჯამება" className="flex flex-col gap-5">
        <div className="bg-gradient-to-br from-white to-[#F7F5F0] border border-[#E5E0D5] rounded-3xl p-5 sm:p-7">
          <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
            <h2 className="font-serif text-xl sm:text-2xl font-semibold text-[#18241E]">
              ინგრედიენტების შედარებითი შეჯამება
            </h2>
            <div className="text-xs text-[#526058] tabular-nums">
              <span>პროდუქტი 1: {result.productA.ingredients.length} ინგრედიენტი</span>
              <span aria-hidden="true"> · </span>
              <span>პროდუქტი 2: {result.productB.ingredients.length} ინგრედიენტი</span>
            </div>
          </div>
          <p className="text-sm sm:text-[15px] text-[#18241E] leading-relaxed">
            {result.summaryKa}
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <ComparisonListColumn
            title="საერთო ინგრედიენტები"
            accentClass="bg-gradient-to-r from-[#EBF2ED] to-white"
            items={result.sharedIngredients}
            emptyText="საერთო ინგრედიენტები არ დაფიქსირდა."
            mode="shared"
          />
          <ComparisonListColumn
            title="მხოლოდ პროდუქტ 1-ში"
            accentClass="bg-gradient-to-r from-[#F7F5F0] to-white"
            items={result.uniqueToA}
            emptyText="უნიკალური ინგრედიენტები არ არის."
            mode="A"
          />
          <ComparisonListColumn
            title="მხოლოდ პროდუქტ 2-ში"
            accentClass="bg-gradient-to-r from-[#F7F5F0] to-white"
            items={result.uniqueToB}
            emptyText="უნიკალური ინგრედიენტები არ არის."
            mode="B"
          />
        </div>
      </section>

      {/* 3. Full Extracted Ingredients Table + Collapsible Raw Text */}
      <section
        aria-label="ამოკითხული ინგრედიენტების სრული ცხრილი"
        className="bg-white border border-[#E5E0D5] rounded-3xl p-5 sm:p-7 flex flex-col gap-5"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="font-serif text-xl sm:text-2xl font-semibold text-[#18241E]">
              სრული INCI ინგრედიენტების ცხრილი
            </h2>
            <p className="text-xs sm:text-sm text-[#526058] mt-0.5">
              ყველა ამოცნობილი ინგრედიენტის როლი და უსაფრთხოების პროფილი რიგითობის მიხედვით
            </p>
          </div>

          <button
            type="button"
            onClick={() => setShowRawText((prev) => !prev)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-[#E5E0D5] bg-[#F7F5F0] hover:bg-[#EBF2ED] hover:border-[#6B8E78] text-xs font-medium text-[#18241E] transition-colors cursor-pointer self-start lg:self-auto whitespace-nowrap shrink-0"
          >
            <span>ნედლი ამოკითხული ტექსტი (OCR / API)</span>
            {showRawText ? (
              <ChevronUp className="w-4 h-4" aria-hidden="true" />
            ) : (
              <ChevronDown className="w-4 h-4" aria-hidden="true" />
            )}
          </button>
        </div>

        {showRawText && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-4 rounded-2xl bg-[#F7F5F0] border border-[#E5E0D5]">
            <div>
              <p className="text-xs font-semibold text-[#18241E] mb-1.5">
                პროდუქტი 1 — {result.productA.productName}
              </p>
              <pre className="text-xs font-mono text-[#526058] whitespace-pre-wrap break-words bg-white border border-[#E5E0D5] rounded-xl p-3 max-h-40 overflow-y-auto">
                {result.productA.rawText || 'ტექსტი ცარიელია'}
              </pre>
            </div>
            <div>
              <p className="text-xs font-semibold text-[#18241E] mb-1.5">
                პროდუქტი 2 — {result.productB.productName}
              </p>
              <pre className="text-xs font-mono text-[#526058] whitespace-pre-wrap break-words bg-white border border-[#E5E0D5] rounded-xl p-3 max-h-40 overflow-y-auto">
                {result.productB.rawText || 'ტექსტი ცარიელია'}
              </pre>
            </div>
          </div>
        )}

        {/* Filter Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label="ცხრილის ფილტრი"
            className="inline-flex items-center gap-1 p-1 bg-[#F1EFEA] rounded-full border border-[#E5E0D5] self-start"
          >
            <button
              type="button"
              role="tab"
              aria-selected={tableFilterProduct === 'all'}
              onClick={() => setTableFilterProduct('all')}
              className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition-all cursor-pointer whitespace-nowrap ${
                tableFilterProduct === 'all'
                  ? 'bg-white text-[#1F3A2E] shadow-xs'
                  : 'text-[#526058] hover:text-[#18241E]'
              }`}
            >
              ორივე პროდუქტი
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tableFilterProduct === 'A'}
              onClick={() => setTableFilterProduct('A')}
              className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition-all cursor-pointer whitespace-nowrap ${
                tableFilterProduct === 'A'
                  ? 'bg-white text-[#1F3A2E] shadow-xs'
                  : 'text-[#526058] hover:text-[#18241E]'
              }`}
            >
              პროდუქტი 1
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tableFilterProduct === 'B'}
              onClick={() => setTableFilterProduct('B')}
              className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition-all cursor-pointer whitespace-nowrap ${
                tableFilterProduct === 'B'
                  ? 'bg-white text-[#1F3A2E] shadow-xs'
                  : 'text-[#526058] hover:text-[#18241E]'
              }`}
            >
              პროდუქტი 2
            </button>
          </div>

          <div className="relative sm:w-72">
            <Search
              className="w-4 h-4 text-[#78857E] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={tableSearch}
              onChange={(e) => setTableSearch(e.target.value)}
              placeholder="ინგრედიენტის ძიება ცხრილში..."
              className="w-full pl-9 pr-3.5 py-2 text-xs sm:text-sm bg-[#F7F5F0]/60 border border-[#E5E0D5] rounded-full text-[#18241E] placeholder:text-[#78857E] focus:bg-white focus:border-[#1F3A2E] focus:outline-none transition-colors"
            />
          </div>
        </div>

        {/* Ingredients Table */}
        <div className="overflow-x-auto border border-[#E5E0D5] rounded-2xl">
          <table className="w-full text-left border-collapse min-w-[680px]">
            <thead>
              <tr className="bg-[#F1EFEA] border-b border-[#E5E0D5] text-xs font-semibold text-[#526058]">
                <th className="py-3.5 px-4 w-14">#</th>
                <th className="py-3.5 px-4 w-32">პროდუქტი</th>
                <th className="py-3.5 px-4">ინგრედიენტი (INCI)</th>
                <th className="py-3.5 px-4 w-48">ფუნქცია / როლი</th>
                <th className="py-3.5 px-4">უსაფრთხოება და შენიშვნა</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1EFEA] text-xs sm:text-sm">
              {combinedRows.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-[#78857E]">
                    ძიების შესაბამისი ინგრედიენტი ვერ მოიძებნა.
                  </td>
                </tr>
              ) : (
                combinedRows.map(
                  (
                    row: StandardizedIngredient & {
                      slot: 'A' | 'B';
                      productLabel: string;
                    },
                    idx
                  ) => (
                    <tr
                      key={`${row.slot}-${row.position}-${row.inciName}-${idx}`}
                      className="hover:bg-[#F7F5F0]/60 transition-colors"
                    >
                      <td className="py-3 px-4 font-mono tabular-nums text-[#526058] align-top">
                        {row.position}
                      </td>
                      <td className="py-3 px-4 align-top">
                        <span
                          className={`text-xs font-medium whitespace-nowrap ${
                            row.slot === 'A' ? 'text-[#1F3A2E]' : 'text-[#526058]'
                          }`}
                        >
                          {row.productLabel}
                        </span>
                      </td>
                      <td className="py-3 px-4 align-top">
                        <p className="font-medium text-[#18241E]">
                          {row.inciName}
                        </p>
                        {row.originalName.toLowerCase() !==
                          row.inciName.toLowerCase() && (
                          <p className="text-[11px] text-[#78857E] font-mono mt-0.5">
                            ეტიკეტზე: {row.originalName}
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-4 text-[#18241E] align-top">
                        {row.roleKa}
                      </td>
                      <td className="py-3 px-4 align-top">
                        <SafetyLabel level={row.safetyLevel} />
                        <p className="text-xs text-[#526058] mt-1 leading-relaxed">
                          {row.safetyNoteKa}
                        </p>
                      </td>
                    </tr>
                  )
                )
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Analysis-Specific Metadata Attribution */}
      <div className="rounded-2xl bg-white border border-[#E5E0D5] px-5 py-4 text-xs text-[#526058] flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <span>
          <strong className="font-medium text-[#18241E]">პროდუქტი 1 წყარო:</strong>{' '}
          {sourceLabel(result.productA.sourceType)}
        </span>
        <span aria-hidden="true">·</span>
        <span>
          <strong className="font-medium text-[#18241E]">პროდუქტი 2 წყარო:</strong>{' '}
          {sourceLabel(result.productB.sourceType)}
        </span>
        <span aria-hidden="true">·</span>
        <span className="tabular-nums">
          <strong className="font-medium text-[#18241E]">ანალიზის დრო:</strong>{' '}
          {formattedTimestamp}
        </span>
        {(result.productA.obfTaxonomyMatches > 0 ||
          result.productB.obfTaxonomyMatches > 0) && (
          <>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              Open Beauty Facts INCI გადამოწმებული:{' '}
              {result.productA.obfTaxonomyMatches + result.productB.obfTaxonomyMatches}
            </span>
          </>
        )}
        <span className="w-full pt-1.5 mt-1 border-t border-[#F1EFEA] flex items-start gap-2 text-[#526058]">
          <Info className="w-4 h-4 shrink-0 mt-0.5 text-[#6B8E78]" aria-hidden="true" />
          <span>
            SkinMatch AI-ის ანალიზი ატარებს საინფორმაციო ხასიათს და არ ცვლის დერმატოლოგის პროფესიულ კონსულტაციას.
          </span>
        </span>
      </div>
    </div>
  );
};
