import crypto from 'node:crypto';
import type {
  AntibioticSaleRow,
  PharmacyBatchRow,
  StockHoldRow,
} from '@/lib/pharmacy-ops-helpers';

const DEMO_PHARMACY_ID = '11111111-1111-4111-8111-111111112026';

declare global {
  var __nirnoydxBatchesStore: Map<string, PharmacyBatchRow> | undefined;
  var __nirnoydxHoldsStore: Map<string, StockHoldRow> | undefined;
  var __nirnoydxAntibioticSalesStore: Map<string, AntibioticSaleRow> | undefined;
}

function addDaysIso(daysFromNow: number): string {
  const d = new Date(Date.now() + daysFromNow * 86_400_000);
  return d.toISOString().slice(0, 10);
}

export function getInMemoryBatchesMap(): Map<string, PharmacyBatchRow> {
  if (!globalThis.__nirnoydxBatchesStore) {
    const map = new Map<string, PharmacyBatchRow>();
    const nowIso = new Date().toISOString();

    const seedBatches: PharmacyBatchRow[] = [
      {
        id: 'seed-batch-demo-1',
        pharmacy_id: DEMO_PHARMACY_ID,
        brand_id: 101,
        brand_name: 'Sergel',
        generic_name: 'Esomeprazole',
        strength: '20 mg',
        dosage_form: 'Capsule',
        manufacturer: 'Healthcare Pharmaceuticals Ltd.',
        batch_no: 'HC-2604A',
        expiry_date: addDaysIso(240),
        quantity: 18,
        unit_type: 'strip',
        unit_mrp: 7.0,
        availability_status: 'ENOUGH',
        is_antibiotic: false,
        return_status: 'ACTIVE',
        invoice_no: 'INV-HC-8841',
        created_at: nowIso,
      },
      {
        id: 'seed-batch-demo-2',
        pharmacy_id: DEMO_PHARMACY_ID,
        brand_id: 203,
        brand_name: 'Napa Extend',
        generic_name: 'Paracetamol',
        strength: '665 mg',
        dosage_form: 'Tablet',
        manufacturer: 'Beximco Pharmaceuticals Ltd.',
        batch_no: 'BX-9012C',
        expiry_date: addDaysIso(105),
        quantity: 12,
        unit_type: 'strip',
        unit_mrp: 2.0,
        availability_status: 'ENOUGH',
        is_antibiotic: false,
        return_status: 'ACTIVE',
        invoice_no: 'INV-BX-4410',
        created_at: nowIso,
      },
      {
        id: 'seed-batch-demo-3',
        pharmacy_id: DEMO_PHARMACY_ID,
        brand_id: 301,
        brand_name: 'Azin',
        generic_name: 'Azithromycin',
        strength: '500 mg',
        dosage_form: 'Tablet',
        manufacturer: 'ACI Limited',
        batch_no: 'AC-5519B',
        expiry_date: addDaysIso(74),
        quantity: 3,
        unit_type: 'strip',
        unit_mrp: 35.0,
        availability_status: 'LOW',
        is_antibiotic: true,
        return_status: 'ACTIVE',
        invoice_no: 'INV-AC-2201',
        created_at: nowIso,
      },
      {
        id: 'seed-batch-demo-4',
        pharmacy_id: DEMO_PHARMACY_ID,
        brand_id: 102,
        brand_name: 'Seclo',
        generic_name: 'Omeprazole',
        strength: '20 mg',
        dosage_form: 'Capsule',
        manufacturer: 'Square Pharmaceuticals PLC',
        batch_no: 'SQ-4402D',
        expiry_date: addDaysIso(98),
        quantity: 14,
        unit_type: 'strip',
        unit_mrp: 6.0,
        availability_status: 'ENOUGH',
        is_antibiotic: false,
        return_status: 'ACTIVE',
        invoice_no: 'INV-SQ-7712',
        created_at: nowIso,
      },
      {
        id: 'seed-batch-demo-5',
        pharmacy_id: DEMO_PHARMACY_ID,
        brand_id: 103,
        brand_name: 'Maxpro',
        generic_name: 'Esomeprazole',
        strength: '20 mg',
        dosage_form: 'Tablet',
        manufacturer: 'Renata Limited',
        batch_no: 'RN-7188A',
        expiry_date: addDaysIso(42),
        quantity: 6,
        unit_type: 'strip',
        unit_mrp: 7.0,
        availability_status: 'ENOUGH',
        is_antibiotic: false,
        return_status: 'ACTIVE',
        invoice_no: 'INV-RN-3109',
        created_at: nowIso,
      },
      {
        id: 'seed-batch-demo-6',
        pharmacy_id: DEMO_PHARMACY_ID,
        brand_id: 304,
        brand_name: 'Cef-3',
        generic_name: 'Cefixime',
        strength: '200 mg',
        dosage_form: 'Capsule',
        manufacturer: 'Square Pharmaceuticals PLC',
        batch_no: 'SQ-1182E',
        expiry_date: addDaysIso(68),
        quantity: 5,
        unit_type: 'strip',
        unit_mrp: 35.0,
        availability_status: 'ENOUGH',
        is_antibiotic: true,
        return_status: 'ACTIVE',
        invoice_no: 'INV-SQ-7712',
        created_at: nowIso,
      },
      {
        id: 'seed-batch-demo-7',
        pharmacy_id: DEMO_PHARMACY_ID,
        brand_id: 401,
        brand_name: 'Monas',
        generic_name: 'Montelukast',
        strength: '10 mg',
        dosage_form: 'Tablet',
        manufacturer: 'ACME Laboratories Ltd.',
        batch_no: 'AM-3049F',
        expiry_date: addDaysIso(-5),
        quantity: 2,
        unit_type: 'strip',
        unit_mrp: 17.5,
        availability_status: 'OUT',
        is_antibiotic: false,
        return_status: 'EXPIRED',
        invoice_no: 'INV-AM-1099',
        created_at: nowIso,
      },
    ];

    for (const batch of seedBatches) {
      map.set(batch.id, batch);
    }
    globalThis.__nirnoydxBatchesStore = map;
  }
  return globalThis.__nirnoydxBatchesStore;
}

