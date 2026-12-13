import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { MediaResolution, Type, type Schema } from '@google/genai';
import { z } from 'zod';
import {
  verifyPartnerSameOriginOrAjax,
  verifyPartnerSession,
} from '@/lib/partner-auth';
import {
  getAnalyticsSupabaseAdmin,
  safeScheduleAfter,
  trackStockEvent,
} from '@/lib/analytics-ingest';
import { generateValidatedJsonWithFallback } from '@/lib/ai-client';
import {
  computeAutoAvailabilityPreset,
  computeExpiryAnnotation,
  isLikelyAntibioticMedicine,
  normalizeExpiryDateIso,
  type AnnotatedPharmacyBatch,
  type AntibioticSaleRow,
  type BatchUnitType,
  type ParsedChallanItem,
  type PharmacyBatchRow,
  type StockHoldRow,
} from '@/lib/pharmacy-ops-helpers';
import {
  getInMemoryAntibioticSalesMap,
  getInMemoryBatchesMap,
  getInMemoryHoldsMap,
} from '@/lib/pharmacy-ops-store';
import {
  computeTtlExpiryIso,
  getInMemoryStockStatusMap,
  type PharmacyStockStatusRow,
} from '@/lib/pharmacy-radar-engine';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, max-age=0',
};

const STOCK_STATUS_COLUMNS =
  'id, pharmacy_id, brand_id, brand_name_snapshot, generic_name_snapshot, strength_snapshot, dosage_form_snapshot, status, batch_id, patient_lat, patient_lng, updated_at, expires_at';

const ALLOWED_RETURN_STATUSES = new Set([
  'ACTIVE',
  'RETURN_CLAIMED',
  'CLEARED',
]);
const ALLOWED_HOLD_STATUSES = new Set(['CONFIRMED', 'REJECTED_OUT', 'PICKED_UP']);
const ALLOWED_UNIT_TYPES: BatchUnitType[] = [
  'strip',
  'box',
  'bottle',
  'tube',
  'unit',
];

function jsonNoStore(body: unknown, status = 200): NextResponse {
  return NextResponse.json(body, { status, headers: NO_STORE_HEADERS });
}

function normalizeUnitType(raw: unknown): BatchUnitType {
  const lower = String(raw || 'strip').trim().toLowerCase();
  if (lower.includes('box') || lower.includes('pack')) return 'box';
  if (lower.includes('bot') || lower.includes('syr') || lower.includes('drop'))
    return 'bottle';
  if (lower.includes('tube') || lower.includes('cream') || lower.includes('oint'))
    return 'tube';
  if (
    lower === 'unit' ||
    lower === 'pcs' ||
    lower === 'pc' ||
    lower === 'piece' ||
    lower === 'vial' ||
    lower === 'pen'
  ) {
    return 'unit';
  }
  return 'strip';
}

const ChallanParseGeminiSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    invoiceNo: { type: Type.STRING },
    items: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          brandName: { type: Type.STRING },
          genericName: { type: Type.STRING },
          strength: { type: Type.STRING },
          dosageForm: { type: Type.STRING },
          manufacturer: { type: Type.STRING },
          batchNo: { type: Type.STRING },
          expiryRaw: { type: Type.STRING },
          expiryDateIso: { type: Type.STRING },
          quantity: { type: Type.NUMBER },
          unitType: { type: Type.STRING },
          unitMrp: { type: Type.NUMBER },
          isAntibiotic: { type: Type.BOOLEAN },
          confidence: { type: Type.STRING, enum: ['HIGH', 'LOW'] },
        },
        required: [
          'brandName',
          'strength',
          'batchNo',
          'expiryRaw',
          'quantity',
          'unitType',
          'confidence',
        ],
      },
    },
  },
  required: ['invoiceNo', 'items'],
};

const ChallanParseZodSchema = z.object({
  invoiceNo: z.string().catch(''),
  items: z
    .array(
      z.object({
        brandName: z.string().catch(''),
        genericName: z.string().catch(''),
        strength: z.string().catch(''),
        dosageForm: z.string().catch('Tablet'),
        manufacturer: z.string().catch(''),
        batchNo: z.string().catch(''),
        expiryRaw: z.string().catch(''),
        expiryDateIso: z.string().optional().catch(''),
        quantity: z.coerce.number().catch(1),
        unitType: z.string().catch('strip'),
        unitMrp: z.coerce.number().nullable().optional().catch(null),
        isAntibiotic: z.boolean().optional().catch(false),
        confidence: z.enum(['HIGH', 'LOW']).catch('HIGH'),
      })
    )
    .catch([]),
});

