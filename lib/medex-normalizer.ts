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
 * Produces phonetic canonical forms for a medicine name or search query so pronunciation-driven
 * spelling confusions (e.g. K/C, S/C, G/J/Z, X/KS, PH/F, Y/I, vowel swaps, double consonants)
 * map to identical or near-identical representations.
 */
export function toPhoneticMedicineForms(raw: string): {
  clean: string;
  hardK: string;
  softS: string;
  vowelNeutral: string;
} {
  const clean = (raw || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')
    .trim();

  if (!clean) {
    return { clean: '', hardK: '', softS: '', vowelNeutral: '' };
  }

  const base = clean
    .replace(/ph/g, 'f')
    .replace(/ck/g, 'k')
    .replace(/qu/g, 'k')
    .replace(/q/g, 'k')
    .replace(/x/g, 'ks')
    .replace(/bh/g, 'v')
    .replace(/z/g, 'j')
    .replace(/g([eiy])/g, 'j$1')
    .replace(/y/g, 'i')
    .replace(/ee/g, 'i')
    .replace(/oo/g, 'u')
    .replace(/([a-z])\1+/g, '$1');

  // Form 1: All C treated as K (handles Seclo <-> Seklo, Comet <-> Komet, Coralcal <-> Koralkal, Rolac <-> Rolak)
  const hardK = base
    .replace(/ch/g, 'k')
    .replace(/c/g, 'k')
    .replace(/([a-z])\1+/g, '$1');

  // Form 2: Soft C (ce, ci, cy) treated as S, other C treated as K (handles Ace <-> Ase, Cef-3 <-> Sef-3, Paracetamol <-> Parasitamol)
  const softS = base
    .replace(/c([eiy])/g, 's$1')
    .replace(/ch/g, 's')
    .replace(/c/g, 'k')
    .replace(/([a-z])\1+/g, '$1');

  // Form 3: Vowel-neutral skeleton on softS/hardK (handles Sargel <-> Sergel, Munas <-> Monas, Amiril <-> Amaryl)
  const vowelNeutral = softS
    .replace(/[aeiou]+/g, 'a')
    .replace(/([a-z])\1+/g, '$1');

  return { clean, hardK, softS, vowelNeutral };
}

/**
 * Computes Damerau-Levenshtein (optimal string alignment) similarity (0.0 to 1.0)
 * to handle single-letter typos, omissions, insertions, and adjacent transpositions.
 */
export function computeEditSimilarity(a: string, b: string): number {
  const s1 = a.toLowerCase().replace(/[^a-z0-9]+/g, '').trim();
  const s2 = b.toLowerCase().replace(/[^a-z0-9]+/g, '').trim();

  if (!s1 || !s2) return 0;
  if (s1 === s2) return 1;

  const len1 = s1.length;
  const len2 = s2.length;
  const maxLen = Math.max(len1, len2);

  const dp: number[][] = Array.from({ length: len1 + 1 }, () =>
    new Array<number>(len2 + 1).fill(0)
  );

  for (let i = 0; i <= len1; i++) dp[i][0] = i;
  for (let j = 0; j <= len2; j++) dp[0][j] = j;

  for (let i = 1; i <= len1; i++) {
    for (let j = 1; j <= len2; j++) {
      const cost = s1[i - 1] === s2[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
      if (
        i > 1 &&
        j > 1 &&
        s1[i - 1] === s2[j - 2] &&
        s1[i - 2] === s2[j - 1]
      ) {
        dp[i][j] = Math.min(dp[i][j], dp[i - 2][j - 2] + 1);
      }
    }
  }

  const dist = dp[len1][len2];
  return Number(Math.max(0, 1 - dist / maxLen).toFixed(4));
}

function rawTrigramSimilarity(a: string, b: string): number {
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
 * Computes PostgreSQL pg_trgm equivalent trigram similarity between two strings (0.0 to 1.0),
 * enhanced with phonetic normalization so K/C, S/C, G/J/Z, X/KS, and PH/F confusions score accurately.
 */
export function computeTrigramSimilarity(a: string, b: string): number {
  const rawScore = rawTrigramSimilarity(a, b);
  if (rawScore === 1) return 1;

  const formsA = toPhoneticMedicineForms(a);
  const formsB = toPhoneticMedicineForms(b);
  if (!formsA.clean || !formsB.clean) return 0;

  if (
    formsA.hardK === formsB.hardK ||
    formsA.softS === formsB.softS
  ) {
    return 0.94;
  }

  const hardKTrigram = rawTrigramSimilarity(formsA.hardK, formsB.hardK);
  const softSTrigram = rawTrigramSimilarity(formsA.softS, formsB.softS);
  const bestPhoneticTrigram = Math.max(hardKTrigram, softSTrigram);

  return Number(Math.max(rawScore, bestPhoneticTrigram * 0.95).toFixed(4));
}

/**
 * Generates alternative phonetic spelling variants for a search query so database `ILIKE`
 * and `match_bd_medicine` RPC queries can retrieve candidates when the user swaps K/C, S/C, J/G/Z, PH/F, or KS/X.
 */
export function generateMedicineSearchVariants(rawQuery: string): string[] {
  const trimmed = (rawQuery || '').trim();
  if (!trimmed) return [];

  const baseToken = trimmed
    .toLowerCase()
    .replace(/\b\d+\s*(?:mg|mcg|g|ml|iu)\b/gi, '')
    .replace(/[^a-z0-9\s-]+/g, ' ')
    .trim();

  const variants = new Set<string>([trimmed.toLowerCase()]);
  if (baseToken && baseToken.length >= 2) {
    variants.add(baseToken);
  }

  const seed = baseToken || trimmed.toLowerCase();
  if (seed.length >= 2) {
    // K <-> C swaps (Seklo -> Seclo, Komet -> Comet, Koralkal -> Coralcal, Cetorolac -> Ketorolac)
    if (seed.includes('k')) {
      variants.add(seed.replace(/k/g, 'c'));
      variants.add(seed.replace(/^k/, 'c'));
    }
    if (seed.includes('c')) {
      variants.add(seed.replace(/c/g, 'k'));
      variants.add(seed.replace(/c([eiy])/g, 's$1'));
    }
    // S <-> C swaps before e/i/y or at start (Sef -> Cef, Ase -> Ace, Siprocin -> Ciprocin)
    if (seed.includes('s')) {
      variants.add(seed.replace(/s([eiy])/g, 'c$1'));
      variants.add(seed.replace(/^s/, 'c'));
      variants.add(seed.replace(/se$/, 'ce'));
    }
    // J <-> G / Z swaps (Serjel -> Sergel, Jimax -> Zimax)
    if (seed.includes('j')) {
      variants.add(seed.replace(/j/g, 'g'));
      variants.add(seed.replace(/j/g, 'z'));
    }
    if (seed.includes('g')) {
      variants.add(seed.replace(/g/g, 'j'));
      variants.add(seed.replace(/g/g, 'z'));
    }
    if (seed.includes('z')) {
      variants.add(seed.replace(/z/g, 'j'));
    }
    // KS / CS <-> X swaps (Makspro -> Maxpro, Fekso -> Fexo, Finiks -> Finix)
    if (/ks|cs/.test(seed)) {
      variants.add(seed.replace(/ks|cs/g, 'x'));
    }
    if (seed.includes('x')) {
      variants.add(seed.replace(/x/g, 'ks'));
    }
    // PH <-> F swaps (Phexo -> Fexo, Fylopen -> Phylopen)
    if (seed.includes('ph')) {
      variants.add(seed.replace(/ph/g, 'f'));
    } else if (seed.startsWith('f')) {
      variants.add(seed.replace(/^f/, 'ph'));
    }
    // I <-> Y swaps (Triptin -> Tryptin, Amaril -> Amaryl)
    if (seed.includes('i')) {
      variants.add(seed.replace(/i/, 'y'));
      variants.add(seed.replace(/i([a-z])$/, 'y$1'));
    }
    // First-syllable vowel swaps (Sargel -> Sergel, Munas -> Monas)
    if (/^([bcdfghjklmnpqrstvwxyz])a/.test(seed)) {
      variants.add(seed.replace(/^([bcdfghjklmnpqrstvwxyz])a/, '$1e'));
      variants.add(seed.replace(/^([bcdfghjklmnpqrstvwxyz])a/, '$1o'));
    }
    if (/^([bcdfghjklmnpqrstvwxyz])u/.test(seed)) {
      variants.add(seed.replace(/^([bcdfghjklmnpqrstvwxyz])u/, '$1o'));
    }
  }

  return Array.from(variants)
    .map((v) => v.replace(/[%_,()]/g, '').trim())
    .filter((v) => v.length >= 2)
    .slice(0, 6);
}

function scoreSingleFieldMatch(queryRaw: string, targetRaw: string): number {
  const qForms = toPhoneticMedicineForms(queryRaw);
  const tForms = toPhoneticMedicineForms(targetRaw);

  if (!qForms.clean || !tForms.clean) return 0;

  // 1. Exact alphanumeric match
  if (tForms.clean === qForms.clean) return 1.0;

  // 2. Exact prefix match
  if (tForms.clean.startsWith(qForms.clean)) return 0.97;

  // 3. Exact phonetic match (e.g. Seklo == Seclo, Komet == Comet, Serjel == Sergel, Makspro == Maxpro, Ase == Ace, Sef3 == Cef-3)
  if (
    tForms.hardK === qForms.hardK ||
    tForms.softS === qForms.softS
  ) {
    return 0.95;
  }

  // 4. Phonetic prefix match (e.g. Koralkal -> Coralcal-D, Sef -> Cef-3, Kamlos -> Camlosart)
  if (
    (qForms.hardK.length >= 2 && tForms.hardK.startsWith(qForms.hardK)) ||
    (qForms.softS.length >= 2 && tForms.softS.startsWith(qForms.softS))
  ) {
    return 0.91;
  }

  // 5. Vowel-neutral phonetic match (e.g. Sargel == Sergel, Munas == Monas, Amiril == Amaryl, Parasitamol == Paracetamol)
  if (
    qForms.vowelNeutral.length >= 4 &&
    (tForms.vowelNeutral === qForms.vowelNeutral ||
      tForms.vowelNeutral.startsWith(qForms.vowelNeutral))
  ) {
    return 0.89;
  }

  // 6. Direct substring match
  if (qForms.clean.length >= 3 && tForms.clean.includes(qForms.clean)) {
    return 0.85;
  }

  // 7. Phonetic substring match
  if (
    qForms.hardK.length >= 3 &&
    (tForms.hardK.includes(qForms.hardK) || tForms.softS.includes(qForms.softS))
  ) {
    return 0.82;
  }

  // 8. Combined edit-distance & trigram similarity on raw + phonetic forms
  const rawEdit = computeEditSimilarity(qForms.clean, tForms.clean);
  const hardKEdit = computeEditSimilarity(qForms.hardK, tForms.hardK);
  const softSEdit = computeEditSimilarity(qForms.softS, tForms.softS);
  const vowelEdit = computeEditSimilarity(
    qForms.vowelNeutral,
    tForms.vowelNeutral
  );
  const trigram = computeTrigramSimilarity(queryRaw, targetRaw);

  // Also compare against prefix of target when query is shorter than target (e.g. "Koralkal" vs "Coralcal-D")
  let prefixPhoneticScore = 0;
  if (qForms.hardK.length >= 3 && tForms.hardK.length > qForms.hardK.length) {
    const targetPrefixHardK = tForms.hardK.slice(0, qForms.hardK.length);
    const targetPrefixSoftS = tForms.softS.slice(0, qForms.softS.length);
    prefixPhoneticScore =
      Math.max(
        computeEditSimilarity(qForms.hardK, targetPrefixHardK),
        computeEditSimilarity(qForms.softS, targetPrefixSoftS)
      ) * 0.92;
  }

  const bestFuzzy = Math.max(
    rawEdit,
    hardKEdit * 0.96,
    softSEdit * 0.96,
    vowelEdit * 0.88,
    trigram,
    prefixPhoneticScore
  );

  return Number(bestFuzzy.toFixed(4));
}

export interface SearchableMedicineCandidate {
  brandName: string;
  genericName?: string | null;
  strength?: string | null;
  manufacturer?: string | null;
  indication?: string | null;
  indicationBn?: string | null;
  indicationEn?: string | null;
}

/**
 * Computes a unified relevance score (0.0 to 1.0) for a medicine against a user's search query,
 * handling spelling mistakes and pronunciation confusions (C/K, C/S, G/J/Z, X/KS, PH/F, Y/I, vowels).
 */
export function scoreMedicineSearchRelevance(
  rawQuery: string,
  med: SearchableMedicineCandidate
): number {
  const trimmedQuery = (rawQuery || '').trim();
  if (!trimmedQuery) return 1;

  // Separate optional strength token (e.g. "Seklo 20" -> nameQuery="Seklo", strengthToken="20")
  const strengthMatch = trimmedQuery.match(/\b(\d+(?:\.\d+)?)\s*(?:mg|mcg|g|ml|iu)?\b/i);
  const queryWithoutNumbers = trimmedQuery
    .replace(/\b\d+(?:\.\d+)?\s*(?:mg|mcg|g|ml|iu)?\b/gi, '')
    .trim();
  const effectiveNameQuery =
    queryWithoutNumbers.length >= 2 ? queryWithoutNumbers : trimmedQuery;

  const brandName = (med.brandName || '').trim();
  const genericName = (med.genericName || '').trim();

  // Score against full brand name and individual words of brand name
  let brandScore = Math.max(
    scoreSingleFieldMatch(trimmedQuery, brandName),
    scoreSingleFieldMatch(effectiveNameQuery, brandName)
  );
  const brandWords = brandName
    .split(/[\s+/()-]+/)
    .map((w) => w.trim())
    .filter((w) => w.length >= 2);
  for (const bw of brandWords) {
    brandScore = Math.max(
      brandScore,
      scoreSingleFieldMatch(effectiveNameQuery, bw) * 0.96
    );
  }

  // Score against full generic name and individual molecules of generic name
  let genericScore = 0;
  if (genericName) {
    genericScore =
      Math.max(
        scoreSingleFieldMatch(trimmedQuery, genericName),
        scoreSingleFieldMatch(effectiveNameQuery, genericName)
      ) * 0.92;
    const genericWords = genericName
      .split(/[\s+/(),+-]+/)
      .map((w) => w.trim())
      .filter((w) => w.length >= 3);
    for (const gw of genericWords) {
      genericScore = Math.max(
        genericScore,
        scoreSingleFieldMatch(effectiveNameQuery, gw) * 0.9
      );
    }
  }

  // Exact substring check on manufacturer / indication (for symptom/company searches)
  const qLower = trimmedQuery.toLowerCase();
  const metaHaystack = [
    med.manufacturer,
    med.indication,
    med.indicationBn,
    med.indicationEn,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
  const metaScore = qLower.length >= 3 && metaHaystack.includes(qLower) ? 0.68 : 0;

  let bestScore = Math.max(brandScore, genericScore, metaScore);

  // Small bonus if user also specified a strength (e.g. "20" or "500") that matches this item's strength
  if (
    bestScore >= 0.6 &&
    strengthMatch &&
    strengthMatch[1] &&
    (med.strength || '').includes(strengthMatch[1])
  ) {
    bestScore = Math.min(1.0, bestScore + 0.03);
  }

  return Number(bestScore.toFixed(4));
}

/**
 * Filters and sorts a list of medicines by phonetic + typo-tolerant relevance to `rawQuery`,
 * using an adaptive threshold so exact/phonetic hits stay crisp while typo queries surface the best matches.
 */
export function rankAndFilterMedicinesByRelevance<
  T extends SearchableMedicineCandidate,
>(rawQuery: string, items: T[]): T[] {
  const trimmed = (rawQuery || '').trim();
  if (!trimmed) return items;

  const scored = items.map((item) => ({
    item,
    score: scoreMedicineSearchRelevance(trimmed, item),
  }));

  let maxScore = 0;
  for (const s of scored) {
    if (s.score > maxScore) maxScore = s.score;
  }

  // Adaptive cutoff:
  // - If we have an exact/phonetic/prefix hit (maxScore >= 0.88), keep strong matches (>= 0.68) so unrelated noise is excluded
  // - Otherwise (user made a multi-character typo), keep the closest matches (>= Math.max(0.52, maxScore - 0.16))
  const minThreshold =
    maxScore >= 0.88
      ? 0.68
      : maxScore >= 0.65
        ? Math.max(0.55, maxScore - 0.15)
        : 0.54;

  return scored
    .filter((entry) => entry.score >= minThreshold)
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return a.item.brandName.localeCompare(b.item.brandName);
    })
    .map((entry) => entry.item);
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


