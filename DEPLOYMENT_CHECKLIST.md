# Checklist de mise en ligne Cloudflare — ORVEX SaaS

Ce document récapitule les étapes obligatoires avant l’ouverture en **staging** puis en **production** sur **Cloudflare Pages + Pages Functions** avec **Supabase**.

---

## 1. Compatibilité Cloudflare & Architecture Edge

- **Compatible nativement** : frontend statique **React 19 + Vite 8 + Tailwind CSS v4** (`dist/`), client `@supabase/supabase-js` (Web Fetch / WebSockets).
- **Incompatible avec Cloudflare Workers / Pages Functions** :
  - Tout serveur Node.js persistant (**Express**, **NestJS**, `tsx`, `http`/`net`/`fs`, `dotenv`) ne peut pas s’exécuter dans les isolats V8 Cloudflare.
  - **Alternative retenue dans ORVEX** : `express`/`tsx`/`dotenv` ne sont pas utilisés pour le déploiement ; toutes les routes serveur Edge utilisent **Cloudflare Pages Functions** (`/functions/_middleware.ts`, `/functions/api/health.ts`, `/functions/api/auth/login.ts`, `/functions/api/errors.ts`) basées uniquement sur l’API Web `Request`/`Response` et les bindings `env`.

---

## 2. Séparation des environnements (`development`, `staging`, `production`)

Chaque environnement doit disposer de son **propre projet Supabase** et de ses **propres variables** (aucune base partagée entre test et production) :

- [ ] **Développement local** (`.env.local`, non versionné) :
  - `VITE_APP_ENV="development"`
  - `VITE_SITE_URL="http://localhost:3000"`
  - `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` du projet Supabase Dev.
- [ ] **Staging (Test)** (Cloudflare Pages Preview / branche `staging`) :
  - `VITE_APP_ENV="staging"`
  - `VITE_SITE_URL="https://staging.votre-domaine.fr"`
  - `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` du projet Supabase Staging.
  - Secrets Edge (`wrangler pages secret put ... --env staging`) : `SUPABASE_URL`, `SUPABASE_ANON_KEY`, et uniquement si nécessaire côté serveur `SUPABASE_SERVICE_ROLE_KEY`.
- [ ] **Production** (Cloudflare Pages Production / branche `main`) :
  - `VITE_APP_ENV="production"`
  - `VITE_SITE_URL="https://app.votre-domaine.fr"`
  - `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` du projet Supabase Production.
  - Secrets Edge (`wrangler pages secret put ... --env production`) : `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `ALLOWED_ORIGINS="https://app.votre-domaine.fr"`.
- [ ] **Zéro secret dans le dépôt ni dans `VITE_*`** : vérifier que `.env*` réels et `.dev.vars` sont ignorés par Git et qu’aucune clé `service_role` n’est présente dans `src/`, `wrangler.toml` ou `.env*.example`.

---

## 3. Domaine personnalisé & DNS Cloudflare

- [ ] Ajouter le domaine personnalisé dans **Cloudflare Pages → Projet → Custom domains** :
  - Staging : `staging.votre-domaine.fr`
  - Production : `app.votre-domaine.fr`
- [ ] Vérifier dans **Cloudflare DNS** que les enregistrements `CNAME` pointent vers `orvex-saas.pages.dev` (ou `orvex-saas-staging.pages.dev`) avec le proxy Cloudflare activé (**nuage orange Proxied**).
- [ ] Vérifier la propagation DNS et la validité du certificat Edge (état *Active* dans **SSL/TLS → Edge Certificates**).

---

## 4. HTTPS, TLS & En-têtes de sécurité

- [ ] **SSL/TLS → Overview** : définir le mode de chiffrement sur **Full (strict)** (ne jamais utiliser *Flexible*).
- [ ] **SSL/TLS → Edge Certificates** :
  - Activer **Always Use HTTPS**.
  - Activer **Automatic HTTPS Rewrites**.
  - Régler **Minimum TLS Version** sur **TLS 1.2** (ou 1.3).
  - Activer **HSTS** (cohérent avec `Strict-Transport-Security: max-age=31536000; includeSubDomains; preload` déjà fourni par `public/_headers` et `functions/_middleware.ts`).
- [ ] Vérifier les en-têtes HTTP après déploiement (`curl -I https://app.votre-domaine.fr`) :
  - `X-Content-Type-Options: nosniff`
  - `X-Frame-Options: SAMEORIGIN`
  - `Referrer-Policy: strict-origin-when-cross-origin`
  - `Permissions-Policy`
  - `Content-Security-Policy`
  - `Cache-Control: no-store` sur `/api/*`

---

## 5. Limitation des tentatives de connexion (Rate Limiting)