function normalizeDbBatchRow(raw: Record<string, unknown>): PharmacyBatchRow {
  const qtyCandidate =
    raw.quantity ??
    raw.quantity_remaining ??
    raw.remaining_quantity ??
    raw.quantity_received ??
    raw.received_quantity ??
    raw.quantity_units ??
    raw.quantity_strips ??
    raw.stock_qty ??
    raw.qty ??
    Object.entries(raw).find(
      ([k, v]) =>
        typeof v === 'number' &&
        /(qty|quantity)/i.test(k) &&
        !/mrp|price|id/i.test(k)
    )?.[1] ??
    0;
  return {
    id: String(raw.id || ''),
    pharmacy_id: String(raw.pharmacy_id || ''),
    brand_id:
      typeof raw.brand_id === 'number'
        ? raw.brand_id
        : raw.brand_id != null && Number.isFinite(Number(raw.brand_id))
          ? Number(raw.brand_id)
          : null,
    brand_name: String(raw.brand_name || ''),
    generic_name: raw.generic_name ? String(raw.generic_name) : null,
    strength: String(raw.strength || ''),
    dosage_form: raw.dosage_form ? String(raw.dosage_form) : 'Tablet',
    manufacturer: raw.manufacturer ? String(raw.manufacturer) : null,
    batch_no: String(raw.batch_no || ''),
    expiry_date: raw.expiry_date ? String(raw.expiry_date) : null,
    quantity: Number(qtyCandidate) || 0,
    unit_type: String(raw.unit_type || 'strip'),
    unit_mrp:
      raw.unit_mrp != null && Number.isFinite(Number(raw.unit_mrp))
        ? Number(raw.unit_mrp)
        : raw.mrp != null && Number.isFinite(Number(raw.mrp))
          ? Number(raw.mrp)
          : null,
    availability_status: String(
      raw.availability_status || raw.stock_status || 'ENOUGH'
    ),
    is_antibiotic: Boolean(raw.is_antibiotic),
    return_status: String(raw.return_status || 'ACTIVE'),
    invoice_no: raw.invoice_no
      ? String(raw.invoice_no)
      : raw.challan_no
        ? String(raw.challan_no)
        : null,
    created_at: String(raw.created_at || new Date().toISOString()),
    updated_at: String(
      raw.updated_at || raw.created_at || new Date().toISOString()
    ),
  };
}

function normalizeDbHoldRow(raw: Record<string, unknown>): StockHoldRow {
  const qty = Number(raw.quantity ?? raw.quantity_requested ?? 1);
  return {
    id: String(raw.id || ''),
    pharmacy_id: String(raw.pharmacy_id || ''),
    brand_id:
      typeof raw.brand_id === 'number'
        ? raw.brand_id
        : raw.brand_id != null && Number.isFinite(Number(raw.brand_id))
          ? Number(raw.brand_id)
          : null,
    brand_name: String(raw.brand_name || ''),
    generic_name: raw.generic_name ? String(raw.generic_name) : null,
    strength: String(raw.strength || ''),
    quantity: Number.isFinite(qty) && qty > 0 ? qty : 1,
    pickup_code: String(raw.pickup_code || ''),
    status: String(raw.status || 'REQUESTED'),
    requires_prescription: Boolean(raw.requires_prescription),
    created_at: String(raw.created_at || new Date().toISOString()),
    expires_at: String(raw.expires_at || new Date().toISOString()),
    updated_at: String(
      raw.updated_at || raw.created_at || new Date().toISOString()
    ),
  };
}

function annotateAndSortBatches(
  rows: PharmacyBatchRow[]
): AnnotatedPharmacyBatch[] {
  const now = new Date();
  return rows
    .map((row) => {
      const ann = computeExpiryAnnotation(
        row.expiry_date,
        row.return_status,
        now
      );
      return {
        ...row,
        daysToExpiry: ann.daysToExpiry,
        expiryBucket: ann.expiryBucket,
      };
    })
    .sort((a, b) => {
      if (!a.expiry_date && !b.expiry_date) return 0;
      if (!a.expiry_date) return 1;
      if (!b.expiry_date) return -1;
      return a.expiry_date.localeCompare(b.expiry_date);
    });
}

/**
 * GET /api/pharmacy-ops
 * Returns { batches, holds, antibioticSales, stockStatuses } strictly scoped
 * to the authenticated `session.pharmacyId`.
 */
