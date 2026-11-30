// Façade temporaire (migration modulaire, Étape 2.4 Editor) : le code vit
// désormais dans src/modules/editor/domain/block-schema.ts. À supprimer
// après migration de tous les consommateurs (Étape 5).
export { GAIA_BLOCK_TYPES, GAIA_CALLOUT_TONES, GAIA_REF_KINDS, gaiaBlockTypeSchema, gaiaCalloutToneSchema, gaiaRefKindSchema, GAIA_MAX_BLOCKS, GAIA_MAX_BLOCK_TEXT, GAIA_MAX_TABLE_ROWS, GAIA_MAX_TABLE_COLS, GAIA_MAX_IMAGE_SRC, GAIA_MAX_NESTING_DEPTH, GAIA_MAX_CHILDREN, GAIA_MAX_COLUMNS, GAIA_MAX_COMMENTS, GAIA_TABLE_COL_TYPES, gaiaTableColTypeSchema, gaiaTableMetaInputSchema, gaiaBlockCommentInputSchema, gaiaBlockRefInputSchema, gaiaBlockInputSchema, gaiaBlocksInputSchema } from "@/modules/editor/domain/block-schema";
export type { GaiaBlockType, GaiaCalloutTone, GaiaRefKind, GaiaTableColType, GaiaTableMeta, GaiaBlockComment, GaiaBlockInput, GaiaBlockRef, GaiaBlock } from "@/modules/editor/domain/block-schema";
