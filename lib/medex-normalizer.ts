export interface NormalizedStrengthResult {
  display: string | null;
  normalized: string | null;
}

export interface SafetyRules {
  renalCaution: boolean;
  hepaticCaution: boolean;
  asthmaCaution: boolean;
  pregnancyCaution: boolean;
  pediatricCaution: boolean;
  maxDailyDoseMg: number | null;
}

export interface GenericCsvRow {
  'generic id'?: string;
  'generic name'?: string;
  slug?: string;
  'monograph link'?: string;
  'drug class'?: string;
  indication?: string;
  'indication description'?: string;
  'therapeutic class description'?: string;
  'pharmacology description'?: string;
  'dosage & administration description'?: string;
  'interaction description'?: string;
  'contraindications description'?: string;
  'side effects description'?: string;
  'pregnancy & lactation description'?: string;
}

export interface MedicineCsvRow {
  'brand id'?: string;
  'brand name'?: string;
  type?: string;
  slug?: string;
  'dosage form'?: string;
  generic?: string;
  strength?: string;
  manufacturer?: string;
  'package container'?: string;
  'Package Size'?: string;
}

export interface GenericInsertRecord {
  id?: number;
  generic_name: string;
  slug: string | null;
  monograph_link: string | null;
  drug_class: string | null;
  indication: string | null;
  indication_description: string | null;
  therapeutic_class_description: string | null;
  pharmacology_description: string | null;
  dosage_description: string | null;
  interaction_description: string | null;
  contraindications_description: string | null;
  side_effects_description: string | null;
  pregnancy_lactation_description: string | null;
  off_label_uses: string[];
  safety_rules: SafetyRules;
}

export interface BrandInsertRecord {
  brand_id_external: number | null;
  brand_name: string;
  medicine_type: string;
  slug: string | null;
  generic_id: number | null;
  generic_name_raw: string;
  strength: string | null;
  strength_normalized: string | null;
  dosage_form: string | null;
  manufacturer: string | null;
  package_container: string | null;
  package_size: string | null;
}

/**
 * Normalizes messy pharmaceutical dosage strength strings from Bangladesh MedEx/Kaggle data.
 * Example:
 *  "500mg"      -> { display: "500 mg", normalized: "500mg" }
 *  "500 MG"     -> { display: "500 mg", normalized: "500mg" }
 *  "20 mg+160 mg" -> { display: "20 mg + 160 mg", normalized: "20mg+160mg" }
 *  "100 mg/5 ml" -> { display: "100 mg/5 ml", normalized: "100mg/5ml" }
 */
export function normalizeStrength(raw?: string | null): NormalizedStrengthResult {
  if (!raw) {
    return { display: null, normalized: null };
  }

  const trimmed = raw.trim();
  if (!trimmed || trimmed.toLowerCase() === 'n/a' || trimmed === '-') {
    return { display: null, normalized: null };
  }

  // Standardized units in lowercase
  const standardizedUnits = trimmed
    .replace(/\b(MG|Mg)\b/g, 'mg')
    .replace(/\b(MCG|Mcg)\b/g, 'mcg')
    .replace(/\b(GM|Gm|G)\b/g, 'g')
    .replace(/\b(ML|Ml)\b/g, 'ml')
    .replace(/\b(IU|Iu)\b/g, 'IU')
    .replace(/(\d+(?:\.\d+)?)\s*(mg|mcg|g|ml|iu|%)\b/gi, (_, num: string, unit: string) => {
      const cleanUnit = unit.toLowerCase() === 'iu' ? 'IU' : unit.toLowerCase();
      return `${num} ${cleanUnit}`;
    })
    .replace(/\s*\+\s*/g, ' + ')
    .replace(/\s*\/\s*/g, '/')
    .replace(/\s+/g, ' ')
    .trim();

  const normalized = standardizedUnits.toLowerCase().replace(/\s+/g, '');

  return {
    display: standardizedUnits,
    normalized,
  };
}

