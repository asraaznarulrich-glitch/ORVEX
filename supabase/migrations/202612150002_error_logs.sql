-- =============================================================================
-- ORVEX SaaS — Journaux d'erreurs applicatifs & sécurité Edge (additionnel)
-- Stocke les erreurs expurgées de tout secret, accessibles en lecture aux
-- seuls administrateurs d'organisation via PostgreSQL RLS.
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.error_logs (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  organization_id TEXT REFERENCES public.organizations(id) ON DELETE CASCADE,
  error_ref TEXT NOT NULL CHECK (length(trim(error_ref)) BETWEEN 4 AND 32),
  environment TEXT NOT NULL DEFAULT 'production' CHECK (environment IN ('development', 'staging', 'production')),
  severity TEXT NOT NULL DEFAULT 'error' CHECK (severity IN ('info', 'warning', 'error', 'critical')),
  source TEXT NOT NULL CHECK (length(trim(source)) BETWEEN 1 AND 80),
  message TEXT NOT NULL CHECK (length(trim(message)) BETWEEN 1 AND 500),
  context JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_error_logs_org_created
  ON public.error_logs (organization_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_error_logs_created
  ON public.error_logs (created_at DESC);

ALTER TABLE public.error_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.error_logs FORCE ROW LEVEL SECURITY;

-- Seuls les administrateurs de l'organisation lisent les journaux de leur organisation
DROP POLICY IF EXISTS error_logs_admin_select ON public.error_logs;
CREATE POLICY error_logs_admin_select
  ON public.error_logs FOR SELECT TO authenticated
  USING (
    organization_id IS NOT NULL
    AND public.is_org_admin(organization_id)
  );

-- Les membres authentifiés peuvent enregistrer une erreur liée à leur organisation (ou globale sans org)
DROP POLICY IF EXISTS error_logs_member_insert ON public.error_logs;
CREATE POLICY error_logs_member_insert
  ON public.error_logs FOR INSERT TO authenticated
  WITH CHECK (
    organization_id IS NULL
    OR public.is_org_member(organization_id)
  );

-- L'intake pré-authentification (anon / Edge) n'est autorisé que sans organization_id
DROP POLICY IF EXISTS error_logs_anon_global_insert ON public.error_logs;
CREATE POLICY error_logs_anon_global_insert
  ON public.error_logs FOR INSERT TO anon
  WITH CHECK (
    organization_id IS NULL
  );

-- Journal append-only : aucune modification ou suppression côté client
REVOKE UPDATE, DELETE ON public.error_logs FROM authenticated, anon;
