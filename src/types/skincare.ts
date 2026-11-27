export type InputSourceMode = 'image' | 'obf';

export type SafetyLevel = 'safe' | 'caution' | 'irritant';

export interface ObfProductCandidate {
  code: string;
  productName: string;
  brands: string;
  imageUrl: string | null;
  ingredientsText: string;
  hasIngredients: boolean;
}

export interface ProductInputState {
  mode: InputSourceMode;
  customName: string;
  imageBase64: string | null;
  imageMimeType: string | null;
  imagePreviewUrl: string | null;
  imageFileName: string | null;
  selectedObf: ObfProductCandidate | null;
}

export interface Step1ProductResult {
  productSlot: 'A' | 'B';
  sourceType: InputSourceMode;
  productName: string;
  rawText: string;
  extractedList: string[];
  isReadable: boolean;
  unreadableReasonKa?: string;
}

export interface StandardizedIngredient {
  position: number;
  originalName: string;
  inciName: string;
  roleKa: string;
  safetyLevel: SafetyLevel;
  safetyNoteKa: string;
  obfVerified: boolean;
}

export interface Step2ProductResult {
  productSlot: 'A' | 'B';
  sourceType: InputSourceMode;
  productName: string;
  rawText: string;
  ingredients: StandardizedIngredient[];
  obfTaxonomyMatches: number;
}

export interface TargetIngredientProductMatch {
  found: boolean;
  position: number | null;
  totalIngredients: number;
  matchedInciName: string | null;
  concentrationTierKa: string;
  explanationKa: string;
}

export interface TargetIngredientAnalysis {
  query: string;
  hasQuery: boolean;
  productA: TargetIngredientProductMatch;
  productB: TargetIngredientProductMatch;
  comparisonVerdictKa: string;
}

export interface ComparisonIngredientItem {
  inciName: string;
  roleKa: string;
  positionA?: number;
  positionB?: number;
  safetyLevel: SafetyLevel;
}

export interface AnalysisResult {
  analyzedAt: string;
  productA: Step2ProductResult;
  productB: Step2ProductResult;
  targetAnalysis: TargetIngredientAnalysis;
  sharedIngredients: ComparisonIngredientItem[];
  uniqueToA: ComparisonIngredientItem[];
  uniqueToB: ComparisonIngredientItem[];
  summaryKa: string;
}
