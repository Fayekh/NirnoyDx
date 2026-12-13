export type ExpiryBucket =
  | 'EXPIRED'
  | 'CLEARANCE_UNDER_60'
  | 'URGENT_60_90'
  | 'RETURN_WINDOW_90_120'
  | 'HEALTHY';

export type BatchUnitType = 'strip' | 'box' | 'bottle' | 'tube' | 'unit';
export type BatchReturnStatus = 'ACTIVE' | 'RETURN_CLAIMED' | 'CLEARED' | 'EXPIRED';

export interface PharmacyBatchRow {
  id: string;
  pharmacy_id: string;
  brand_id?: number | null;
  brand_name: string;
  generic_name?: string | null;
  strength?: string | null;
  dosage_form?: string | null;
  manufacturer?: string | null;
  batch_no?: string | null;
  expiry_date?: string | null;
  quantity: number;
  unit_type: BatchUnitType | string;
  unit_mrp?: number | null;
  availability_status?: 'ENOUGH' | 'LOW' | 'OUT' | string;
  is_antibiotic: boolean;
  return_status: BatchReturnStatus | string;
  invoice_no?: string | null;
  created_at: string;
  updated_at?: string;
}

export interface AnnotatedPharmacyBatch extends PharmacyBatchRow {
  daysToExpiry: number | null;
  expiryBucket: ExpiryBucket;
}

export interface StockHoldRow {
  id: string;
  pharmacy_id: string;
  brand_id?: number | null;
  brand_name: string;
  generic_name?: string | null;
  strength?: string | null;
  quantity: number;
  pickup_code: string;
  status: 'REQUESTED' | 'CONFIRMED' | 'REJECTED_OUT' | 'PICKED_UP' | 'EXPIRED' | string;
  requires_prescription: boolean;
  created_at: string;
  expires_at: string;
  updated_at?: string;
}

export interface AntibioticSaleRow {
  id: string;
  pharmacy_id: string;
  batch_id?: string | null;
  brand_name: string;
  generic_name?: string | null;
  strength?: string | null;
  batch_no?: string | null;
  quantity_sold: number;
  unit_type: string;
  prescriber_name: string;
  prescriber_bmdc: string;
  patient_ref?: string | null;
  cash_memo_no?: string | null;
  red_label_verified: boolean;
  sold_at: string;
}

export interface ParsedChallanItem {
  brandName: string;
  genericName: string;
  strength: string;
  dosageForm: string;
  manufacturer: string;
  batchNo: string;
  expiryRaw: string;
  expiryDateIso: string | null;
  quantity: number;
  unitType: BatchUnitType;
  unitMrp: number | null;
  isAntibiotic: boolean;
  confidence: 'HIGH' | 'LOW';
  availabilityStatus: 'ENOUGH' | 'LOW' | 'OUT';
}

export interface MpoReturnManufacturerGroup {
  manufacturer: string;
  items: AnnotatedPharmacyBatch[];
  batchIds: string[];
  totalQty: number;
  urgentCount: number;
}

const MONTH_NAME_MAP: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

/**
 * Normalizes strength strings so spacing/case differences match cleanly
 * (e.g. "20 mg" === "20mg", "500 MG" === "500mg").
 */
export function normalizeStrengthKey(strength?: string | null): string {
  return String(strength || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '');
}

function formatLastDayOfMonthIso(year: number, month: number): string | null {
  if (!Number.isInteger(year) || !Number.isInteger(month)) return null;
  if (year < 2000 || year > 2100 || month < 1 || month > 12) return null;
  // Day 0 of next month gives the exact last day of `month` (including leap years)
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const mm = String(month).padStart(2, '0');
  const dd = String(lastDay).padStart(2, '0');
  return `${year}-${mm}-${dd}`;
}

/**
 * Normalizes raw expiry labels from challans/invoices (`08/27`, `08-2027`,
 * `AUG 27`, `Aug-2027`, `2027-08-31`, `31/08/2027`) into an ISO date `YYYY-MM-DD`.
 * Month/Year inputs always resolve to the last day of that month.
 */
