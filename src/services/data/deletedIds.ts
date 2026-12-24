import type { AppData } from "../../types";

/**
 * The list of deleted ids (`deletedTransactionIds`) stops a deleted record
 * from coming back from another device. It only ever grew, and it counts
 * against the 1 MB cloud limit. This keeps each id for about a year after the
 * delete and then lets it go.
 *
 * The date of each delete is kept in `deletedAt`, beside the list. Ids that
 * have no date yet (older data, or deleted a moment ago) are dated now, the
 * next time this runs.
 */

/** How long a deleted id is remembered. */
export const DELETED_ID_KEEP_MS = 365 * 24 * 60 * 60 * 1000;

/**
 * Ids that are never let go. Starter categories and event categories are added
 * back automatically unless their id is on the list, so letting one go would
 * bring a deleted category back.
 */
export const isStarterCategoryId = (id: string): boolean =>
  id.startsWith("event-category-");

const sameStamps = (
  a: Record<string, number> | undefined,
  b: Record<string, number>
): boolean => {
  const left = a || {};
  const leftKeys = Object.keys(left);

  return (
    leftKeys.length === Object.keys(b).length &&
    leftKeys.every(key => left[key] === b[key])
  );
};

/**
 * Dates the deleted ids that have no date, and drops the ones older than a
 * year. Returns the same object when nothing changes.
 */
export function pruneDeletedIds(
  data: AppData,
  now: number,
  protectedIds: ReadonlySet<string>
): AppData {
  const list = data.deletedTransactionIds;

  if (!Array.isArray(list)) return data;

  const stamps = data.deletedAt || {};
  const nextStamps: Record<string, number> = {};
  const nextList: string[] = [];
  const seen = new Set<string>();

  for (const id of list) {
    if (typeof id !== "string" || seen.has(id)) continue;

    seen.add(id);

    if (protectedIds.has(id) || isStarterCategoryId(id)) {
      nextList.push(id);
      continue;
    }

    const saved = stamps[id];

    // A date that is not a number, or is ahead of this phone's clock, counts as now.
    const stamp =
      typeof saved === "number" && Number.isFinite(saved) && saved <= now ? saved : now;

    if (now - stamp > DELETED_ID_KEEP_MS) continue;

    nextList.push(id);
    nextStamps[id] = stamp;
  }

  const listUnchanged =
    nextList.length === list.length && nextList.every((id, i) => id === list[i]);

  if (listUnchanged && sameStamps(data.deletedAt, nextStamps)) return data;

  return { ...data, deletedTransactionIds: nextList, deletedAt: nextStamps };
}

/** The earlier date wins when two copies both know when an id was deleted. */
export function mergeDeletedAt(
  a: Record<string, number> | undefined,
  b: Record<string, number> | undefined
): Record<string, number> {
  const result: Record<string, number> = { ...(a || {}) };

  for (const [id, stamp] of Object.entries(b || {})) {
    const known = result[id];
    result[id] = typeof known === "number" ? Math.min(known, stamp) : stamp;
  }

  return result;
}

/** Adds the ids of removed items to the list of deleted ids (so sync keeps them deleted). */
export function withDeleted<T extends { id: string }>(
  current: AppData,
  before: T[] | undefined,
  after: T[]
): string[] {
  const kept = new Set(after.map(item => item.id));

  const removed = (before || []).filter(item => !kept.has(item.id)).map(item => item.id);

  return Array.from(new Set([...(current.deletedTransactionIds || []), ...removed]));
}
