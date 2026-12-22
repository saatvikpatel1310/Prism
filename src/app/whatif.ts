import { emptyWhatIf } from '../lib/grades';
import { uid } from '../lib/format';
import type { AssignmentEdit, Hypothetical, WhatIf } from '../lib/types';
import { $editing, $whatIfs, navigate } from './state';

/**
 * What-if actions. Every change is a new immutable WhatIf per class, kept in
 * memory only: hypothetical grades are never written to storage and never
 * sent anywhere.
 */

export const whatIfFor = (courseId: string): WhatIf => $whatIfs.value[courseId] ?? emptyWhatIf();

function setWhatIf(courseId: string, whatIf: WhatIf): void {
  $whatIfs.value = { ...$whatIfs.value, [courseId]: whatIf };
}

export function setEditing(courseId: string, on: boolean): void {
  $editing.value = { ...$editing.value, [courseId]: on };
}

/** Sets (or with `undefined`, clears) the what-if edit for one assignment. */
export function editAssignment(courseId: string, assignmentId: string, edit: AssignmentEdit | undefined): void {
  const current = whatIfFor(courseId);
  const edits = { ...current.edits };
  if (edit === undefined) delete edits[assignmentId];
  else edits[assignmentId] = edit;
  setWhatIf(courseId, { ...current, edits });
}

export function addHypothetical(courseId: string, item: Omit<Hypothetical, 'id'>): void {
  const current = whatIfFor(courseId);
  setWhatIf(courseId, { ...current, added: [...current.added, { ...item, id: uid() }] });
}

export function updateHypothetical(courseId: string, id: string, patch: Partial<Hypothetical>): void {
  const current = whatIfFor(courseId);
  setWhatIf(courseId, { ...current, added: current.added.map((h) => (h.id === id ? { ...h, ...patch } : h)) });
}

export function removeHypothetical(courseId: string, id: string): void {
  const current = whatIfFor(courseId);
  setWhatIf(courseId, { ...current, added: current.added.filter((h) => h.id !== id) });
}

export function setCategoryWeight(courseId: string, category: string, weight: number | undefined): void {
  const current = whatIfFor(courseId);
  const weights = { ...(current.weights ?? {}) };
  if (weight === undefined) delete weights[category];
  else weights[category] = weight;
  setWhatIf(courseId, { ...current, weights });
}

export function resetWhatIf(courseId: string): void {
  setWhatIf(courseId, emptyWhatIf());
}

/** "Try it": opens the class in what-if mode with a score already filled in. */
export function tryScore(courseId: string, assignmentId: string, earned: number): void {
  editAssignment(courseId, assignmentId, { earned });
  setEditing(courseId, true);
  navigate({ name: 'course', id: courseId });
}