- [ ] Créer un namespace **Cloudflare KV** dédié (`RATE_LIMIT_KV`) par environnement et le lier dans les paramètres **Pages → Functions → KV namespace bindings** (sinon le proxy `/functions/api/auth/login.ts` utilise un repli mémoire par isolat Edge).
- [ ] Ajouter une règle **Cloudflare WAF → Security → WAF → Rate limiting rules** :
  - Chemin ciblé : `/api/auth/*` (méthode `POST`).
  - Seuil recommandé : max **10 requêtes / minute** par IP → action *Block* ou *Managed Challenge*.
- [ ] Vérifier qu’après 5 échecs consécutifs sur `/api/auth/login`, la réponse renvoie bien HTTP `429` avec `Retry-After` et un message français sans fuite technique.

---

## 6. Sauvegardes Supabase & Restauration testée

- [ ] **Activer les sauvegardes automatiques Supabase** :
  - Sur le projet Production : activer **Daily Backups** (ou **Point-in-Time Recovery / PITR** selon le plan Supabase).
  - Conserver une copie chiffrée des migrations SQL (`supabase/migrations/202612150001_orvex_schema.sql` et `202612150002_error_logs.sql`).
- [ ] **Tester une restauration complète avant le lancement** (ne jamais considérer une sauvegarde valide sans restauration testée) :
  1. Exporter ou restaurer le dernier snapshot Production vers le projet **Staging** (ou un projet de restauration temporaire).
  2. Vérifier la présence des 27 tables (`26` métier + `error_logs`) et l’activation de `FORCE ROW LEVEL SECURITY`.
  3. Exécuter `SUPABASE_SERVICE_ROLE_KEY="..." VITE_SUPABASE_URL="..." VITE_SUPABASE_ANON_KEY="..." npx tsx scripts/test-supabase-rls.ts` sur la base restaurée pour valider l’isolation multi-organisation, les contraintes B2B/B2C, les tâches et l’exclusion des notes internes du portail client.
  4. Consigner la date, la durée de restauration (RTO) et la perte maximale (RPO) dans le journal d’exploitation.

---

## 7. Redirections d’authentification Supabase

Dans chaque projet Supabase (**Authentication → URL Configuration**) :

- [ ] **Staging** :
  - **Site URL** : `https://staging.votre-domaine.fr`
  - **Redirect URLs** autorisées :
    - `https://staging.votre-domaine.fr/**`
    - `https://staging.votre-domaine.fr/#/reset-password`
    - `https://staging.votre-domaine.fr/#/portail`
- [ ] **Production** :
  - **Site URL** : `https://app.votre-domaine.fr`
  - **Redirect URLs** autorisées :
    - `https://app.votre-domaine.fr/**`
    - `https://app.votre-domaine.fr/#/reset-password`
    - `https://app.votre-domaine.fr/#/portail`
- [ ] Vérifier qu’aucune URL `http://localhost:*` ne reste autorisée dans **Redirect URLs** du projet Supabase **Production**.

---

## 8. E-mails de confirmation & Réinitialisation (SMTP)

- [ ] Dans **Supabase → Authentication → Providers → Email** : activer **Confirm email**.
- [ ] Configurer un **fournisseur SMTP personnalisé** (Resend, Postmark, Brevo, Amazon SES) dans **Supabase → Project Settings → Auth → SMTP Settings** (le SMTP par défaut de Supabase est strictement limité et impropre à la production).
- [ ] Configurer les enregistrements DNS **SPF**, **DKIM** et **DMARC** du domaine d’expédition (ex. `no-reply@votre-domaine.fr`) dans Cloudflare DNS.
- [ ] Traduire et personnaliser les modèles d’e-mails dans **Authentication → Email Templates** (*Confirm signup*, *Reset password*, *Invite user*) sans inclure de données confidentielles.
- [ ] Tester en réel sur Staging puis Production : inscription → réception e-mail → clic lien de confirmation → connexion → demande de réinitialisation de mot de passe.

---

## 9. Contrôle final post-déploiement

- [ ] Ouvrir `https://app.votre-domaine.fr/#/statut` : vérifier que **Application Web**, **Cloudflare Edge API (`/api/health`)**, **Supabase Auth & RLS** et **Limitation connexion** affichent **Opérationnel**.
- [ ] Vérifier dans l’onglet **État & Journaux** qu’une erreur simulée génère une référence `ERR-XXXXXX` sans stack trace ni fuite de jeton, et que seuls les comptes **Admin** lisent les journaux d’organisation en base.
- [ ] Exécuter la commande de build correspondant à la cible (`npm run build:staging` ou `npm run build:prod`) et la batterie de tests (`npm run lint`, `npx tsx scripts/test-cloudflare-readiness.ts`).
