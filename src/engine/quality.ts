/**
 * Render quality by device. Phones push the same post-processing chain as desktops through far
 * weaker GPUs, so they get lighter MSAA and a smaller shadow map.
 */
export interface Quality {
  tier: 'desktop' | 'mobile' | 'low';
  /** MSAA samples on the scene render target. */
  samples: number;
  shadowMapSize: number;
}

export function detectQuality(): Quality {
  const nav = navigator as Navigator & { deviceMemory?: number };
  const mobile =
    /Android|iPhone|iPad|iPod|Mobile/i.test(nav.userAgent) || window.matchMedia('(hover: none) and (pointer: coarse)').matches;
  if (!mobile) return { tier: 'desktop', samples: 4, shadowMapSize: 2048 };
  // deviceMemory is Chrome-only (and capped at 8); hardwareConcurrency is everywhere.
  const low = (nav.deviceMemory ?? 8) <= 4 || (nav.hardwareConcurrency ?? 8) <= 4;
  if (low) return { tier: 'low', samples: 0, shadowMapSize: 1024 };
  return { tier: 'mobile', samples: 2, shadowMapSize: 1024 };
}