export function getInMemoryHoldsMap(): Map<string, StockHoldRow> {
  if (!globalThis.__nirnoydxHoldsStore) {
    const map = new Map<string, StockHoldRow>();
    globalThis.__nirnoydxHoldsStore = map;
  }
  return globalThis.__nirnoydxHoldsStore;
}

export function getInMemoryAntibioticSalesMap(): Map<string, AntibioticSaleRow> {
  if (!globalThis.__nirnoydxAntibioticSalesStore) {
    const map = new Map<string, AntibioticSaleRow>();
    const seedSale: AntibioticSaleRow = {
      id: 'seed-abx-sale-1',
      pharmacy_id: DEMO_PHARMACY_ID,
      batch_id: 'seed-batch-demo-3',
      brand_name: 'Azin',
      generic_name: 'Azithromycin',
      strength: '500 mg',
      batch_no: 'AC-5519B',
      quantity_sold: 1,
      unit_type: 'strip',
      prescriber_name: 'Dr. Mahmudul Karim',
      prescriber_bmdc: 'A-54821',
      patient_ref: 'Rahim M.',
      cash_memo_no: 'CM-2026-104',
      red_label_verified: true,
      sold_at: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
    };
    map.set(seedSale.id, seedSale);
    globalThis.__nirnoydxAntibioticSalesStore = map;
  }
  return globalThis.__nirnoydxAntibioticSalesStore;
}

export function generateHoldPickupCode(): string {
  const num = crypto.randomInt(1000, 10000);
  return `H-${num}`;
}
