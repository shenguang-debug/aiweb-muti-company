import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { sha256 } from "./crypto.ts";
import { all, get, run } from "./db.ts";

export const VECTOR_MODEL = "local-ngram-v1";
export const VECTOR_DIM = 48;
const EXCERPT = 180;

export type VectorRow = {
  id: string;
  source_kind: string;
  source_id: string;
  owner_department_id: string | null;
  scope_type: string;
  title: string;
  excerpt: string;
  vector_json: string;
  status: string;
};

export function embed(text: string): number[] {
  const values = new Array<number>(VECTOR_DIM).fill(0);
  const compact = text.toLowerCase().replace(/\s+/g, "");
  if (!compact) return values;
  const grams: string[] = compact.length === 1 ? [compact] : [];
  for (let index = 0; index < compact.length - 1; index += 1) grams.push(compact.slice(index, index + 2));
  for (const gram of grams) {
    const hash = fnv(gram);
    const slot = hash % VECTOR_DIM;
    values[slot] = (values[slot] ?? 0) + ((hash & 1) === 0 ? 1 : -1);
  }
  let norm = 0;
  for (const value of values) norm += value * value;
  norm = Math.sqrt(norm);
  if (norm === 0) return values;
  return values.map((value) => Number((value / norm).toFixed(6)));
}

export function cosine(left: number[], right: number[]): number {
  if (left.length !== right.length || left.length === 0) return 0;
  let dot = 0;
  for (let index = 0; index < left.length; index += 1) dot += (left[index] ?? 0) * (right[index] ?? 0);
  return dot;
}

export function syncVector(
  db: DatabaseSync,
  input: {
    sourceKind: "memory" | "knowledge" | "company";
    sourceId: string;
    departmentId: string | null;
    scope: "department" | "company";
    title: string;
    content: string;
    active: boolean;
  },
): void {
  if (!input.active) {
    run(
      db,
      "UPDATE retrieval_vectors SET status = 'withdrawn' WHERE source_kind = ? AND source_id = ? AND model_id = ?",
      input.sourceKind,
      input.sourceId,
      VECTOR_MODEL,
    );
    return;
  }
  const excerpt = input.content.replace(/\s+/g, " ").trim().slice(0, EXCERPT);
  const vector = embed(`${input.title}\n${input.content}`);
  const hash = sha256(input.content);
  const existing = get<{ id: string }>(
    db,
    "SELECT id FROM retrieval_vectors WHERE source_kind = ? AND source_id = ? AND model_id = ?",
    input.sourceKind,
    input.sourceId,
    VECTOR_MODEL,
  );
  if (existing) {
    run(
      db,
      `UPDATE retrieval_vectors
       SET owner_department_id = ?, scope_type = ?, vector_json = ?, content_hash = ?, title = ?, excerpt = ?, status = 'active'
       WHERE id = ?`,
      input.departmentId,
      input.scope,
      JSON.stringify(vector),
      hash,
      input.title.slice(0, 80),
      excerpt,
      existing.id,
    );
    return;
  }
  run(
    db,
    `INSERT INTO retrieval_vectors (
      id, source_kind, source_id, owner_department_id, scope_type, model_id, dimension, vector_json, content_hash, title, excerpt, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active')`,
    randomUUID(),
    input.sourceKind,
    input.sourceId,
    input.departmentId,
    input.scope,
    VECTOR_MODEL,
    VECTOR_DIM,
    JSON.stringify(vector),
    hash,
    input.title.slice(0, 80),
    excerpt,
  );
}

export function activeVectors(db: DatabaseSync): VectorRow[] {
  return all<VectorRow>(
    db,
    `SELECT id, source_kind, source_id, owner_department_id, scope_type, title, excerpt, vector_json, status
     FROM retrieval_vectors WHERE status = 'active' AND model_id = ?`,
    VECTOR_MODEL,
  );
}

function fnv(text: string): number {
  let hash = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}
