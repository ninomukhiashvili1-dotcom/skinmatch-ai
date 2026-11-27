import React from 'react';
import {
  AlertCircle,
  Droplets,
  FlaskConical,
  Leaf,
  ShieldAlert,
  Wind,
  X,
} from 'lucide-react';

interface TargetIngredientSectionProps {
  value: string;
  onChange: (next: string) => void;
  disabled?: boolean;
}

const POPULAR_INGREDIENTS: Array<{
  inci: string;
  labelKa: string;
  icon: React.ReactNode;
}> = [
  {
    inci: 'Niacinamide',
    labelKa: 'ნიაცინამიდი',
    icon: <Leaf className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
  },
  {
    inci: 'Fragrance',
    labelKa: 'სურნელი / Parfum',
    icon: <Wind className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
  },
  {
    inci: 'Alcohol Denat',
    labelKa: 'სპირტი',
    icon: <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
  },
  {
    inci: 'Salicylic Acid',
    labelKa: 'სალიცილის მჟავა',
    icon: <FlaskConical className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
  },
  {
    inci: 'Retinol',
    labelKa: 'რეტინოლი',
    icon: <ShieldAlert className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
  },
  {
    inci: 'Hyaluronic Acid',
    labelKa: 'ჰიალურონის მჟავა',
    icon: <Droplets className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
  },
  {
    inci: 'Glycerin',
    labelKa: 'გლიცერინი',
    icon: <Droplets className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
  },
  {
    inci: 'Phenoxyethanol',
    labelKa: 'ფენოქსიეთანოლი',
    icon: <FlaskConical className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
  },
];

export const TargetIngredientSection: React.FC<TargetIngredientSectionProps> = ({
  value,
  onChange,
  disabled = false,
}) => {
  return (
    <section
      aria-label="შესამოწმებელი ინგრედიენტი"
      className="bg-white border border-[#E5E0D5] rounded-3xl p-5 sm:p-6"
    >
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-4">
        <div>
          <label
            htmlFor="target-ingredient-input"
            className="block font-serif text-lg font-semibold text-[#18241E]"
          >
            შესამოწმებელი ინგრედიენტი
          </label>
          <p className="text-xs sm:text-sm text-[#526058] mt-1">
            ჩაწერეთ კონკრეტული ინგრედიენტი, რომლის არსებობას და კონცენტრაციის რიგითობას შევამოწმებთ ორივე პროდუქტში.
          </p>
        </div>
      </div>

      <div className="relative">
        <input
          id="target-ingredient-input"
          type="text"
          disabled={disabled}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="მაგ: Niacinamide, Fragrance, Alcohol Denat, Salicylic Acid, Retinol..."
          className="w-full pl-4 pr-10 py-3.5 text-sm bg-[#F7F5F0]/60 border border-[#E5E0D5] rounded-2xl text-[#18241E] placeholder:text-[#78857E] focus:bg-white focus:border-[#1F3A2E] focus:outline-none transition-colors"
        />
        {value && !disabled && (
          <button
            type="button"
            onClick={() => onChange('')}
            aria-label="ინგრედიენტის ველის გასუფთავება"
            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-[#526058] hover:text-[#18241E] rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        )}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium text-[#526058] mr-1">
          პოპულარული არჩევანი:
        </span>
        {POPULAR_INGREDIENTS.map((item) => {
          const isSelected = value.trim().toLowerCase() === item.inci.toLowerCase();
          return (
            <button
              key={item.inci}
              type="button"
              disabled={disabled}
              onClick={() => onChange(isSelected ? '' : item.inci)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-medium border transition-all cursor-pointer whitespace-nowrap min-h-[36px] ${
                isSelected
                  ? 'bg-[#1F3A2E] text-white border-[#1F3A2E] shadow-sm'
                  : 'bg-[#F7F5F0] text-[#18241E] border-[#E5E0D5] shadow-2xs hover:border-[#6B8E78] hover:bg-[#EBF1EE]'
              } disabled:opacity-50`}
            >
              <span className={isSelected ? 'text-white/90' : 'text-[#6B8E78]'}>
                {item.icon}
              </span>
              <span>{item.inci}</span>
              <span
                className={isSelected ? 'text-white/75' : 'text-[#526058]'}
              >
                ({item.labelKa})
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
};
