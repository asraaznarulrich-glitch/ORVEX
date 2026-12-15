# ORVEX CRM — Interface SaaS modulaire multi-entreprise

> **État actuel : prototype d’interface sur données d’exemple en mémoire.**  
> Aucune base de données, aucune authentification réelle, aucun service Firebase et aucune mise en ligne ne sont connectés à ce stade.

---

## 1. Structure du projet

L’application est construite en **TypeScript**, **React 19**, **Vite** et **Tailwind CSS v4**, avec une séparation stricte entre l’interface, les types métier, les données d’exemple et la couche d’accès aux données (`ICrmRepository`).

```text
/
├── index.html                        # Point d’entrée HTML (métadonnées et polices)
├── package.json                      # Dépendances et scripts npm
├── scripts/
│   ├── test-interaction-rule.ts      # Tests unitaires de la règle B2B / B2C
│   ├── test-portal-permissions.ts    # Tests portail client, notes internes et rôles simulés
│   ├── test-crm-audit.ts             # Suite d’audit complète des règles métier et du pipeline
│   └── test-billing-calculations.ts  # Tests des calculs (HT, remises, taxes, soldes) et statuts
└── src/
    ├── App.tsx                       # Orchestration de l’espace CRM interne et bascule Portail Client
    ├── index.css                     # Thème global, tokens typographiques et ascenseurs
    ├── main.tsx                      # Montage React
    ├── types/
    │   ├── crm.ts                    # Types métier CRM TypeScript scopés par organizationId
    │   └── billing.ts                # Types Ventes & Facturation scopés par organizationId
    ├── data/
    │   ├── mockCrmData.ts            # Données d’exemple CRM (2 organisations)
    │   └── mockBillingData.ts        # Données d’exemple Ventes & Facturation (EUR / CHF)
    ├── services/
    │   ├── crmRepository.ts          # Couche d’accès aux données CRM (ICrmRepository)
    │   ├── billingRepository.ts      # Couche d’accès aux données Facturation (IBillingRepository)
    │   ├── billingMath.ts            # Moteur pur de calcul (HT, multi-taxes, soldes, statuts)
    │   └── dashboardMetrics.ts       # Calcul pur des indicateurs du tableau de bord et du pipeline
    └── components/
        ├── ui/
        │   └── DesignSystem.tsx      # Système de design réutilisable ORVEX pour modules actuels et futurs
        ├── Sidebar.tsx               # Navigation latérale, sélecteur d’organisation et session simulée
        ├── RecordTabsBar.tsx         # Barre d’onglets de fiches ouvertes (isolation par organisation)
        ├── OverviewView.tsx          # Tableau de bord calculé à partir des données d’exemple
        ├── DirectoryViews.tsx        # Listes Entreprises, Particuliers et Contacts
        ├── RecordSheet.tsx           # Fiches détaillées en onglets (Entreprise, Particulier, Contact)
        ├── EntityTabsExtras.tsx      # Onglets Pipeline, Tâches et Portail Client intégrés aux fiches
        ├── EntityBillingTab.tsx      # Onglet Devis & Factures intégré aux fiches clients
        ├── PipelineView.tsx          # Prospects et tableau Kanban par étapes
        ├── BillingView.tsx           # Catalogue, Devis, Factures, Paiements manuels, Devise & Taxes
        ├── InteractionsView.tsx      # Historique et création d’interactions B2B / B2C
        ├── TasksView.tsx             # Gestion des tâches (1 responsable, N observateurs)
        ├── AdminPortalView.tsx       # Configuration portail client, validation des accès et permissions
        ├── ClientPortalShell.tsx     # Espace Portail Client séparé (mise en page et pages dédiées)
        ├── PortalLogo.tsx            # Rendu du logo personnalisable du portail client
        └── CreateEntityModal.tsx     # Modale de création Entreprise / Particulier / Contact
```

---

## 2. Types de données principaux (`src/types/crm.ts`)

Toutes les entités métier étendent `TenantScoped` (`organizationId: string`) afin de préparer l’isolation multi-entreprise (RLS Supabase).

- **`Organization`** : espace de travail (`org_orvex_paris`, `org_atelier_nord`).
- **`Company`** *(B2B)* : `id`, `organizationId`, `name`, `legalName`, `siret`, `industry`, `city`, `country`, `email`, `phone`, `annualRevenueEur`, `employeeCount`, `status`, `notes`.
- **`Individual`** *(B2C)* : `id`, `organizationId`, `firstName`, `lastName`, `email`, `phone`, `city`, `address`, `segment`, `notes`.
- **`Contact`** *(B2B)* : `id`, `organizationId`, `firstName`, `lastName`, `email`, `phone`, `linkedinHandle`, `preferredChannel`, `notes`.
- **`ContactCompanyLink`** *(relation N-N)* : `id`, `organizationId`, `contactId`, `companyId`, `role`, `department`, `isPrimary`, `since`.
- **`CrmInteraction`** *(union discriminée stricte)* :
  - `B2BInteractionTarget` : `scope: 'B2B'`, `companyId`, `contactId`, `individualId?: never`.
  - `B2CInteractionTarget` : `scope: 'B2C'`, `individualId`, `companyId?: never`, `contactId?: never`.
