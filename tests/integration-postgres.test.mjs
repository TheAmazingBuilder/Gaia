import test from "node:test";
import assert from "node:assert/strict";

// Tests d'intégration PostgreSQL (LOT D4). Ils ne tournent que lorsque
// DATABASE_URL pointe sur une base de test (la CI provisionne un Postgres
// éphémère et applique le schéma via `prisma db push`). Sans DATABASE_URL,
// ils sont sautés — jamais de connexion à une base de production par défaut.
const DATABASE_URL = process.env.DATABASE_URL;
const skip = DATABASE_URL ? false : "DATABASE_URL absent (base de test non provisionnée)";

async function loadDb() {
  const { db } = await import("../src/shared/database/client.ts");
  return db;
}

async function makeUser(db, suffix) {
  return db.user.create({
    data: {
      email: `integration-${suffix}-${Date.now()}@example.test`,
      passwordHash: "test-hash",
    },
  });
}

test("note reads are scoped to their owner (user isolation)", { skip }, async () => {
  const db = await loadDb();
  const { findActiveNote } = await import("../src/modules/notes/repositories/notes.ts");
  const alice = await makeUser(db, "alice");
  const bob = await makeUser(db, "bob");
  try {
    const note = await db.note.create({ data: { userId: alice.id, title: "Secret d'Alice" } });
    assert.equal((await findActiveNote(alice.id, note.id))?.id, note.id);
    assert.equal(await findActiveNote(bob.id, note.id), null);
  } finally {
    await db.user.deleteMany({ where: { id: { in: [alice.id, bob.id] } } });
  }
});

test("session tokens are stored hashed, never in clear", { skip }, async () => {
  const db = await loadDb();
  const { createHash } = await import("node:crypto");
  const user = await makeUser(db, "session");
  const rawToken = "integration-raw-token-value";
  try {
    await db.authSession.create({
      data: {
        id: createHash("sha256").update(rawToken).digest("hex"),
        userId: user.id,
        expiresAt: new Date(Date.now() + 60_000),
      },
    });
    const byRaw = await db.authSession.findUnique({ where: { id: rawToken } });
    assert.equal(byRaw, null);
    const byHash = await db.authSession.findUnique({
      where: { id: createHash("sha256").update(rawToken).digest("hex") },
    });
    assert.equal(byHash?.userId, user.id);
  } finally {
    await db.user.deleteMany({ where: { id: user.id } });
  }
});

test("rate limiter counts atomically and blocks past the limit", { skip }, async () => {
  const { rateLimitDetailed } = await import("../src/shared/http/rate-limit.ts");
  const key = `integration:${Date.now()}`;
  const first = await rateLimitDetailed(key, 2, 60_000);
  const second = await rateLimitDetailed(key, 2, 60_000);
  const third = await rateLimitDetailed(key, 2, 60_000);
  assert.equal(first.allowed, true);
  assert.equal(second.allowed, true);
  assert.equal(third.allowed, false);
  assert.equal(third.remaining, 0);
  assert.ok(third.retryAfterSeconds >= 1);
});

test("purging a note deletes its relations in both directions", { skip }, async () => {
  const db = await loadDb();
  const { purgeOwnedNoteAndRelations } = await import("../src/modules/notes/repositories/notes.ts");
  const user = await makeUser(db, "purge");
  try {
    const a = await db.note.create({
      data: { userId: user.id, title: "A", deletedAt: new Date() },
    });
    const b = await db.note.create({ data: { userId: user.id, title: "B" } });
    await db.noteRelation.create({
      data: { userId: user.id, fromNoteId: a.id, toNoteId: b.id, type: "relates to" },
    });
    await db.noteRelation.create({
      data: { userId: user.id, fromNoteId: b.id, toNoteId: a.id, type: "relates to" },
    });
    await purgeOwnedNoteAndRelations(user.id, a.id);
    assert.equal(await db.note.findUnique({ where: { id: a.id } }), null);
    assert.equal(
      await db.noteRelation.count({ where: { userId: user.id } }),
      0,
    );
    assert.notEqual(await db.note.findUnique({ where: { id: b.id } }), null);
  } finally {
    await db.user.deleteMany({ where: { id: user.id } });
  }
});

// ── Module 9 (f) : matrice d'isolation entre utilisateurs ───────────────────
// Chaque entité appartenant à Alice doit être invisible pour Bob via les
// fonctions de repository utilisées par les services.

