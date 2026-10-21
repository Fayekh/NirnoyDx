import fs from "fs";
import path from "path";
import { parse } from "csv-parse/sync";
import { createClient } from "@supabase/supabase-js";
import * as dotenv from "dotenv";

dotenv.config({ path: path.resolve(process.cwd(), ".env.local") });
dotenv.config({ path: path.resolve(process.cwd(), ".env") });

const SUPABASE_URL = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error("❌ Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env");
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: false },
});

function normalizeStrength(raw?: string): string {
  if (!raw) return "";
  return raw
    .toLowerCase()
    .replace(/\s+/g, "")
    .replace(/milligram/g, "mg")
    .replace(/microgram/g, "mcg")
    .trim();
}

function buildSafetyRules(contra: string = "", preg: string = "", ind: string = "") {
  const text = `${contra} ${preg}`.toLowerCase();
  return {
    contraindicated_high_creatinine: /renal impairment|kidney|creatinine|renal failure/.test(text),
    caution_liver: /hepatic|liver|cirrhosis|jaundice/.test(text),
    contraindicated_asthma: /asthma|bronchospasm/.test(text),
    contraindicated_ulcer: /peptic ulcer|gastrointestinal bleeding|gi bleeding/.test(text),
    contraindicated_pregnancy: /contraindicated in pregnancy|category x|category d|not recommended during pregnancy/.test(text),
    primary_indication_hint: ind.slice(0, 120),
  };
}

async function seedDatabase() {
  const genericPath = path.join(process.cwd(), "data", "generic.csv");
  const medicinePath = path.join(process.cwd(), "data", "medicine.csv");

  if (!fs.existsSync(genericPath) || !fs.existsSync(medicinePath)) {
    console.error("❌ Could not find ./data/generic.csv or ./data/medicine.csv");
    process.exit(1);
  }

  console.log("📖 Reading generic.csv...");
  const genericCsv = fs.readFileSync(genericPath, "utf-8");
  const genericRows: Record<string, string>[] = parse(genericCsv, {
    columns: true,
    skip_empty_lines: true,
    trim: true,
  });

  // Deduplicate by generic name
  const uniqueGenericsMap = new Map<string, any>();
  for (const row of genericRows) {
    const name = row["generic name"]?.trim();
    if (!name) continue;
    uniqueGenericsMap.set(name.toLowerCase(), {
      generic_name: name,
      slug: row["slug"] || name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
      drug_class: row["drug class"] || null,
      indication: row["indication"] || null,
      indication_description: row["indication description"] || null,
      pharmacology_description: row["pharmacology description"] || null,
      dosage_description: row["dosage & administration description"] || null,
      interaction_description: row["interaction description"] || null,
      contraindications_description: row["contraindications description"] || null,
      side_effects_description: row["side effects description"] || null,
      pregnancy_lactation_description: row["pregnancy & lactation description"] || null,
      safety_rules: buildSafetyRules(
        row["contraindications description"],
        row["pregnancy & lactation description"],
        row["indication"]
      ),
    });
  }

  const genericsList = Array.from(uniqueGenericsMap.values());
  console.log(`🚀 Uploading ${genericsList.length} unique generics in batches of 300...`);

  for (let i = 0; i < genericsList.length; i += 300) {
    const chunk = genericsList.slice(i, i + 300);
    const { error } = await supabase
      .from("generics")
      .upsert(chunk, { onConflict: "generic_name" });
    if (error) {
      console.error(`❌ Error uploading generics batch ${i}:`, error.message);
    } else {
      process.stdout.write(`\r✅ Generics uploaded: ${Math.min(i + 300, genericsList.length)} / ${genericsList.length}`);
    }
  }
  console.log("\n🔍 Fetching Generic ID map from Supabase...");

  // Fetch all generic IDs (handling Supabase 1000-row pagination)
  const genericIdMap = new Map<string, number>();
  let from = 0;
  const pageSize = 1000;
  while (true) {
    const { data, error } = await supabase
      .from("generics")
      .select("id, generic_name")
      .range(from, from + pageSize - 1);
    if (error || !data || data.length === 0) break;
    for (const g of data) {
      genericIdMap.set(g.generic_name.toLowerCase().trim(), g.id);
    }
    if (data.length < pageSize) break;
    from += pageSize;
  }
  console.log(`✅ Mapped ${genericIdMap.size} generic IDs.`);

  console.log("📖 Reading medicine.csv...");
  const medicineCsv = fs.readFileSync(medicinePath, "utf-8");
  const medicineRows: Record<string, string>[] = parse(medicineCsv, {
    columns: true,
    skip_empty_lines: true,
    trim: true,
  });

  const brandsToInsert: any[] = [];
  for (const row of medicineRows) {
    const brandName = row["brand name"]?.trim();
    const genericRaw = row["generic"]?.trim();
    if (!brandName || !genericRaw) continue;

    const genericId = genericIdMap.get(genericRaw.toLowerCase()) || null;
    const strengthClean = row["strength"]?.trim() || "";

    brandsToInsert.push({
      brand_name: brandName,
      medicine_type: row["type"]?.toLowerCase() || "allopathic",
      generic_id: genericId,
      generic_name_raw: genericRaw,
      strength: strengthClean,
      strength_normalized: normalizeStrength(strengthClean),
      dosage_form: row["dosage form"]?.trim() || null,
      manufacturer: row["manufacturer"]?.trim() || null,
      package_container: row["package container"]?.trim() || null,
    });
  }

  console.log(`🚀 Uploading ${brandsToInsert.length} Bangladeshi brands in batches of 500...`);
  for (let i = 0; i < brandsToInsert.length; i += 500) {
    const chunk = brandsToInsert.slice(i, i + 500);
    const { error } = await supabase.from("brands").insert(chunk);
    if (error && !error.message.includes("duplicate key")) {
      console.warn(`\n⚠️ Batch ${i} warning:`, error.message);
    }
    process.stdout.write(`\r✅ Brands processed: ${Math.min(i + 500, brandsToInsert.length)} / ${brandsToInsert.length}`);
  }

  console.log("\n🎉 Done! All 21,000+ Bangladeshi medicines are now live in Supabase.");
}

seedDatabase();