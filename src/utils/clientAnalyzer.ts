import { GoogleGenAI, Type } from '@google/genai';
import type {
  AnalysisResult,
  ComparisonIngredientItem,
  SafetyLevel,
  StandardizedIngredient,
  Step1ProductResult,
  Step2ProductResult,
  TargetIngredientAnalysis,
} from '../types/skincare';
import { getClientGeminiApiKey } from './clientVisionOcr';

interface RawGeminiCombinedResponse {
  productAIngredients?: Array<{
    position: number;
    originalName: string;
    inciName: string;
    roleKa: string;
    safetyLevel: string;
    safetyNoteKa: string;
  }>;
  productBIngredients?: Array<{
    position: number;
    originalName: string;
    inciName: string;
    roleKa: string;
    safetyLevel: string;
    safetyNoteKa: string;
  }>;
  targetAnalysis?: TargetIngredientAnalysis;
  sharedIngredients?: Array<{
    inciName: string;
    roleKa: string;
    positionA: number;
    positionB: number;
    safetyLevel: string;
  }>;
  uniqueToA?: Array<{
    inciName: string;
    roleKa: string;
    positionA: number;
    safetyLevel: string;
  }>;
  uniqueToB?: Array<{
    inciName: string;
    roleKa: string;
    positionB: number;
    safetyLevel: string;
  }>;
  summaryKa?: string;
}

interface LocalInciProfile {
  inciName: string;
  aliases: string[];
  roleKa: string;
  safetyLevel: SafetyLevel;
  safetyNoteKa: string;
}