export function normalizeExpiryDateIso(raw?: string | null): string | null {
  const input = String(raw || '').trim();
  if (!input) return null;

  // 1) Exact YYYY-MM-DD
  const isoMatch = input.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (isoMatch) {
    const y = Number(isoMatch[1]);
    const m = Number(isoMatch[2]);
    const d = Number(isoMatch[3]);
    if (y >= 2000 && y <= 2100 && m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      const probe = new Date(Date.UTC(y, m - 1, d));
      if (
        probe.getUTCFullYear() === y &&
        probe.getUTCMonth() === m - 1 &&
        probe.getUTCDate() === d
      ) {
        return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      }
    }
    return null;
  }

  // 2) YYYY-MM or YYYY/MM
  const ymMatch = input.match(/^(\d{4})[-/](\d{1,2})$/);
  if (ymMatch) {
    return formatLastDayOfMonthIso(Number(ymMatch[1]), Number(ymMatch[2]));
  }

  // 3) DD/MM/YYYY or DD-MM-YYYY
  const dmyMatch = input.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (dmyMatch) {
    const d = Number(dmyMatch[1]);
    const m = Number(dmyMatch[2]);
    const y = Number(dmyMatch[3]);
    if (y >= 2000 && y <= 2100 && m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      const probe = new Date(Date.UTC(y, m - 1, d));
      if (
        probe.getUTCFullYear() === y &&
        probe.getUTCMonth() === m - 1 &&
        probe.getUTCDate() === d
      ) {
        return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      }
    }
  }

  // 4) MM/YY, MM-YY, MM/YYYY, MM-YYYY (e.g., "08/27" -> "2027-08-31")
  const myMatch = input.match(/^(\d{1,2})[-/\s.](\d{2}|\d{4})$/);
  if (myMatch) {
    const m = Number(myMatch[1]);
    const rawYear = Number(myMatch[2]);
    const y = rawYear < 100 ? 2000 + rawYear : rawYear;
    return formatLastDayOfMonthIso(y, m);
  }

  // 5) Month name + Year (e.g., "AUG 27", "Aug-2027", "August 2027")
  const wordMyMatch = input.match(/^([A-Za-z]{3,9})[-/\s.,]+(\d{2}|\d{4})$/);
  if (wordMyMatch) {
    const monthNum = MONTH_NAME_MAP[wordMyMatch[1].toLowerCase()];
    if (monthNum) {
      const rawYear = Number(wordMyMatch[2]);
      const y = rawYear < 100 ? 2000 + rawYear : rawYear;
      return formatLastDayOfMonthIso(y, monthNum);
    }
  }

  // 6) Year + Month name (e.g., "2027 Aug")
  const yWordMatch = input.match(/^(\d{4})[-/\s.,]+([A-Za-z]{3,9})$/);
  if (yWordMatch) {
    const monthNum = MONTH_NAME_MAP[yWordMatch[2].toLowerCase()];
    if (monthNum) {
      return formatLastDayOfMonthIso(Number(yWordMatch[1]), monthNum);
    }
  }

  return null;
}

/**
 * Computes exact UTC day delta and Bangladesh 3-window MPO expiry bucket:
 * - EXPIRED: <= 0 days or returnStatus === 'EXPIRED'
 * - CLEARANCE_UNDER_60: 1..59 days
 * - URGENT_60_90: 60..89 days
 * - RETURN_WINDOW_90_120: 90..120 days
 * - HEALTHY: > 120 days or null expiry
 */
export function computeExpiryAnnotation(
  expiryDateIso?: string | null,
  returnStatus?: string | null,
  nowDate: Date = new Date()
): { daysToExpiry: number | null; expiryBucket: ExpiryBucket } {
  const normalizedStatus = String(returnStatus || '').trim().toUpperCase();
  const normalizedIso = normalizeExpiryDateIso(expiryDateIso);

  if (!normalizedIso) {
    return {
      daysToExpiry: null,
      expiryBucket: normalizedStatus === 'EXPIRED' ? 'EXPIRED' : 'HEALTHY',
    };
  }

  const [y, m, d] = normalizedIso.split('-').map(Number);
  const expUtc = Date.UTC(y, m - 1, d);
  const todayUtc = Date.UTC(
    nowDate.getUTCFullYear(),
    nowDate.getUTCMonth(),
    nowDate.getUTCDate()
  );
  const daysToExpiry = Math.round((expUtc - todayUtc) / 86_400_000);

  if (normalizedStatus === 'EXPIRED' || daysToExpiry <= 0) {
    return { daysToExpiry, expiryBucket: 'EXPIRED' };
  }
  if (daysToExpiry < 60) {
    return { daysToExpiry, expiryBucket: 'CLEARANCE_UNDER_60' };
  }
  if (daysToExpiry < 90) {
    return { daysToExpiry, expiryBucket: 'URGENT_60_90' };
  }
  if (daysToExpiry <= 120) {
    return { daysToExpiry, expiryBucket: 'RETURN_WINDOW_90_120' };
  }
  return { daysToExpiry, expiryBucket: 'HEALTHY' };
}

