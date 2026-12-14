/**
 * mujocoShared.ts - Singleton MuJoCo WASM module loader shared across robots
 * (MicroDuck RL and Orion 3-DOF IK) so WASM memory is instantiated once.
 */
import type { MainModule } from '@mujoco/mujoco';

let sharedModulePromise: Promise<MainModule> | null = null;

/**
 * Returns the shared MuJoCo WASM module instance, loading it lazily once.
 */
export function getSharedMujocoModule(): Promise<MainModule> {
  if (!sharedModulePromise) {
    sharedModulePromise = import('@mujoco/mujoco').then((mod) =>
      mod.default({
        locateFile: (p: string) => (p.endsWith('.wasm') ? '/mujoco/mujoco.wasm' : p),
      })
    );
  }
  return sharedModulePromise;
}