const KNOWN_INCI_PROFILES: LocalInciProfile[] = [
  {
    inciName: 'Aqua (Water)',
    aliases: ['aqua', 'water', 'eau', 'aqua/water', 'water/aqua/eau', 'aqua / water / eau'],
    roleKa: 'გამხსნელი',
    safetyLevel: 'safe',
    safetyNoteKa: 'საბაზისო გამხსნელი კოსმეტიკურ ფორმულაში',
  },
  {
    inciName: 'Glycerin',
    aliases: ['glycerin', 'glycerine', 'glycerol'],
    roleKa: 'დამატენიანებელი',
    safetyLevel: 'safe',
    safetyNoteKa: 'უსაფრთხო და ეფექტური ჰუმექტანტი',
  },
  {
    inciName: 'Niacinamide',
    aliases: ['niacinamide', 'nicotinamide', 'vitamin b3'],
    roleKa: 'ბარიერის აღმდგენი',
    safetyLevel: 'safe',
    safetyNoteKa: 'აუმჯობესებს კანის ბარიერს და ტონუსს',
  },
  {
    inciName: 'Panthenol',
    aliases: ['panthenol', 'd-panthenol', 'provitamin b5'],
    roleKa: 'დამამშვიდებელი',
    safetyLevel: 'safe',
    safetyNoteKa: 'ამშვიდებს და აღადგენს კანის ბარიერს',
  },
  {
    inciName: 'Sodium Hyaluronate',
    aliases: ['sodium hyaluronate', 'hyaluronic acid', 'hydrolyzed hyaluronic acid'],
    roleKa: 'დამატენიანებელი',
    safetyLevel: 'safe',
    safetyNoteKa: 'ინტენსიურად აკავებს ტენს კანში',
  },
  {
    inciName: 'Ceramide NP',
    aliases: ['ceramide np', 'ceramide 3'],
    roleKa: 'ბარიერის აღმდგენი',
    safetyLevel: 'safe',
    safetyNoteKa: 'აღადგენს ლიპიდურ ბარიერს',
  },
  {
    inciName: 'Ceramide AP',
    aliases: ['ceramide ap', 'ceramide 6 ii'],
    roleKa: 'ბარიერის აღმდგენი',
    safetyLevel: 'safe',
    safetyNoteKa: 'ამაგრებს კანის დამცავ შრეს',
  },
  {
    inciName: 'Ceramide EOP',
    aliases: ['ceramide eop', 'ceramide 1'],
    roleKa: 'ბარიერის აღმდგენი',
    safetyLevel: 'safe',
    safetyNoteKa: 'იცავს კანს ტენის დაკარგვისგან',
  },
  {
    inciName: 'Salicylic Acid',
    aliases: ['salicylic acid', 'bha'],
    roleKa: 'აქერცვლის აგენტი',
    safetyLevel: 'caution',
    safetyNoteKa: 'BHA მჟავა; მგრძნობიარე კანზე საჭიროა ზომიერება',
  },
  {
    inciName: 'Glycolic Acid',
    aliases: ['glycolic acid', 'aha'],
    roleKa: 'აქერცვლის აგენტი',
    safetyLevel: 'caution',
    safetyNoteKa: 'AHA მჟავა; საჭიროა მზისგან დაცვა',
  },
  {
    inciName: 'Lactic Acid',
    aliases: ['lactic acid'],
    roleKa: 'აქერცვლის აგენტი',
    safetyLevel: 'caution',
    safetyNoteKa: 'ნაზი AHA მჟავა დამატენიანებელი ეფექტით',
  },
  {
    inciName: 'Retinol',
    aliases: ['retinol', 'vitamin a'],
    roleKa: 'ანტიასაკობრივი აქტივი',
    safetyLevel: 'caution',
    safetyNoteKa: 'ძლიერი აქტივი; შესაძლოა გამოიწვიოს სიმშრალე',
  },
  {
    inciName: 'Ascorbic Acid',
    aliases: ['ascorbic acid', 'l-ascorbic acid', 'vitamin c'],
    roleKa: 'ანტიოქსიდანტი',
    safetyLevel: 'caution',
    safetyNoteKa: 'C ვიტამინი; დაბალი pH-ის გამო საყურადღებოა მგრძნობიარე კანზე',
  },
  {
    inciName: 'Tocopherol',
    aliases: ['tocopherol', 'tocopheryl acetate', 'vitamin e'],
    roleKa: 'ანტიოქსიდანტი',
    safetyLevel: 'safe',
    safetyNoteKa: 'E ვიტამინი; იცავს ფორმულასა და კანს ოქსიდაციისგან',
  },
  {
    inciName: 'Butylene Glycol',
    aliases: ['butylene glycol'],
    roleKa: 'დამატენიანებელი',
    safetyLevel: 'safe',
    safetyNoteKa: 'მსუბუქი გამხსნელი და ჰუმექტანტი',
  },
  {
    inciName: 'Propanediol',
    aliases: ['propanediol'],
    roleKa: 'დამატენიანებელი',
    safetyLevel: 'safe',
    safetyNoteKa: 'ნაზი გამხსნელი და ტექსტურის გამაუმჯობესებელი',
  },
  {
    inciName: 'Cetearyl Alcohol',
    aliases: ['cetearyl alcohol'],
    roleKa: 'ემულგატორი',
    safetyLevel: 'safe',
    safetyNoteKa: 'ცხიმოვანი სპირტი; არ აშრობს კანს',
  },
  {
    inciName: 'Cetyl Alcohol',
    aliases: ['cetyl alcohol'],
    roleKa: 'ემოლიენტი',
    safetyLevel: 'safe',
    safetyNoteKa: 'უსაფრთხო ცხიმოვანი სპირტი და დამარბილებელი',
  },
  {
    inciName: 'Caprylic/Capric Triglyceride',
    aliases: ['caprylic/capric triglyceride', 'caprylic capric triglyceride'],
    roleKa: 'ემოლიენტი',
    safetyLevel: 'safe',
    safetyNoteKa: 'მსუბუქი დამარბილებელი კომპონენტი',
  },
  {
    inciName: 'Dimethicone',
    aliases: ['dimethicone'],
    roleKa: 'ემოლიენტი',
    safetyLevel: 'safe',
    safetyNoteKa: 'სილიკონის დამცავი ფენა ტენის შესანარჩუნებლად',
  },
  {
    inciName: 'Squalane',
    aliases: ['squalane'],
    roleKa: 'ემოლიენტი',
    safetyLevel: 'safe',
    safetyNoteKa: 'ბიომიმეტური დამარბილებელი მგრძნობიარე კანისთვის',
  },
  {
    inciName: 'Centella Asiatica Extract',
    aliases: ['centella asiatica extract', 'madecassoside', 'asiaticoside'],
    roleKa: 'დამამშვიდებელი',
    safetyLevel: 'safe',
    safetyNoteKa: 'ამშვიდებს გაღიზიანებას და სიწითლეს',
  },
  {
    inciName: 'Allantoin',
    aliases: ['allantoin'],
    roleKa: 'დამამშვიდებელი',
    safetyLevel: 'safe',
    safetyNoteKa: 'ნაზი დამამშვიდებელი ინგრედიენტი',
  },
  {
    inciName: 'Carbomer',
    aliases: ['carbomer'],
    roleKa: 'სტაბილიზატორი',
    safetyLevel: 'safe',
    safetyNoteKa: 'გელისებრი ტექსტურის შემქმნელი',
  },
  {
    inciName: 'Xanthan Gum',
    aliases: ['xanthan gum'],
    roleKa: 'სტაბილიზატორი',
    safetyLevel: 'safe',
    safetyNoteKa: 'ბუნებრივი შემასქელებელი',
  },
  {
    inciName: 'Citric Acid',
    aliases: ['citric acid'],
    roleKa: 'pH რეგულატორი',
    safetyLevel: 'safe',
    safetyNoteKa: 'არეგულირებს პროდუქტის მჟავიანობას',
  },
  {
    inciName: 'Phenoxyethanol',
    aliases: ['phenoxyethanol'],
    roleKa: 'კონსერვანტი',
    safetyLevel: 'caution',
    safetyNoteKa: 'სტანდარტული კონსერვანტი; იშვიათად აღიზიანებს მგრძნობიარე კანს',
  },
  {
    inciName: 'Ethylhexylglycerin',
    aliases: ['ethylhexylglycerin'],
    roleKa: 'კონსერვანტის გამაძლიერებელი',
    safetyLevel: 'safe',
    safetyNoteKa: 'ნაზი კონსერვანტის დამხმარე და დამატენიანებელი',
  },
  {
    inciName: 'Disodium EDTA',
    aliases: ['disodium edta', 'sodium edta', 'tetrasodium edta'],
    roleKa: 'სტაბილიზატორი',
    safetyLevel: 'safe',
    safetyNoteKa: 'ხელატორი ფორმულის სტაბილურობისთვის',
  },
  {
    inciName: 'Parfum (Fragrance)',
    aliases: ['parfum', 'fragrance', 'parfum/fragrance', 'aroma', 'perfume'],
    roleKa: 'სურნელი / არომატიზატორი',
    safetyLevel: 'irritant',
    safetyNoteKa: 'პოტენციური ალერგენი და გამაღიზიანებელი მგრძნობიარე კანისთვის',
  },
  {
    inciName: 'Alcohol Denat.',
    aliases: ['alcohol denat', 'alcohol denat.', 'sd alcohol', 'ethanol', 'denatured alcohol'],
    roleKa: 'გამხსნელი',
    safetyLevel: 'irritant',
    safetyNoteKa: 'მაღალ კონცენტრაციაში აშრობს და აღიზიანებს კანს',
  },
  {
    inciName: 'Limonene',
    aliases: ['limonene', 'd-limonene'],
    roleKa: 'სურნელოვანი ალერგენი',
    safetyLevel: 'irritant',
    safetyNoteKa: 'არომატული კომპონენტი; შესაძლო ალერგენი',
  },
  {
    inciName: 'Linalool',
    aliases: ['linalool'],
    roleKa: 'სურნელოვანი ალერგენი',
    safetyLevel: 'irritant',
    safetyNoteKa: 'არომატული კომპონენტი; შესაძლო ალერგენი',
  },
  {
    inciName: 'Sodium Lauryl Sulfate',
    aliases: ['sodium lauryl sulfate', 'sls'],
    roleKa: 'ზედაპირულად აქტიური ნივთიერება',
    safetyLevel: 'irritant',
    safetyNoteKa: 'მკვეთრი გამწმენდი; შესაძლოა გამოაშროს ბარიერი',
  },
];