export async function GET() {
  const session = await verifyPartnerSession();
  if (!session) {
    return jsonNoStore({ error: 'Unauthorized partner session.' }, 401);
  }

  const pharmacyId = session.pharmacyId;
  const supabaseAdmin = getAnalyticsSupabaseAdmin();
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const twelveHoursAgoIso = new Date(nowMs - 12 * 60 * 60 * 1000).toISOString();

  const batchesStore = getInMemoryBatchesMap();
  const holdsStore = getInMemoryHoldsMap();
  const abxStore = getInMemoryAntibioticSalesMap();
  const stockStore = getInMemoryStockStatusMap();

  let dbBatches: PharmacyBatchRow[] = [];
  let dbHolds: StockHoldRow[] = [];
  let dbSales: AntibioticSaleRow[] = [];
  let dbStatuses: PharmacyStockStatusRow[] = [];

  if (supabaseAdmin) {
    const [batchesRes, activeHoldsRes, recentHoldsRes, salesRes, statusesRes] =
      await Promise.allSettled([
        supabaseAdmin
          .from('pharmacy_batches')
          .select('*')
          .eq('pharmacy_id', pharmacyId)
          .order('expiry_date', { ascending: true, nullsFirst: false })
          .limit(300),
        supabaseAdmin
          .from('stock_holds')
          .select('*')
          .eq('pharmacy_id', pharmacyId)
          .gt('expires_at', nowIso)
          .order('created_at', { ascending: false })
          .limit(60),
        supabaseAdmin
          .from('stock_holds')
          .select('*')
          .eq('pharmacy_id', pharmacyId)
          .in('status', ['PICKED_UP', 'REJECTED_OUT'])
          .gte('updated_at', twelveHoursAgoIso)
          .order('updated_at', { ascending: false })
          .limit(40),
        supabaseAdmin
          .from('antibiotic_sales_log')
          .select('*')
          .eq('pharmacy_id', pharmacyId)
          .order('sold_at', { ascending: false })
          .limit(200),
        supabaseAdmin
          .from('pharmacy_stock_status')
          .select(STOCK_STATUS_COLUMNS)
          .eq('pharmacy_id', pharmacyId)
          .gt('expires_at', nowIso)
          .order('updated_at', { ascending: false })
          .limit(200),
      ]);

    if (
      batchesRes.status === 'fulfilled' &&
      !batchesRes.value.error &&
      Array.isArray(batchesRes.value.data)
    ) {
      dbBatches = (batchesRes.value.data as Record<string, unknown>[]).map(
        normalizeDbBatchRow
      );
      for (const b of dbBatches) batchesStore.set(b.id, b);
    }

    const mergedDbHolds = new Map<string, StockHoldRow>();
    if (
      activeHoldsRes.status === 'fulfilled' &&
      !activeHoldsRes.value.error &&
      Array.isArray(activeHoldsRes.value.data)
    ) {
      for (const raw of activeHoldsRes.value.data as Record<
        string,
        unknown
      >[]) {
        const h = normalizeDbHoldRow(raw);
        mergedDbHolds.set(h.id, h);
        holdsStore.set(h.id, h);
      }
    }
    if (
      recentHoldsRes.status === 'fulfilled' &&
      !recentHoldsRes.value.error &&
      Array.isArray(recentHoldsRes.value.data)
    ) {
      for (const raw of recentHoldsRes.value.data as Record<
        string,
        unknown
      >[]) {
        const h = normalizeDbHoldRow(raw);
        if (!mergedDbHolds.has(h.id)) {
          mergedDbHolds.set(h.id, h);
          holdsStore.set(h.id, h);
        }
      }
    }
    dbHolds = Array.from(mergedDbHolds.values());

    if (
      salesRes.status === 'fulfilled' &&
      !salesRes.value.error &&
      Array.isArray(salesRes.value.data)
    ) {
      dbSales = salesRes.value.data as AntibioticSaleRow[];
      for (const s of dbSales) abxStore.set(s.id, s);
    }

    if (
      statusesRes.status === 'fulfilled' &&
      !statusesRes.value.error &&
      Array.isArray(statusesRes.value.data)
    ) {
      dbStatuses = statusesRes.value.data as PharmacyStockStatusRow[];
      for (const st of dbStatuses) stockStore.set(st.id, st);
    }
  }

  // Merge with in-memory store (ensures demo/preview continuity when DB tables are empty or offline)
  const batchMap = new Map<string, PharmacyBatchRow>();
  for (const b of dbBatches) batchMap.set(b.id, b);
  if (dbBatches.length === 0) {
    for (const b of batchesStore.values()) {
      if (b.pharmacy_id === pharmacyId) batchMap.set(b.id, b);
    }
  }

  const holdMap = new Map<string, StockHoldRow>();
  for (const h of dbHolds) holdMap.set(h.id, h);
  for (const h of holdsStore.values()) {
    if (h.pharmacy_id !== pharmacyId) continue;
    const isActive = new Date(h.expires_at).getTime() > nowMs;
    const isRecentTerminal =
      (h.status === 'PICKED_UP' || h.status === 'REJECTED_OUT') &&
      new Date(h.updated_at || h.created_at).getTime() >=
        nowMs - 12 * 60 * 60 * 1000;
    if ((isActive || isRecentTerminal) && !holdMap.has(h.id)) {
      holdMap.set(h.id, h);
    }
  }

  const salesMap = new Map<string, AntibioticSaleRow>();
  for (const s of dbSales) salesMap.set(s.id, s);
  if (dbSales.length === 0) {
    for (const s of abxStore.values()) {
      if (s.pharmacy_id === pharmacyId) salesMap.set(s.id, s);
    }
  }

  const statusMap = new Map<string, PharmacyStockStatusRow>();
  for (const st of dbStatuses) statusMap.set(st.id, st);
  if (!supabaseAdmin) {
    for (const st of stockStore.values()) {
      if (
        st.pharmacy_id === pharmacyId &&
        new Date(st.expires_at).getTime() > nowMs &&
        !statusMap.has(st.id)
      ) {
        statusMap.set(st.id, st);
      }
    }
  }

  const batches = annotateAndSortBatches(Array.from(batchMap.values()));
  const holds = Array.from(holdMap.values()).sort(
    (a, b) =>
      new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );
  const antibioticSales = Array.from(salesMap.values()).sort(
    (a, b) => new Date(b.sold_at).getTime() - new Date(a.sold_at).getTime()
  );
  const stockStatuses = Array.from(statusMap.values()).sort((a, b) => {
    const aPending = a.status === 'PENDING' ? 0 : 1;
    const bPending = b.status === 'PENDING' ? 0 : 1;
    if (aPending !== bPending) return aPending - bPending;
    return new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime();
  });

  return jsonNoStore({
    batches,
    holds,
    antibioticSales,
    stockStatuses,
  });
}

