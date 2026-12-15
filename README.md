# ORVEX SaaS — CRM, Ventes & Facturation, Projets (Supabase + PostgreSQL RLS)

L’application **ORVEX** est une plateforme SaaS modulaire multi-entreprise construite en **TypeScript**, **React 19**, **Vite** et **Tailwind CSS v4**, adossée à **Supabase (PostgreSQL + Supabase Auth + RLS)** dès que les variables d’environnement sont configurées, tout en conservant le repli sur **Données d’exemple** tant que le projet Supabase n’est pas connecté et validé par les tests.

---

## 1. Architecture et fichiers ajoutés pour Supabase

```text
/
├── .env.example                                  # Variables VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY
├── supabase/migrations/
│   └── 202612150001_orvex_schema.sql             # Schéma PostgreSQL complet, contraintes, RLS, RPCs portail & audit
├── scripts/
│   ├── test-interaction-rule.ts                  # Tests règle B2B / B2C
│   ├── test-portal-permissions.ts                # Tests portail client, notes internes et rôles
│   ├── test-crm-audit.ts                         # Audit complet des règles métier CRM
│   ├── test-billing-calculations.ts              # Tests calculs HT, taxes, remises, soldes et statuts
│   ├── test-projects-module.ts                   # Tests Projets, jalons, sous-tâches CRM, temps & contrats inter-modules
│   └── test-supabase-rls.ts                      # Audit statique SQL/RLS + tests d’isolation live 2 organisations
└── src/
    ├── lib/supabaseClient.ts                     # Client Supabase public (clé anon uniquement, aucune clé secrète)
    ├── services/
    │   ├── authService.ts                        # Inscription, confirmation e-mail, connexion, reset MDP, orgs, invitations, audit
    │   ├── supabaseCrmRepository.ts              # Implémentation PostgreSQL de ICrmRepository
    │   ├── supabaseBillingRepository.ts          # Implémentation PostgreSQL de IBillingRepository
    │   ├── supabaseProjectsRepository.ts         # Implémentation PostgreSQL de IProjectsRepository via passerelles
    │   ├── crmRepository.ts                      # Sélection auto Supabase vs Données d’exemple
    │   ├── billingRepository.ts                  # Sélection auto Supabase vs Données d’exemple
    │   └── projectsRepository.ts                 # Sélection auto Supabase vs Données d’exemple
    └── components/
        └── AuthGateway.tsx                       # Écrans Connexion, Inscription, Confirmation e-mail, Mot de passe oublié, Création org & Invitation
```

---

## 2. Sécurité PostgreSQL (RLS), Contraintes & Audit

1. **Isolation multi-organisation (`organization_id`)** :
   - Toutes les tables métier incluent `organization_id TEXT NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE`.
   - `ENABLE ROW LEVEL SECURITY` et `FORCE ROW LEVEL SECURITY` sont activés sur les **26 tables** du schéma `public`.
   - Les politiques utilisent `public.is_org_member(organization_id)` et `public.is_org_admin(organization_id)` basées sur `team_members.user_id = auth.uid()`.
2. **Contraintes appliquées en base** :
   - **Interactions B2B / B2C (`crm_interactions`)** : contrainte `CHECK` stricte (`scope = 'B2B'` exige `company_id` + `contact_id` et interdit `individual_id` ; `scope = 'B2C'` exige `individual_id` et interdit `company_id` + `contact_id`) + clé étrangère composite vers `contact_company_links(organization_id, company_id, contact_id)`.
   - **Tâche à responsable unique (`crm_tasks`)** : `assignee_id TEXT NOT NULL` référençant `team_members(organization_id, id)` + `CHECK (NOT (assignee_id = ANY(observer_ids)))` + trigger vérifiant l’appartenance des observateurs et le niveau max d’une sous-tâche.
3. **Portail client séparé et confidentialité des notes internes** :
   - Un utilisateur client n’est pas dans `team_members` : `is_org_member(...)` retourne `false` sur toutes les tables CRM internes.
   - Le portail passe par les RPC `claim_client_portal_accounts()`, `get_client_portal_snapshot(org_id, account_id)` et `send_client_portal_message(...)`, qui bloquent tout accès tant que `access_status <> 'Validé'` et excluent systématiquement les colonnes `notes` et les interactions `Note interne`.