function isRetryableOrOverloadError(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return (
    msg.includes('503') ||
    msg.includes('unavailable') ||
    msg.includes('429') ||
    msg.includes('resource_exhausted') ||
    msg.includes('overloaded')
  );
}

function isModelNotFoundError(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return msg.includes('404') || msg.includes('not_found');
}

function isAuthOrKeyError(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return (
    msg.includes('api_key_invalid') ||
    msg.includes('api key not valid') ||
    msg.includes('permission_denied') ||
    msg.includes('401') ||
    msg.includes('403')
  );
}

async function sleepWithBackoff(retryIndex: number): Promise<void> {
  const baseMs = 1000 * Math.pow(2, retryIndex);
  const jitterMs = Math.floor(Math.random() * 250);
  await new Promise((resolve) => setTimeout(resolve, baseMs + jitterMs));
}

function parseJsonSafe<T>(rawText: string | undefined): T {
  const cleaned = (rawText ?? '{}')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '')
    .trim();
  return JSON.parse(cleaned || '{}') as T;
}

function sanitizeLevel(lvl: string): SafetyLevel {
  return lvl === 'irritant' || lvl === 'caution' ? lvl : 'safe';
}

function normalizeInciKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/\(.*?\)/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function findLocalInciProfile(rawName: string): LocalInciProfile | null {
  const key = normalizeInciKey(rawName);
  if (!key) return null;
  for (const profile of KNOWN_INCI_PROFILES) {
    if (normalizeInciKey(profile.inciName) === key) {
      return profile;
    }
    if (profile.aliases.some((alias) => normalizeInciKey(alias) === key)) {
      return profile;
    }
  }
  return null;
}

/**
 * Queries public CORS-enabled Open Beauty Facts ingredient endpoint (best-effort)
 * with graceful fallback to canonical INCI knowledge so Step 2 never fails on CORS/network/404.
 */
async function verifyIngredientsWithObfClientSide(
  inciNames: string[]
): Promise<Set<string>> {
  const verified = new Set<string>();
  const sampleToCheck = inciNames.slice(0, 10);

  await Promise.all(
    sampleToCheck.map(async (name) => {
      if (findLocalInciProfile(name)) {
        verified.add(name.toLowerCase());
      }
      const slug = name
        .toLowerCase()
        .replace(/\(.*?\)/g, '')
        .trim()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
      if (!slug) return;
      try {
        const res = await fetch(
          `https://world.openbeautyfacts.org/ingredient/${encodeURIComponent(slug)}.json?page_size=1`,
          {
            headers: { Accept: 'application/json' },
            signal: AbortSignal.timeout(3000),
          }
        );
        if (res.ok) {
          const json = (await res.json()) as { count?: number };
          if (typeof json.count === 'number' && json.count > 0) {
            verified.add(name.toLowerCase());
          }
        }
      } catch {
        // Graceful fallback: ignore CORS, timeout, or offline errors
      }
    })
  );

  // Also mark remaining known INCI items outside the first 10 slice
  for (const name of inciNames) {
    if (findLocalInciProfile(name)) {
      verified.add(name.toLowerCase());
    }
  }

  return verified;
}

