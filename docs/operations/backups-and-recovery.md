# Sauvegardes et restauration — Gaïa (SEC11 / SEC12)

## Ce qui est sauvegardé, et où

| Donnée | Emplacement | Sauvegarde |
|---|---|---|
| Base PostgreSQL (notes, fichiers-métadonnées, utilisateurs, tâches…) | Supabase (projet Gaia, ca-central-1) | Sauvegardes automatiques Supabase (plan Free : quotidiennes, rétention limitée, pas de PITR) |
| Fichiers binaires | Bucket Supabase Storage `gaia-files` (privé) | Non couverts par les sauvegardes DB Supabase : à sauvegarder séparément (voir ci-dessous) |
| Code | GitHub `TheAmazingBuilder/Gaia` | Historique Git complet |
| Secrets (variables Vercel) | Vercel (Production + Preview) | Non exportables en clair ; documentés dans le runbook opérateur |

## Sauvegarde manuelle recommandée (avant toute opération risquée)

1. **Base** : Supabase Dashboard → Database → Backups (vérifier la dernière
   sauvegarde quotidienne), ou export logique :
   `pg_dump "$DIRECT_URL" > gaia-backup-YYYYMMDD.sql`
2. **Storage** : lister et télécharger les objets du bucket `gaia-files`
   (Storage → gaia-files), ou via l'API Storage avec la clé service-role.
3. **Export applicatif** : l'export complet de l'espace (Module 8, I08)
   produit un ZIP téléchargeable par utilisateur — utile comme sauvegarde
   personnelle, pas comme sauvegarde système.

## Procédure de restauration

### Base de données
1. Créer un projet Supabase de secours (ou restaurer la sauvegarde du
   Dashboard : Database → Backups → Restore).
2. Pointer `DATABASE_URL` / `DIRECT_URL` (Vercel) vers la base restaurée.
3. Appliquer le schéma si besoin : `npx prisma db push`.
4. Réappliquer les protections : `prisma/rls.sql`, `prisma/storage.sql`,
   `prisma/search-index.sql` (éditeur SQL Supabase, scripts idempotents).
5. Vérifier : connexion, liste des notes, téléchargement d'un fichier.

### Storage
1. Recréer le bucket `gaia-files` (privé, limite 25 MiB) si absent.
2. Réinjecter les objets sauvegardés aux mêmes chemins
   (`<userId>/<fileId>/v<version>-<nom>`).
3. Vérifier un téléchargement via l'app (les URLs signées sont régénérées
   à la demande, rien à reconfigurer).

### Application
1. Redéployer depuis GitHub (Vercel suit `main` en production,
   `Features-gaia` en preview).
2. Vérifier les variables d'environnement (voir ci-dessous).

## Variables d'environnement requises

- `DATABASE_URL`, `DIRECT_URL` (PostgreSQL Supabase, rôle BYPASSRLS)
- `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` (Storage serveur uniquement)

## Vérification périodique

- Mensuel : confirmer qu'une sauvegarde DB récente existe (Dashboard).
- Après chaque `prisma db push` : relancer `prisma/rls.sql` pour les
  nouvelles tables (le script est idempotent).
