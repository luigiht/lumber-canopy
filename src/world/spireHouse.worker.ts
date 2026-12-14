/// <reference lib="webworker" />
import { buildSpireHouseMeshes, transferables } from './spireHouseMeshes';

/** Builds the spire house's meshes off the main thread and sends their buffers back (see spireHouseMeshes.ts). */
self.onmessage = () => {
  const t0 = performance.now();
  const meshes = buildSpireHouseMeshes();
  console.info(`[house] meshed in a worker in ${Math.round(performance.now() - t0)} ms`);
  (self as unknown as DedicatedWorkerGlobalScope).postMessage(meshes, transferables(meshes));
};
