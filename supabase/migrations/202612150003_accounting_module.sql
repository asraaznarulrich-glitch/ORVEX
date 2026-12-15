-- =============================================================================
-- ORVEX SaaS — Module Comptabilité simple (additionnel)
-- Tables multi-tenant (organization_id + RLS + FORCE RLS),
-- lien fournisseurs CRM, passerelle automatique Paiement Facture -> Recette,
-- immutabilité stricte des écritures validées (contre-passation uniquement),
-- rapprochement par période, journal d'audit et stockage privé des justificatifs.
-- =============================================================================

-- =============================================================================
-- 1. PARAMÈTRES COMPTABLES & CATÉGORIES CONFIGURABLES PAR ORGANISATION
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.accounting_settings (
  organization_id TEXT PRIMARY KEY REFERENCES public.organizations(id) ON DELETE CASCADE,
  currency_code TEXT NOT NULL DEFAULT 'EUR' CHECK (length(trim(currency_code)) >= 3),
  tax_label TEXT NOT NULL DEFAULT 'Taxe' CHECK (length(trim(tax_label)) > 0),
  default_tax_rate_pct NUMERIC(6, 3) NOT NULL DEFAULT 0 CHECK (default_tax_rate_pct >= 0),
  fiscal_year_start_month INTEGER NOT NULL DEFAULT 1 CHECK (fiscal_year_start_month BETWEEN 1 AND 12),
  fiscal_year_start_day INTEGER NOT NULL DEFAULT 1 CHECK (fiscal_year_start_day BETWEEN 1 AND 28),
  entry_prefix TEXT NOT NULL DEFAULT 'ECR' CHECK (length(trim(entry_prefix)) > 0)
);

CREATE TABLE IF NOT EXISTS public.accounting_categories (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  organization_id TEXT NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  code TEXT NOT NULL CHECK (length(trim(code)) > 0),
  name TEXT NOT NULL CHECK (length(trim(name)) > 0),
  kind TEXT NOT NULL CHECK (kind IN ('Recette', 'Dépense')),
  description TEXT NOT NULL DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at DATE NOT NULL DEFAULT CURRENT_DATE,
  UNIQUE (organization_id, id),
  UNIQUE (organization_id, code)
);

-- =============================================================================
-- 2. FOURNISSEURS (EN LIEN AVEC LE CRM SANS DUPLICATION)
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.accounting_suppliers (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  organization_id TEXT NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  crm_company_id TEXT,
  crm_contact_id TEXT,
  name TEXT NOT NULL CHECK (length(trim(name)) > 0),
  tax_identifier TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  city TEXT NOT NULL DEFAULT '',
  default_category_id TEXT,
  notes TEXT NOT NULL DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at DATE NOT NULL DEFAULT CURRENT_DATE,
  UNIQUE (organization_id, id),
  FOREIGN KEY (organization_id, crm_company_id)
    REFERENCES public.companies(organization_id, id) MATCH SIMPLE ON DELETE SET NULL,
  FOREIGN KEY (organization_id, crm_contact_id)
    REFERENCES public.contacts(organization_id, id) MATCH SIMPLE ON DELETE SET NULL,
  FOREIGN KEY (organization_id, default_category_id)
    REFERENCES public.accounting_categories(organization_id, id) MATCH SIMPLE ON DELETE SET NULL
);

