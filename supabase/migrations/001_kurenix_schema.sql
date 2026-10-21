-- ============================================================================
-- KureNix — Bangladeshi Medical & Prescription Dispensing Verification Schema
-- Migration: 001_kurenix_schema.sql
-- Deterministic Brand-to-Generic Resolution using PostgreSQL pg_trgm
-- ============================================================================

-- 1. Enable pg_trgm extension for high-speed fuzzy trigram matching on OCR/handwriting
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- 2. Table: generics (Clinical Monograph & Safety Rules Knowledge Base)
CREATE TABLE IF NOT EXISTS public.generics (
  id BIGSERIAL PRIMARY KEY,
  generic_name TEXT UNIQUE NOT NULL,
  slug TEXT,
  monograph_link TEXT,
  drug_class TEXT,
  indication TEXT,
  indication_description TEXT,
  therapeutic_class_description TEXT,
  pharmacology_description TEXT,
  dosage_description TEXT,
  interaction_description TEXT,
  contraindications_description TEXT,
  side_effects_description TEXT,
  pregnancy_lactation_description TEXT,
  off_label_uses JSONB NOT NULL DEFAULT '[]'::jsonb,
  safety_rules JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE public.generics IS 'Master generic drug monographs and deterministic clinical safety flags for Bangladesh.';
COMMENT ON COLUMN public.generics.safety_rules IS 'Structured clinical flags for kidney/creatinine eGFR thresholds, liver/SGPT alerts, asthma/NSAID warnings, and pediatric limits.';

-- 3. Table: brands (Assorted Medicine Dataset of Bangladesh — Commercial Brands)
CREATE TABLE IF NOT EXISTS public.brands (
  id BIGSERIAL PRIMARY KEY,
  brand_id_external BIGINT UNIQUE,
  brand_name TEXT NOT NULL,
  medicine_type TEXT NOT NULL DEFAULT 'allopathic',
  slug TEXT,
  generic_id BIGINT REFERENCES public.generics(id) ON DELETE CASCADE,
  generic_name_raw TEXT NOT NULL,
  strength TEXT,
  strength_normalized TEXT,
  dosage_form TEXT,
  manufacturer TEXT,
  package_container TEXT,
  package_size TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE public.brands IS 'Commercial Bangladeshi pharmaceutical brands mapped deterministically to generics.';
COMMENT ON COLUMN public.brands.strength_normalized IS 'Lowercase, whitespace-stripped strength string (e.g. 500mg, 20mg/5ml) for exact dosage verification.';

-- 4. Table: discovered_brands (Self-Healing Auto-Discovery Queue for New Medicine Strips)
CREATE TABLE IF NOT EXISTS public.discovered_brands (
  id BIGSERIAL PRIMARY KEY,
  brand_name_scanned TEXT NOT NULL,
  generic_name_detected TEXT NOT NULL,
  generic_id BIGINT REFERENCES public.generics(id) ON DELETE SET NULL,
  strength TEXT,
  strength_normalized TEXT,
  dosage_form TEXT,
  manufacturer TEXT,
  dar_number TEXT,
  confidence_score NUMERIC(4, 3) DEFAULT 0.000,
  scan_count INT NOT NULL DEFAULT 1,
  verified_status TEXT NOT NULL DEFAULT 'pending_review' CHECK (verified_status IN ('pending_review', 'auto_promoted', 'rejected')),
  first_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (brand_name_scanned, strength_normalized)
);

COMMENT ON TABLE public.discovered_brands IS 'Self-healing staging table for newly launched Bangladeshi medicine strips scanned by users.';

-- 5. GIN Trigram & B-Tree Indexes for Sub-10ms Fuzzy Lookup
CREATE INDEX IF NOT EXISTS idx_brands_brand_name_trgm
  ON public.brands USING GIN (brand_name gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_generics_generic_name_trgm
  ON public.generics USING GIN (generic_name gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_brands_generic_id
  ON public.brands (generic_id);

CREATE INDEX IF NOT EXISTS idx_brands_strength_normalized
  ON public.brands (strength_normalized);

CREATE INDEX IF NOT EXISTS idx_brands_brand_strength_unique
  ON public.brands (LOWER(brand_name), COALESCE(strength_normalized, ''), COALESCE(LOWER(dosage_form), ''));

-- 6. Helper SQL Function: Normalize Strength Strings Consistently Inside Postgres
CREATE OR REPLACE FUNCTION public.normalize_strength_text(raw_strength TEXT)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE
    WHEN raw_strength IS NULL OR BTRIM(raw_strength) = '' THEN NULL
    ELSE REGEXP_REPLACE(LOWER(BTRIM(raw_strength)), '\s+', '', 'g')
  END;
$$;

-- 7. RPC Function: match_bd_medicine
-- Performs deterministic pg_trgm similarity matching on Bangladeshi brand names
-- with optional strength boosting and full clinical monograph join.
CREATE OR REPLACE FUNCTION public.match_bd_medicine(
  p_brand_query TEXT,
  p_strength_query TEXT DEFAULT NULL,
  p_limit INT DEFAULT 5
)
RETURNS TABLE (
  brand_id BIGINT,
  brand_name TEXT,
  medicine_type TEXT,
  dosage_form TEXT,
  strength TEXT,
  strength_normalized TEXT,
  manufacturer TEXT,
  package_container TEXT,
  package_size TEXT,
  generic_id BIGINT,
  generic_name TEXT,
  drug_class TEXT,
  indication TEXT,
  indication_description TEXT,
  dosage_description TEXT,
  interaction_description TEXT,
  contraindications_description TEXT,
  side_effects_description TEXT,
  pregnancy_lactation_description TEXT,
  off_label_uses JSONB,
  safety_rules JSONB,
  brand_similarity REAL,
  strength_exact_match BOOLEAN,
  composite_score REAL
)
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
  v_clean_brand TEXT := BTRIM(COALESCE(p_brand_query, ''));
  v_norm_strength TEXT := public.normalize_strength_text(p_strength_query);
BEGIN
  IF v_clean_brand = '' THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT
    b.id AS brand_id,
    b.brand_name,
    b.medicine_type,
    b.dosage_form,
    b.strength,
    b.strength_normalized,
    b.manufacturer,
    b.package_container,
    b.package_size,
    g.id AS generic_id,
    COALESCE(g.generic_name, b.generic_name_raw) AS generic_name,
    g.drug_class,
    g.indication,
    g.indication_description,
    g.dosage_description,
    g.interaction_description,
    g.contraindications_description,
    g.side_effects_description,
    g.pregnancy_lactation_description,
    COALESCE(g.off_label_uses, '[]'::jsonb) AS off_label_uses,
    COALESCE(g.safety_rules, '{}'::jsonb) AS safety_rules,
    similarity(b.brand_name, v_clean_brand)::REAL AS brand_similarity,
    CASE
      WHEN v_norm_strength IS NOT NULL
           AND b.strength_normalized IS NOT NULL
           AND b.strength_normalized = v_norm_strength
      THEN TRUE
      ELSE FALSE
    END AS strength_exact_match,
    (
      similarity(b.brand_name, v_clean_brand) +
      CASE
        WHEN LOWER(b.brand_name) = LOWER(v_clean_brand) THEN 0.35
        WHEN LOWER(b.brand_name) LIKE LOWER(v_clean_brand) || '%' THEN 0.15
        ELSE 0.0
      END +
      CASE
        WHEN v_norm_strength IS NOT NULL
             AND b.strength_normalized IS NOT NULL
             AND b.strength_normalized = v_norm_strength
        THEN 0.25
        WHEN v_norm_strength IS NOT NULL
             AND b.strength_normalized IS NOT NULL
             AND b.strength_normalized LIKE '%' || v_norm_strength || '%'
        THEN 0.10
        ELSE 0.0
      END
    )::REAL AS composite_score
  FROM public.brands b
  LEFT JOIN public.generics g ON g.id = b.generic_id
  WHERE
    b.brand_name % v_clean_brand
    OR b.brand_name ILIKE '%' || v_clean_brand || '%'
    OR COALESCE(g.generic_name, b.generic_name_raw) % v_clean_brand
  ORDER BY
    composite_score DESC,
    similarity(b.brand_name, v_clean_brand) DESC,
    b.brand_name ASC
  LIMIT GREATEST(1, LEAST(p_limit, 25));
END;
$$;