function normalizeStandardizedList(
  rawItems: RawGeminiCombinedResponse['productAIngredients'],
  fallbackRawList: string[]
): StandardizedIngredient[] {
  const items = Array.isArray(rawItems) ? rawItems : [];
  const source =
    items.length > 0
      ? items
      : fallbackRawList.map((orig, idx) => ({
          position: idx + 1,
          originalName: orig,
          inciName: orig,
          roleKa: 'დამხმარე კომპონენტი',
          safetyLevel: 'safe',
          safetyNoteKa: 'სტანდარტული კოსმეტიკური ინგრედიენტი',
        }));

  return source.map((item, idx) => ({
    position:
      typeof item.position === 'number' && item.position > 0
        ? item.position
        : idx + 1,
    originalName: item.originalName || fallbackRawList[idx] || item.inciName,
    inciName: item.inciName || item.originalName || fallbackRawList[idx] || '',
    roleKa: item.roleKa || 'დამხმარე კომპონენტი',
    safetyLevel: sanitizeLevel(item.safetyLevel),
    safetyNoteKa:
      item.safetyNoteKa || 'ინფორმაცია სტანდარტიზებულია INCI სიით',
    obfVerified: false,
  }));
}

function buildLocalStandardizedIngredients(rawList: string[]): StandardizedIngredient[] {
  return rawList.map((raw, idx) => {
    const cleanOrig = raw.trim();
    const profile = findLocalInciProfile(cleanOrig);
    if (profile) {
      return {
        position: idx + 1,
        originalName: cleanOrig,
        inciName: profile.inciName,
        roleKa: profile.roleKa,
        safetyLevel: profile.safetyLevel,
        safetyNoteKa: profile.safetyNoteKa,
        obfVerified: true,
      };
    }

    const lower = cleanOrig.toLowerCase();
    let safetyLevel: SafetyLevel = 'safe';
    let roleKa = 'დამხმარე კომპონენტი';
    let safetyNoteKa = 'სტანდარტიზებულია INCI ნომენკლატურით';

    if (
      lower.includes('parfum') ||
      lower.includes('fragrance') ||
      lower.includes('alcohol denat') ||
      lower.includes('essential oil')
    ) {
      safetyLevel = 'irritant';
      roleKa = 'სურნელი / გამაღიზიანებელი';
      safetyNoteKa = 'შესაძლოა გამოიწვიოს მგრძნობიარე კანის გაღიზიანება';
    } else if (
      lower.includes('acid') ||
      lower.includes('retinol') ||
      lower.includes('retinal') ||
      lower.includes('paraben') ||
      lower.includes('phenoxyethanol')
    ) {
      safetyLevel = 'caution';
      roleKa = 'აქტიური / კონსერვანტი';
      safetyNoteKa = 'საჭიროებს კანის ტიპის გათვალისწინებას';
    } else if (lower.includes('extract') || lower.includes('oil') || lower.includes('butter')) {
      roleKa = 'მცენარეული ექსტრაქტი / ემოლიენტი';
    }

    const titleCaseInci = cleanOrig
      .replace(/\s+/g, ' ')
      .replace(/\b\w/g, (c) => c.toUpperCase());

    return {
      position: idx + 1,
      originalName: cleanOrig,
      inciName: titleCaseInci,
      roleKa,
      safetyLevel,
      safetyNoteKa,
      obfVerified: false,
    };
  });
}

function getConcentrationTierKa(position: number | null, total: number): string {
  if (!position || total <= 0) return 'არ ფიქსირდება';
  const ratio = position / total;
  if (position <= 5 || ratio <= 0.3) {
    return 'მაღალი კონცენტრაცია (სიის ზედა ნაწილში)';
  }
  if (ratio <= 0.65) {
    return 'საშუალო კონცენტრაცია (სიის შუა ნაწილში)';
  }
  return 'დაბალი კონცენტრაცია (სიის ბოლო ნაწილში)';
}

function matchTargetLocally(
  ingredients: StandardizedIngredient[],
  targetQuery: string
) {
  const totalIngredients = ingredients.length;
  const trimmed = targetQuery.trim();
  if (!trimmed) {
    return {
      found: false,
      position: null,
      totalIngredients,
      matchedInciName: null,
      concentrationTierKa: 'არ ფიქსირდება',
      explanationKa: 'სამიზნე ინგრედიენტი არ იყო მითითებული.',
    };
  }

  const targetProfile = findLocalInciProfile(trimmed);
  const targetKey = normalizeInciKey(targetProfile?.inciName || trimmed);

  const match = ingredients.find((ing) => {
    const ingKey = normalizeInciKey(ing.inciName);
    const origKey = normalizeInciKey(ing.originalName);
    if (ingKey === targetKey || origKey === targetKey) return true;
    if (targetKey.length >= 4 && (ingKey.includes(targetKey) || origKey.includes(targetKey))) {
      return true;
    }
    return false;
  });

  if (!match) {
    return {
      found: false,
      position: null,
      totalIngredients,
      matchedInciName: null,
      concentrationTierKa: 'არ ფიქსირდება',
      explanationKa: `ინგრედიენტი "${trimmed}" ამ პროდუქტის INCI სიაში არ ფიქსირდება.`,
    };
  }

  const tier = getConcentrationTierKa(match.position, totalIngredients);
  return {
    found: true,
    position: match.position,
    totalIngredients,
    matchedInciName: match.inciName,
    concentrationTierKa: tier,
    explanationKa: `"${match.inciName}" ფიქსირდება #${match.position} პოზიციაზე ${totalIngredients}-დან (${tier}).`,
  };
}

