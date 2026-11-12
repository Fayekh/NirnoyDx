-- =============================================================================
-- NirnoyDx — Nearby Pharmacy Stock Radar + Pre-Issued Pharmacy Partner Mode
-- Migration: 002_pharmacy_radar.sql
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.pharmacies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_code TEXT UNIQUE NOT NULL,
  secret_pin TEXT NOT NULL,
  name TEXT NOT NULL,
  owner_name TEXT,
  phone TEXT,
  address TEXT,
  lat DOUBLE PRECISION NOT NULL DEFAULT 24.3636,
  lng DOUBLE PRECISION NOT NULL DEFAULT 88.6241,
  is_claimed BOOLEAN NOT NULL DEFAULT FALSE,
  is_open BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.pharmacy_stock_status (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pharmacy_id UUID NOT NULL REFERENCES public.pharmacies(id) ON DELETE CASCADE,
  brand_id BIGINT,
  brand_name_snapshot TEXT NOT NULL,
  generic_name_snapshot TEXT,
  strength_snapshot TEXT NOT NULL DEFAULT '',
  dosage_form_snapshot TEXT,
  status TEXT NOT NULL CHECK (status IN ('PENDING', 'ENOUGH', 'LOW', 'OUT', 'ALT_AVAILABLE')),
  patient_lat DOUBLE PRECISION,
  patient_lng DOUBLE PRECISION,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '15 minutes'),
  UNIQUE (pharmacy_id, brand_name_snapshot, strength_snapshot)
);

-- 1. verify_pharmacy_partner RPC
CREATE OR REPLACE FUNCTION public.verify_pharmacy_partner(
  p_partner_code TEXT,
  p_secret_pin TEXT,
  p_lat DOUBLE PRECISION DEFAULT NULL,
  p_lng DOUBLE PRECISION DEFAULT NULL,
  p_shop_name TEXT DEFAULT NULL,
  p_phone TEXT DEFAULT NULL,
  p_address TEXT DEFAULT NULL
)
RETURNS public.pharmacies
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_pharmacy public.pharmacies;
BEGIN
  SELECT * INTO v_pharmacy
  FROM public.pharmacies
  WHERE UPPER(TRIM(partner_code)) = UPPER(TRIM(p_partner_code))
    AND TRIM(secret_pin) = TRIM(p_secret_pin)
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invalid Partner ID or 6-Digit PIN';
  END IF;

  UPDATE public.pharmacies
  SET
    lat = COALESCE(p_lat, lat),
    lng = COALESCE(p_lng, lng),
    name = COALESCE(NULLIF(TRIM(p_shop_name), ''), name),
    phone = COALESCE(NULLIF(TRIM(p_phone), ''), phone),
    address = COALESCE(NULLIF(TRIM(p_address), ''), address),
    is_claimed = CASE WHEN p_lat IS NOT NULL AND p_lng IS NOT NULL THEN TRUE ELSE is_claimed END
  WHERE id = v_pharmacy.id
  RETURNING * INTO v_pharmacy;

  RETURN v_pharmacy;
END;
$$;

-- 2. ping_pharmacy_stock RPC (Adaptive Anti-Spam TTL Cache)
CREATE OR REPLACE FUNCTION public.ping_pharmacy_stock(
  p_pharmacy_id UUID,
  p_brand_id BIGINT,
  p_brand_name TEXT,
  p_generic_name TEXT,
  p_strength TEXT,
  p_dosage_form TEXT,
  p_patient_lat DOUBLE PRECISION,
  p_patient_lng DOUBLE PRECISION
)
RETURNS public.pharmacy_stock_status
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_existing public.pharmacy_stock_status;
  v_result public.pharmacy_stock_status;
  v_clean_brand TEXT := TRIM(COALESCE(p_brand_name, ''));
  v_clean_strength TEXT := TRIM(COALESCE(p_strength, ''));
BEGIN
  SELECT * INTO v_existing
  FROM public.pharmacy_stock_status
  WHERE pharmacy_id = p_pharmacy_id
    AND LOWER(brand_name_snapshot) = LOWER(v_clean_brand)
    AND LOWER(COALESCE(strength_snapshot, '')) = LOWER(v_clean_strength)
  LIMIT 1;

  -- If active non-pending cached response exists, return cached row without pinging
  IF FOUND AND v_existing.status <> 'PENDING' AND v_existing.expires_at > NOW() THEN
    RETURN v_existing;
  END IF;

  INSERT INTO public.pharmacy_stock_status (
    pharmacy_id,
    brand_id,
    brand_name_snapshot,
    generic_name_snapshot,
    strength_snapshot,
    dosage_form_snapshot,
    status,
    patient_lat,
    patient_lng,
    updated_at,
    expires_at
  )
  VALUES (
    p_pharmacy_id,
    p_brand_id,
    v_clean_brand,
    p_generic_name,
    v_clean_strength,
    p_dosage_form,
    'PENDING',
    p_patient_lat,
    p_patient_lng,
    NOW(),
    NOW() + INTERVAL '15 minutes'
  )
  ON CONFLICT (pharmacy_id, brand_name_snapshot, strength_snapshot)
  DO UPDATE SET
    brand_id = COALESCE(EXCLUDED.brand_id, public.pharmacy_stock_status.brand_id),
    generic_name_snapshot = COALESCE(EXCLUDED.generic_name_snapshot, public.pharmacy_stock_status.generic_name_snapshot),
    dosage_form_snapshot = COALESCE(EXCLUDED.dosage_form_snapshot, public.pharmacy_stock_status.dosage_form_snapshot),
    status = 'PENDING',
    patient_lat = EXCLUDED.patient_lat,
    patient_lng = EXCLUDED.patient_lng,
    updated_at = NOW(),
    expires_at = NOW() + INTERVAL '15 minutes'
  RETURNING * INTO v_result;

  RETURN v_result;
END;
$$;

-- 3. respond_pharmacy_stock RPC
CREATE OR REPLACE FUNCTION public.respond_pharmacy_stock(
  p_request_id UUID,
  p_new_status TEXT,
  p_partner_code TEXT,
  p_secret_pin TEXT
)
RETURNS public.pharmacy_stock_status
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_pharmacy public.pharmacies;
  v_ttl INTERVAL;
  v_updated public.pharmacy_stock_status;
BEGIN
  SELECT * INTO v_pharmacy
  FROM public.pharmacies
  WHERE UPPER(TRIM(partner_code)) = UPPER(TRIM(p_partner_code))
    AND TRIM(secret_pin) = TRIM(p_secret_pin)
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Unauthorized pharmacy partner credentials';
  END IF;

  IF p_new_status IN ('ENOUGH', 'ALT_AVAILABLE') THEN
    v_ttl := INTERVAL '6 hours';
  ELSIF p_new_status = 'LOW' THEN
    v_ttl := INTERVAL '25 minutes';
  ELSIF p_new_status = 'OUT' THEN
    v_ttl := INTERVAL '8 hours';
  ELSE
    v_ttl := INTERVAL '15 minutes';
  END IF;

  UPDATE public.pharmacy_stock_status
  SET
    status = p_new_status,
    updated_at = NOW(),
    expires_at = NOW() + v_ttl
  WHERE id = p_request_id
    AND pharmacy_id = v_pharmacy.id
  RETURNING * INTO v_updated;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Stock request not found for this pharmacy';
  END IF;

  RETURN v_updated;
END;
$$;