/**
 * Infers structured clinical safety flags from monograph text for deterministic biomarker cross-checks.
 */
export function deriveSafetyRules(row: GenericCsvRow): SafetyRules {
  const combinedText = [
    row['generic name'] || '',
    row['drug class'] || '',
    row['contraindications description'] || '',
    row['side effects description'] || '',
    row['dosage & administration description'] || '',
    row['pregnancy & lactation description'] || '',
  ]
    .join(' ')
    .toLowerCase();

  const renalCaution =
    /renal impairment|kidney|creatinine|egfr|nephrotox|dialysis/.test(combinedText);
  const hepaticCaution =
    /hepatic impairment|liver|sgpt|alt|cirrhosis|hepatotox|jaundice/.test(combinedText);
  const asthmaCaution =
    /asthma|bronchospasm|nsaid|non-steroidal|copd/.test(combinedText);
  const pregnancyCaution =
    /contraindicated in pregnancy|category d|category x|teratogenic|avoid during pregnancy/.test(
      combinedText
    );
  const pediatricCaution =
    /not recommended in children|contraindicated in children|under 12 years|pediatric caution/.test(
      combinedText
    );

  let maxDailyDoseMg: number | null = null;
  const maxMatch = combinedText.match(/maximum(?:\s+daily)?\s+dose[:\s]+(\d{2,4})\s*mg/i);
  if (maxMatch && maxMatch[1]) {
    maxDailyDoseMg = Number.parseInt(maxMatch[1], 10);
  } else if ((row['generic name'] || '').toLowerCase().includes('paracetamol')) {
    maxDailyDoseMg = 4000;
  }

  return {
    renalCaution,
    hepaticCaution,
    asthmaCaution,
    pregnancyCaution,
    pediatricCaution,
    maxDailyDoseMg,
  };
}

