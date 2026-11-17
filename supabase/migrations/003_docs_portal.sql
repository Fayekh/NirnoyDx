-- =============================================================================
-- NirnoyDx — Standalone /docs Pitch Deck, Technical Documentation & Admin Portal
-- Migration: 003_docs_portal.sql
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.docs_portal (
  id TEXT PRIMARY KEY DEFAULT 'main',
  is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  bypass_schedule BOOLEAN NOT NULL DEFAULT FALSE,
  schedule_start TIMESTAMPTZ NOT NULL DEFAULT '2026-06-10T00:00:00+06:00',
  schedule_end TIMESTAMPTZ NOT NULL DEFAULT '2026-06-14T23:59:59+06:00',
  admin_pin TEXT NOT NULL DEFAULT '2026',
  team_name TEXT NOT NULL DEFAULT 'The Huslers',
  team_members JSONB NOT NULL DEFAULT '[]'::jsonb,
  sections JSONB NOT NULL DEFAULT '[]'::jsonb,
  draft_sections JSONB DEFAULT NULL,
  versions JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.docs_portal (
  id,
  is_enabled,
  bypass_schedule,
  schedule_start,
  schedule_end,
  admin_pin,
  team_name
)
VALUES (
  'main',
  TRUE,
  FALSE,
  '2026-06-10T00:00:00+06:00',
  '2026-06-14T23:59:59+06:00',
  '2026',
  'The Huslers'
)
ON CONFLICT (id) DO NOTHING;
