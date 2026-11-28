import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Package,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import type { ObfProductCandidate, ProductInputState } from '../types/skincare';
import { processUploadedLabelImage } from '../utils/imageResize';

interface ProductInputCardProps {
  title: string;
  slotLabel: string;
  value: ProductInputState;
  onChange: (next: ProductInputState) => void;
  disabled?: boolean;
}

function ProductThumb({ src, alt }: { src: string | null; alt: string }) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div className="w-12 h-12 rounded-xl bg-[#F1EFEA] border border-[#E5E0D5] flex items-center justify-center shrink-0 text-[#526058]">
        <Package className="w-5 h-5" aria-hidden="true" />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="w-12 h-12 rounded-xl object-cover bg-[#F7F5F0] border border-[#E5E0D5] shrink-0"
    />
  );
}

function SkincareBottleIllustration() {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      className="w-12 h-12 text-[#1F3A2E]"
      aria-hidden="true"
    >
      <rect
        x="18"
        y="22"
        width="28"
        height="34"
        rx="6"
        fill="#FFFFFF"
        stroke="currentColor"
        strokeWidth="1.6"
      />
      <rect
        x="26"
        y="14"
        width="12"
        height="8"
        rx="2"
        fill="#E8EFEA"
        stroke="currentColor"
        strokeWidth="1.6"
      />
      <path
        d="M29 14V10C29 8.34315 30.3431 7 32 7C33.6569 7 35 8.34315 35 10V14"
        stroke="currentColor"
        strokeWidth="1.6"
      />
      <rect
        x="23"
        y="30"
        width="18"
        height="18"
        rx="3"
        fill="#F7F5F0"
        stroke="#6B8E78"
        strokeWidth="1.2"
      />
      <path
        d="M27 36H37M27 40H35M27 44H33"
        stroke="#1F3A2E"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

export const ProductInputCard: React.FC<ProductInputCardProps> = ({
  title,
  slotLabel,
  value,
  onChange,
  disabled = false,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState(false);
  const [searchResults, setSearchResults] = useState<ObfProductCandidate[]>([]);

  const isReady =
    value.mode === 'image'
      ? Boolean(value.imageBase64 && value.imageMimeType)
      : Boolean(value.selectedObf && value.selectedObf.hasIngredients);

  const handleFileSelected = async (file: File | undefined) => {
    if (!file) return;
    setUploadError(null);
    try {
      const processed = await processUploadedLabelImage(file);
      onChange({
        ...value,
        mode: 'image',
        imageBase64: processed.base64,
        imageMimeType: processed.mimeType,
        imagePreviewUrl: processed.previewUrl,
        imageFileName: processed.fileName,
      });
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'ფოტოს დამუშავება ვერ მოხერხდა.'
      );
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (disabled) return;
    const droppedFile = e.dataTransfer.files?.[0];
    void handleFileSelected(droppedFile);
  };

  const handleSearchObf = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = searchQuery.trim();
    if (!trimmed || isSearching || disabled) return;

    setIsSearching(true);
    setSearchError(null);
    setHasSearched(true);

    try {
      const res = await fetch(
        `/api/products/search?q=${encodeURIComponent(trimmed)}`
      );
      const raw = await res.text();
      let data: { products?: ObfProductCandidate[]; error?: string } | null = null;
      try {
        data = raw ? (JSON.parse(raw) as { products?: ObfProductCandidate[]; error?: string }) : null;
      } catch {
        data = null;
      }
      if (!res.ok) {
        const detail = data?.error || `HTTP ${res.status}${res.statusText ? ` ${res.statusText}` : ''}`;
        throw new Error(detail);
      }
      setSearchResults(Array.isArray(data?.products) ? data.products : []);
    } catch (err) {
      setSearchError(
        err instanceof Error
          ? err.message
          : 'Open Beauty Facts ბაზასთან დაკავშირება ვერ მოხერხდა.'
      );
      setSearchResults([]);
    } finally {
      setIsSearching(false);
    }
  };

  const handleSelectObfProduct = (candidate: ObfProductCandidate) => {
    onChange({
      ...value,
      mode: 'obf',
      selectedObf: candidate,
      customName: candidate.brands
        ? `${candidate.brands} — ${candidate.productName}`
        : candidate.productName,
    });
  };

  const handleResetProduct = () => {
    setUploadError(null);
    onChange({
      mode: value.mode,
      customName: '',
      imageBase64: null,
      imageMimeType: null,
      imagePreviewUrl: null,
      imageFileName: null,
      selectedObf: null,
    });
  };

  return (
    <section
      aria-label={title}
      className="bg-white border border-[#E5E0D5] rounded-3xl p-5 sm:p-6 flex flex-col gap-5 transition-colors"
    >
      {/* Card Header */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <span className="w-8 h-8 rounded-xl bg-[#1F3A2E] text-white text-xs font-semibold flex items-center justify-center tabular-nums shrink-0">
            {slotLabel}
          </span>
          <h2 className="font-serif text-lg sm:text-xl font-semibold text-[#18241E] truncate">
            {title}
          </h2>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {isReady && (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1F3A2E]">
              <CheckCircle2 className="w-4 h-4 text-[#6B8E78] shrink-0" aria-hidden="true" />
              <span className="whitespace-nowrap">მზადაა</span>
            </span>
          )}
          {(value.imagePreviewUrl || value.selectedObf) && (
            <button
              type="button"
              onClick={handleResetProduct}
              disabled={disabled}
              className="text-xs font-medium text-[#526058] hover:text-[#9E332B] transition-colors inline-flex items-center gap-1 py-1.5 px-2.5 rounded-xl hover:bg-[#F7F5F0] disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
              title="გასუფთავება"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>გასუფთავება</span>
            </button>
          )}
        </div>
      </div>

      {/* Clean Pill-Style Segmented Mode Switch */}
      <div
        role="tablist"
        aria-label={`${title} შეყვანის მეთოდი`}
        className="grid grid-cols-2 gap-1 p-1 bg-[#F1EFEA] rounded-full border border-[#E5E0D5]"
      >
        <button
          type="button"
          role="tab"
          aria-selected={value.mode === 'image'}
          disabled={disabled}
          onClick={() => onChange({ ...value, mode: 'image' })}
          className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-full text-xs sm:text-sm font-medium transition-all cursor-pointer whitespace-nowrap min-h-[40px] ${
            value.mode === 'image'
              ? 'bg-white text-[#1F3A2E] shadow-xs'
              : 'text-[#526058] hover:text-[#18241E]'
          } disabled:opacity-60`}
        >
          <Camera className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>ეტიკეტის ფოტო</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={value.mode === 'obf'}
          disabled={disabled}
          onClick={() => onChange({ ...value, mode: 'obf' })}
          className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-full text-xs sm:text-sm font-medium transition-all cursor-pointer whitespace-nowrap min-h-[40px] ${
            value.mode === 'obf'
              ? 'bg-white text-[#1F3A2E] shadow-xs'
              : 'text-[#526058] hover:text-[#18241E]'
          } disabled:opacity-60`}
        >
          <Search className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Open Beauty Facts</span>
        </button>
      </div>

      {/* Tab 1: Image Upload */}
      {value.mode === 'image' && (
        <div className="flex flex-col gap-4 flex-1">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            disabled={disabled}
            onChange={(e) => {
              const file = e.target.files?.[0];
              void handleFileSelected(file);
              e.target.value = '';
            }}
          />

          {!value.imagePreviewUrl ? (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                if (!disabled) setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              onClick={() => !disabled && fileInputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if ((e.key === 'Enter' || e.key === ' ') && !disabled) {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              className={`group flex-1 min-h-[224px] rounded-2xl border-2 border-dashed transition-all duration-200 flex flex-col items-center justify-center text-center p-6 cursor-pointer ${
                isDragging
                  ? 'border-[#1F3A2E] bg-[#E8EFEA]/65 scale-[1.005]'
                  : 'border-[#6B8E78]/45 bg-[#F7F5F0]/70 hover:border-[#1F3A2E] hover:bg-[#F2F5F2]'
              }`}
            >
              <div className="mb-3 transition-transform duration-200 group-hover:-translate-y-0.5">
                <SkincareBottleIllustration />
              </div>
              <p className="text-sm font-semibold text-[#18241E] mb-1 inline-flex items-center gap-1.5">
                <Upload className="w-4 h-4 text-[#1F3A2E]" aria-hidden="true" />
                <span>ჩააგდეთ ეტიკეტის ფოტო ან აირჩიეთ ფაილი</span>
              </p>
              <p className="text-xs text-[#526058] max-w-xs leading-relaxed">
                გადაიღეთ ინგრედიენტების სია (INCI) მკაფიო განათებაზე · JPEG, PNG, WebP
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              <div className="relative rounded-2xl bg-[#F7F5F0] border border-[#E5E0D5] overflow-hidden flex items-center justify-center p-3">
                <img
                  src={value.imagePreviewUrl}
                  alt={`${title} ეტიკეტის ფოტო`}
                  className="max-h-56 w-auto object-contain rounded-xl"
                />
              </div>
              <div className="flex items-center justify-between gap-3 text-xs text-[#526058]">
                <span className="truncate">{value.imageFileName || 'ატვირთული ფოტო'}</span>
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => fileInputRef.current?.click()}
                  className="text-[#1F3A2E] font-medium hover:underline whitespace-nowrap shrink-0 cursor-pointer py-1"
                >
                  ფოტოს შეცვლა
                </button>
              </div>
            </div>
          )}

          {uploadError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-2xl bg-[#FDF0EE] border border-[#F0C7C3] px-3.5 py-2.5 text-xs text-[#9E332B]"
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{uploadError}</span>
            </div>
          )}

          <div>
            <label
              htmlFor={`name-${slotLabel}`}
              className="block text-xs font-medium text-[#526058] mb-1.5"
            >
              პროდუქტის სახელი (არასავალდებულო)
            </label>
            <input
              id={`name-${slotLabel}`}
              type="text"
              disabled={disabled}
              value={value.customName}
              onChange={(e) => onChange({ ...value, customName: e.target.value })}
              placeholder="მაგ: CeraVe Moisturizing Cream"
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#E5E0D5] rounded-xl text-[#18241E] placeholder:text-[#78857E] focus:border-[#1F3A2E] focus:outline-none transition-colors"
            />
          </div>
        </div>
      )}

      {/* Tab 2: Open Beauty Facts Search */}
      {value.mode === 'obf' && (
        <div className="flex flex-col gap-4 flex-1">
          {!value.selectedObf ? (
            <>
              <form onSubmit={handleSearchObf} className="flex gap-2">
                <input
                  type="text"
                  disabled={disabled}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="სახელი ან შტრიხკოდი (მაგ: CeraVe, Nivea)"
                  className="flex-1 min-w-0 px-3.5 py-2.5 text-sm bg-white border border-[#E5E0D5] rounded-xl text-[#18241E] placeholder:text-[#78857E] focus:border-[#1F3A2E] focus:outline-none transition-colors"
                />
                <button
                  type="submit"
                  disabled={disabled || isSearching || !searchQuery.trim()}
                  className="px-4 py-2.5 bg-[#1F3A2E] text-white text-sm font-medium rounded-xl hover:bg-[#162B22] transition-colors disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0 min-h-[42px]"
                >
                  {isSearching ? 'ძიება...' : 'ძებნა'}
                </button>
              </form>

              {searchError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-2xl bg-[#FDF0EE] border border-[#F0C7C3] px-3.5 py-2.5 text-xs text-[#9E332B]"
                >
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{searchError}</span>
                </div>
              )}

              {isSearching && (
                <div className="flex flex-col gap-2.5" aria-label="იძებნება...">
                  {[1, 2, 3].map((idx) => (
                    <div
                      key={idx}
                      className="h-16 rounded-2xl bg-[#F1EFEA] animate-pulse border border-[#E5E0D5]"
                    />
                  ))}
                </div>
              )}

              {!isSearching && hasSearched && searchResults.length === 0 && !searchError && (
                <div className="rounded-2xl bg-[#F7F5F0] border border-[#E5E0D5] p-5 text-center text-xs text-[#526058]">
                  პროდუქტი ვერ მოიძებნა. სცადეთ სხვა საკვანძო სიტყვა (მაგ. ბრენდის სახელი ინგლისურად) ან ატვირთეთ ეტიკეტის ფოტო.
                </div>
              )}

              {!isSearching && !hasSearched && (
                <div className="rounded-2xl bg-[#F7F5F0]/75 border border-[#E5E0D5] p-6 text-center text-xs text-[#526058] leading-relaxed flex-1 flex flex-col items-center justify-center">
                  <Search className="w-5 h-5 text-[#6B8E78] mb-2" aria-hidden="true" />
                  ჩაწერეთ პროდუქტის დასახელება ან შტრიხკოდი Open Beauty Facts ბაზიდან ინგრედიენტების ავტომატური შევსებისთვის.
                </div>
              )}

              {!isSearching && searchResults.length > 0 && (
                <ul className="flex flex-col gap-2 max-h-64 overflow-y-auto pr-1">
                  {searchResults.map((item) => (
                    <li key={`${item.code}-${item.productName}`}>
                      <button
                        type="button"
                        disabled={disabled}
                        onClick={() => handleSelectObfProduct(item)}
                        className="w-full text-left flex items-center gap-3 p-2.5 rounded-2xl border border-[#E5E0D5] hover:border-[#1F3A2E] hover:bg-[#F7F5F0] transition-colors cursor-pointer"
                      >
                        <ProductThumb src={item.imageUrl} alt={item.productName} />
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium text-[#18241E] truncate">
                            {item.productName}
                          </p>
                          <p className="text-xs text-[#526058] truncate mt-0.5">
                            {item.brands}
                            <span aria-hidden="true"> · </span>
                            <span className="font-mono tabular-nums">{item.code}</span>
                          </p>
                          <p
                            className={`text-[11px] mt-1 font-medium ${
                              item.hasIngredients ? 'text-[#1F3A2E]' : 'text-[#8A5A19]'
                            }`}
                          >
                            {item.hasIngredients
                              ? 'ინგრედიენტების სია ხელმისაწვდომია'
                              : 'ინგრედიენტები ბაზაში არ არის მითითებული'}
                          </p>
                        </div>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </>
          ) : (
            <div className="flex flex-col gap-3">
              <div className="flex items-start gap-3 p-3.5 rounded-2xl bg-[#F7F5F0] border border-[#E5E0D5]">
                <ProductThumb
                  src={value.selectedObf.imageUrl}
                  alt={value.selectedObf.productName}
                />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-[#18241E] leading-snug">
                    {value.selectedObf.productName}
                  </p>
                  <p className="text-xs text-[#526058] mt-0.5">
                    {value.selectedObf.brands}
                    <span aria-hidden="true"> · </span>
                    <span className="font-mono tabular-nums">{value.selectedObf.code}</span>
                  </p>
                </div>
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => onChange({ ...value, selectedObf: null })}
                  className="text-xs font-medium text-[#1F3A2E] hover:underline whitespace-nowrap shrink-0 cursor-pointer py-1"
                >
                  შეცვლა
                </button>
              </div>

              {value.selectedObf.hasIngredients ? (
                <div>
                  <p className="text-xs font-medium text-[#526058] mb-1.5">
                    ამოღებული INCI ინგრედიენტები (Open Beauty Facts):
                  </p>
                  <div className="max-h-32 overflow-y-auto rounded-2xl bg-white border border-[#E5E0D5] p-3 text-xs text-[#18241E] leading-relaxed font-mono">
                    {value.selectedObf.ingredientsText}
                  </div>
                </div>
              ) : (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-2xl bg-[#FDF6EA] border border-[#EEDBB8] px-3.5 py-3 text-xs text-[#8A5A19]"
                >
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>
                    ამ პროდუქტს Open Beauty Facts-ში ინგრედიენტების ტექსტი არ აქვს. გთხოვთ აირჩიოთ სხვა პროდუქტი ან გადახვიდეთ „ეტიკეტის ფოტო“ ჩანართზე.
                  </span>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
};
