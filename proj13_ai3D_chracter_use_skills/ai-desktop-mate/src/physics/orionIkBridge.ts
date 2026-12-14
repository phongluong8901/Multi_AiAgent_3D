/**
 * Lightweight lazy-loading bridge for physics/orionIkEngine.ts (32.3 KB).
 * Keeps Orion biped IK engine out of the initial index-*.js startup bundle
 * until the Orion character is selected.
 */
import type { OrionFallPose, OrionSkillId } from './orionIkEngine';

export type { OrionFallPose, OrionSkillId };

type OrionIkMod = typeof import('./orionIkEngine');

let orionMod: OrionIkMod | null = null;
let orionLoadPromise: Promise<OrionIkMod> | null = null;

export function ensureOrionIkModule(): Promise<OrionIkMod> {
  if (orionMod) return Promise.resolve(orionMod);
  if (!orionLoadPromise) {
    orionLoadPromise = import('./orionIkEngine').then((m) => {
      orionMod = m;
      return m;
    });
  }
  return orionLoadPromise;
}

export async function initOrionIkEngine(
  ...args: Parameters<OrionIkMod['initOrionIkEngine']>
) {
  const m = await ensureOrionIkModule();
  return m.initOrionIkEngine(...args);
}

export function isOrionIkReady(): boolean {
  return orionMod ? orionMod.isOrionIkReady() : false;
}

export function isOrionFallenOrRecovering(): boolean {
  return orionMod ? orionMod.isOrionFallenOrRecovering() : false;
}

export function getActiveOrionSkill(): OrionSkillId {
  return orionMod ? orionMod.getActiveOrionSkill() : 'stand';
}

export function resetOrionIk(
  ...args: Parameters<OrionIkMod['resetOrionIk']>
) {
  if (orionMod) orionMod.resetOrionIk(...args);
}

export function setOrionCommand(
  ...args: Parameters<OrionIkMod['setOrionCommand']>
) {
  if (orionMod) orionMod.setOrionCommand(...args);
}

export function setOrionSkill(
  ...args: Parameters<OrionIkMod['setOrionSkill']>
) {
  if (orionMod) orionMod.setOrionSkill(...args);
}

export function stepOrionIk(
  ...args: Parameters<OrionIkMod['stepOrionIk']>
): ReturnType<OrionIkMod['stepOrionIk']> {
  return orionMod ? orionMod.stepOrionIk(...args) : null;
}

export function triggerOrionFallenState(
  ...args: Parameters<OrionIkMod['triggerOrionFallenState']>
) {
  if (orionMod) orionMod.triggerOrionFallenState(...args);
}