/**
 * Dosage-form-aware availability preset so pharmacists don't have to guess
 * ENOUGH vs LOW on every challan line or manual entry.
 */
export function computeAutoAvailabilityPreset(
  dosageForm?: string | null,
  quantity?: number | null,
  unitType?: string | null
): 'ENOUGH' | 'LOW' | 'OUT' {
  const qty = Number(quantity ?? 0);
  if (!Number.isFinite(qty) || qty <= 0) {
    return 'OUT';
  }

  const form = String(dosageForm || '').trim().toLowerCase();
  const unit = String(unitType || '').trim().toLowerCase();

  // Whole boxes are typically >= 3–10 strips
  if (unit === 'box') {
    return qty >= 1 ? 'ENOUGH' : 'OUT';
  }

  // Strips of tablets/capsules
  if (unit === 'strip') {
    return qty >= 5 ? 'ENOUGH' : 'LOW';
  }

  // Syrups, suspensions, drops, oral liquids
  if (
    unit === 'bottle' ||
    /(syrup|suspension|solution|drop|elixir|mouthwash|lotion)/i.test(form)
  ) {
    return qty >= 3 ? 'ENOUGH' : 'LOW';
  }

  // Creams, ointments, gels
  if (unit === 'tube' || /(cream|ointment|gel|balm)/i.test(form)) {
    return qty >= 3 ? 'ENOUGH' : 'LOW';
  }

  // Inhalers, insulin pens, injections, vials, suppositories, sachets
  if (
    /(inhaler|spray|insulin|pen|injection|vial|ampoule|infusion|suppository|sachet|respule)/i.test(
      form
    )
  ) {
    return qty >= 3 ? 'ENOUGH' : 'LOW';
  }

  // Individual tablets/capsules counted as single units
  if (unit === 'unit' && /(tablet|capsule|caplet|pill|tab|cap)/i.test(form)) {
    return qty >= 20 ? 'ENOUGH' : 'LOW';
  }

  return qty >= 5 ? 'ENOUGH' : 'LOW';
}

const ANTIBIOTIC_PATTERN =
  /\b(azithromycin|amoxicillin|amoxycillin|co-amoxiclav|clavulanic|cefixime|cefuroxime|ceftriaxone|cephalexin|cephradine|cefpodoxime|ceftazidime|cefepime|ciprofloxacin|levofloxacin|moxifloxacin|ofloxacin|flucloxacillin|cloxacillin|metronidazole|doxycycline|tetracycline|clarithromycin|erythromycin|clindamycin|gentamicin|amikacin|meropenem|imipenem|linezolid|vancomycin|nitrofurantoin|trimethoprim|sulfamethoxazole|cotrimoxazole|rifampicin|azin|zimax|azith|moxacil|fimoxyl|tistas|moxaclav|cef-?3|denvar|ceftid|kilbac|furocef|furotil|ciprocin|neofloxin|levoxin|levobac|fluclox|filmet|amodis|doxicap|ceftri|oracef)\b/i;

const PRESCRIPTION_CONTROLLED_PATTERN =
  /\b(clonazepam|alprazolam|diazepam|bromazepam|lorazepam|zolpidem|tramadol|morphine|pethidine|prednisolone|dexamethasone|methylprednisolone|insulin|warfarin|rivaroxaban|apixaban|clopidogrel|rivotril|sedil|easium|xanax)\b/i;

export function isLikelyAntibioticMedicine(
  brandName?: string | null,
  genericName?: string | null
): boolean {
  const haystack = `${brandName || ''} ${genericName || ''}`.trim();
  if (!haystack) return false;
  return ANTIBIOTIC_PATTERN.test(haystack);
}

export function isPrescriptionRequiredMedicine(
  brandName?: string | null,
  genericName?: string | null,
  isAntibiotic?: boolean
): boolean {
  if (isAntibiotic) return true;
  if (isLikelyAntibioticMedicine(brandName, genericName)) return true;
  const haystack = `${brandName || ''} ${genericName || ''}`.trim();
  if (!haystack) return false;
  return PRESCRIPTION_CONTROLLED_PATTERN.test(haystack);
}

