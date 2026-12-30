import type { AdviceFeedbackEntry, RunEntry, SavedSetup, TeamComment } from '../types';
import { normalizeFeedback, normalizeSetupRecord, uniqueName } from './setupOps';

export interface GarageBundle {
  setups: SavedSetup[];
  feedback: AdviceFeedbackEntry[];
}

export interface GaragePacket extends GarageBundle {
  stintcraftPacket: 1;
  exportedAt: string;
}

export interface MergeResult extends GarageBundle {
  added: number;
  updated: number;
  skipped: number;
  feedbackAdded: number;
  feedbackUpdated: number;
  commentsMerged: number;
}

function cloneJson<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export function buildGaragePacket(
  setups: SavedSetup[],
  feedback: AdviceFeedbackEntry[],
  options?: { setupIds?: string[]; note?: string },
): string {
  const allowed = options?.setupIds ? new Set(options.setupIds) : null;
  const selectedSetups = allowed ? setups.filter((setup) => allowed.has(setup.id)) : setups;
  const selectedIds = new Set(selectedSetups.map((setup) => setup.id));
  const selectedFeedback = feedback.filter((entry) => selectedIds.has(entry.setupId));
  const packet: GaragePacket & { note?: string } = {
    stintcraftPacket: 1,
    exportedAt: new Date().toISOString(),
    setups: cloneJson(selectedSetups),
    feedback: cloneJson(selectedFeedback),
    ...(options?.note ? { note: options.note } : {}),
  };
  return JSON.stringify(packet, null, 2);
}

export function looksLikeGaragePacket(text: string): boolean {
  try {
    const parsed = JSON.parse(text) as { stintcraftPacket?: unknown; pitwallPacket?: unknown };
    return parsed?.stintcraftPacket === 1 || parsed?.pitwallPacket === 1;
  } catch {
    return false;
  }
}

export function parseGaragePacket(text: string): ({ ok: true } & GarageBundle & { exportedAt: string }) | { ok: false; error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, error: 'This is not valid JSON.' };
  }
  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, error: 'This file is not a Stintcraft garage packet.' };
  }
  const raw = parsed as {
    stintcraftPacket?: unknown;
    pitwallPacket?: unknown;
    setups?: unknown;
    feedback?: unknown;
    exportedAt?: unknown;
  };
  if ((raw.stintcraftPacket !== 1 && raw.pitwallPacket !== 1) || !Array.isArray(raw.setups)) {
    return { ok: false, error: 'This file is not a Stintcraft garage packet.' };
  }
  const setups = raw.setups
    .map((item) => normalizeSetupRecord(item))
    .filter((item): item is SavedSetup => item !== null);
  if (!setups.length) {
    return { ok: false, error: 'The packet has no valid setups.' };
  }
  return {
    ok: true,
    setups,
    feedback: normalizeFeedback(raw.feedback),
    exportedAt: typeof raw.exportedAt === 'string' ? raw.exportedAt : '',
  };
}

export function normalizeGarageBundle(input: {
  setups?: unknown;
  feedback?: unknown;
}): GarageBundle {
  const setups = Array.isArray(input.setups)
    ? input.setups.map((item) => normalizeSetupRecord(item)).filter((item): item is SavedSetup => item !== null)
    : [];
  return { setups, feedback: normalizeFeedback(input.feedback) };
}

function mergeComments(local: TeamComment[], remote: TeamComment[]): { list: TeamComment[]; added: number } {
  const map = new Map<string, TeamComment>();
  for (const comment of local) map.set(comment.id, { ...comment });
  let added = 0;
  for (const comment of remote) {
    if (!map.has(comment.id)) {
      map.set(comment.id, { ...comment });
      added += 1;
    }
  }
  const list = [...map.values()].sort((a, b) => a.createdAt - b.createdAt);
  return { list, added };
}

function mergeRunLists(local: RunEntry[], remote: RunEntry[]): RunEntry[] {
  const map = new Map<string, RunEntry>();
  for (const run of local) map.set(run.id, run);
  for (const run of remote) {
    if (!map.has(run.id)) map.set(run.id, run);
  }
  return [...map.values()].sort((a, b) => b.createdAt - a.createdAt).slice(0, 80);
}

/**
 * Merge a remote garage into the local one.
 * - Same setup ID: the newer updatedAt wins, and team comments and run entries are combined.
 * - New setup ID but same name + car + track: keep both, rename the incoming copy.
 * - Identical new setup (same name, car, track, updatedAt): skip as already present.
 */
export function mergeGarages(
  localSetups: SavedSetup[],
  incomingSetups: SavedSetup[],
  localFeedback: AdviceFeedbackEntry[],
  incomingFeedback: AdviceFeedbackEntry[],
): MergeResult {
  const merged = localSetups.map((setup) => cloneJson(setup));
  let added = 0;
  let updated = 0;
  let skipped = 0;
  let commentsMerged = 0;

  for (const incomingRaw of incomingSetups) {
    const incoming = cloneJson(incomingRaw);
    const existingIndex = merged.findIndex((setup) => setup.id === incoming.id);
    if (existingIndex >= 0) {
      const local = merged[existingIndex];
      const commentMerge = mergeComments(local.teamComments, incoming.teamComments);
      commentsMerged += commentMerge.added;
      const runs = mergeRunLists(local.runs, incoming.runs);
      if (incoming.updatedAt > local.updatedAt) {
        merged[existingIndex] = { ...incoming, teamComments: commentMerge.list, runs };
        updated += 1;
      } else {
        local.teamComments = commentMerge.list;
        local.runs = runs;
        if (commentMerge.added > 0) updated += 1;
        else skipped += 1;
      }
      continue;
    }

    const duplicateName = merged.find(
      (setup) =>
        setup.name.toLowerCase() === incoming.name.toLowerCase() &&
        setup.carName.toLowerCase() === incoming.carName.toLowerCase() &&
        setup.track.toLowerCase() === incoming.track.toLowerCase(),
    );
    if (duplicateName) {
      if (duplicateName.updatedAt === incoming.updatedAt) {
        skipped += 1;
        continue;
      }
      incoming.name = uniqueName(incoming.name, merged);
    }
    // Avoid ID collision with an unrelated local setup that happens to share the ID.
    if (merged.some((setup) => setup.id === incoming.id)) {
      incoming.id = `setup-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    }
    merged.unshift(incoming);
    added += 1;
  }

  const feedbackMap = new Map<string, AdviceFeedbackEntry>();
  for (const entry of localFeedback) feedbackMap.set(entry.id, cloneJson(entry));
  let feedbackAdded = 0;
  let feedbackUpdated = 0;
  for (const incoming of incomingFeedback) {
    const local = feedbackMap.get(incoming.id);
    if (!local) {
      feedbackMap.set(incoming.id, cloneJson(incoming));
      feedbackAdded += 1;
    } else if (incoming.createdAt >= local.createdAt) {
      feedbackMap.set(incoming.id, cloneJson(incoming));
      feedbackUpdated += 1;
    }
  }

  return {
    setups: merged,
    feedback: [...feedbackMap.values()],
    added,
    updated,
    skipped,
    feedbackAdded,
    feedbackUpdated,
    commentsMerged,
  };
}

export function buildPackageFileName(date = new Date()): string {
  const stamp = `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, '0')}${String(date.getDate()).padStart(2, '0')}`;
  return `stintcraft-garage-${stamp}.stintcraft`;
}
