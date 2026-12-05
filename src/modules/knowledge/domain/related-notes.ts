/**
 * Gaia - Module 11 (sans IA) : notes liées suggérées par calcul classique.
 *
 * Pure functions only - no DB, no I/O, no embeddings, no LLM.
 *
 * Similarity between a source note and each candidate is a TF-IDF cosine
 * over title + block text (title terms weigh 3x), reusing the search
 * tokenizer (accent-insensitive, stopwords removed). Three transparent
 * bonuses are added on top, each reported as a reason in the UI:
 *  - shared tags: +8 per tag, capped at +16
 *  - same folder: +6
 *  - common neighbours in the relation graph: +10 each, capped at +20
 *
 * The final score is an integer in [0, 100]. A candidate is kept when it
 * shares at least one word, tag or neighbour with the source and reaches
 * the minimum score. Ordering is deterministic (score desc, id asc).
 */

import { tokenizeSearchText } from "@/modules/notes/domain/search-query";

export type RelatedNoteInput = {
  id: string;
  title: string;
  text: string;
  tagIds: string[];
  folderId: string | null;
};

export type RelatedNoteScore = {
  id: string;
  /** Integer score in [0, 100]. */
  score: number;
  /** Shared terms, rarest first (the words that explain the suggestion). */
  sharedWords: string[];
  sharedTagIds: string[];
  sameFolder: boolean;
  commonNeighborIds: string[];
};

const TITLE_WEIGHT = 3;
const TAG_BONUS_EACH = 8;
const TAG_BONUS_MAX = 16;
const FOLDER_BONUS = 6;
const NEIGHBOR_BONUS_EACH = 10;
const NEIGHBOR_BONUS_MAX = 20;
const TEXT_WEIGHT = 70;
const MIN_SCORE = 8;

/** Term frequencies of a note (title terms counted TITLE_WEIGHT times). */
function termFrequencies(note: { title: string; text: string }): Map<string, number> {
  const tf = new Map<string, number>();
  for (const token of tokenizeSearchText(note.title)) {
    tf.set(token, (tf.get(token) ?? 0) + TITLE_WEIGHT);
  }
  for (const token of tokenizeSearchText(note.text)) {
    tf.set(token, (tf.get(token) ?? 0) + 1);
  }
  return tf;
}

/**
 * Rank candidate notes by similarity to the source note.
 * `neighbors` maps a note id to the ids it is related to (undirected);
 * it only feeds the common-neighbour bonus, direct neighbours of the
 * source are expected to be filtered out by the caller.
 */
export function rankRelatedNotes(
  source: RelatedNoteInput,
  candidates: RelatedNoteInput[],
  neighbors: ReadonlyMap<string, ReadonlySet<string>> = new Map(),
  limit = 8,
): RelatedNoteScore[] {
  if (candidates.length === 0) return [];

  const sourceTf = termFrequencies(source);
  const candidateTfs = candidates.map((candidate) => termFrequencies(candidate));

  // Document frequency across the source + every candidate.
  const df = new Map<string, number>();
  for (const tf of [sourceTf, ...candidateTfs]) {
    for (const term of tf.keys()) df.set(term, (df.get(term) ?? 0) + 1);
  }
  const docCount = candidates.length + 1;
  const idf = (term: string): number =>
    Math.log(1 + docCount / (1 + (df.get(term) ?? 0)));

  const vectorOf = (tf: Map<string, number>): Map<string, number> => {
    const vector = new Map<string, number>();
    for (const [term, count] of tf) vector.set(term, count * idf(term));
    return vector;
  };
  const normOf = (vector: Map<string, number>): number =>
    Math.sqrt([...vector.values()].reduce((sum, value) => sum + value * value, 0));

  const sourceVector = vectorOf(sourceTf);
  const sourceNorm = normOf(sourceVector);
  const sourceTags = new Set(source.tagIds);
  const sourceNeighbors = neighbors.get(source.id) ?? new Set<string>();

  const scored: RelatedNoteScore[] = [];
  candidates.forEach((candidate, index) => {
    const candidateTf = candidateTfs[index] ?? new Map<string, number>();
    const candidateVector = vectorOf(candidateTf);
    const candidateNorm = normOf(candidateVector);

    let dot = 0;
    const shared: string[] = [];
    for (const [term, value] of candidateVector) {
      const sourceValue = sourceVector.get(term);
      if (sourceValue !== undefined) {
        dot += value * sourceValue;
        shared.push(term);
      }
    }
    const cosine =
      sourceNorm > 0 && candidateNorm > 0 ? dot / (sourceNorm * candidateNorm) : 0;

    const sharedTagIds = candidate.tagIds.filter((tagId) => sourceTags.has(tagId));
    const sameFolder =
      source.folderId !== null && candidate.folderId === source.folderId;
    const candidateNeighbors = neighbors.get(candidate.id) ?? new Set<string>();
    const commonNeighborIds = [...candidateNeighbors].filter((id) =>
      sourceNeighbors.has(id),
    );

    const score = Math.min(
      100,
      Math.round(
        cosine * TEXT_WEIGHT +
          Math.min(TAG_BONUS_MAX, sharedTagIds.length * TAG_BONUS_EACH) +
          (sameFolder ? FOLDER_BONUS : 0) +
          Math.min(NEIGHBOR_BONUS_MAX, commonNeighborIds.length * NEIGHBOR_BONUS_EACH),
      ),
    );

    const hasReason =
      shared.length > 0 || sharedTagIds.length > 0 || commonNeighborIds.length > 0;
    if (!hasReason || score < MIN_SCORE) return;

    shared.sort((a, b) => idf(b) - idf(a) || a.localeCompare(b));
    scored.push({
      id: candidate.id,
      score,
      sharedWords: shared.slice(0, 5),
      sharedTagIds,
      sameFolder,
      commonNeighborIds: commonNeighborIds.sort(),
    });
  });

  scored.sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
  return scored.slice(0, limit);
}
