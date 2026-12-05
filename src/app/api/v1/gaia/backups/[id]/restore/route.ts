/**
 * Versioned alias of /api/gaia/backups/[id]/restore.
 * Re-exports the handlers from src/app/api/gaia/backups/[id]/restore/route.ts so
 * the versioned surface (/api/v1/...) and the unversioned path stay
 * identical. The implementation lives in the unversioned file;
 * do not edit handlers here.
 */
export * from "../../../../../gaia/backups/[id]/restore/route";
