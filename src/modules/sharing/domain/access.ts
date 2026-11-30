/** Module 7 - niveaux d'accès à une note partagée (domaine pur). */

export type NoteAccess = "owner" | "edit" | "comment" | "view" | null;

const RANK: Record<Exclude<NoteAccess, null>, number> = {
  owner: 4,
  edit: 3,
  comment: 2,
  view: 1,
};

export function accessAtLeast(access: NoteAccess, required: Exclude<NoteAccess, null>): boolean {
  if (!access) return false;
  return RANK[access] >= RANK[required];
}

export function parsePermission(value: string): Exclude<NoteAccess, "owner" | null> {
  return value === "edit" || value === "comment" ? value : "view";
}

export function slugifyTitle(title: string): string {
  const base = title
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return base === "" ? "note" : base;
}

/** Deux listes de blocs sont-elles identiques hors commentaires ? (permission "comment") */
export function blocksEqualExceptComments(
  a: Array<Record<string, unknown>>,
  b: Array<Record<string, unknown>>,
): boolean {
  const strip = (blocks: Array<Record<string, unknown>>): unknown =>
    blocks.map((block) => {
      const { comments: _comments, children, columns, ...rest } = block;
      return {
        ...rest,
        children: Array.isArray(children)
          ? strip(children as Array<Record<string, unknown>>)
          : children,
        columns: Array.isArray(columns)
          ? columns.map((col) => strip(col as Array<Record<string, unknown>>))
          : columns,
      };
    });
  return JSON.stringify(strip(a)) === JSON.stringify(strip(b));
}
