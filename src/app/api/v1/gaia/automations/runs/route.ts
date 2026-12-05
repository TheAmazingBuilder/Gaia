/**
 * Versioned alias of /api/gaia/automations/runs.
 * Re-exports the handlers from src/app/api/gaia/automations/runs/route.ts
 * so the versioned surface (/api/v1/...) and the unversioned path stay
 * identical. The implementation lives in the unversioned file;
 * do not edit handlers here.
 */
export * from "../../../../gaia/automations/runs/route";