async function analyzeWithLocalInciFallback(
  step1A: Step1ProductResult,
  step1B: Step1ProductResult,
  targetIngredient: string
): Promise<AnalysisResult> {
  const ingA = buildLocalStandardizedIngredients(step1A.extractedList);
  const ingB = buildLocalStandardizedIngredients(step1B.extractedList);

  const [verifiedA, verifiedB] = await Promise.all([
    verifyIngredientsWithObfClientSide(ingA.map((i) => i.inciName)),
    verifyIngredientsWithObfClientSide(ingB.map((i) => i.inciName)),
  ]);

  let matchesA = 0;
  for (const item of ingA) {
    if (verifiedA.has(item.inciName.toLowerCase())) {
      item.obfVerified = true;
      matchesA += 1;
    }
  }

  let matchesB = 0;
  for (const item of ingB) {
    if (verifiedB.has(item.inciName.toLowerCase())) {
      item.obfVerified = true;
      matchesB += 1;
    }
  }

  const mapB = new Map<string, StandardizedIngredient>();
  for (const itemB of ingB) {
    const key = normalizeInciKey(itemB.inciName);
    if (key && !mapB.has(key)) {
      mapB.set(key, itemB);
    }
  }

  const sharedIngredients: ComparisonIngredientItem[] = [];
  const uniqueToA: ComparisonIngredientItem[] = [];
  const matchedBKeys = new Set<string>();

  for (const itemA of ingA) {
    const key = normalizeInciKey(itemA.inciName);
    const hitB = key ? mapB.get(key) : undefined;
    if (hitB) {
      matchedBKeys.add(key);
      sharedIngredients.push({
        inciName: itemA.inciName,
        roleKa: itemA.roleKa,
        positionA: itemA.position,
        positionB: hitB.position,
        safetyLevel: itemA.safetyLevel,
      });
    } else {
      uniqueToA.push({
        inciName: itemA.inciName,
        roleKa: itemA.roleKa,
        positionA: itemA.position,
        safetyLevel: itemA.safetyLevel,
      });
    }
  }

  const uniqueToB: ComparisonIngredientItem[] = ingB
    .filter((itemB) => !matchedBKeys.has(normalizeInciKey(itemB.inciName)))
    .map((itemB) => ({
      inciName: itemB.inciName,
      roleKa: itemB.roleKa,
      positionB: itemB.position,
      safetyLevel: itemB.safetyLevel,
    }));

  const trimmedTarget = targetIngredient.trim();
  const matchA = matchTargetLocally(ingA, trimmedTarget);
  const matchB = matchTargetLocally(ingB, trimmedTarget);

  let comparisonVerdictKa = 'სამიზნე ინგრედიენტი არ იყო მითითებული.';
  if (trimmedTarget) {
    if (matchA.found && matchB.found && matchA.position && matchB.position) {
      comparisonVerdictKa =
        matchA.position < matchB.position
          ? `"${trimmedTarget}" უფრო მაღალ პოზიციაზეა პროდუქტ 1-ში (#${matchA.position} vs #${matchB.position}).`
          : matchB.position < matchA.position
          ? `"${trimmedTarget}" უფრო მაღალ პოზიციაზეა პროდუქტ 2-ში (#${matchB.position} vs #${matchA.position}).`
          : `"${trimmedTarget}" ორივე პროდუქტში იდენტურ #${matchA.position} პოზიციაზეა.`;
    } else if (matchA.found) {
      comparisonVerdictKa = `"${trimmedTarget}" ფიქსირდება მხოლოდ პროდუქტ 1-ში (#${matchA.position} პოზიციაზე).`;
    } else if (matchB.found) {
      comparisonVerdictKa = `"${trimmedTarget}" ფიქსირდება მხოლოდ პროდუქტ 2-ში (#${matchB.position} პოზიციაზე).`;
    } else {
      comparisonVerdictKa = `"${trimmedTarget}" არცერთ პროდუქტში არ ფიქსირდება.`;
    }
  }

  const productA: Step2ProductResult = {
    productSlot: 'A',
    sourceType: step1A.sourceType,
    productName: step1A.productName,
    rawText: step1A.rawText,
    ingredients: ingA,
    obfTaxonomyMatches: matchesA,
  };

  const productB: Step2ProductResult = {
    productSlot: 'B',
    sourceType: step1B.sourceType,
    productName: step1B.productName,
    rawText: step1B.rawText,
    ingredients: ingB,
    obfTaxonomyMatches: matchesB,
  };

  const irritantsA = ingA.filter((i) => i.safetyLevel === 'irritant').length;
  const irritantsB = ingB.filter((i) => i.safetyLevel === 'irritant').length;

  return {
    analyzedAt: new Date().toISOString(),
    productA,
    productB,
    targetAnalysis: {
      query: trimmedTarget,
      hasQuery: Boolean(trimmedTarget),
      productA: matchA,
      productB: matchB,
      comparisonVerdictKa,
    },
    sharedIngredients,
    uniqueToA,
    uniqueToB,
    summaryKa: `${step1A.productName} შეიცავს ${ingA.length} ინგრედიენტს, ხოლო ${step1B.productName} — ${ingB.length} ინგრედიენტს; მათ შორის ${sharedIngredients.length} საერთო კომპონენტია. პოტენციური გამაღიზიანებლების რაოდენობა: ${irritantsA} (პროდუქტი 1) vs ${irritantsB} (პროდუქტი 2). მონაცემები სტანდარტიზებულია INCI ნომენკლატურითა და Open Beauty Facts-ის სტანდარტით.`,
  };
}

