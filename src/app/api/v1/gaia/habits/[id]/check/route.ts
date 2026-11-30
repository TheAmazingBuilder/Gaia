/**
 * Versioned alias of /api/gaia/habits/[id]/check.
 *
 * Re-exports the handlers from src/app/api/gaia/habits/[id]/check/route.ts so the
 * versioned surface (/api/v1/...) and the unversioned path stay
 * identical. The implementation lives in the unversioned file;
 * do not edit handlers here.
 */
export * from "../../../../../gaia/habits/[id]/check/route";
