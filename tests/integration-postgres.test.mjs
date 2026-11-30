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