- **`Lead` & `Opportunity`** : prospects (`Nouveau`, `Contacté`, `Qualifié`, `Disqualifié`) et opportunités sur 6 étapes (`Découverte`, `Qualification`, `Proposition`, `Négociation`, `Gagnée`, `Perdue`), rattachés au segment `B2B` ou `B2C` et à un `ownerId`.
- **`CrmTask`** : `id`, `organizationId`, `title`, `description`, `status` (`À faire`, `En cours`, `Terminée`), `priority`, `dueDate`, `assigneeId` (unique), `observerIds` (tableau), `linkedEntityType?`, `linkedEntityId?`.
- **`TeamMember`** : membre interne avec `crmRole: 'Admin' | 'Utilisateur'`.
- **`PortalConfig`, `ClientPortalAccount`, `PortalMessage`, `ClientPortalSnapshot`** : configuration de marque du portail client, statut de validation (`En attente`, `Validé`, `Suspendu`), messagerie et projection filtrée destinée au client.

---

## 3. Règles métier appliquées

Toutes les règles critiques sont vérifiées à la fois dans les composants d’interface et dans la couche `LocalSampleCrmRepository` (`src/services/crmRepository.ts`) :

1. **Contacts multi-entreprises et rôles distincts**
   - Un contact peut être rattaché à 0, 1 ou plusieurs entreprises de la même organisation via `ContactCompanyLink`, avec un `role`, un `department` et un indicateur `isPrimary` propres à chaque entreprise.
   - Rattacher un contact et une entreprise d’organisations différentes est bloqué.

2. **Règle stricte des interactions (B2B / B2C)**
   - **B2B** : `companyId` et `contactId` sont obligatoires, et un lien `ContactCompanyLink` doit exister entre ce contact et cette entreprise dans la même organisation. Un `individualId` est interdit.
   - **B2C** : `individualId` seul est obligatoire. `companyId` et `contactId` sont interdits.

3. **Tâches : un seul responsable, plusieurs observateurs**
   - `assigneeId` est obligatoire et doit appartenir à l’organisation active.
   - `observerIds` accepte zéro, un ou plusieurs membres ; le responsable est automatiquement exclu et les doublons sont supprimés.

4. **Portail client : validation obligatoire et zéro note interne**
   - Tant que `ClientPortalAccount.accessStatus !== 'Validé'`, `getClientPortalSnapshot` renvoie `isValidated: false`, `accountSummary: null` et des listes vides (`opportunities`, `tasks`, `messages`). L’envoi de message côté client est bloqué.
   - La création d’un accès portail B2B exige que le contact soit associé à l’entreprise dans la même organisation.
   - Aucune note interne (`Company.notes`, `Individual.notes`, `Contact.notes`, `Lead.notes`, `Opportunity.notes`, ni les interactions `Note interne`) n’est incluse dans `ClientPortalSnapshot`.

5. **Isolation multi-organisation (`organizationId`)**
   - Changer d’organisation recharge les données filtrées par `organizationId` et ferme les onglets de fiches de l’organisation précédente.

---

## 4. Système de design réutilisable (`src/components/ui/DesignSystem.tsx`)

Les vues et modules du CRM partagent désormais un jeu de primitives unifiées pour les modules actuels et futurs :

- **Tokens (`ORVEX_TOKENS`)** : `#101827` (encre), `#F4F3EF` (fond toile), `#FAF9F6` (surface subtile), `#32CDBB` (accent turquoise), `#0E7C70` (turquoise accessible WCAG AA sur fond clair), `#A9B1BE` (texte secondaire sur fond sombre), `#525D70` (texte secondaire WCAG AA sur fond clair), `#E2E0D8` (bordures).
- **Primitives** : `Button`, `PageHeader`, `SurfaceCard`, `CardSectionHeader`, `SegmentedControl`, `FormField`, `AlertBanner`, `EmptyState`, `StatTile`, `ModalDialog` (fermeture par `Échap` et défilement interne mobile `max-h-[90vh]`), ainsi que les classes normalisées `inputBaseClass`, `selectBaseClass` et `compactSelectClass`.

---

## 5. Éléments simulés et préparation production

| Domaine | État actuel (simulé) | Branchement futur (Supabase / Auth) |
| :--- | :--- | :--- |
| **Stockage des données** | `LocalSampleCrmRepository` en mémoire (perdu au rechargement de la page). | Implémenter `SupabaseCrmRepository implements ICrmRepository` avec politiques RLS basées sur `organization_id`. |
| **Authentification & Rôles** | Sélecteur « Session simulée » dans la barre latérale (`Admin` vs `Utilisateur`) ; vues privées filtrées côté client et vérifications `assertAdminPermission` en mémoire. | Authentification Supabase / JWT et contrôle des permissions côté serveur + RLS PostgreSQL. |
| **Portail client & Messagerie** | Bascule via `#/portail` et sélecteur de compte client simulé ; messages stockés en mémoire. | Sous-domaine ou route dédiée authentifiée par invitation/validation + Realtime / tables messages. |
| **Personnalisation portail** | Thème (logo SVG, couleurs, titre, message d’accueil, sections visibles) appliqué en temps réel en mémoire. | Persistance par `organizationId` en base de données. |

---

## 6. Vérification et commandes

```bash
# Vérification typage TypeScript
npm run lint

# Build de production Vite
npm run build

# Tests automatisés des règles métier (données d’exemple en mémoire)
npx tsx scripts/test-interaction-rule.ts
npx tsx scripts/test-portal-permissions.ts
npx tsx scripts/test-crm-audit.ts
npx tsx scripts/test-billing-calculations.ts
```