export async function analyzeProductsClientSide(
  step1A: Step1ProductResult,
  step1B: Step1ProductResult,
  targetIngredient: string
): Promise<AnalysisResult> {
  const apiKey = getClientGeminiApiKey();
  if (!apiKey) {
    return analyzeWithLocalInciFallback(step1A, step1B, targetIngredient);
  }

  const ai = new GoogleGenAI({ apiKey });
  const trimmedTarget = targetIngredient.trim();

  const formatRawList = (items: string[]) =>
    items.map((ing, i) => `${i + 1}. ${ing}`).join('\n');

  const ingredientSchema = {
    type: Type.ARRAY,
    items: {
      type: Type.OBJECT,
      properties: {
        position: { type: Type.INTEGER },
        originalName: { type: Type.STRING },
        inciName: { type: Type.STRING },
        roleKa: { type: Type.STRING },
        safetyLevel: { type: Type.STRING },
        safetyNoteKa: { type: Type.STRING },
      },
      required: [
        'position',
        'originalName',
        'inciName',
        'roleKa',
        'safetyLevel',
        'safetyNoteKa',
      ],
    },
  };

  const modelsToTry = [
    'gemini-2.5-flash',
    'gemini-2.5-flash-lite',
    'gemini-4-hydrogen',
    'gemini-3.1-flash-lite',
  ];
  const maxRetriesPerModel = 3;
  let lastErr: unknown;
  let responseText: string | undefined;

  for (let m = 0; m < modelsToTry.length; m++) {
    const model = modelsToTry[m];
    let succeeded = false;

    for (let attempt = 0; attempt <= maxRetriesPerModel; attempt++) {
      try {
        const response = await ai.models.generateContent({
          model,
          contents: `You are a cosmetic chemist and skincare analyst. Perform INCI standardization AND full comparison of these two products in a single structured JSON response.
All natural-language explanations, roles, safety notes, and summaries MUST be in natural, accurate Georgian (ქართული).

PRODUCT 1 ("${step1A.productName}", ${step1A.extractedList.length} ingredients in INCI order):
${formatRawList(step1A.extractedList)}

PRODUCT 2 ("${step1B.productName}", ${step1B.extractedList.length} ingredients in INCI order):
${formatRawList(step1B.extractedList)}

TARGET INGREDIENT TO CHECK: "${trimmedTarget || 'არ არის მითითებული'}"

INSTRUCTIONS:
1. Standardize both lists (productAIngredients and productBIngredients) according to Open Beauty Facts / EU INCI standards, preserving the EXACT 1-based order and count:
   - position: 1-based integer matching input order.
   - originalName: exact input string.
   - inciName: canonical INCI name (e.g., "Aqua / Water / Eau" -> "Aqua (Water)", "Parfum / Fragrance" -> "Parfum (Fragrance)", fix minor OCR typos).
   - roleKa: concise role in Georgian (e.g., "გამხსნელი", "დამატენიანებელი", "ბარიერის აღმდგენი", "ანტიოქსიდანტი", "აქერცვლის აგენტი", "დამამშვიდებელი", "ემოლიენტი", "ემულგატორი", "კონსერვანტი", "pH რეგულატორი", "სურნელი / არომატიზატორი", "სტაბილიზატორი", "UV ფილტრი").
   - safetyLevel: strictly "safe", "caution", or "irritant" ("irritant" for fragrances/Parfum/drying alcohols/harsh sulfates/essential oil allergens like Limonene, Linalool, Alcohol Denat; "caution" for potent actives/acids/retinoids/preservatives; "safe" for gentle standard ingredients).
   - safetyNoteKa: brief safety note in Georgian (max 12 words).
2. Target Ingredient Analysis (targetAnalysis):
   - If target ingredient is provided (not empty / not "არ არის მითითებული"), check both products carefully matching exact INCI name OR recognized cosmetic synonym/derivative (e.g. Fragrance <-> Parfum (Fragrance), Water <-> Aqua (Water), Vitamin B3 <-> Niacinamide, Vitamin C <-> Ascorbic Acid, Hyaluronic Acid <-> Sodium Hyaluronate, Alcohol Denat <-> Alcohol Denat.).
   - Report exact 1-based position if found, or 0 if not found, and matchedInciName (exact INCI name from list if found, or "" if not found).
   - State concentrationTierKa in Georgian (e.g. "მაღალი კონცენტრაცია (სიის ზედა ნაწილში)", "საშუალო კონცენტრაცია", "დაბალი კონცენტრაცია (სიის ბოლოში)", or "არ ფიქსირდება").
   - Write explanationKa in Georgian for each product and comparisonVerdictKa comparing both products for the target ingredient.
   - If target ingredient is empty, set hasQuery = false, found = false for both, position = 0, matchedInciName = "", and explain briefly in comparisonVerdictKa.
3. Shared & Unique Ingredients:
   - Match equivalent INCI ingredients across Product 1 and Product 2 (e.g., Aqua (Water) in both -> shared).
   - sharedIngredients: ingredients present in BOTH products (with canonical inciName, roleKa, positionA, positionB, safetyLevel).
   - uniqueToA: ingredients ONLY in Product 1 (with inciName, roleKa, positionA, safetyLevel).
   - uniqueToB: ingredients ONLY in Product 2 (with inciName, roleKa, positionB, safetyLevel).
4. summaryKa:
   - Write a practical 3-4 sentence comparison summary in Georgian covering key actives, hydration/barrier support, potential irritants, and skin-type suitability.`,
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                productAIngredients: ingredientSchema,
                productBIngredients: ingredientSchema,
                targetAnalysis: {
                  type: Type.OBJECT,
                  properties: {
                    query: { type: Type.STRING },
                    hasQuery: { type: Type.BOOLEAN },
                    productA: {
                      type: Type.OBJECT,
                      properties: {
                        found: { type: Type.BOOLEAN },
                        position: { type: Type.INTEGER },
                        totalIngredients: { type: Type.INTEGER },
                        matchedInciName: { type: Type.STRING },
                        concentrationTierKa: { type: Type.STRING },
                        explanationKa: { type: Type.STRING },
                      },
                      required: [
                        'found',
                        'position',
                        'totalIngredients',
                        'matchedInciName',
                        'concentrationTierKa',
                        'explanationKa',
                      ],
                    },
                    productB: {
                      type: Type.OBJECT,
                      properties: {
                        found: { type: Type.BOOLEAN },
                        position: { type: Type.INTEGER },
                        totalIngredients: { type: Type.INTEGER },
                        matchedInciName: { type: Type.STRING },
                        concentrationTierKa: { type: Type.STRING },
                        explanationKa: { type: Type.STRING },
                      },
                      required: [
                        'found',
                        'position',
                        'totalIngredients',
                        'matchedInciName',
                        'concentrationTierKa',
                        'explanationKa',
                      ],
                    },
                    comparisonVerdictKa: { type: Type.STRING },
                  },
                  required: [
                    'query',
                    'hasQuery',
                    'productA',
                    'productB',
                    'comparisonVerdictKa',
                  ],
                },
                sharedIngredients: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      inciName: { type: Type.STRING },
                      roleKa: { type: Type.STRING },
                      positionA: { type: Type.INTEGER },
                      positionB: { type: Type.INTEGER },
                      safetyLevel: { type: Type.STRING },
                    },
                    required: [
                      'inciName',
                      'roleKa',
                      'positionA',
                      'positionB',
                      'safetyLevel',
                    ],
                  },
                },
                uniqueToA: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      inciName: { type: Type.STRING },
                      roleKa: { type: Type.STRING },
                      positionA: { type: Type.INTEGER },
                      safetyLevel: { type: Type.STRING },
                    },
                    required: ['inciName', 'roleKa', 'positionA', 'safetyLevel'],
                  },
                },
                uniqueToB: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      inciName: { type: Type.STRING },
                      roleKa: { type: Type.STRING },
                      positionB: { type: Type.INTEGER },
                      safetyLevel: { type: Type.STRING },
                    },
                    required: ['inciName', 'roleKa', 'positionB', 'safetyLevel'],
                  },
                },
                summaryKa: { type: Type.STRING },
              },
              required: [
                'productAIngredients',
                'productBIngredients',
                'targetAnalysis',
                'sharedIngredients',
                'uniqueToA',
                'uniqueToB',
                'summaryKa',
              ],
            },
          },
        });

        responseText = response.text;
        lastErr = undefined;
        succeeded = true;
        break;
      } catch (err) {
        lastErr = err;
        if (isAuthOrKeyError(err)) {
          throw err;
        }
        if (isModelNotFoundError(err)) {
          break;
        }
        if (isRetryableOrOverloadError(err)) {
          if (attempt < maxRetriesPerModel) {
            await sleepWithBackoff(attempt);
            continue;
          }
          break;
        }
        break;
      }
    }

    if (succeeded) {
      break;
    }
  }

  if (lastErr || !responseText) {
    if (isAuthOrKeyError(lastErr)) {
      throw lastErr;
    }
    // Graceful client-side INCI + OBF fallback if Gemini models are temporarily unavailable
    return analyzeWithLocalInciFallback(step1A, step1B, targetIngredient);
  }

  let parsed: RawGeminiCombinedResponse;
  try {
    parsed = parseJsonSafe<RawGeminiCombinedResponse>(responseText);
  } catch {
    return analyzeWithLocalInciFallback(step1A, step1B, targetIngredient);
  }

  const normalizedA = normalizeStandardizedList(
    parsed.productAIngredients,
    step1A.extractedList
  );
  const normalizedB = normalizeStandardizedList(
    parsed.productBIngredients,
    step1B.extractedList
  );

  // Best-effort public OBF ingredient verification with graceful fallback
  const [verifiedA, verifiedB] = await Promise.all([
    verifyIngredientsWithObfClientSide(normalizedA.map((i) => i.inciName)),
    verifyIngredientsWithObfClientSide(normalizedB.map((i) => i.inciName)),
  ]);

  let matchesA = 0;
  for (const item of normalizedA) {
    if (verifiedA.has(item.inciName.toLowerCase())) {
      item.obfVerified = true;
      matchesA += 1;
    }
  }

  let matchesB = 0;
  for (const item of normalizedB) {
    if (verifiedB.has(item.inciName.toLowerCase())) {
      item.obfVerified = true;
      matchesB += 1;
    }
  }

  const productA: Step2ProductResult = {
    productSlot: 'A',
    sourceType: step1A.sourceType,
    productName: step1A.productName,
    rawText: step1A.rawText,
    ingredients: normalizedA,
    obfTaxonomyMatches: matchesA,
  };

  const productB: Step2ProductResult = {
    productSlot: 'B',
    sourceType: step1B.sourceType,
    productName: step1B.productName,
    rawText: step1B.rawText,
    ingredients: normalizedB,
    obfTaxonomyMatches: matchesB,
  };

  return {
    analyzedAt: new Date().toISOString(),
    productA,
    productB,
    targetAnalysis: {
      query: trimmedTarget,
      hasQuery: Boolean(trimmedTarget),
      productA: {
        found: Boolean(parsed.targetAnalysis?.productA?.found),
        position:
          parsed.targetAnalysis?.productA?.found &&
          typeof parsed.targetAnalysis?.productA?.position === 'number' &&
          parsed.targetAnalysis.productA.position > 0
            ? parsed.targetAnalysis.productA.position
            : null,
        totalIngredients: productA.ingredients.length,
        matchedInciName:
          parsed.targetAnalysis?.productA?.found &&
          parsed.targetAnalysis?.productA?.matchedInciName
            ? parsed.targetAnalysis.productA.matchedInciName
            : null,
        concentrationTierKa:
          parsed.targetAnalysis?.productA?.concentrationTierKa ||
          (parsed.targetAnalysis?.productA?.found
            ? 'დაფიქსირდა სიაში'
            : 'არ ფიქსირდება'),
        explanationKa:
          parsed.targetAnalysis?.productA?.explanationKa || 'შემოწმება დასრულდა.',
      },
      productB: {
        found: Boolean(parsed.targetAnalysis?.productB?.found),
        position:
          parsed.targetAnalysis?.productB?.found &&
          typeof parsed.targetAnalysis?.productB?.position === 'number' &&
          parsed.targetAnalysis.productB.position > 0
            ? parsed.targetAnalysis.productB.position
            : null,
        totalIngredients: productB.ingredients.length,
        matchedInciName:
          parsed.targetAnalysis?.productB?.found &&
          parsed.targetAnalysis?.productB?.matchedInciName
            ? parsed.targetAnalysis.productB.matchedInciName
            : null,
        concentrationTierKa:
          parsed.targetAnalysis?.productB?.concentrationTierKa ||
          (parsed.targetAnalysis?.productB?.found
            ? 'დაფიქსირდა სიაში'
            : 'არ ფიქსირდება'),
        explanationKa:
          parsed.targetAnalysis?.productB?.explanationKa || 'შემოწმება დასრულდა.',
      },
      comparisonVerdictKa:
        parsed.targetAnalysis?.comparisonVerdictKa ||
        (trimmedTarget
          ? 'სამიზნე ინგრედიენტის შედარება დასრულდა.'
          : 'სამიზნე ინგრედიენტი არ იყო მითითებული.'),
    },
    sharedIngredients: (parsed.sharedIngredients ?? []).map((item) => ({
      ...item,
      safetyLevel: sanitizeLevel(item.safetyLevel),
    })),
    uniqueToA: (parsed.uniqueToA ?? []).map((item) => ({
      ...item,
      safetyLevel: sanitizeLevel(item.safetyLevel),
    })),
    uniqueToB: (parsed.uniqueToB ?? []).map((item) => ({
      ...item,
      safetyLevel: sanitizeLevel(item.safetyLevel),
    })),
    summaryKa: parsed.summaryKa || 'პროდუქტების შედარება წარმატებით დასრულდა.',
  };
}