-- =============================================================================
-- 3. ÉCRITURES COMPTABLES (RECETTES & DÉPENSES) — IMMUABLES APRÈS VALIDATION
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.accounting_entries (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  organization_id TEXT NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  entry_number TEXT NOT NULL CHECK (length(trim(entry_number)) > 0),
  entry_type TEXT NOT NULL CHECK (entry_type IN ('Recette', 'Dépense')),
  status TEXT NOT NULL DEFAULT 'Brouillon' CHECK (status IN ('Brouillon', 'Validée', 'Annulée')),
  entry_date DATE NOT NULL DEFAULT CURRENT_DATE,
  label TEXT NOT NULL CHECK (length(trim(label)) > 0),
  description TEXT NOT NULL DEFAULT '',
  category_id TEXT NOT NULL,
  supplier_id TEXT,
  crm_company_id TEXT,
  crm_individual_id TEXT,
  source_module TEXT NOT NULL DEFAULT 'manual' CHECK (source_module IN ('manual', 'billing')),
  source_invoice_id TEXT,
  source_payment_id TEXT,
  payment_method TEXT NOT NULL DEFAULT 'Virement bancaire',
  reference TEXT NOT NULL DEFAULT '',
  currency_code TEXT NOT NULL DEFAULT 'EUR' CHECK (length(trim(currency_code)) >= 3),
  amount_excl_tax NUMERIC(14, 2) NOT NULL,
  tax_rate_pct NUMERIC(6, 3) NOT NULL DEFAULT 0 CHECK (tax_rate_pct >= 0),
  tax_amount NUMERIC(14, 2) NOT NULL,
  amount_incl_tax NUMERIC(14, 2) NOT NULL,
  is_reversal BOOLEAN NOT NULL DEFAULT false,
  reversed_entry_id TEXT,
  reversed_by_entry_id TEXT,
  reversal_reason TEXT NOT NULL DEFAULT '',
  validated_at TIMESTAMPTZ,
  validated_by_member_id TEXT,
  created_at DATE NOT NULL DEFAULT CURRENT_DATE,
  UNIQUE (organization_id, id),
  UNIQUE (organization_id, entry_number),
  UNIQUE (organization_id, source_payment_id),
  CONSTRAINT chk_accounting_entry_amounts_sign CHECK (
    (NOT is_reversal AND amount_excl_tax >= 0 AND tax_amount >= 0 AND amount_incl_tax >= 0 AND round(amount_excl_tax + tax_amount, 2) = round(amount_incl_tax, 2))
    OR
    (is_reversal AND reversed_entry_id IS NOT NULL AND amount_excl_tax <= 0 AND tax_amount <= 0 AND amount_incl_tax <= 0 AND round(amount_excl_tax + tax_amount, 2) = round(amount_incl_tax, 2))
  ),
  FOREIGN KEY (organization_id, category_id)
    REFERENCES public.accounting_categories(organization_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (organization_id, supplier_id)
    REFERENCES public.accounting_suppliers(organization_id, id) MATCH SIMPLE ON DELETE RESTRICT,
  FOREIGN KEY (organization_id, crm_company_id)
    REFERENCES public.companies(organization_id, id) MATCH SIMPLE ON DELETE SET NULL,
  FOREIGN KEY (organization_id, crm_individual_id)
    REFERENCES public.individuals(organization_id, id) MATCH SIMPLE ON DELETE SET NULL,
  FOREIGN KEY (organization_id, source_invoice_id)
    REFERENCES public.invoices(organization_id, id) MATCH SIMPLE ON DELETE RESTRICT,
  FOREIGN KEY (organization_id, reversed_entry_id)
    REFERENCES public.accounting_entries(organization_id, id) MATCH SIMPLE ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_accounting_entries_org_date
  ON public.accounting_entries (organization_id, entry_date DESC, entry_number DESC);

-- =============================================================================
-- 4. PIÈCES JUSTIFICATIVES (MÉTADONNÉES + BUCKET PRIVÉ) & RAPPROCHEMENT
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.accounting_attachments (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  organization_id TEXT NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  entry_id TEXT NOT NULL,
  file_name TEXT NOT NULL CHECK (length(trim(file_name)) > 0),
  mime_type TEXT NOT NULL DEFAULT 'application/pdf',
  file_size_bytes BIGINT NOT NULL DEFAULT 0 CHECK (file_size_bytes >= 0),
  storage_bucket TEXT NOT NULL DEFAULT 'accounting-receipts',
  storage_path TEXT NOT NULL CHECK (length(trim(storage_path)) > 0),
  uploaded_by_member_id TEXT,
  created_at DATE NOT NULL DEFAULT CURRENT_DATE,
  UNIQUE (organization_id, storage_path),
  FOREIGN KEY (organization_id, entry_id)
    REFERENCES public.accounting_entries(organization_id, id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS public.accounting_reconciliations (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  organization_id TEXT NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  entry_id TEXT NOT NULL,
  period_start DATE NOT NULL,
  period_end DATE NOT NULL,
  statement_reference TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  reconciled_at DATE NOT NULL DEFAULT CURRENT_DATE,
  reconciled_by_member_id TEXT,
  UNIQUE (organization_id, entry_id),
  CONSTRAINT chk_reconciliation_period CHECK (period_end >= period_start),
  FOREIGN KEY (organization_id, entry_id)
    REFERENCES public.accounting_entries(organization_id, id) ON DELETE RESTRICT
);

-- =============================================================================
-- 5. IMMUTABILITÉ DES ÉCRITURES VALIDÉES & CONTRE-PASSATION (ÉCRITURE INVERSE)
-- =============================================================================

CREATE OR REPLACE FUNCTION public.enforce_accounting_entry_immutability()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.status IN ('Validée', 'Annulée') THEN
      RAISE EXCEPTION 'Immutabilité comptable : une écriture validée ou annulée ne peut pas être supprimée.';
    END IF;
    RETURN OLD;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF OLD.status IN ('Validée', 'Annulée') THEN
      IF current_setting('orvex.reversing_entry', true) = 'true'
         AND OLD.status = 'Validée'
         AND NEW.status = 'Annulée'
         AND OLD.reversed_by_entry_id IS NULL
         AND NEW.reversed_by_entry_id IS NOT NULL
         AND NEW.organization_id = OLD.organization_id
         AND NEW.entry_number = OLD.entry_number
         AND NEW.entry_type = OLD.entry_type
         AND NEW.entry_date = OLD.entry_date
         AND NEW.label = OLD.label
         AND NEW.description = OLD.description
         AND NEW.category_id = OLD.category_id
         AND NEW.supplier_id IS NOT DISTINCT FROM OLD.supplier_id
         AND NEW.amount_excl_tax = OLD.amount_excl_tax
         AND NEW.tax_rate_pct = OLD.tax_rate_pct
         AND NEW.tax_amount = OLD.tax_amount
         AND NEW.amount_incl_tax = OLD.amount_incl_tax
         AND NEW.currency_code = OLD.currency_code
         AND NEW.is_reversal = OLD.is_reversal
      THEN
        RETURN NEW;
      END IF;

      RAISE EXCEPTION 'Immutabilité comptable : une écriture validée ou annulée ne peut plus être modifiée. Créez une écriture inverse.';
    END IF;

    IF NEW.status = 'Validée' AND OLD.status = 'Brouillon' AND NEW.validated_at IS NULL THEN
      NEW.validated_at := now();
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_accounting_entry_immutability ON public.accounting_entries;
CREATE TRIGGER trg_accounting_entry_immutability
  BEFORE UPDATE OR DELETE ON public.accounting_entries
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_accounting_entry_immutability();

CREATE OR REPLACE FUNCTION public.enforce_accounting_attachment_lock()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_entry_id TEXT := COALESCE(NEW.entry_id, OLD.entry_id);
  v_org_id TEXT := COALESCE(NEW.organization_id, OLD.organization_id);
  v_status TEXT;
BEGIN
  SELECT status INTO v_status
  FROM public.accounting_entries
  WHERE organization_id = v_org_id AND id = v_entry_id;

  IF v_status IN ('Validée', 'Annulée') THEN
    RAISE EXCEPTION 'Immutabilité comptable : les pièces justificatives d''une écriture validée ou annulée ne peuvent plus être modifiées.';
  END IF;

  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_accounting_attachment_lock ON public.accounting_attachments;
CREATE TRIGGER trg_accounting_attachment_lock
  BEFORE INSERT OR UPDATE OR DELETE ON public.accounting_attachments
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_accounting_attachment_lock();

CREATE OR REPLACE FUNCTION public.enforce_reconciliation_validated_only()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_status TEXT;
BEGIN
  SELECT status INTO v_status
  FROM public.accounting_entries
  WHERE organization_id = NEW.organization_id AND id = NEW.entry_id;

  IF v_status IS NULL OR v_status = 'Brouillon' THEN
    RAISE EXCEPTION 'Rapprochement impossible : seule une écriture validée peut être rapprochée.';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_reconciliation_validated_only ON public.accounting_reconciliations;
CREATE TRIGGER trg_reconciliation_validated_only
  BEFORE INSERT OR UPDATE ON public.accounting_reconciliations
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_reconciliation_validated_only();

CREATE OR REPLACE FUNCTION public.generate_next_accounting_entry_number(
  p_organization_id TEXT,
  p_year TEXT
)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_prefix TEXT;
  v_pattern TEXT;
  v_max_seq INTEGER := 0;
BEGIN
  SELECT COALESCE(NULLIF(trim(entry_prefix), ''), 'ECR') INTO v_prefix
  FROM public.accounting_settings
  WHERE organization_id = p_organization_id;

  v_prefix := COALESCE(v_prefix, 'ECR');
  v_pattern := v_prefix || '-' || p_year || '-';

  SELECT COALESCE(MAX(
    CASE
      WHEN substr(entry_number, length(v_pattern) + 1) ~ '^[0-9]+$'
      THEN substr(entry_number, length(v_pattern) + 1)::INTEGER
      ELSE 0
    END
  ), 0)
  INTO v_max_seq
  FROM public.accounting_entries
  WHERE organization_id = p_organization_id
    AND entry_number LIKE (v_pattern || '%');

  RETURN v_pattern || lpad((v_max_seq + 1)::text, 3, '0');
END;
$$;

-- Annulation par écriture inverse (contre-passation atomique)
CREATE OR REPLACE FUNCTION public.reverse_accounting_entry(
  p_organization_id TEXT,
  p_entry_id TEXT,
  p_reason TEXT,
  p_member_id TEXT DEFAULT NULL
)
RETURNS public.accounting_entries
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_orig public.accounting_entries;
  v_rev public.accounting_entries;
  v_next_num TEXT;
  v_clean_reason TEXT := trim(COALESCE(p_reason, ''));
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_org_member(p_organization_id) THEN
    RAISE EXCEPTION 'Accès refusé : utilisateur non membre de cette organisation.';
  END IF;

  IF length(v_clean_reason) = 0 THEN
    RAISE EXCEPTION 'Un motif d''annulation est obligatoire pour créer une écriture inverse.';
  END IF;

  SELECT * INTO v_orig
  FROM public.accounting_entries
  WHERE organization_id = p_organization_id AND id = p_entry_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Écriture comptable introuvable dans cette organisation.';
  END IF;

  IF v_orig.status <> 'Validée' THEN
    RAISE EXCEPTION 'Seule une écriture au statut « Validée » peut être annulée par une écriture inverse.';
  END IF;

  IF v_orig.is_reversal OR v_orig.reversed_by_entry_id IS NOT NULL THEN
    RAISE EXCEPTION 'Cette écriture a déjà été annulée ou constitue elle-même une écriture inverse.';
  END IF;

  v_next_num := public.generate_next_accounting_entry_number(
    p_organization_id,
    to_char(CURRENT_DATE, 'YYYY')
  );

  INSERT INTO public.accounting_entries (
    organization_id,
    entry_number,
    entry_type,
    status,
    entry_date,
    label,
    description,
    category_id,
    supplier_id,
    crm_company_id,
    crm_individual_id,
    source_module,
    source_invoice_id,
    payment_method,
    reference,
    currency_code,
    amount_excl_tax,
    tax_rate_pct,
    tax_amount,
    amount_incl_tax,
    is_reversal,
    reversed_entry_id,
    reversal_reason,
    validated_at,
    validated_by_member_id
  )
  VALUES (
    v_orig.organization_id,
    v_next_num,
    v_orig.entry_type,
    'Validée',
    CURRENT_DATE,
    '[Annulation ' || v_orig.entry_number || '] ' || v_orig.label,
    'Écriture inverse annulant ' || v_orig.entry_number || ' : ' || v_clean_reason,
    v_orig.category_id,
    v_orig.supplier_id,
    v_orig.crm_company_id,
    v_orig.crm_individual_id,
    v_orig.source_module,
    v_orig.source_invoice_id,
    v_orig.payment_method,
    'INV-' || v_orig.entry_number,
    v_orig.currency_code,
    -v_orig.amount_excl_tax,
    v_orig.tax_rate_pct,
    -v_orig.tax_amount,
    -v_orig.amount_incl_tax,
    true,
    v_orig.id,
    v_clean_reason,
    now(),
    COALESCE(p_member_id, public.current_member_id(p_organization_id))
  )
  RETURNING * INTO v_rev;

  PERFORM set_config('orvex.reversing_entry', 'true', true);
  UPDATE public.accounting_entries
  SET status = 'Annulée',
      reversed_by_entry_id = v_rev.id,
      reversal_reason = v_clean_reason
  WHERE id = v_orig.id AND organization_id = p_organization_id;
  PERFORM set_config('orvex.reversing_entry', 'false', true);

  PERFORM public.write_audit_log(
    p_organization_id,
    'ECRITURE_ANNULEE_CONTREPASSATION',
    'accounting_entry',
    v_orig.id,
    jsonb_build_object(
      'original_number', v_orig.entry_number,
      'reversal_id', v_rev.id,
      'reversal_number', v_rev.entry_number,
      'amount_incl_tax', v_rev.amount_incl_tax,
      'reason', v_clean_reason
    )
  );

  RETURN v_rev;
END;
$$;

-- =============================================================================
-- 6. PASSERELLE AUTOMATIQUE : PAIEMENT FACTURE VENTES -> RECETTE COMPTABLE
-- =============================================================================

CREATE OR REPLACE FUNCTION public.sync_manual_payment_to_accounting()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_inv public.invoices;
  v_inv_excl NUMERIC(14, 2) := 0;
  v_inv_incl NUMERIC(14, 2) := 0;
  v_ratio NUMERIC := 1;
  v_pay_excl NUMERIC(14, 2) := NEW.amount;
  v_pay_tax NUMERIC(14, 2) := 0;
  v_rate NUMERIC(6, 3) := 0;
  v_cat_id TEXT;
  v_entry_num TEXT;
BEGIN
  SELECT * INTO v_inv
  FROM public.invoices
  WHERE organization_id = NEW.organization_id AND id = NEW.invoice_id;

  IF NOT FOUND THEN
    RETURN NEW;
  END IF;

  SELECT
    COALESCE(SUM(round((quantity * unit_price_excl_tax) * (1 - discount_pct / 100.0), 2)), 0),
    COALESCE(SUM(round(round((quantity * unit_price_excl_tax) * (1 - discount_pct / 100.0), 2) * (1 + tax_rate_pct / 100.0), 2)), 0)
  INTO v_inv_excl, v_inv_incl
  FROM public.invoice_lines
  WHERE organization_id = NEW.organization_id AND invoice_id = NEW.invoice_id;

  IF v_inv_incl > 0 AND v_inv_excl > 0 THEN
    v_ratio := NEW.amount / v_inv_incl;
    v_pay_excl := round(v_inv_excl * v_ratio, 2);
    v_pay_tax := round(NEW.amount - v_pay_excl, 2);
    IF v_pay_excl > 0 THEN
      v_rate := round((v_pay_tax / v_pay_excl) * 100, 3);
    END IF;
  END IF;

  SELECT id INTO v_cat_id
  FROM public.accounting_categories
  WHERE organization_id = NEW.organization_id
    AND kind = 'Recette'
    AND is_active = true
  ORDER BY created_at ASC, id ASC
  LIMIT 1;

  IF v_cat_id IS NULL THEN
    INSERT INTO public.accounting_categories (organization_id, code, name, kind, description)
    VALUES (NEW.organization_id, 'REC-01', 'Ventes & Facturation', 'Recette', 'Recettes issues des factures clients.')
    ON CONFLICT (organization_id, code) DO UPDATE SET name = EXCLUDED.name
    RETURNING id INTO v_cat_id;
  END IF;

  v_entry_num := public.generate_next_accounting_entry_number(
    NEW.organization_id,
    to_char(NEW.paid_at, 'YYYY')
  );

  INSERT INTO public.accounting_entries (
    organization_id,
    entry_number,
    entry_type,
    status,
    entry_date,
    label,
    description,
    category_id,
    crm_company_id,
    crm_individual_id,
    source_module,
    source_invoice_id,
    source_payment_id,
    payment_method,
    reference,
    currency_code,
    amount_excl_tax,
    tax_rate_pct,
    tax_amount,
    amount_incl_tax,
    is_reversal,
    validated_at
  )
  VALUES (
    NEW.organization_id,
    v_entry_num,
    'Recette',
    'Validée',
    NEW.paid_at,
    'Paiement facture ' || v_inv.number || ' (' || v_inv.title || ')',
    'Recette générée automatiquement depuis le module Ventes & Facturation.',
    v_cat_id,
    v_inv.company_id,
    v_inv.individual_id,
    'billing',
    v_inv.id,
    NEW.id,
    NEW.method,
    NULLIF(trim(NEW.reference), ''),
    v_inv.currency_code,
    v_pay_excl,
    v_rate,
    v_pay_tax,
    NEW.amount,
    false,
    now()
  )
  ON CONFLICT (organization_id, source_payment_id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_manual_payment_to_accounting ON public.manual_payments;
CREATE TRIGGER trg_manual_payment_to_accounting
  AFTER INSERT ON public.manual_payments
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_manual_payment_to_accounting();

-- Initialisation automatique des paramètres comptables à la création d'une organisation
CREATE OR REPLACE FUNCTION public.init_org_accounting_defaults()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.accounting_settings (organization_id)
  VALUES (NEW.id)
  ON CONFLICT (organization_id) DO NOTHING;

  INSERT INTO public.accounting_categories (organization_id, code, name, kind, description)
  VALUES
    (NEW.id, 'REC-01', 'Ventes & Prestations', 'Recette', 'Recettes issues des factures clients.'),
    (NEW.id, 'DEP-01', 'Achats & Frais généraux', 'Dépense', 'Dépenses fournisseurs et frais courants.')
  ON CONFLICT (organization_id, code) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_init_org_accounting_defaults ON public.organizations;
CREATE TRIGGER trg_init_org_accounting_defaults
  AFTER INSERT ON public.organizations
  FOR EACH ROW
  EXECUTE FUNCTION public.init_org_accounting_defaults();

-- =============================================================================
-- 7. JOURNAL D'AUDIT COMPTABLE
-- =============================================================================

CREATE OR REPLACE FUNCTION public.audit_accounting_changes()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_TABLE_NAME = 'accounting_settings' THEN
    PERFORM public.write_audit_log(
      NEW.organization_id,
      'COMPTA_PARAMETRES_MODIFIES',
      'accounting_settings',
      NEW.organization_id,
      jsonb_build_object(
        'currency_code', NEW.currency_code,
        'tax_label', NEW.tax_label,
        'default_tax_rate_pct', NEW.default_tax_rate_pct,
        'fiscal_year_start_month', NEW.fiscal_year_start_month
      )
    );
  ELSIF TG_TABLE_NAME = 'accounting_entries' THEN
    IF TG_OP = 'INSERT' AND NEW.status = 'Validée' AND NOT NEW.is_reversal THEN
      PERFORM public.write_audit_log(
        NEW.organization_id,
        'ECRITURE_VALIDEE',
        'accounting_entry',
        NEW.id,
        jsonb_build_object(
          'entry_number', NEW.entry_number,
          'entry_type', NEW.entry_type,
          'source_module', NEW.source_module,
          'amount_incl_tax', NEW.amount_incl_tax,
          'currency_code', NEW.currency_code
        )
      );
    ELSIF TG_OP = 'UPDATE' AND OLD.status = 'Brouillon' AND NEW.status = 'Validée' THEN
      PERFORM public.write_audit_log(
        NEW.organization_id,
        'ECRITURE_VALIDEE',
        'accounting_entry',
        NEW.id,
        jsonb_build_object(
          'entry_number', NEW.entry_number,
          'entry_type', NEW.entry_type,
          'amount_incl_tax', NEW.amount_incl_tax
        )
      );
    END IF;
  ELSIF TG_TABLE_NAME = 'accounting_reconciliations' THEN
    IF TG_OP = 'INSERT' THEN
      PERFORM public.write_audit_log(
        NEW.organization_id,
        'RAPPROCHEMENT_ENREGISTRE',
        'accounting_reconciliation',
        NEW.id,
        jsonb_build_object('entry_id', NEW.entry_id, 'statement_reference', NEW.statement_reference)
      );
    ELSIF TG_OP = 'DELETE' THEN
      PERFORM public.write_audit_log(
        OLD.organization_id,
        'RAPPROCHEMENT_ANNULE',
        'accounting_reconciliation',
        OLD.id,
        jsonb_build_object('entry_id', OLD.entry_id)
      );
    END IF;
  END IF;

  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_accounting_settings ON public.accounting_settings;
CREATE TRIGGER trg_audit_accounting_settings
  AFTER INSERT OR UPDATE ON public.accounting_settings
  FOR EACH ROW EXECUTE FUNCTION public.audit_accounting_changes();

DROP TRIGGER IF EXISTS trg_audit_accounting_entries ON public.accounting_entries;
CREATE TRIGGER trg_audit_accounting_entries
  AFTER INSERT OR UPDATE ON public.accounting_entries
  FOR EACH ROW EXECUTE FUNCTION public.audit_accounting_changes();

DROP TRIGGER IF EXISTS trg_audit_accounting_reconciliations ON public.accounting_reconciliations;
CREATE TRIGGER trg_audit_accounting_reconciliations
  AFTER INSERT OR DELETE ON public.accounting_reconciliations
  FOR EACH ROW EXECUTE FUNCTION public.audit_accounting_changes();

-- =============================================================================
-- 8. SÉCURITÉ PAR LIGNE (RLS + FORCE RLS) & STOCKAGE PRIVÉ DES PIÈCES JOINTES
-- =============================================================================

DO $$
DECLARE
  v_tbl TEXT;
  v_acc_tables TEXT[] := ARRAY[
    'accounting_settings',
    'accounting_categories',
    'accounting_suppliers',
    'accounting_entries',
    'accounting_attachments',
    'accounting_reconciliations'
  ];
BEGIN
  FOREACH v_tbl IN ARRAY v_acc_tables LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', v_tbl);
    EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY', v_tbl);
  END LOOP;
END $$;

-- Paramètres & catégories : lecture par les membres, configuration réservée aux Admins
DROP POLICY IF EXISTS acc_settings_select_member ON public.accounting_settings;
CREATE POLICY acc_settings_select_member ON public.accounting_settings
  FOR SELECT TO authenticated
  USING (public.is_org_member(organization_id));

DROP POLICY IF EXISTS acc_settings_write_admin ON public.accounting_settings;
CREATE POLICY acc_settings_write_admin ON public.accounting_settings
  FOR ALL TO authenticated
  USING (public.is_org_admin(organization_id))
  WITH CHECK (public.is_org_admin(organization_id));

DROP POLICY IF EXISTS acc_categories_select_member ON public.accounting_categories;
CREATE POLICY acc_categories_select_member ON public.accounting_categories
  FOR SELECT TO authenticated
  USING (public.is_org_member(organization_id));

DROP POLICY IF EXISTS acc_categories_write_admin ON public.accounting_categories;
CREATE POLICY acc_categories_write_admin ON public.accounting_categories
  FOR ALL TO authenticated
  USING (public.is_org_admin(organization_id))
  WITH CHECK (public.is_org_admin(organization_id));

-- Fournisseurs, écritures, pièces jointes & rapprochements : isolation stricte par organization_id
DO $$
DECLARE
  v_tbl TEXT;
  v_member_tables TEXT[] := ARRAY[
    'accounting_suppliers',
    'accounting_entries',
    'accounting_attachments',
    'accounting_reconciliations'
  ];
BEGIN
  FOREACH v_tbl IN ARRAY v_member_tables LOOP
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation_all ON public.%I', v_tbl);
    EXECUTE format(
      'CREATE POLICY tenant_isolation_all ON public.%I FOR ALL TO authenticated USING (public.is_org_member(organization_id)) WITH CHECK (public.is_org_member(organization_id))',
      v_tbl
    );
  END LOOP;
END $$;

-- Bucket Storage privé pour les pièces justificatives comptables + politiques RLS par organization_id
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'storage') THEN
    INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    VALUES (
      'accounting-receipts',
      'accounting-receipts',
      false,
      10485760,
      ARRAY['application/pdf', 'image/png', 'image/jpeg', 'image/webp']
    )
    ON CONFLICT (id) DO UPDATE
      SET public = false,
          file_size_limit = 10485760;

    DROP POLICY IF EXISTS accounting_receipts_select_org ON storage.objects;
    CREATE POLICY accounting_receipts_select_org ON storage.objects
      FOR SELECT TO authenticated
      USING (
        bucket_id = 'accounting-receipts'
        AND public.is_org_member((storage.foldername(name))[1])
      );

    DROP POLICY IF EXISTS accounting_receipts_insert_org ON storage.objects;
    CREATE POLICY accounting_receipts_insert_org ON storage.objects
      FOR INSERT TO authenticated
      WITH CHECK (
        bucket_id = 'accounting-receipts'
        AND public.is_org_member((storage.foldername(name))[1])
      );

    DROP POLICY IF EXISTS accounting_receipts_delete_org ON storage.objects;
    CREATE POLICY accounting_receipts_delete_org ON storage.objects
      FOR DELETE TO authenticated
      USING (
        bucket_id = 'accounting-receipts'
        AND public.is_org_member((storage.foldername(name))[1])
      );
  END IF;
END $$;