function cleanNullableText(val?: string | null): string | null {
  if (!val) return null;
  const trimmed = val.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * Transforms a Kaggle generic.csv row into a strongly-typed Supabase `generics` insert record.
 */
export function transformGenericRow(row: GenericCsvRow): GenericInsertRecord | null {
  const genericName = cleanNullableText(row['generic name']);
  if (!genericName) {
    return null;
  }

  const rawId = row['generic id'] ? Number.parseInt(row['generic id'].trim(), 10) : NaN;
  const safetyRules = deriveSafetyRules(row);

  return {
    ...(Number.isFinite(rawId) && rawId > 0 ? { id: rawId } : {}),
    generic_name: genericName,
    slug: cleanNullableText(row.slug),
    monograph_link: cleanNullableText(row['monograph link']),
    drug_class: cleanNullableText(row['drug class']),
    indication: cleanNullableText(row.indication),
    indication_description: cleanNullableText(row['indication description']),
    therapeutic_class_description: cleanNullableText(row['therapeutic class description']),
    pharmacology_description: cleanNullableText(row['pharmacology description']),
    dosage_description: cleanNullableText(row['dosage & administration description']),
    interaction_description: cleanNullableText(row['interaction description']),
    contraindications_description: cleanNullableText(row['contraindications description']),
    side_effects_description: cleanNullableText(row['side effects description']),
    pregnancy_lactation_description: cleanNullableText(row['pregnancy & lactation description']),
    off_label_uses: [],
    safety_rules: safetyRules,
  };
}

/**
 * Transforms a Kaggle medicine.csv row into a strongly-typed Supabase `brands` insert record.
 */
export function transformMedicineRow(
  row: MedicineCsvRow,
  genericNameToIdMap: Map<string, number>
): BrandInsertRecord | null {
  const brandName = cleanNullableText(row['brand name']);
  const genericRaw = cleanNullableText(row.generic);
  if (!brandName || !genericRaw) {
    return null;
  }

  const rawBrandId = row['brand id'] ? Number.parseInt(row['brand id'].trim(), 10) : NaN;
  const { display, normalized } = normalizeStrength(row.strength);
  const matchedGenericId = genericNameToIdMap.get(genericRaw.toLowerCase()) ?? null;

  const packageContainer = cleanNullableText(row['package container']);
  const packageSize = cleanNullableText(row['Package Size']);
  const combinedContainer =
    packageContainer && packageSize
      ? `${packageContainer} (${packageSize})`
      : packageContainer || packageSize;

  return {
    brand_id_external: Number.isFinite(rawBrandId) && rawBrandId > 0 ? rawBrandId : null,
    brand_name: brandName,
    medicine_type: cleanNullableText(row.type)?.toLowerCase() || 'allopathic',
    slug: cleanNullableText(row.slug),
    generic_id: matchedGenericId,
    generic_name_raw: genericRaw,
    strength: display,
    strength_normalized: normalized,
    dosage_form: cleanNullableText(row['dosage form']),
    manufacturer: cleanNullableText(row.manufacturer),
    package_container: combinedContainer,
    package_size: packageSize,
  };
}

/**
 * Computes PostgreSQL pg_trgm equivalent trigram similarity between two strings (0.0 to 1.0).
 * Used for deterministic offline/unit test verification of fuzzy doctor handwriting queries.
 */
export function computeTrigramSimilarity(a: string, b: string): number {
  const cleanA = `  ${a.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()} `;
  const cleanB = `  ${b.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()} `;

  if (cleanA.trim().length === 0 || cleanB.trim().length === 0) {
    return 0;
  }
  if (cleanA === cleanB) {
    return 1;
  }

  const trigramsA = new Set<string>();
  const trigramsB = new Set<string>();

  for (let i = 0; i <= cleanA.length - 3; i++) {
    trigramsA.add(cleanA.slice(i, i + 3));
  }
  for (let i = 0; i <= cleanB.length - 3; i++) {
    trigramsB.add(cleanB.slice(i, i + 3));
  }

  let intersection = 0;
  for (const tri of trigramsA) {
    if (trigramsB.has(tri)) {
      intersection++;
    }
  }

  const union = trigramsA.size + trigramsB.size - intersection;
  return union === 0 ? 0 : Number((intersection / union).toFixed(4));
}

/**
 * Decodes named and numeric HTML entities (including double-encoded sequences like `&amp;lt;div&amp;gt;`).
 */
function decodeHtmlEntitiesOnce(input: string): string {
  return input
    .replace(/&nbsp;|&#160;|&#xA0;/gi, ' ')
    .replace(/&amp;|&#38;|&#x26;/gi, '&')
    .replace(/&lt;|&#60;|&#x3C;/gi, '<')
    .replace(/&gt;|&#62;|&#x3E;/gi, '>')
    .replace(/&quot;|&#34;|&#x22;/gi, '"')
    .replace(/&apos;|&#39;|&#x27;|&rsquo;|&lsquo;/gi, "'")
    .replace(/&rdquo;|&ldquo;/gi, '"')
    .replace(/&ndash;|&#8211;/gi, '–')
    .replace(/&mdash;|&#8212;/gi, '—')
    .replace(/&bull;|&#8226;/gi, '·')
    .replace(/&deg;|&#176;/gi, '°')
    .replace(/&micro;|&#181;/gi, 'µ')
    .replace(/&plusmn;|&#177;/gi, '±')
    .replace(/&ge;|&#8805;/gi, '≥')
    .replace(/&le;|&#8804;/gi, '≤')
    .replace(/&#(\d+);/g, (_, dec: string) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : ' ';
    })
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex: string) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : ' ';
    });
}

/**
 * Strips all HTML tags, double-encoded HTML entities, MedEx `.ac-body` markup,
 * and dangling HTML attribute fragments from any clinical or monograph string.
 */
export function sanitizeClinicalText(raw?: unknown, maxLength = 0): string {
  if (raw === null || raw === undefined) return '';
  let text = String(raw).trim();
  if (!text) return '';

  // Decode up to 3 passes for double/triple-escaped HTML from CSV imports
  for (let pass = 0; pass < 3; pass++) {
    const decoded = decodeHtmlEntitiesOnce(text);
    if (decoded === text) break;
    text = decoded;
  }

  // Convert block/break tags to sentence boundaries before stripping tags
  text = text
    .replace(/<br\s*\/?>/gi, '. ')
    .replace(/<\/(p|div|li|ul|ol|h[1-6]|tr|td|th|section|article|blockquote)>/gi, '. ')
    .replace(/<(li|p|div|h[1-6]|tr)\b[^>]*>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    // Strip truncated/dangling opening or closing HTML tags
    .replace(/<\/?[a-z][a-z0-9-]*(\s+[^>]*)?$/gi, ' ')
    .replace(/^[^<]*>/g, ' ')
    // Strip stray HTML attributes if a tag bracket was malformed
    .replace(/\b(?:class|id|style|href|target|rel|data-[a-z-]+)\s*=\s*["'][^"']*["']/gi, ' ')
    .replace(/\s+/g, ' ')
    .replace(/\s*\.\s*\./g, '.')
    .replace(/\.\s*,/g, ',')
    .replace(/^\s*[.·,;:-]+\s*/, '')
    .trim();

  if (maxLength > 0 && text.length > maxLength) {
    const sliced = text.slice(0, maxLength);
    const lastPeriod = Math.max(sliced.lastIndexOf('. '), sliced.lastIndexOf('। '));
    if (lastPeriod > maxLength * 0.5) {
      return sliced.slice(0, lastPeriod + 1).trim();
    }
    const lastSpace = sliced.lastIndexOf(' ');
    return `${(lastSpace > 0 ? sliced.slice(0, lastSpace) : sliced).trim()}…`;
  }

  return text;
}

/**
 * Checks whether a string contains Bengali Unicode characters.
 */
export function containsBangla(text?: string | null): boolean {
  if (!text) return false;
  return /[\u0980-\u09FF]/.test(text);
}

/**
 * Ensures Bangla clinical fields never display raw HTML tags or uncontextualized English dumps.
 */
export function formatBanglaClinicalText(
  rawText: unknown,
  fallbackBn: string,
  prefixBn?: string
): string {
  const cleaned = sanitizeClinicalText(rawText, 280);
  if (!cleaned) return fallbackBn;
  if (containsBangla(cleaned)) {
    return cleaned;
  }
  if (prefixBn) {
    return `${prefixBn} (${cleaned})`;
  }
  return `${fallbackBn} (${cleaned})`;
}

const CLINICAL_TAG_BN_MAP: Record<string, string> = {
  gastric: 'গ্যাস্ট্রিক',
  'gastric/ulcer': 'গ্যাস্ট্রিক ও আলসার',
  hypertension: 'উচ্চ রক্তচাপ',
  'high bp': 'উচ্চ রক্তচাপ',
  'type-2 diabetes': 'ডায়াবেটিস',
  diabetes: 'ডায়াবেটিস',
  asthma: 'অ্যাজমা',
  'ckd stage 2': 'কিডনি সমস্যা',
  'kidney issue': 'কিডনি সমস্যা',
  penicillin: 'পেনিসিলিন',
  'penicillin / amoxicillin': 'পেনিসিলিন',
  'sulfa drugs': 'সালফা ড্রাগ',
  sulfa: 'সালফা ড্রাগ',
  aspirin: 'ব্যথার ঔষধ (NSAIDs)',
  'nsaids (naproxen / ibuprofen)': 'ব্যথার ঔষধ (NSAIDs)',
};

export function translateClinicalTag(
  tag: string,
  language: 'bn' | 'en'
): string {
  const cleaned = sanitizeClinicalText(tag, 60);
  if (language !== 'bn') return cleaned;
  const mapped = CLINICAL_TAG_BN_MAP[cleaned.toLowerCase()];
  return mapped || cleaned;
}


