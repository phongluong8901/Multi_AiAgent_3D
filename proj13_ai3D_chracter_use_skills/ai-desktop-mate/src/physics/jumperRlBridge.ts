/**
 * Lightweight lazy-loading bridge for physics/jumperRlEngine.ts (28.2 KB).
 * Keeps Jumper Crab RL engine out of the initial index-*.js startup bundle
 * until the Jumper Crab character is selected.
 */
import type { JumperSkillId } from './jumperRlEngine';

export type { JumperSkillId };

type JumperRlMod = typeof import('./jumperRlEngine');

let jumperMod: JumperRlMod | null = null;
let jumperLoadPromise: Promise<JumperRlMod> | null = null;

export function ensureJumperRlModule(): Promise<JumperRlMod> {
  if (jumperMod) return Promise.resolve(jumperMod);
  if (!jumperLoadPromise) {
    jumperLoadPromise = import('./jumperRlEngine').then((m) => {
      jumperMod = m;
      return m;
    });
  }
  return jumperLoadPromise;
}

export async function initJumperRlEngine(
  ...args: Parameters<JumperRlMod['initJumperRlEngine']>
) {
  const m = await ensureJumperRlModule();
  return m.initJumperRlEngine(...args);
}

export function isJumperRlReady(): boolean {
  return jumperMod ? jumperMod.isJumperRlReady() : false;
}

export function getActiveJumperSkill(): JumperSkillId {
  return jumperMod ? jumperMod.getActiveJumperSkill() : 'locomotion';
}

export function resetJumperRl(
  ...args: Parameters<JumperRlMod['resetJumperRl']>
) {
  if (jumperMod) jumperMod.resetJumperRl(...args);
}

export function setJumperCommand(
  ...args: Parameters<JumperRlMod['setJumperCommand']>
) {
  if (jumperMod) jumperMod.setJumperCommand(...args);
}

export function stepJumperRl(
  ...args: Parameters<JumperRlMod['stepJumperRl']>
): ReturnType<JumperRlMod['stepJumperRl']> {
  return jumperMod ? jumperMod.stepJumperRl(...args) : null;
}

export function triggerJumperSkill(
  ...args: Parameters<JumperRlMod['triggerJumperSkill']>
) {
  if (jumperMod) jumperMod.triggerJumperSkill(...args);
}