4. **Journal d’audit immuable (`audit_logs`)** :
   - Enregistrement automatique par triggers des créations d’organisations, changements de rôles, invitations, validations portail, conversions devis → facture, paiements manuels et créations de projets depuis devis. `UPDATE` et `DELETE` sont révoqués sur `audit_logs`.

---

## 3. Configuration Supabase

1. Créez un projet Supabase et appliquez la migration `supabase/migrations/202612150001_orvex_schema.sql` dans **SQL Editor** (ou via `supabase db push`).
2. Activez **Confirm email** dans **Authentication → Providers → Email** sur Supabase.
3. Renseignez les variables publiques dans `.env` (jamais de `service_role` dans `VITE_*`) :
   ```env
   VITE_SUPABASE_URL="https://votre-projet.supabase.co"
   VITE_SUPABASE_ANON_KEY="votre_cle_publique_anon"
   ```
4. Pour exécuter les tests d’isolation live à 2 organisations côté script uniquement :
   ```bash
   SUPABASE_SERVICE_ROLE_KEY="votre_cle_service_role_locale" npx tsx scripts/test-supabase-rls.ts
   ```

---

## 4. Déploiement Cloudflare, environnements & sécurité

- **Environnements séparés** : `.env.development.example`, `.env.staging.example`, `.env.production.example` et `wrangler.toml` (`npm run build:staging`, `npm run build:prod`).
- **Compatibilité Cloudflare** : le frontend statique (`dist/`) et les **Cloudflare Pages Functions** (`/functions/*`) utilisent uniquement l’API Web Fetch (`Request`/`Response`). Les bibliothèques Node (`express`, `tsx`, `dotenv`) restent inutilisées en production Cloudflare.
- **Sécurité & exploitation** :
  - En-têtes HTTP de sécurité dans `public/_headers` et `functions/_middleware.ts`.
  - Limitation des tentatives de connexion (`functions/api/auth/login.ts` + `src/services/loginRateLimiter.ts`).
  - Masquage des détails techniques & secrets (`src/lib/errorSanitizer.ts`) + journalisation `supabase/migrations/202612150002_error_logs.sql`.
  - Page d’état publique et interne (`#/statut` et section **État & Journaux**).
- **Checklist complète de mise en ligne** : voir [`DEPLOYMENT_CHECKLIST.md`](./DEPLOYMENT_CHECKLIST.md).

---

## 5. Module Comptabilité simple (`202612150003_accounting_module.sql`)

- **Dépenses et recettes** : catégories configurables par organisation (`accounting_categories`), pièces justificatives stockées dans le bucket privé `accounting-receipts` (URL signée éphémère de 60 s).
- **Fournisseurs liés au CRM** : `accounting_suppliers` référence `companies` et `contacts` sans duplication.
- **Passerelle automatique Ventes → Comptabilité** : chaque paiement enregistré sur une facture (`manual_payments`) crée automatiquement une écriture `Recette` validée via `accountingBridge.ts` (local) et le trigger `trg_manual_payment_to_accounting` (PostgreSQL).
- **Immuabilité & contre-passation** : une écriture `Validée` ne peut être ni modifiée ni supprimée (pièces jointes verrouillées également) ; elle ne peut être annulée que par une écriture inverse (`reverse_accounting_entry`), tracée dans `audit_logs`.
- **Rapprochement & rapports** : rapprochement par période dans `accounting_reconciliations`, compte de résultat, trésorerie mensuelle, répartition par catégorie/fournisseur et export CSV protégé contre l’injection de formules.

---

## 6. Commandes de vérification

```bash
npm run lint
npm run build
npm run build:staging
npm run build:prod
npx tsx scripts/test-interaction-rule.ts
npx tsx scripts/test-portal-permissions.ts
npx tsx scripts/test-crm-audit.ts
npx tsx scripts/test-billing-calculations.ts
npx tsx scripts/test-projects-module.ts
npx tsx scripts/test-accounting-module.ts
npx tsx scripts/test-supabase-rls.ts
npx tsx scripts/test-cloudflare-readiness.ts
```
