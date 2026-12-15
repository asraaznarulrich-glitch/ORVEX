-- =============================================================================
-- ORVEX SaaS — Schéma PostgreSQL complet (CRM, Ventes & Facturation, Projets)
-- Sécurité multi-tenant par ligne (RLS), contraintes métier B2B/B2C & tâches,
-- portail client séparé et journal d'audit immuable.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- =============================================================================
-- 1. ORGANISATIONS, MEMBRES, INVITATIONS & AUDIT
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.organizations (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  name TEXT NOT NULL CHECK (length(trim(name)) > 0),
  slug TEXT NOT NULL UNIQUE CHECK (length(trim(slug)) > 0),
  sector TEXT NOT NULL DEFAULT 'Services B2B',
  city TEXT NOT NULL DEFAULT 'Paris',
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.team_members (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  organization_id TEXT NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  name TEXT NOT NULL CHECK (length(trim(name)) > 0),
  role TEXT NOT NULL DEFAULT 'Membre',
  email TEXT NOT NULL CHECK (length(trim(email)) > 0),
  crm_role TEXT NOT NULL DEFAULT 'Utilisateur' CHECK (crm_role IN ('Admin', 'Utilisateur')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (organization_id, id),
  UNIQUE (organization_id, email)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_team_members_org_user_unique
  ON public.team_members (organization_id, user_id)
  WHERE user_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.organization_invitations (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  organization_id TEXT NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  email TEXT NOT NULL CHECK (length(trim(email)) > 0),
  role_title TEXT NOT NULL DEFAULT 'Collaborateur',
  crm_role TEXT NOT NULL DEFAULT 'Utilisateur' CHECK (crm_role IN ('Admin', 'Utilisateur')),
  token TEXT NOT NULL UNIQUE DEFAULT encode(gen_random_bytes(24), 'hex'),
  status TEXT NOT NULL DEFAULT 'En attente' CHECK (status IN ('En attente', 'Acceptée', 'Révoquée', 'Expirée')),
  invited_by_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '7 days'),
  accepted_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS public.audit_logs (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  organization_id TEXT NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  actor_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  actor_email TEXT,
  action TEXT NOT NULL CHECK (length(trim(action)) > 0),
  entity_type TEXT NOT NULL CHECK (length(trim(entity_type)) > 0),
  entity_id TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_org_created
  ON public.audit_logs (organization_id, created_at DESC);

-- =============================================================================
-- 2. MODULE CRM (ENTREPRISES, PARTICULIERS, CONTACTS, RELATIONS N-N)
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.companies (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  organization_id TEXT NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (length(trim(name)) > 0),
  legal_name TEXT NOT NULL DEFAULT '',
  siret TEXT NOT NULL DEFAULT '',
  industry TEXT NOT NULL DEFAULT '',
  city TEXT NOT NULL DEFAULT '',
  country TEXT NOT NULL DEFAULT 'France',
  website TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  annual_revenue_eur NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (annual_revenue_eur >= 0),
  employee_count INTEGER NOT NULL DEFAULT 0 CHECK (employee_count >= 0),
  status TEXT NOT NULL DEFAULT 'Prospect' CHECK (status IN ('Actif', 'Prospect', 'Partenaire', 'En pause')),
  notes TEXT NOT NULL DEFAULT '',
  created_at DATE NOT NULL DEFAULT CURRENT_DATE,
  UNIQUE (organization_id, id)
);

CREATE TABLE IF NOT EXISTS public.individuals (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  organization_id TEXT NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  first_name TEXT NOT NULL CHECK (length(trim(first_name)) > 0),
  last_name TEXT NOT NULL CHECK (length(trim(last_name)) > 0),
  email TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  city TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  segment TEXT NOT NULL DEFAULT 'Prospect' CHECK (segment IN ('Client', 'Prospect', 'VIP', 'Ancien client')),
  notes TEXT NOT NULL DEFAULT '',
  created_at DATE NOT NULL DEFAULT CURRENT_DATE,
  UNIQUE (organization_id, id)
);

CREATE TABLE IF NOT EXISTS public.contacts (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  organization_id TEXT NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  first_name TEXT NOT NULL CHECK (length(trim(first_name)) > 0),
  last_name TEXT NOT NULL CHECK (length(trim(last_name)) > 0),
  email TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  linkedin_handle TEXT NOT NULL DEFAULT '',
  preferred_channel TEXT NOT NULL DEFAULT 'Email' CHECK (preferred_channel IN ('Email', 'Téléphone', 'Visio')),
  notes TEXT NOT NULL DEFAULT '',
  created_at DATE NOT NULL DEFAULT CURRENT_DATE,
  UNIQUE (organization_id, id)
);

CREATE TABLE IF NOT EXISTS public.contact_company_links (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  organization_id TEXT NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  contact_id TEXT NOT NULL,
  company_id TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'Interlocuteur',
  department TEXT NOT NULL DEFAULT 'Général',
  is_primary BOOLEAN NOT NULL DEFAULT false,
  since TEXT NOT NULL DEFAULT to_char(CURRENT_DATE, 'YYYY-MM'),
  UNIQUE (organization_id, id),
  UNIQUE (organization_id, contact_id, company_id),
  UNIQUE (organization_id, company_id, contact_id),
  FOREIGN KEY (organization_id, company_id) REFERENCES public.companies(organization_id, id) ON DELETE CASCADE,
  FOREIGN KEY (organization_id, contact_id) REFERENCES public.contacts(organization_id, id) ON DELETE CASCADE
);

-- =============================================================================
-- 3. INTERACTIONS B2B / B2C (CONTRAINTES STRICTES EN BASE)
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.crm_interactions (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  organization_id TEXT NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  scope TEXT NOT NULL CHECK (scope IN ('B2B', 'B2C')),
  company_id TEXT,
  contact_id TEXT,
  individual_id TEXT,
  channel TEXT NOT NULL CHECK (channel IN ('Email', 'Téléphone', 'Réunion', 'Note interne')),
  subject TEXT NOT NULL CHECK (length(trim(subject)) > 0),
  summary TEXT NOT NULL DEFAULT '',
  occurred_at TEXT NOT NULL,
  author_name TEXT NOT NULL DEFAULT 'Équipe ORVEX',
  CONSTRAINT chk_crm_interactions_b2b_b2c CHECK (
    (scope = 'B2B' AND company_id IS NOT NULL AND contact_id IS NOT NULL AND individual_id IS NULL)
    OR
    (scope = 'B2C' AND individual_id IS NOT NULL AND company_id IS NULL AND contact_id IS NULL)
  ),
  FOREIGN KEY (organization_id, company_id, contact_id)
    REFERENCES public.contact_company_links(organization_id, company_id, contact_id)
    MATCH SIMPLE ON DELETE RESTRICT,
  FOREIGN KEY (organization_id, individual_id)
    REFERENCES public.individuals(organization_id, id)
    MATCH SIMPLE ON DELETE RESTRICT
);

-- =============================================================================
-- 4. PROSPECTS & OPPORTUNITÉS
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.leads (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  organization_id TEXT NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK (length(trim(title)) > 0),
  source TEXT NOT NULL DEFAULT '',
  segment TEXT NOT NULL CHECK (segment IN ('B2B', 'B2C')),
  estimated_value_eur NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (estimated_value_eur >= 0),
  status TEXT NOT NULL DEFAULT 'Nouveau' CHECK (status IN ('Nouveau', 'Contacté', 'Qualifié', 'Disqualifié')),
  company_id TEXT,
  contact_id TEXT,
  individual_id TEXT,
  owner_id TEXT NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  created_at DATE NOT NULL DEFAULT CURRENT_DATE,
  CONSTRAINT chk_leads_segment_targets CHECK (
    (segment = 'B2B' AND individual_id IS NULL)
    OR
    (segment = 'B2C' AND company_id IS NULL AND contact_id IS NULL)
  ),
  FOREIGN KEY (organization_id, owner_id) REFERENCES public.team_members(organization_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (organization_id, company_id) REFERENCES public.companies(organization_id, id) MATCH SIMPLE ON DELETE SET NULL,
  FOREIGN KEY (organization_id, contact_id) REFERENCES public.contacts(organization_id, id) MATCH SIMPLE ON DELETE SET NULL,
  FOREIGN KEY (organization_id, individual_id) REFERENCES public.individuals(organization_id, id) MATCH SIMPLE ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS public.opportunities (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  organization_id TEXT NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK (length(trim(title)) > 0),
  stage TEXT NOT NULL DEFAULT 'Découverte' CHECK (stage IN ('Découverte', 'Qualification', 'Proposition', 'Négociation', 'Gagnée', 'Perdue')),
  amount_eur NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (amount_eur >= 0),
  probability_pct INTEGER NOT NULL DEFAULT 20 CHECK (probability_pct >= 0 AND probability_pct <= 100),
  expected_close_date DATE NOT NULL DEFAULT (CURRENT_DATE + 30),
  segment TEXT NOT NULL CHECK (segment IN ('B2B', 'B2C')),
  company_id TEXT,
  contact_id TEXT,
  individual_id TEXT,
  owner_id TEXT NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  created_at DATE NOT NULL DEFAULT CURRENT_DATE,
  UNIQUE (organization_id, id),
  CONSTRAINT chk_opportunities_segment_targets CHECK (
    (segment = 'B2B' AND individual_id IS NULL)
    OR
    (segment = 'B2C' AND company_id IS NULL AND contact_id IS NULL)
  ),
  FOREIGN KEY (organization_id, owner_id) REFERENCES public.team_members(organization_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (organization_id, company_id) REFERENCES public.companies(organization_id, id) MATCH SIMPLE ON DELETE SET NULL,
  FOREIGN KEY (organization_id, contact_id) REFERENCES public.contacts(organization_id, id) MATCH SIMPLE ON DELETE SET NULL,
  FOREIGN KEY (organization_id, individual_id) REFERENCES public.individuals(organization_id, id) MATCH SIMPLE ON DELETE SET NULL
);

-- =============================================================================
-- 5. MODULE VENTES & FACTURATION
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.organization_billing_settings (
  organization_id TEXT PRIMARY KEY REFERENCES public.organizations(id) ON DELETE CASCADE,
  currency_code TEXT NOT NULL DEFAULT 'EUR' CHECK (length(trim(currency_code)) >= 3),
  tax_label TEXT NOT NULL DEFAULT 'Taxe' CHECK (length(trim(tax_label)) > 0),
  default_tax_rate_pct NUMERIC(6, 3) NOT NULL DEFAULT 0 CHECK (default_tax_rate_pct >= 0),
  payment_terms_days INTEGER NOT NULL DEFAULT 30 CHECK (payment_terms_days >= 0),
  quote_prefix TEXT NOT NULL DEFAULT 'DEV' CHECK (length(trim(quote_prefix)) > 0),
  invoice_prefix TEXT NOT NULL DEFAULT 'FAC' CHECK (length(trim(invoice_prefix)) > 0)
);

CREATE TABLE IF NOT EXISTS public.catalog_items (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  organization_id TEXT NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  sku TEXT NOT NULL CHECK (length(trim(sku)) > 0),
  name TEXT NOT NULL CHECK (length(trim(name)) > 0),
  description TEXT NOT NULL DEFAULT '',
  item_type TEXT NOT NULL CHECK (item_type IN ('Produit', 'Service')),
  unit_price_excl_tax NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (unit_price_excl_tax >= 0),
  unit_label TEXT NOT NULL DEFAULT 'unité',
  tax_rate_pct NUMERIC(6, 3) NOT NULL DEFAULT 0 CHECK (tax_rate_pct >= 0),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at DATE NOT NULL DEFAULT CURRENT_DATE,
  UNIQUE (organization_id, id),
  UNIQUE (organization_id, sku)
);

CREATE TABLE IF NOT EXISTS public.quotes (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  organization_id TEXT NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  number TEXT NOT NULL CHECK (length(trim(number)) > 0),
  title TEXT NOT NULL CHECK (length(trim(title)) > 0),
  segment TEXT NOT NULL CHECK (segment IN ('B2B', 'B2C')),
  company_id TEXT,
  contact_id TEXT,
  individual_id TEXT,
  opportunity_id TEXT,
  issue_date DATE NOT NULL DEFAULT CURRENT_DATE,
  valid_until DATE NOT NULL DEFAULT (CURRENT_DATE + 30),
  status TEXT NOT NULL DEFAULT 'Brouillon' CHECK (status IN ('Brouillon', 'Envoyé', 'Accepté', 'Refusé', 'Converti')),
  currency_code TEXT NOT NULL DEFAULT 'EUR',
  tax_label TEXT NOT NULL DEFAULT 'Taxe',
  notes TEXT NOT NULL DEFAULT '',
  converted_invoice_id TEXT,
  created_at DATE NOT NULL DEFAULT CURRENT_DATE,
  UNIQUE (organization_id, id),
  UNIQUE (organization_id, number),
  CONSTRAINT chk_quotes_b2b_b2c CHECK (
    (segment = 'B2B' AND company_id IS NOT NULL AND individual_id IS NULL)
    OR
    (segment = 'B2C' AND individual_id IS NOT NULL AND company_id IS NULL AND contact_id IS NULL)
  ),
  FOREIGN KEY (organization_id, company_id) REFERENCES public.companies(organization_id, id) MATCH SIMPLE ON DELETE RESTRICT,
  FOREIGN KEY (organization_id, contact_id) REFERENCES public.contacts(organization_id, id) MATCH SIMPLE ON DELETE RESTRICT,
  FOREIGN KEY (organization_id, individual_id) REFERENCES public.individuals(organization_id, id) MATCH SIMPLE ON DELETE RESTRICT,
  FOREIGN KEY (organization_id, opportunity_id) REFERENCES public.opportunities(organization_id, id) MATCH SIMPLE ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS public.quote_lines (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  organization_id TEXT NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  quote_id TEXT NOT NULL,
  catalog_item_id TEXT,
  description TEXT NOT NULL CHECK (length(trim(description)) > 0),
  quantity NUMERIC(12, 3) NOT NULL CHECK (quantity > 0),
  unit_price_excl_tax NUMERIC(14, 2) NOT NULL CHECK (unit_price_excl_tax >= 0),
  discount_pct NUMERIC(6, 3) NOT NULL DEFAULT 0 CHECK (discount_pct >= 0 AND discount_pct <= 100),
  tax_rate_pct NUMERIC(6, 3) NOT NULL DEFAULT 0 CHECK (tax_rate_pct >= 0),
  line_order INTEGER NOT NULL DEFAULT 0,
  FOREIGN KEY (organization_id, quote_id) REFERENCES public.quotes(organization_id, id) ON DELETE CASCADE,
  FOREIGN KEY (organization_id, catalog_item_id) REFERENCES public.catalog_items(organization_id, id) MATCH SIMPLE ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS public.invoices (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  organization_id TEXT NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  number TEXT NOT NULL CHECK (length(trim(number)) > 0),
  title TEXT NOT NULL CHECK (length(trim(title)) > 0),
  segment TEXT NOT NULL CHECK (segment IN ('B2B', 'B2C')),
  company_id TEXT,
  contact_id TEXT,
  individual_id TEXT,
  opportunity_id TEXT,
  source_quote_id TEXT,
  issue_date DATE NOT NULL DEFAULT CURRENT_DATE,
  due_date DATE NOT NULL DEFAULT (CURRENT_DATE + 30),
  status TEXT NOT NULL DEFAULT 'Brouillon' CHECK (status IN ('Brouillon', 'Envoyée', 'Partiellement payée', 'Payée', 'En retard')),
  currency_code TEXT NOT NULL DEFAULT 'EUR',
  tax_label TEXT NOT NULL DEFAULT 'Taxe',
  notes TEXT NOT NULL DEFAULT '',
  created_at DATE NOT NULL DEFAULT CURRENT_DATE,
  UNIQUE (organization_id, id),
  UNIQUE (organization_id, number),
  CONSTRAINT chk_invoices_b2b_b2c CHECK (
    (segment = 'B2B' AND company_id IS NOT NULL AND individual_id IS NULL)
    OR
    (segment = 'B2C' AND individual_id IS NOT NULL AND company_id IS NULL AND contact_id IS NULL)
  ),
  FOREIGN KEY (organization_id, company_id) REFERENCES public.companies(organization_id, id) MATCH SIMPLE ON DELETE RESTRICT,
  FOREIGN KEY (organization_id, contact_id) REFERENCES public.contacts(organization_id, id) MATCH SIMPLE ON DELETE RESTRICT,
  FOREIGN KEY (organization_id, individual_id) REFERENCES public.individuals(organization_id, id) MATCH SIMPLE ON DELETE RESTRICT,
  FOREIGN KEY (organization_id, opportunity_id) REFERENCES public.opportunities(organization_id, id) MATCH SIMPLE ON DELETE SET NULL,
  FOREIGN KEY (organization_id, source_quote_id) REFERENCES public.quotes(organization_id, id) MATCH SIMPLE ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS public.invoice_lines (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  organization_id TEXT NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  invoice_id TEXT NOT NULL,
  catalog_item_id TEXT,
  description TEXT NOT NULL CHECK (length(trim(description)) > 0),
  quantity NUMERIC(12, 3) NOT NULL CHECK (quantity > 0),
  unit_price_excl_tax NUMERIC(14, 2) NOT NULL CHECK (unit_price_excl_tax >= 0),
  discount_pct NUMERIC(6, 3) NOT NULL DEFAULT 0 CHECK (discount_pct >= 0 AND discount_pct <= 100),
  tax_rate_pct NUMERIC(6, 3) NOT NULL DEFAULT 0 CHECK (tax_rate_pct >= 0),
  line_order INTEGER NOT NULL DEFAULT 0,
  FOREIGN KEY (organization_id, invoice_id) REFERENCES public.invoices(organization_id, id) ON DELETE CASCADE,
  FOREIGN KEY (organization_id, catalog_item_id) REFERENCES public.catalog_items(organization_id, id) MATCH SIMPLE ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS public.manual_payments (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  organization_id TEXT NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  invoice_id TEXT NOT NULL,
  amount NUMERIC(14, 2) NOT NULL CHECK (amount > 0),
  paid_at DATE NOT NULL DEFAULT CURRENT_DATE,
  method TEXT NOT NULL CHECK (method IN ('Virement bancaire', 'Chèque', 'Carte (saisie manuelle)', 'Espèces', 'Prélèvement')),
  reference TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (organization_id, invoice_id) REFERENCES public.invoices(organization_id, id) ON DELETE CASCADE
);

-- =============================================================================
-- 6. MODULE PROJETS & TÂCHES UNIFIÉES (CRM + PROJETS)
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.projects (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  organization_id TEXT NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  code TEXT NOT NULL CHECK (length(trim(code)) > 0),
  name TEXT NOT NULL CHECK (length(trim(name)) > 0),
  description TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'Planifié' CHECK (status IN ('Planifié', 'En cours', 'En pause', 'Terminé')),
  start_date DATE NOT NULL,
  due_date DATE NOT NULL,
  segment TEXT NOT NULL CHECK (segment IN ('B2B', 'B2C')),
  company_id TEXT,
  contact_id TEXT,
  individual_id TEXT,
  quote_id TEXT,
  invoice_id TEXT,
  created_at DATE NOT NULL DEFAULT CURRENT_DATE,
  UNIQUE (organization_id, id),
  UNIQUE (organization_id, code),
  CONSTRAINT chk_projects_dates CHECK (due_date >= start_date),
  CONSTRAINT chk_projects_b2b_b2c CHECK (
    (segment = 'B2B' AND company_id IS NOT NULL AND individual_id IS NULL)
    OR
    (segment = 'B2C' AND individual_id IS NOT NULL AND company_id IS NULL AND contact_id IS NULL)
  ),
  FOREIGN KEY (organization_id, company_id) REFERENCES public.companies(organization_id, id) MATCH SIMPLE ON DELETE RESTRICT,
  FOREIGN KEY (organization_id, contact_id) REFERENCES public.contacts(organization_id, id) MATCH SIMPLE ON DELETE RESTRICT,
  FOREIGN KEY (organization_id, individual_id) REFERENCES public.individuals(organization_id, id) MATCH SIMPLE ON DELETE RESTRICT,
  FOREIGN KEY (organization_id, quote_id) REFERENCES public.quotes(organization_id, id) MATCH SIMPLE ON DELETE SET NULL,
  FOREIGN KEY (organization_id, invoice_id) REFERENCES public.invoices(organization_id, id) MATCH SIMPLE ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS public.project_milestones (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  organization_id TEXT NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  project_id TEXT NOT NULL,
  title TEXT NOT NULL CHECK (length(trim(title)) > 0),
  description TEXT NOT NULL DEFAULT '',
  due_date DATE NOT NULL,
  status TEXT NOT NULL DEFAULT 'À venir' CHECK (status IN ('À venir', 'En cours', 'Atteint', 'En retard')),
  sort_order INTEGER NOT NULL DEFAULT 1,
  UNIQUE (organization_id, id),
  FOREIGN KEY (organization_id, project_id) REFERENCES public.projects(organization_id, id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS public.project_team_members (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  organization_id TEXT NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  project_id TEXT NOT NULL,
  member_id TEXT NOT NULL,
  project_role TEXT NOT NULL CHECK (length(trim(project_role)) > 0),
  allocation_pct INTEGER NOT NULL DEFAULT 25 CHECK (allocation_pct >= 0 AND allocation_pct <= 100),
  joined_at DATE NOT NULL DEFAULT CURRENT_DATE,
  UNIQUE (organization_id, project_id, member_id),
  FOREIGN KEY (organization_id, project_id) REFERENCES public.projects(organization_id, id) ON DELETE CASCADE,
  FOREIGN KEY (organization_id, member_id) REFERENCES public.team_members(organization_id, id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS public.crm_tasks (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  organization_id TEXT NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK (length(trim(title)) > 0),
  description TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'À faire' CHECK (status IN ('À faire', 'En cours', 'Terminée')),
  priority TEXT NOT NULL DEFAULT 'Normale' CHECK (priority IN ('Basse', 'Normale', 'Haute')),
  due_date DATE NOT NULL,
  assignee_id TEXT NOT NULL,
  observer_ids TEXT[] NOT NULL DEFAULT '{}'::text[],
  linked_entity_type TEXT CHECK (linked_entity_type IN ('company', 'individual', 'contact')),
  linked_entity_id TEXT,
  project_id TEXT,
  milestone_id TEXT,
  parent_task_id TEXT,
  created_at DATE NOT NULL DEFAULT CURRENT_DATE,
  UNIQUE (organization_id, id),
  CONSTRAINT chk_crm_tasks_single_assignee_not_observer CHECK (NOT (assignee_id = ANY(observer_ids))),
  FOREIGN KEY (organization_id, assignee_id) REFERENCES public.team_members(organization_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (organization_id, project_id) REFERENCES public.projects(organization_id, id) MATCH SIMPLE ON DELETE CASCADE,
  FOREIGN KEY (organization_id, milestone_id) REFERENCES public.project_milestones(organization_id, id) MATCH SIMPLE ON DELETE SET NULL,
  FOREIGN KEY (organization_id, parent_task_id) REFERENCES public.crm_tasks(organization_id, id) MATCH SIMPLE ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS public.time_entries (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  organization_id TEXT NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  project_id TEXT NOT NULL,
  task_id TEXT NOT NULL,
  member_id TEXT NOT NULL,
  logged_date DATE NOT NULL DEFAULT CURRENT_DATE,
  hours NUMERIC(5, 2) NOT NULL CHECK (hours > 0 AND hours <= 24),
  note TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (organization_id, project_id) REFERENCES public.projects(organization_id, id) ON DELETE CASCADE,
  FOREIGN KEY (organization_id, task_id) REFERENCES public.crm_tasks(organization_id, id) ON DELETE CASCADE,
  FOREIGN KEY (organization_id, member_id) REFERENCES public.team_members(organization_id, id) ON DELETE RESTRICT
);

-- =============================================================================
-- 7. PORTAIL CLIENT SÉPARÉ & MESSAGERIE
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.portal_configs (
  organization_id TEXT PRIMARY KEY REFERENCES public.organizations(id) ON DELETE CASCADE,
  portal_title TEXT NOT NULL DEFAULT 'Espace Client ORVEX',
  logo_style TEXT NOT NULL DEFAULT 'orvex' CHECK (logo_style IN ('orvex', 'monogram', 'hexagon', 'text')),
  logo_label TEXT NOT NULL DEFAULT 'ORVEX',
  primary_color TEXT NOT NULL DEFAULT '#101827',
  accent_color TEXT NOT NULL DEFAULT '#32CDBB',
  background_color TEXT NOT NULL DEFAULT '#F4F3EF',
  welcome_title TEXT NOT NULL DEFAULT 'Bienvenue dans votre espace client',
  welcome_message TEXT NOT NULL DEFAULT 'Consultez les informations de votre compte et échangez avec notre équipe.',
  visible_sections JSONB NOT NULL DEFAULT '{"accountInfo":true,"opportunities":true,"tasks":true,"communications":true}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.client_portal_accounts (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  organization_id TEXT NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  portal_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  scope TEXT NOT NULL CHECK (scope IN ('B2B', 'B2C')),
  company_id TEXT,
  contact_id TEXT,
  individual_id TEXT,
  display_name TEXT NOT NULL CHECK (length(trim(display_name)) > 0),
  email TEXT NOT NULL CHECK (length(trim(email)) > 0),
  access_status TEXT NOT NULL DEFAULT 'En attente' CHECK (access_status IN ('En attente', 'Validé', 'Suspendu')),
  validated_at DATE,
  validated_by_member_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (organization_id, id),
  CONSTRAINT chk_portal_accounts_b2b_b2c CHECK (
    (scope = 'B2B' AND company_id IS NOT NULL AND contact_id IS NOT NULL AND individual_id IS NULL)
    OR
    (scope = 'B2C' AND individual_id IS NOT NULL AND company_id IS NULL AND contact_id IS NULL)
  ),
  FOREIGN KEY (organization_id, company_id, contact_id)
    REFERENCES public.contact_company_links(organization_id, company_id, contact_id)
    MATCH SIMPLE ON DELETE RESTRICT,
  FOREIGN KEY (organization_id, individual_id)
    REFERENCES public.individuals(organization_id, id)
    MATCH SIMPLE ON DELETE RESTRICT,
  FOREIGN KEY (organization_id, validated_by_member_id)
    REFERENCES public.team_members(organization_id, id)
    MATCH SIMPLE ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS public.portal_messages (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  organization_id TEXT NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  portal_account_id TEXT NOT NULL,
  sender_type TEXT NOT NULL CHECK (sender_type IN ('Entreprise', 'Client')),
  sender_name TEXT NOT NULL CHECK (length(trim(sender_name)) > 0),
  body TEXT NOT NULL CHECK (length(trim(body)) > 0),
  sent_at TEXT NOT NULL DEFAULT to_char(now(), 'YYYY-MM-DD HH24:MI'),
  FOREIGN KEY (organization_id, portal_account_id)
    REFERENCES public.client_portal_accounts(organization_id, id)
    ON DELETE CASCADE
);

-- =============================================================================
-- 8. TRIGGERS MÉTIER (OBSERVATEURS, SOUS-TÂCHES, PAIEMENTS, SÉCURITÉ PORTAIL)
-- =============================================================================

CREATE OR REPLACE FUNCTION public.validate_crm_task_integrity()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_obs TEXT;
  v_parent_project_id TEXT;
  v_parent_parent_id TEXT;
BEGIN
  IF NEW.assignee_id IS NULL OR length(trim(NEW.assignee_id)) = 0 THEN
    RAISE EXCEPTION 'Erreur tâche : un responsable unique est obligatoire.';
  END IF;

  IF NEW.observer_ids IS NOT NULL THEN
    IF NEW.assignee_id = ANY(NEW.observer_ids) THEN
      RAISE EXCEPTION 'Erreur tâche : le responsable ne peut pas figurer dans les observateurs.';
    END IF;

    FOREACH v_obs IN ARRAY NEW.observer_ids LOOP
      IF NOT EXISTS (
        SELECT 1 FROM public.team_members tm
        WHERE tm.organization_id = NEW.organization_id AND tm.id = v_obs
      ) THEN
        RAISE EXCEPTION 'Erreur tâche : un observateur (%) n''appartient pas à cette organisation.', v_obs;
      END IF;
    END LOOP;
  END IF;

  IF NEW.parent_task_id IS NOT NULL THEN
    IF NEW.parent_task_id = NEW.id THEN
      RAISE EXCEPTION 'Erreur sous-tâche : une tâche ne peut pas être sa propre parente.';
    END IF;

    SELECT project_id, parent_task_id
      INTO v_parent_project_id, v_parent_parent_id
      FROM public.crm_tasks
      WHERE organization_id = NEW.organization_id AND id = NEW.parent_task_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Erreur sous-tâche : tâche parente introuvable dans cette organisation.';
    END IF;

    IF v_parent_parent_id IS NOT NULL THEN
      RAISE EXCEPTION 'Erreur sous-tâche : une sous-tâche ne peut pas dépendre d''une autre sous-tâche.';
    END IF;

    IF NEW.project_id IS DISTINCT FROM v_parent_project_id THEN
      RAISE EXCEPTION 'Erreur sous-tâche : la sous-tâche doit appartenir au même projet que la tâche parente.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_crm_task_integrity ON public.crm_tasks;
CREATE TRIGGER trg_validate_crm_task_integrity
  BEFORE INSERT OR UPDATE ON public.crm_tasks
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_crm_task_integrity();

CREATE OR REPLACE FUNCTION public.validate_time_entry_project_task()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.crm_tasks t
    WHERE t.organization_id = NEW.organization_id
      AND t.id = NEW.task_id
      AND t.project_id = NEW.project_id
  ) THEN
    RAISE EXCEPTION 'Erreur temps : la tâche sélectionnée n''appartient pas à ce projet.';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_time_entry_project_task ON public.time_entries;
CREATE TRIGGER trg_validate_time_entry_project_task
  BEFORE INSERT OR UPDATE ON public.time_entries
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_time_entry_project_task();

-- =============================================================================
-- 9. JOURNAL D'AUDIT DES ACTIONS SENSIBLES (IMMUABLE)
-- =============================================================================

CREATE OR REPLACE FUNCTION public.write_audit_log(
  p_organization_id TEXT,
  p_action TEXT,
  p_entity_type TEXT,
  p_entity_id TEXT,
  p_metadata JSONB DEFAULT '{}'::jsonb
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.audit_logs (
    organization_id,
    actor_user_id,
    actor_email,
    action,
    entity_type,
    entity_id,
    metadata
  )
  VALUES (
    p_organization_id,
    auth.uid(),
    COALESCE(auth.jwt() ->> 'email', 'system'),
    p_action,
    p_entity_type,
    p_entity_id,
    COALESCE(p_metadata, '{}'::jsonb)
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.audit_sensitive_changes()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_TABLE_NAME = 'team_members' THEN
    IF TG_OP = 'INSERT' THEN
      PERFORM public.write_audit_log(NEW.organization_id, 'MEMBRE_AJOUTE', 'team_member', NEW.id, jsonb_build_object('email', NEW.email, 'crm_role', NEW.crm_role));
    ELSIF TG_OP = 'UPDATE' AND OLD.crm_role IS DISTINCT FROM NEW.crm_role THEN
      PERFORM public.write_audit_log(NEW.organization_id, 'ROLE_CRM_MODIFIE', 'team_member', NEW.id, jsonb_build_object('ancien_role', OLD.crm_role, 'nouveau_role', NEW.crm_role, 'email', NEW.email));
    ELSIF TG_OP = 'DELETE' THEN
      PERFORM public.write_audit_log(OLD.organization_id, 'MEMBRE_SUPPRIME', 'team_member', OLD.id, jsonb_build_object('email', OLD.email));
    END IF;
  ELSIF TG_TABLE_NAME = 'organization_invitations' THEN
    IF TG_OP = 'INSERT' THEN
      PERFORM public.write_audit_log(NEW.organization_id, 'INVITATION_CREEE', 'organization_invitation', NEW.id, jsonb_build_object('email', NEW.email, 'crm_role', NEW.crm_role));
    ELSIF TG_OP = 'UPDATE' AND OLD.status IS DISTINCT FROM NEW.status THEN
      PERFORM public.write_audit_log(NEW.organization_id, 'INVITATION_STATUT_MODIFIE', 'organization_invitation', NEW.id, jsonb_build_object('ancien_statut', OLD.status, 'nouveau_statut', NEW.status, 'email', NEW.email));
    END IF;
  ELSIF TG_TABLE_NAME = 'client_portal_accounts' THEN
    IF TG_OP = 'INSERT' THEN
      PERFORM public.write_audit_log(NEW.organization_id, 'PORTAIL_COMPTE_CREE', 'client_portal_account', NEW.id, jsonb_build_object('display_name', NEW.display_name, 'status', NEW.access_status));
    ELSIF TG_OP = 'UPDATE' AND OLD.access_status IS DISTINCT FROM NEW.access_status THEN
      PERFORM public.write_audit_log(NEW.organization_id, 'PORTAIL_ACCES_MODIFIE', 'client_portal_account', NEW.id, jsonb_build_object('ancien_statut', OLD.access_status, 'nouveau_statut', NEW.access_status, 'display_name', NEW.display_name));
    END IF;
  ELSIF TG_TABLE_NAME = 'portal_configs' THEN
    PERFORM public.write_audit_log(NEW.organization_id, 'PORTAIL_CONFIG_ENREGISTREE', 'portal_config', NEW.organization_id, jsonb_build_object('portal_title', NEW.portal_title));
  ELSIF TG_TABLE_NAME = 'quotes' THEN
    IF TG_OP = 'UPDATE' AND OLD.status IS DISTINCT FROM NEW.status AND NEW.status = 'Converti' THEN
      PERFORM public.write_audit_log(NEW.organization_id, 'DEVIS_CONVERTI_EN_FACTURE', 'quote', NEW.id, jsonb_build_object('number', NEW.number, 'invoice_id', NEW.converted_invoice_id));
    END IF;
  ELSIF TG_TABLE_NAME = 'manual_payments' THEN
    IF TG_OP = 'INSERT' THEN
      PERFORM public.write_audit_log(NEW.organization_id, 'PAIEMENT_MANUEL_ENREGISTRE', 'manual_payment', NEW.id, jsonb_build_object('invoice_id', NEW.invoice_id, 'amount', NEW.amount, 'method', NEW.method));
    END IF;
  ELSIF TG_TABLE_NAME = 'projects' THEN
    IF TG_OP = 'INSERT' AND NEW.quote_id IS NOT NULL THEN
      PERFORM public.write_audit_log(NEW.organization_id, 'PROJET_CREE_DEPUIS_DEVIS', 'project', NEW.id, jsonb_build_object('code', NEW.code, 'quote_id', NEW.quote_id));
    END IF;
  END IF;

  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_team_members ON public.team_members;
CREATE TRIGGER trg_audit_team_members AFTER INSERT OR UPDATE OR DELETE ON public.team_members FOR EACH ROW EXECUTE FUNCTION public.audit_sensitive_changes();

DROP TRIGGER IF EXISTS trg_audit_invitations ON public.organization_invitations;
CREATE TRIGGER trg_audit_invitations AFTER INSERT OR UPDATE ON public.organization_invitations FOR EACH ROW EXECUTE FUNCTION public.audit_sensitive_changes();

DROP TRIGGER IF EXISTS trg_audit_portal_accounts ON public.client_portal_accounts;
CREATE TRIGGER trg_audit_portal_accounts AFTER INSERT OR UPDATE ON public.client_portal_accounts FOR EACH ROW EXECUTE FUNCTION public.audit_sensitive_changes();

DROP TRIGGER IF EXISTS trg_audit_portal_configs ON public.portal_configs;
CREATE TRIGGER trg_audit_portal_configs AFTER INSERT OR UPDATE ON public.portal_configs FOR EACH ROW EXECUTE FUNCTION public.audit_sensitive_changes();

DROP TRIGGER IF EXISTS trg_audit_quotes_convert ON public.quotes;
CREATE TRIGGER trg_audit_quotes_convert AFTER UPDATE ON public.quotes FOR EACH ROW EXECUTE FUNCTION public.audit_sensitive_changes();

DROP TRIGGER IF EXISTS trg_audit_manual_payments ON public.manual_payments;
CREATE TRIGGER trg_audit_manual_payments AFTER INSERT ON public.manual_payments FOR EACH ROW EXECUTE FUNCTION public.audit_sensitive_changes();

DROP TRIGGER IF EXISTS trg_audit_projects_quote ON public.projects;
CREATE TRIGGER trg_audit_projects_quote AFTER INSERT ON public.projects FOR EACH ROW EXECUTE FUNCTION public.audit_sensitive_changes();

-- =============================================================================
-- 10. FONCTIONS DE SÉCURITÉ RLS & WORKFLOWS AUTHENTIFICATION / PORTAIL
-- =============================================================================

CREATE OR REPLACE FUNCTION public.is_org_member(p_org_id TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.team_members tm
    WHERE tm.organization_id = p_org_id
      AND tm.user_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.is_org_admin(p_org_id TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.team_members tm
    WHERE tm.organization_id = p_org_id
      AND tm.user_id = auth.uid()
      AND tm.crm_role = 'Admin'
  );
$$;

CREATE OR REPLACE FUNCTION public.current_member_id(p_org_id TEXT)
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT tm.id
  FROM public.team_members tm
  WHERE tm.organization_id = p_org_id
    AND tm.user_id = auth.uid()
  LIMIT 1;
$$;

-- Création d'une organisation avec promotion automatique de l'utilisateur en Admin
CREATE OR REPLACE FUNCTION public.create_organization_with_admin(
  p_name TEXT,
  p_slug TEXT,
  p_sector TEXT DEFAULT 'Services B2B',
  p_city TEXT DEFAULT 'Paris',
  p_owner_name TEXT DEFAULT NULL
)
RETURNS public.organizations
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_email TEXT := COALESCE(auth.jwt() ->> 'email', '');
  v_clean_slug TEXT;
  v_org public.organizations;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentification requise pour créer une organisation.';
  END IF;

  IF length(trim(COALESCE(p_name, ''))) = 0 THEN
    RAISE EXCEPTION 'Le nom de l''organisation est obligatoire.';
  END IF;

  v_clean_slug := lower(regexp_replace(COALESCE(NULLIF(trim(p_slug), ''), p_name), '[^a-zA-Z0-9]+', '-', 'g'));
  v_clean_slug := trim(both '-' from v_clean_slug) || '-' || substr(gen_random_uuid()::text, 1, 6);

  INSERT INTO public.organizations (name, slug, sector, city, created_by)
  VALUES (trim(p_name), v_clean_slug, COALESCE(NULLIF(trim(p_sector), ''), 'Services B2B'), COALESCE(NULLIF(trim(p_city), ''), 'Paris'), v_user_id)
  RETURNING * INTO v_org;

  INSERT INTO public.team_members (organization_id, user_id, name, role, email, crm_role)
  VALUES (
    v_org.id,
    v_user_id,
    COALESCE(NULLIF(trim(p_owner_name), ''), NULLIF(split_part(v_email, '@', 1), ''), 'Administrateur'),
    'Fondateur / Administrateur',
    v_email,
    'Admin'
  );

  INSERT INTO public.portal_configs (organization_id, logo_label)
  VALUES (v_org.id, upper(left(trim(p_name), 18)))
  ON CONFLICT (organization_id) DO NOTHING;

  INSERT INTO public.organization_billing_settings (organization_id)
  VALUES (v_org.id)
  ON CONFLICT (organization_id) DO NOTHING;

  PERFORM public.write_audit_log(
    v_org.id,
    'ORGANISATION_CREEE',
    'organization',
    v_org.id,
    jsonb_build_object('name', v_org.name, 'slug', v_org.slug)
  );

  RETURN v_org;
END;
$$;

-- Acceptation d'une invitation d'organisation par jeton
CREATE OR REPLACE FUNCTION public.accept_organization_invitation(p_token TEXT)
RETURNS public.team_members
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_email TEXT := lower(COALESCE(auth.jwt() ->> 'email', ''));
  v_inv public.organization_invitations;
  v_member public.team_members;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentification requise pour accepter une invitation.';
  END IF;

  SELECT * INTO v_inv
  FROM public.organization_invitations
  WHERE token = trim(p_token)
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invitation introuvable ou jeton invalide.';
  END IF;

  IF v_inv.status <> 'En attente' THEN
    RAISE EXCEPTION 'Cette invitation n''est plus active (statut : %).', v_inv.status;
  END IF;

  IF v_inv.expires_at < now() THEN
    UPDATE public.organization_invitations SET status = 'Expirée' WHERE id = v_inv.id;
    RAISE EXCEPTION 'Cette invitation a expiré.';
  END IF;

  IF lower(v_inv.email) <> v_email THEN
    RAISE EXCEPTION 'L''adresse e-mail connectée (%) ne correspond pas à l''invitation (%).', v_email, v_inv.email;
  END IF;

  INSERT INTO public.team_members (organization_id, user_id, name, role, email, crm_role)
  VALUES (
    v_inv.organization_id,
    v_user_id,
    COALESCE(NULLIF(auth.jwt() -> 'user_metadata' ->> 'full_name', ''), split_part(v_inv.email, '@', 1)),
    v_inv.role_title,
    v_inv.email,
    v_inv.crm_role
  )
  ON CONFLICT (organization_id, email) DO UPDATE
    SET user_id = EXCLUDED.user_id,
        crm_role = EXCLUDED.crm_role,
        role = EXCLUDED.role
  RETURNING * INTO v_member;

  UPDATE public.organization_invitations
  SET status = 'Acceptée', accepted_at = now()
  WHERE id = v_inv.id;

  RETURN v_member;
END;
$$;

-- Rattachement sécurisé des comptes portail client à l'utilisateur connecté par e-mail vérifié
CREATE OR REPLACE FUNCTION public.claim_client_portal_accounts()
RETURNS SETOF public.client_portal_accounts
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_email TEXT := lower(COALESCE(auth.jwt() ->> 'email', ''));
BEGIN
  IF v_user_id IS NULL OR length(v_email) = 0 THEN
    RETURN;
  END IF;

  UPDATE public.client_portal_accounts
  SET portal_user_id = v_user_id
  WHERE lower(email) = v_email
    AND portal_user_id IS NULL;

  RETURN QUERY
  SELECT *
  FROM public.client_portal_accounts
  WHERE portal_user_id = v_user_id
     OR lower(email) = v_email
  ORDER BY created_at DESC;
END;
$$;

-- Projection Portail Client STRICTEMENT filtrée (zéro note interne, zéro accès avant validation)
CREATE OR REPLACE FUNCTION public.get_client_portal_snapshot(
  p_organization_id TEXT,
  p_portal_account_id TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_org public.organizations;
  v_acc public.client_portal_accounts;
  v_cfg public.portal_configs;
  v_is_enterprise BOOLEAN;
  v_is_client_owner BOOLEAN;
  v_summary JSONB := NULL;
  v_opps JSONB := '[]'::jsonb;
  v_tasks JSONB := '[]'::jsonb;
  v_msgs JSONB := '[]'::jsonb;
  v_comp public.companies;
  v_cont public.contacts;
  v_link public.contact_company_links;
  v_ind public.individuals;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentification requise pour accéder au portail client.';
  END IF;

  SELECT * INTO v_org FROM public.organizations WHERE id = p_organization_id;
  SELECT * INTO v_acc FROM public.client_portal_accounts
   WHERE organization_id = p_organization_id AND id = p_portal_account_id;

  IF v_org.id IS NULL OR v_acc.id IS NULL THEN
    RETURN NULL;
  END IF;

  v_is_enterprise := public.is_org_member(p_organization_id);
  v_is_client_owner := (v_acc.portal_user_id = v_user_id)
    OR (lower(v_acc.email) = lower(COALESCE(auth.jwt() ->> 'email', '')));

  IF NOT v_is_enterprise AND NOT v_is_client_owner THEN
    RAISE EXCEPTION 'Accès refusé à ce compte portail client.';
  END IF;

  SELECT * INTO v_cfg FROM public.portal_configs WHERE organization_id = p_organization_id;
  IF v_cfg.organization_id IS NULL THEN
    v_cfg.organization_id := p_organization_id;
    v_cfg.portal_title := 'Espace Client ORVEX';
    v_cfg.logo_style := 'orvex';
    v_cfg.logo_label := 'ORVEX';
    v_cfg.primary_color := '#101827';
    v_cfg.accent_color := '#32CDBB';
    v_cfg.background_color := '#F4F3EF';
    v_cfg.welcome_title := 'Bienvenue dans votre espace client';
    v_cfg.welcome_message := 'Consultez les informations de votre compte et échangez avec notre équipe.';
    v_cfg.visible_sections := '{"accountInfo":true,"opportunities":true,"tasks":true,"communications":true}'::jsonb;
  END IF;

  -- Blocage absolu tant que l'entreprise n'a pas validé l'accès
  IF v_acc.access_status <> 'Validé' THEN
    RETURN jsonb_build_object(
      'organizationName', v_org.name,
      'config', jsonb_build_object(
        'organizationId', v_cfg.organization_id,
        'portalTitle', v_cfg.portal_title,
        'logoStyle', v_cfg.logo_style,
        'logoLabel', v_cfg.logo_label,
        'primaryColor', v_cfg.primary_color,
        'accentColor', v_cfg.accent_color,
        'backgroundColor', v_cfg.background_color,
        'welcomeTitle', v_cfg.welcome_title,
        'welcomeMessage', v_cfg.welcome_message,
        'visibleSections', v_cfg.visible_sections
      ),
      'account', jsonb_build_object(
        'id', v_acc.id,
        'organizationId', v_acc.organization_id,
        'portalUserId', v_acc.portal_user_id,
        'scope', v_acc.scope,
        'companyId', v_acc.company_id,
        'contactId', v_acc.contact_id,
        'individualId', v_acc.individual_id,
        'displayName', v_acc.display_name,
        'email', v_acc.email,
        'accessStatus', v_acc.access_status,
        'validatedAt', v_acc.validated_at,
        'validatedByMemberId', v_acc.validated_by_member_id
      ),
      'isValidated', false,
      'accountSummary', NULL,
      'opportunities', '[]'::jsonb,
      'tasks', '[]'::jsonb,
      'messages', '[]'::jsonb
    );
  END IF;

  -- Projection strictement filtrée (AUCUNE colonne `notes` ni `crm_interactions`)
  IF v_acc.scope = 'B2B' AND v_acc.company_id IS NOT NULL THEN
    SELECT * INTO v_comp FROM public.companies WHERE organization_id = p_organization_id AND id = v_acc.company_id;
    IF v_acc.contact_id IS NOT NULL THEN
      SELECT * INTO v_cont FROM public.contacts WHERE organization_id = p_organization_id AND id = v_acc.contact_id;
      SELECT * INTO v_link FROM public.contact_company_links
       WHERE organization_id = p_organization_id AND company_id = v_acc.company_id AND contact_id = v_acc.contact_id;
    END IF;

    IF v_comp.id IS NOT NULL THEN
      v_summary := jsonb_build_object(
        'title', v_comp.name,
        'subtitle', v_comp.legal_name || ' · ' || v_comp.industry,
        'email', COALESCE(NULLIF(v_cont.email, ''), v_comp.email),
        'phone', COALESCE(NULLIF(v_cont.phone, ''), v_comp.phone),
        'city', v_comp.city || ', ' || v_comp.country,
        'details', jsonb_build_array(
          jsonb_build_object('label', 'SIRET', 'value', v_comp.siret),
          jsonb_build_object('label', 'Statut du compte', 'value', v_comp.status),
          jsonb_build_object('label', 'Interlocuteur portail', 'value', COALESCE(v_cont.first_name || ' ' || v_cont.last_name, '—')),
          jsonb_build_object('label', 'Rôle dans l’entreprise', 'value', COALESCE(v_link.role, '—'))
        )
      );
    END IF;

    SELECT COALESCE(jsonb_agg(jsonb_build_object(
      'id', o.id,
      'title', o.title,
      'stage', o.stage,
      'amountEur', o.amount_eur,
      'expectedCloseDate', o.expected_close_date::text
    ) ORDER BY o.created_at DESC), '[]'::jsonb)
    INTO v_opps
    FROM public.opportunities o
    WHERE o.organization_id = p_organization_id
      AND o.segment = 'B2B'
      AND o.company_id = v_acc.company_id;

    SELECT COALESCE(jsonb_agg(jsonb_build_object(
      'id', t.id,
      'title', t.title,
      'status', t.status,
      'priority', t.priority,
      'dueDate', t.due_date::text
    ) ORDER BY t.due_date ASC), '[]'::jsonb)
    INTO v_tasks
    FROM public.crm_tasks t
    WHERE t.organization_id = p_organization_id
      AND t.linked_entity_type = 'company'
      AND t.linked_entity_id = v_acc.company_id;

  ELSIF v_acc.scope = 'B2C' AND v_acc.individual_id IS NOT NULL THEN
    SELECT * INTO v_ind FROM public.individuals WHERE organization_id = p_organization_id AND id = v_acc.individual_id;

    IF v_ind.id IS NOT NULL THEN
      v_summary := jsonb_build_object(
        'title', v_ind.first_name || ' ' || v_ind.last_name,
        'subtitle', 'Compte particulier · ' || v_ind.segment,
        'email', v_ind.email,
        'phone', v_ind.phone,
        'city', v_ind.city,
        'details', jsonb_build_array(
          jsonb_build_object('label', 'Adresse', 'value', COALESCE(NULLIF(v_ind.address, ''), v_ind.city)),
          jsonb_build_object('label', 'Statut client', 'value', v_ind.segment)
        )
      );
    END IF;

    SELECT COALESCE(jsonb_agg(jsonb_build_object(
      'id', o.id,
      'title', o.title,
      'stage', o.stage,
      'amountEur', o.amount_eur,
      'expectedCloseDate', o.expected_close_date::text
    ) ORDER BY o.created_at DESC), '[]'::jsonb)
    INTO v_opps
    FROM public.opportunities o
    WHERE o.organization_id = p_organization_id
      AND o.segment = 'B2C'
      AND o.individual_id = v_acc.individual_id;

    SELECT COALESCE(jsonb_agg(jsonb_build_object(
      'id', t.id,
      'title', t.title,
      'status', t.status,
      'priority', t.priority,
      'dueDate', t.due_date::text
    ) ORDER BY t.due_date ASC), '[]'::jsonb)
    INTO v_tasks
    FROM public.crm_tasks t
    WHERE t.organization_id = p_organization_id
      AND t.linked_entity_type = 'individual'
      AND t.linked_entity_id = v_acc.individual_id;
  END IF;

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'id', m.id,
    'organizationId', m.organization_id,
    'portalAccountId', m.portal_account_id,
    'senderType', m.sender_type,
    'senderName', m.sender_name,
    'body', m.body,
    'sentAt', m.sent_at
  ) ORDER BY m.sent_at ASC, m.id ASC), '[]'::jsonb)
  INTO v_msgs
  FROM public.portal_messages m
  WHERE m.organization_id = p_organization_id
    AND m.portal_account_id = p_portal_account_id;

  RETURN jsonb_build_object(
    'organizationName', v_org.name,
    'config', jsonb_build_object(
      'organizationId', v_cfg.organization_id,
      'portalTitle', v_cfg.portal_title,
      'logoStyle', v_cfg.logo_style,
      'logoLabel', v_cfg.logo_label,
      'primaryColor', v_cfg.primary_color,
      'accentColor', v_cfg.accent_color,
      'backgroundColor', v_cfg.background_color,
      'welcomeTitle', v_cfg.welcome_title,
      'welcomeMessage', v_cfg.welcome_message,
      'visibleSections', v_cfg.visible_sections
    ),
    'account', jsonb_build_object(
      'id', v_acc.id,
      'organizationId', v_acc.organization_id,
      'portalUserId', v_acc.portal_user_id,
      'scope', v_acc.scope,
      'companyId', v_acc.company_id,
      'contactId', v_acc.contact_id,
      'individualId', v_acc.individual_id,
      'displayName', v_acc.display_name,
      'email', v_acc.email,
      'accessStatus', v_acc.access_status,
      'validatedAt', v_acc.validated_at,
      'validatedByMemberId', v_acc.validated_by_member_id
    ),
    'isValidated', true,
    'accountSummary', v_summary,
    'opportunities', v_opps,
    'tasks', v_tasks,
    'messages', v_msgs
  );
END;
$$;

-- Envoi de message depuis le portail client (exige access_status = 'Validé')
CREATE OR REPLACE FUNCTION public.send_client_portal_message(
  p_organization_id TEXT,
  p_portal_account_id TEXT,
  p_body TEXT
)
RETURNS public.portal_messages
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_acc public.client_portal_accounts;
  v_msg public.portal_messages;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentification requise pour envoyer un message sur le portail.';
  END IF;

  IF length(trim(COALESCE(p_body, ''))) = 0 THEN
    RAISE EXCEPTION 'Le message ne peut pas être vide.';
  END IF;

  SELECT * INTO v_acc
  FROM public.client_portal_accounts
  WHERE organization_id = p_organization_id AND id = p_portal_account_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Compte portail introuvable.';
  END IF;

  IF v_acc.portal_user_id IS DISTINCT FROM v_user_id
     AND lower(v_acc.email) <> lower(COALESCE(auth.jwt() ->> 'email', '')) THEN
    RAISE EXCEPTION 'Accès refusé à ce compte portail.';
  END IF;

  IF v_acc.access_status <> 'Validé' THEN
    RAISE EXCEPTION 'Accès portail refusé : votre compte doit être validé par l''entreprise avant d''envoyer un message.';
  END IF;

  INSERT INTO public.portal_messages (
    organization_id,
    portal_account_id,
    sender_type,
    sender_name,
    body
  )
  VALUES (
    p_organization_id,
    p_portal_account_id,
    'Client',
    v_acc.display_name,
    trim(p_body)
  )
  RETURNING * INTO v_msg;

  RETURN v_msg;
END;
$$;

-- =============================================================================
-- 11. ACTIVATION STRICTE DE LA SÉCURITÉ PAR LIGNE (RLS + FORCE RLS) SUR TOUTES LES TABLES
-- =============================================================================

DO $$
DECLARE
  v_tbl TEXT;
  v_all_tables TEXT[] := ARRAY[
    'organizations',
    'team_members',
    'organization_invitations',
    'audit_logs',
    'companies',
    'individuals',
    'contacts',
    'contact_company_links',
    'crm_interactions',
    'leads',
    'opportunities',
    'organization_billing_settings',
    'catalog_items',
    'quotes',
    'quote_lines',
    'invoices',
    'invoice_lines',
    'manual_payments',
    'projects',
    'project_milestones',
    'project_team_members',
    'crm_tasks',
    'time_entries',
    'portal_configs',
    'client_portal_accounts',
    'portal_messages'
  ];
BEGIN
  FOREACH v_tbl IN ARRAY v_all_tables LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', v_tbl);
    EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY', v_tbl);
  END LOOP;
END $$;

-- Organizations: lecture/écriture uniquement pour les membres / admins de l'organisation
DROP POLICY IF EXISTS org_select_member ON public.organizations;
CREATE POLICY org_select_member ON public.organizations
  FOR SELECT TO authenticated
  USING (public.is_org_member(id));

DROP POLICY IF EXISTS org_update_admin ON public.organizations;
CREATE POLICY org_update_admin ON public.organizations
  FOR UPDATE TO authenticated
  USING (public.is_org_admin(id))
  WITH CHECK (public.is_org_admin(id));

-- Team Members: lecture membres, gestion rôles réservée aux Admins
DROP POLICY IF EXISTS tm_select_member ON public.team_members;
CREATE POLICY tm_select_member ON public.team_members
  FOR SELECT TO authenticated
  USING (public.is_org_member(organization_id));

DROP POLICY IF EXISTS tm_insert_admin ON public.team_members;
CREATE POLICY tm_insert_admin ON public.team_members
  FOR INSERT TO authenticated
  WITH CHECK (public.is_org_admin(organization_id));

DROP POLICY IF EXISTS tm_update_admin ON public.team_members;
CREATE POLICY tm_update_admin ON public.team_members
  FOR UPDATE TO authenticated
  USING (public.is_org_admin(organization_id))
  WITH CHECK (public.is_org_admin(organization_id));

DROP POLICY IF EXISTS tm_delete_admin ON public.team_members;
CREATE POLICY tm_delete_admin ON public.team_members
  FOR DELETE TO authenticated
  USING (public.is_org_admin(organization_id));

-- Organization Invitations: Admins de l'organisation uniquement
DROP POLICY IF EXISTS inv_admin_all ON public.organization_invitations;
CREATE POLICY inv_admin_all ON public.organization_invitations
  FOR ALL TO authenticated
  USING (public.is_org_admin(organization_id))
  WITH CHECK (public.is_org_admin(organization_id));

-- Audit Logs: lecture par Admins de l'organisation, insertion par membres, AUCUNE modification/suppression
DROP POLICY IF EXISTS audit_select_admin ON public.audit_logs;
CREATE POLICY audit_select_admin ON public.audit_logs
  FOR SELECT TO authenticated
  USING (public.is_org_admin(organization_id));

DROP POLICY IF EXISTS audit_insert_member ON public.audit_logs;
CREATE POLICY audit_insert_member ON public.audit_logs
  FOR INSERT TO authenticated
  WITH CHECK (public.is_org_member(organization_id));

REVOKE UPDATE, DELETE ON public.audit_logs FROM authenticated, anon;

-- Tables métier CRM / Ventes / Projets : isolation stricte par organization_id via is_org_member(organization_id)
DO $$
DECLARE
  v_tbl TEXT;
  v_tenant_tables TEXT[] := ARRAY[
    'companies',
    'individuals',
    'contacts',
    'contact_company_links',
    'crm_interactions',
    'leads',
    'opportunities',
    'organization_billing_settings',
    'catalog_items',
    'quotes',
    'quote_lines',
    'invoices',
    'invoice_lines',
    'manual_payments',
    'projects',
    'project_milestones',
    'project_team_members',
    'crm_tasks',
    'time_entries',
    'portal_messages'
  ];
BEGIN
  FOREACH v_tbl IN ARRAY v_tenant_tables LOOP
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation_all ON public.%I', v_tbl);
    EXECUTE format(
      'CREATE POLICY tenant_isolation_all ON public.%I FOR ALL TO authenticated USING (public.is_org_member(organization_id)) WITH CHECK (public.is_org_member(organization_id))',
      v_tbl
    );
  END LOOP;
END $$;

-- Portal Configs: lecture membres de l'org, écriture Admins CRM uniquement
DROP POLICY IF EXISTS pcfg_select_member ON public.portal_configs;
CREATE POLICY pcfg_select_member ON public.portal_configs
  FOR SELECT TO authenticated
  USING (public.is_org_member(organization_id));

DROP POLICY IF EXISTS pcfg_write_admin ON public.portal_configs;
CREATE POLICY pcfg_write_admin ON public.portal_configs
  FOR ALL TO authenticated
  USING (public.is_org_admin(organization_id))
  WITH CHECK (public.is_org_admin(organization_id));

-- Client Portal Accounts:
-- - Membres internes de l'org : lecture
-- - Admins CRM de l'org : création / validation / suspension
-- - Utilisateur portail authentifié : lecture de son propre compte uniquement (jamais d'auto-validation)
DROP POLICY IF EXISTS cpa_select_member_or_owner ON public.client_portal_accounts;
CREATE POLICY cpa_select_member_or_owner ON public.client_portal_accounts
  FOR SELECT TO authenticated
  USING (
    public.is_org_member(organization_id)
    OR portal_user_id = auth.uid()
    OR lower(email) = lower(COALESCE(auth.jwt() ->> 'email', ''))
  );

DROP POLICY IF EXISTS cpa_insert_admin ON public.client_portal_accounts;
CREATE POLICY cpa_insert_admin ON public.client_portal_accounts
  FOR INSERT TO authenticated
  WITH CHECK (public.is_org_admin(organization_id));

DROP POLICY IF EXISTS cpa_update_admin ON public.client_portal_accounts;
CREATE POLICY cpa_update_admin ON public.client_portal_accounts
  FOR UPDATE TO authenticated
  USING (public.is_org_admin(organization_id))
  WITH CHECK (public.is_org_admin(organization_id));

DROP POLICY IF EXISTS cpa_delete_admin ON public.client_portal_accounts;
CREATE POLICY cpa_delete_admin ON public.client_portal_accounts
  FOR DELETE TO authenticated
  USING (public.is_org_admin(organization_id));