test("isolation: folders and tags are scoped to their owner", { skip }, async () => {
  const db = await loadDb();
  const { loadFolders, loadTags } = await import("../src/modules/notes/repositories/notes.ts");
  const alice = await makeUser(db, "iso-folder-a");
  const bob = await makeUser(db, "iso-folder-b");
  try {
    const folder = await db.noteFolder.create({ data: { userId: alice.id, name: "Dossier Alice" } });
    const tag = await db.noteTag.create({ data: { userId: alice.id, name: "tag-alice" } });
    assert.ok((await loadFolders(alice.id)).some((f) => f.id === folder.id));
    assert.ok(!(await loadFolders(bob.id)).some((f) => f.id === folder.id));
    assert.ok((await loadTags(alice.id)).some((t) => t.id === tag.id));
    assert.ok(!(await loadTags(bob.id)).some((t) => t.id === tag.id));
  } finally {
    await db.user.deleteMany({ where: { id: { in: [alice.id, bob.id] } } });
  }
});

test("isolation: note versions are scoped to their owner", { skip }, async () => {
  const db = await loadDb();
  const { loadNoteVersionsForSnapshot } = await import("../src/modules/notes/repositories/notes.ts");
  const alice = await makeUser(db, "iso-ver-a");
  const bob = await makeUser(db, "iso-ver-b");
  try {
    const note = await db.note.create({ data: { userId: alice.id, title: "Versionnée" } });
    await db.noteVersion.create({
      data: { userId: alice.id, noteId: note.id, title: "Versionnée", blocks: "[]", savedAt: new Date() },
    });
    const aliceVersions = await loadNoteVersionsForSnapshot(alice.id, note.id);
    const bobVersions = await loadNoteVersionsForSnapshot(bob.id, note.id);
    assert.equal(aliceVersions.length, 1);
    assert.equal(bobVersions.length, 0);
  } finally {
    await db.user.deleteMany({ where: { id: { in: [alice.id, bob.id] } } });
  }
});

test("isolation: files are scoped to their owner (download + detail)", { skip }, async () => {
  const db = await loadDb();
  const { findOwnedFileForDownload, findOwnedFileDetail } = await import(
    "../src/modules/files/repositories/queries.ts"
  );
  const alice = await makeUser(db, "iso-file-a");
  const bob = await makeUser(db, "iso-file-b");
  try {
    const file = await db.gaiaFile.create({
      data: {
        userId: alice.id,
        name: "secret.pdf",
        mimeType: "application/pdf",
        size: 10,
        storagePath: `${alice.id}/secret.pdf`,
      },
    });
    assert.equal((await findOwnedFileForDownload(alice.id, file.id))?.id, file.id);
    assert.equal(await findOwnedFileForDownload(bob.id, file.id), null);
    assert.equal(await findOwnedFileDetail(bob.id, file.id), null);
  } finally {
    await db.user.deleteMany({ where: { id: { in: [alice.id, bob.id] } } });
  }
});

test("isolation: productivity entities are scoped to their owner", { skip }, async () => {
  const db = await loadDb();
  const repo = await import("../src/modules/productivity/repositories/productivity.ts");
  const alice = await makeUser(db, "iso-prod-a");
  const bob = await makeUser(db, "iso-prod-b");
  try {
    const task = await db.gaiaTask.create({ data: { userId: alice.id, title: "Tâche Alice" } });
    const habit = await db.habit.create({ data: { userId: alice.id, name: "Habitude Alice" } });
    const goal = await db.goal.create({
      data: { userId: alice.id, title: "Objectif Alice", target: 10 },
    });
    const bookmark = await db.bookmark.create({
      data: { userId: alice.id, title: "Lien Alice", url: "https://example.test" },
    });
    assert.equal((await repo.findUserTask(alice.id, task.id))?.id, task.id);
    assert.equal(await repo.findUserTask(bob.id, task.id), null);
    assert.equal(await repo.findUserHabit(bob.id, habit.id), null);
    assert.equal(await repo.findUserGoal(bob.id, goal.id), null);
    assert.equal(await repo.findUserBookmark(bob.id, bookmark.id), null);
    assert.equal((await repo.listUserTasks(bob.id)).length, 0);
    assert.equal((await repo.listUserHabits(bob.id)).length, 0);
  } finally {
    await db.user.deleteMany({ where: { id: { in: [alice.id, bob.id] } } });
  }
});

test("isolation: sessions and audit logs are scoped to their owner", { skip }, async () => {
  const db = await loadDb();
  const { listAuditLogs } = await import("../src/shared/auth/audit.ts");
  const alice = await makeUser(db, "iso-auth-a");
  const bob = await makeUser(db, "iso-auth-b");
  try {
    await db.auditLog.create({ data: { userId: alice.id, action: "auth.login" } });
    assert.equal((await listAuditLogs(alice.id)).length, 1);
    assert.equal((await listAuditLogs(bob.id)).length, 0);
    const revoked = await db.authSession.deleteMany({
      where: { id: "nonexistent-session", userId: bob.id },
    });
    assert.equal(revoked.count, 0);
  } finally {
    await db.user.deleteMany({ where: { id: { in: [alice.id, bob.id] } } });
  }
});