/**
 * POST /api/pharmacy-ops
 * Authenticated partner actions:
 * - PARSE_CHALLAN
 * - SAVE_BATCHES
 * - UPDATE_RETURN_STATUS
 * - RESPOND_HOLD
 * - LOG_ANTIBIOTIC_SALE
 */
export async function POST(req: NextRequest) {
  if (!verifyPartnerSameOriginOrAjax(req)) {
    return jsonNoStore({ error: 'Invalid request origin.' }, 403);
  }

  const session = await verifyPartnerSession();
  if (!session) {
    return jsonNoStore({ error: 'Unauthorized partner session.' }, 401);
  }

  try {
    const body = await req.json();
    const action = String(body?.action || '').trim().toUpperCase();
    const supabaseAdmin = getAnalyticsSupabaseAdmin();

    // =========================================================================
    // 1. PARSE_CHALLAN (Gemini Vision Challan/Invoice Scanner — Review Only)
    // =========================================================================
    if (action === 'PARSE_CHALLAN') {
      const rawBase64 = String(body?.imageBase64 || '').trim();
      const mimeType = String(body?.mimeType || 'image/webp').trim();

      if (!rawBase64 || rawBase64.length < 100) {
        return jsonNoStore(
          { error: 'Please attach a clear photo of the distributor bill or challan.' },
          400
        );
      }
      if (!mimeType.startsWith('image/')) {
        return jsonNoStore({ error: 'Invalid image format.' }, 400);
      }

      const cleanBase64 = rawBase64.includes(',')
        ? rawBase64.split(',')[1]
        : rawBase64;
      if (cleanBase64.length > 4_000_000) {
        return jsonNoStore(
          { error: 'Image is too large. Please retake or compress the photo.' },
          413
        );
      }

      const prompt = [
        'You are reading a Bangladeshi pharmaceutical distributor invoice / challan / cash memo (e.g. Square, Incepta, Beximco, Renata, Healthcare, ACME, ACI, Opsonin, Aristopharma, Radiant, SK+F).',
        'Extract the invoice number and EVERY medicine line item carefully.',
        'For each line item extract:',
        '- brandName (exact Bangladeshi brand name, e.g. Sergel, Napa Extend, Azin, Seclo, Maxpro, Monas)',
        '- genericName (if printed or confidently known for the BD brand)',
        '- strength (e.g. 20 mg, 500 mg, 665 mg, 100 ml)',
        '- dosageForm (Tablet, Capsule, Syrup, Suspension, Cream, Ointment, Drops, Inhaler, Injection, etc.)',
        '- manufacturer (company name printed at header or line)',
        '- batchNo (exact batch/lot code)',
        '- expiryRaw (exact text printed, e.g. 08/27, AUG-2027, 2027-08-31)',
        '- expiryDateIso (convert MM/YY or MM-YYYY to last day of month YYYY-MM-DD, e.g. 08/27 -> 2027-08-31)',
        '- quantity (numeric quantity received, excluding bonus if unclear or sum total received)',
        '- unitType (one of: strip, box, bottle, tube, unit)',
        '- unitMrp (numeric MRP in BDT if visible, else 0)',
        '- isAntibiotic (true if antibiotic such as Azithromycin, Cefixime, Cefuroxime, Amoxicillin, Ciprofloxacin, Levofloxacin, Metronidazole, Flucloxacillin, Doxycycline, etc.)',
        '- confidence ("LOW" if batch, expiry, quantity, or brand name is blurred/handwritten/uncertain; otherwise "HIGH")',
        'Never invent items not present on the invoice.',
      ].join('\n');

      const aiResult = await generateValidatedJsonWithFallback({
        schema: ChallanParseZodSchema,
        thinkingLevel: 'medium',
        contents: [
          {
            role: 'user',
            parts: [
              { text: prompt },
              {
                inlineData: {
                  mimeType,
                  data: cleanBase64,
                },
              },
            ],
          },
        ],
        config: {
          mediaResolution: MediaResolution.MEDIA_RESOLUTION_HIGH,
          responseMimeType: 'application/json',
          responseSchema: ChallanParseGeminiSchema,
        },
      });

      const items: ParsedChallanItem[] = aiResult.data.items
        .filter((it) => it.brandName.trim().length > 0)
        .slice(0, 60)
        .map((it) => {
          const normalizedExpiry =
            normalizeExpiryDateIso(it.expiryRaw) ||
            normalizeExpiryDateIso(it.expiryDateIso);
          const unitType = normalizeUnitType(it.unitType);
          const qty = Number.isFinite(it.quantity) && it.quantity >= 0 ? Math.round(it.quantity) : 1;
          const isAbx =
            Boolean(it.isAntibiotic) ||
            isLikelyAntibioticMedicine(it.brandName, it.genericName);
          const expAnn = computeExpiryAnnotation(normalizedExpiry);
          const preset =
            expAnn.expiryBucket === 'EXPIRED'
              ? 'OUT'
              : computeAutoAvailabilityPreset(it.dosageForm, qty, unitType);

          return {
            brandName: it.brandName.trim().slice(0, 100),
            genericName: it.genericName.trim().slice(0, 120),
            strength: it.strength.trim().slice(0, 50),
            dosageForm: it.dosageForm.trim().slice(0, 50) || 'Tablet',
            manufacturer: it.manufacturer.trim().slice(0, 100),
            batchNo: it.batchNo.trim().slice(0, 60),
            expiryRaw: it.expiryRaw.trim().slice(0, 40),
            expiryDateIso: normalizedExpiry,
            quantity: qty,
            unitType,
            unitMrp:
              typeof it.unitMrp === 'number' && it.unitMrp > 0
                ? Number(it.unitMrp.toFixed(2))
                : null,
            isAntibiotic: isAbx,
            confidence:
              it.confidence === 'LOW' || !normalizedExpiry ? 'LOW' : 'HIGH',
            availabilityStatus: preset,
          };
        });

      return jsonNoStore({
        invoiceNo: aiResult.data.invoiceNo.trim().slice(0, 60),
        items,
      });
    }

    // =========================================================================
    // 2. SAVE_BATCHES (Save Challan / Manual Batches + Sync Public Stock)
    // =========================================================================
    if (action === 'SAVE_BATCHES') {
      const rawItems = Array.isArray(body?.items) ? body.items.slice(0, 60) : [];
      const invoiceNo = body?.invoiceNo
        ? String(body.invoiceNo).trim().slice(0, 60)
        : null;

      if (rawItems.length === 0) {
        return jsonNoStore(
          { error: 'Please add at least one medicine batch to save.' },
          400
        );
      }

      const batchesStore = getInMemoryBatchesMap();
      const stockStore = getInMemoryStockStatusMap();
      const savedBatches: PharmacyBatchRow[] = [];
      const analyticsQueue: Array<{
        brandName: string;
        genericName: string | null;
        strength: string;
        stockStatus: string;
      }> = [];
      const nowMs = Date.now();
      const nowIso = new Date(nowMs).toISOString();

      for (const raw of rawItems) {
        if (!raw || typeof raw !== 'object') continue;
        const rec = raw as Record<string, unknown>;
        const brandName = String(rec.brandName || '').trim().slice(0, 100);
        if (!brandName) continue;

        const genericName = rec.genericName
          ? String(rec.genericName).trim().slice(0, 120)
          : null;
        const strength = rec.strength
          ? String(rec.strength).trim().slice(0, 50)
          : '';
        const dosageForm = rec.dosageForm
          ? String(rec.dosageForm).trim().slice(0, 50)
          : 'Tablet';
        const manufacturer = rec.manufacturer
          ? String(rec.manufacturer).trim().slice(0, 100)
          : null;
        const batchNo = rec.batchNo
          ? String(rec.batchNo).trim().slice(0, 60)
          : null;
        const expiryDateIso = normalizeExpiryDateIso(
          String(rec.expiryDateIso || rec.expiryDate || rec.expiryRaw || '')
        );
        const qtyRaw = Number(rec.quantity ?? 1);
        const quantity =
          Number.isFinite(qtyRaw) && qtyRaw >= 0 ? Math.round(qtyRaw) : 1;
        const unitTypeRaw = normalizeUnitType(rec.unitType);
        const unitType: BatchUnitType = ALLOWED_UNIT_TYPES.includes(unitTypeRaw)
          ? unitTypeRaw
          : 'strip';
        const unitMrpRaw = Number(rec.unitMrp);
        const unitMrp =
          Number.isFinite(unitMrpRaw) && unitMrpRaw > 0
            ? Number(unitMrpRaw.toFixed(2))
            : null;
        const brandIdRaw = Number(rec.brandId);
        const brandId =
          rec.brandId !== null &&
          rec.brandId !== undefined &&
          Number.isFinite(brandIdRaw)
            ? brandIdRaw
            : null;

        const isAntibiotic =
          Boolean(rec.isAntibiotic) ||
          isLikelyAntibioticMedicine(brandName, genericName);
        const expAnn = computeExpiryAnnotation(expiryDateIso);
        const isExpired = expAnn.expiryBucket === 'EXPIRED';

        const requestedStatus = String(rec.availabilityStatus || '')
          .trim()
          .toUpperCase();
        const availabilityStatus: 'ENOUGH' | 'LOW' | 'OUT' = isExpired
          ? 'OUT'
          : requestedStatus === 'ENOUGH' ||
              requestedStatus === 'LOW' ||
              requestedStatus === 'OUT'
            ? requestedStatus
            : computeAutoAvailabilityPreset(dosageForm, quantity, unitType);

        const returnStatus = isExpired ? 'EXPIRED' : 'ACTIVE';
        const itemInvoice = rec.invoiceNo
          ? String(rec.invoiceNo).trim().slice(0, 60)
          : invoiceNo;

        let savedRow: PharmacyBatchRow | null = null;

        if (supabaseAdmin) {
          try {
            const { data: rpcData, error: rpcErr } = await supabaseAdmin.rpc(
              'save_pharmacy_batch_and_sync_stock',
              {
                p_pharmacy_id: session.pharmacyId,
                p_brand_id: brandId,
                p_brand_name: brandName,
                p_generic_name: genericName,
                p_strength: strength,
                p_dosage_form: dosageForm,
                p_manufacturer: manufacturer,
                p_batch_no: batchNo,
                p_expiry_date: expiryDateIso,
                p_quantity: quantity,
                p_unit_type: unitType,
                p_unit_mrp: unitMrp,
                p_availability_status: availabilityStatus,
                p_is_antibiotic: isAntibiotic,
                p_invoice_no: itemInvoice,
              }
            );
            const candidate = Array.isArray(rpcData) ? rpcData[0] : rpcData;
            if (!rpcErr && candidate && candidate.id) {
              savedRow = candidate as PharmacyBatchRow;
            }
          } catch {
            // Fall through to direct insert fallback
          }

          if (!savedRow) {
            try {
              const { data: insData, error: insErr } = await supabaseAdmin
                .from('pharmacy_batches')
                .insert({
                  pharmacy_id: session.pharmacyId,
                  brand_id: brandId,
                  brand_name: brandName,
                  generic_name: genericName,
                  strength,
                  dosage_form: dosageForm,
                  manufacturer,
                  batch_no: batchNo,
                  expiry_date: expiryDateIso,
                  quantity,
                  unit_type: unitType,
                  unit_mrp: unitMrp,
                  availability_status: availabilityStatus,
                  is_antibiotic: isAntibiotic,
                  return_status: returnStatus,
                  invoice_no: itemInvoice,
                })
                .select()
                .single();

              if (!insErr && insData) {
                savedRow = insData as PharmacyBatchRow;
              }
            } catch {
              // Fall through to local store
            }

            if (!isExpired) {
              try {
                const expiresAt = computeTtlExpiryIso(availabilityStatus, nowMs);
                await supabaseAdmin.from('pharmacy_stock_status').insert({
                  pharmacy_id: session.pharmacyId,
                  brand_id: brandId,
                  brand_name_snapshot: brandName,
                  generic_name_snapshot: genericName,
                  strength_snapshot: strength,
                  dosage_form_snapshot: dosageForm,
                  status: availabilityStatus,
                  updated_at: nowIso,
                  expires_at: expiresAt,
                });
              } catch {
                // Non-fatal if stock status table uses different unique index
              }
            }
          }
        }

        if (!savedRow) {
          savedRow = {
            id: `batch-${crypto.randomUUID()}`,
            pharmacy_id: session.pharmacyId,
            brand_id: brandId,
            brand_name: brandName,
            generic_name: genericName,
            strength,
            dosage_form: dosageForm,
            manufacturer,
            batch_no: batchNo,
            expiry_date: expiryDateIso,
            quantity,
            unit_type: unitType,
            unit_mrp: unitMrp,
            availability_status: availabilityStatus,
            is_antibiotic: isAntibiotic,
            return_status: returnStatus,
            invoice_no: itemInvoice,
            created_at: nowIso,
            updated_at: nowIso,
          };
        }

        batchesStore.set(savedRow.id, savedRow);
        savedBatches.push(savedRow);

        // Keep local in-memory stock radar cache synchronized immediately
        if (!isExpired) {
          const stockRow: PharmacyStockStatusRow = {
            id: `stock-bill-${savedRow.id}`,
            pharmacy_id: session.pharmacyId,
            brand_id: brandId,
            brand_name_snapshot: brandName,
            generic_name_snapshot: genericName,
            strength_snapshot: strength,
            dosage_form_snapshot: dosageForm,
            status: availabilityStatus,
            patient_lat: null,
            patient_lng: null,
            updated_at: nowIso,
            expires_at: computeTtlExpiryIso(availabilityStatus, nowMs),
          };
          stockStore.set(stockRow.id, stockRow);
          analyticsQueue.push({
            brandName,
            genericName,
            strength,
            stockStatus: availabilityStatus,
          });
        }
      }

      if (analyticsQueue.length > 0) {
        safeScheduleAfter(async () => {
          for (const evt of analyticsQueue) {
            trackStockEvent({
              division: session.division,
              areaName: session.areaName,
              brandName: evt.brandName,
              genericName: evt.genericName,
              strength: evt.strength,
              stockStatus: evt.stockStatus,
            });
          }
        });
      }

      return jsonNoStore({
        savedCount: savedBatches.length,
        batches: annotateAndSortBatches(savedBatches),
      });
    }

    // =========================================================================
    // 3. UPDATE_RETURN_STATUS (Mark Batches Return Claimed / Cleared / Active)
    // =========================================================================
    if (action === 'UPDATE_RETURN_STATUS') {
      const batchIds: string[] = Array.isArray(body?.batchIds)
        ? body.batchIds
            .map((id: unknown) => String(id || '').trim())
            .filter(Boolean)
            .slice(0, 100)
        : [];
      const returnStatus = String(body?.returnStatus || '')
        .trim()
        .toUpperCase();

      if (batchIds.length === 0 || !ALLOWED_RETURN_STATUSES.has(returnStatus)) {
        return jsonNoStore(
          { error: 'Invalid batchIds or returnStatus.' },
          400
        );
      }

      const batchesStore = getInMemoryBatchesMap();
      const updatedRows: PharmacyBatchRow[] = [];

      if (supabaseAdmin) {
        try {
          const { data, error } = await supabaseAdmin
            .from('pharmacy_batches')
            .update({
              return_status: returnStatus,
              updated_at: new Date().toISOString(),
            })
            .eq('pharmacy_id', session.pharmacyId)
            .in('id', batchIds)
            .select();

          if (!error && Array.isArray(data)) {
            for (const row of data as PharmacyBatchRow[]) {
              batchesStore.set(row.id, row);
              updatedRows.push(row);
            }
          }
        } catch {
          // Fall through to in-memory update
        }
      }

      if (updatedRows.length === 0) {
        const nowIso = new Date().toISOString();
        for (const id of batchIds) {
          const existing = batchesStore.get(id);
          if (existing && existing.pharmacy_id === session.pharmacyId) {
            const next: PharmacyBatchRow = {
              ...existing,
              return_status: returnStatus,
              updated_at: nowIso,
            };
            batchesStore.set(id, next);
            updatedRows.push(next);
          }
        }
      }

      return jsonNoStore({
        updatedCount: updatedRows.length,
        batches: annotateAndSortBatches(updatedRows),
      });
    }

    // =========================================================================
    // 4. RESPOND_HOLD (Confirm / Reject Out / Picked Up 30-Min Stock Hold)
    // =========================================================================
    if (action === 'RESPOND_HOLD') {
      const holdId = String(body?.holdId || '').trim();
      const newStatus = String(body?.newStatus || '')
        .trim()
        .toUpperCase();

      if (!holdId || !ALLOWED_HOLD_STATUSES.has(newStatus)) {
        return jsonNoStore({ error: 'Invalid holdId or newStatus.' }, 400);
      }

      const holdsStore = getInMemoryHoldsMap();
      const stockStore = getInMemoryStockStatusMap();
      let updatedHold: StockHoldRow | null = null;
      const nowMs = Date.now();
      const nowIso = new Date(nowMs).toISOString();

      if (supabaseAdmin) {
        try {
          const { data: rpcData, error: rpcErr } = await supabaseAdmin.rpc(
            'respond_stock_hold',
            {
              p_hold_id: holdId,
              p_pharmacy_id: session.pharmacyId,
              p_new_status: newStatus,
            }
          );
          const candidate = Array.isArray(rpcData) ? rpcData[0] : rpcData;
          if (!rpcErr && candidate && candidate.id) {
            updatedHold = normalizeDbHoldRow(
              candidate as Record<string, unknown>
            );
          }
        } catch {
          // Fall through to direct table update
        }

        if (!updatedHold) {
          try {
            const { data: updData, error: updErr } = await supabaseAdmin
              .from('stock_holds')
              .update({
                status: newStatus,
                updated_at: nowIso,
              })
              .eq('id', holdId)
              .eq('pharmacy_id', session.pharmacyId)
              .select('*')
              .maybeSingle();

            if (!updErr && updData) {
              updatedHold = normalizeDbHoldRow(
                updData as Record<string, unknown>
              );
            }
          } catch {
            // Fall through to in-memory update
          }
        }
      }

      if (!updatedHold) {
        const existing = holdsStore.get(holdId);
        if (!existing || existing.pharmacy_id !== session.pharmacyId) {
          return jsonNoStore({ error: 'Stock hold not found.' }, 404);
        }
        updatedHold = {
          ...existing,
          status: newStatus,
          updated_at: nowIso,
        };
      }

      holdsStore.set(updatedHold.id, updatedHold);

      if (newStatus === 'REJECTED_OUT') {
        const outStockRow: PharmacyStockStatusRow = {
          id: `hold-out-${updatedHold.id}`,
          pharmacy_id: session.pharmacyId,
          brand_id: updatedHold.brand_id ?? null,
          brand_name_snapshot: updatedHold.brand_name,
          generic_name_snapshot: updatedHold.generic_name ?? null,
          strength_snapshot: updatedHold.strength || '',
          dosage_form_snapshot: null,
          status: 'OUT',
          patient_lat: null,
          patient_lng: null,
          updated_at: nowIso,
          expires_at: computeTtlExpiryIso('OUT', nowMs),
        };
        stockStore.set(outStockRow.id, outStockRow);

        safeScheduleAfter(async () => {
          trackStockEvent({
            division: session.division,
            areaName: session.areaName,
            brandName: updatedHold!.brand_name,
            genericName: updatedHold!.generic_name,
            strength: updatedHold!.strength,
            stockStatus: 'OUT',
          });
        });
      }

      return jsonNoStore({ hold: updatedHold });
    }

    // =========================================================================
    // 5. LOG_ANTIBIOTIC_SALE (DGDA Antibiotic Sales Register)
    // =========================================================================
    if (action === 'LOG_ANTIBIOTIC_SALE') {
      const brandName = String(body?.brandName || '').trim().slice(0, 100);
      const genericName = body?.genericName
        ? String(body.genericName).trim().slice(0, 120)
        : null;
      const strength = body?.strength
        ? String(body.strength).trim().slice(0, 50)
        : '';
      const batchId = body?.batchId ? String(body.batchId).trim() : null;
      const batchNo = body?.batchNo
        ? String(body.batchNo).trim().slice(0, 60)
        : null;
      const quantitySold = Number(body?.quantitySold);
      const unitType = normalizeUnitType(body?.unitType);
      const prescriberName = String(body?.prescriberName || '')
        .trim()
        .slice(0, 100);
      const prescriberBmdc = String(body?.prescriberBmdc || '')
        .trim()
        .slice(0, 40);
      const patientRef = body?.patientRef
        ? String(body.patientRef).trim().slice(0, 80)
        : null;
      const cashMemoNo = body?.cashMemoNo
        ? String(body.cashMemoNo).trim().slice(0, 60)
        : null;
      const redLabelVerified = Boolean(body?.redLabelVerified);

      if (
        !brandName ||
        !Number.isFinite(quantitySold) ||
        quantitySold <= 0 ||
        !prescriberName ||
        !prescriberBmdc
      ) {
        return jsonNoStore(
          {
            error:
              'Brand name, quantity, prescriber name, and BMDC registration number are required.',
          },
          400
        );
      }

      const abxStore = getInMemoryAntibioticSalesMap();
      const soldAt = new Date().toISOString();
      let inserted: AntibioticSaleRow | null = null;

      if (supabaseAdmin) {
        try {
          const { data, error } = await supabaseAdmin
            .from('antibiotic_sales_log')
            .insert({
              pharmacy_id: session.pharmacyId,
              batch_id: batchId || null,
              brand_name: brandName,
              generic_name: genericName,
              strength,
              batch_no: batchNo,
              quantity_sold: Math.round(quantitySold),
              unit_type: unitType,
              prescriber_name: prescriberName,
              prescriber_bmdc: prescriberBmdc,
              patient_ref: patientRef,
              cash_memo_no: cashMemoNo,
              red_label_verified: redLabelVerified,
              sold_at: soldAt,
            })
            .select()
            .single();

          if (!error && data) {
            inserted = data as AntibioticSaleRow;
          }
        } catch {
          // Fall through to in-memory store
        }
      }

      if (!inserted) {
        inserted = {
          id: `abx-${crypto.randomUUID()}`,
          pharmacy_id: session.pharmacyId,
          batch_id: batchId,
          brand_name: brandName,
          generic_name: genericName,
          strength,
          batch_no: batchNo,
          quantity_sold: Math.round(quantitySold),
          unit_type: unitType,
          prescriber_name: prescriberName,
          prescriber_bmdc: prescriberBmdc,
          patient_ref: patientRef,
          cash_memo_no: cashMemoNo,
          red_label_verified: redLabelVerified,
          sold_at: soldAt,
        };
      }

      abxStore.set(inserted.id, inserted);
      return jsonNoStore({ sale: inserted });
    }

    return jsonNoStore({ error: `Unsupported action: ${action}` }, 400);
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : 'Pharmacy operations error.';
    return jsonNoStore({ error: message }, 500);
  }
}