/**
 * Groups active batches inside the 60-90d urgent cutoff and 90-120d return window
 * by manufacturer so owners can hand a clean return manifest to each company's MPO.
 */
export function groupBatchesForMpoReturnSheet(
  batches: AnnotatedPharmacyBatch[]
): MpoReturnManufacturerGroup[] {
  const eligible = batches.filter(
    (b) =>
      String(b.return_status || 'ACTIVE').toUpperCase() === 'ACTIVE' &&
      (b.expiryBucket === 'URGENT_60_90' ||
        b.expiryBucket === 'RETURN_WINDOW_90_120')
  );

  const map = new Map<string, AnnotatedPharmacyBatch[]>();
  for (const batch of eligible) {
    const mfg = String(batch.manufacturer || '').trim() || 'Other Manufacturer';
    const existing = map.get(mfg) || [];
    existing.push(batch);
    map.set(mfg, existing);
  }

  const groups: MpoReturnManufacturerGroup[] = [];
  for (const [manufacturer, items] of map.entries()) {
    items.sort(
      (a, b) =>
        (a.daysToExpiry ?? Number.MAX_SAFE_INTEGER) -
        (b.daysToExpiry ?? Number.MAX_SAFE_INTEGER)
    );
    groups.push({
      manufacturer,
      items,
      batchIds: items.map((i) => i.id),
      totalQty: items.reduce((acc, i) => acc + (Number(i.quantity) || 0), 0),
      urgentCount: items.filter((i) => i.expiryBucket === 'URGENT_60_90').length,
    });
  }

  return groups.sort(
    (a, b) => b.urgentCount - a.urgentCount || b.items.length - a.items.length
  );
}

export function formatMpoReturnWhatsAppText(
  group: MpoReturnManufacturerGroup,
  shopName: string,
  partnerCode: string,
  language: 'bn' | 'en'
): string {
  const header =
    language === 'bn'
      ? `MPO রিটার্ন তালিকা — ${group.manufacturer}\nফার্মেসি: ${shopName} (${partnerCode})\nতারিখ: ${new Date().toISOString().slice(0, 10)}\n`
      : `MPO Return Sheet — ${group.manufacturer}\nPharmacy: ${shopName} (${partnerCode})\nDate: ${new Date().toISOString().slice(0, 10)}\n`;

  const lines = group.items.map((item, idx) => {
    const strengthPart = item.strength ? ` ${item.strength}` : '';
    const batchPart = item.batch_no ? `Batch: ${item.batch_no}` : 'Batch: N/A';
    const expPart = item.expiry_date || 'N/A';
    const daysPart =
      item.daysToExpiry !== null ? ` (${item.daysToExpiry}d)` : '';
    return `${idx + 1}. ${item.brand_name}${strengthPart} | ${batchPart} | Exp: ${expPart}${daysPart} | Qty: ${item.quantity} ${item.unit_type}`;
  });

  return `${header}\n${lines.join('\n')}`;
}

/**
 * Neutralizes spreadsheet formula injection (CSV/Excel cells starting with =, +, -, @)
 * and formats safely as an RFC-4180 CSV cell.
 */
export function escapeCsvCell(value: unknown): string {
  let str = String(value ?? '').replace(/\r?\n/g, ' ').trim();
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function generateAntibioticRegisterCsv(
  shopName: string,
  partnerCode: string,
  sales: AntibioticSaleRow[]
): string {
  const headers = [
    'Date',
    'Brand Name',
    'Strength',
    'Generic Name',
    'Batch No',
    'Quantity',
    'Unit',
    'Prescriber Name',
    'BMDC Reg No',
    'Patient Ref',
    'Cash Memo No',
    'Red Label Verified',
    'Pharmacy',
    'Partner ID',
  ];

  const rows = sales.map((s) =>
    [
      s.sold_at ? new Date(s.sold_at).toISOString().slice(0, 16).replace('T', ' ') : '',
      s.brand_name,
      s.strength || '',
      s.generic_name || '',
      s.batch_no || '',
      s.quantity_sold,
      s.unit_type || 'strip',
      s.prescriber_name,
      s.prescriber_bmdc,
      s.patient_ref || '',
      s.cash_memo_no || '',
      s.red_label_verified ? 'YES' : 'NO',
      shopName,
      partnerCode,
    ]
      .map(escapeCsvCell)
      .join(',')
  );

  return [headers.map(escapeCsvCell).join(','), ...rows].join('\n');
}
