// Pure quality/LOD policy so the renderer setup and tests share the same thresholds.
export const FACADE_LOD_DISTANCE = 2400;

export function facadeDetailVisible(cameraDistance, lowQuality = false) {
  return !lowQuality && cameraDistance <= FACADE_LOD_DISTANCE;
}

export function qualitySettings(lowQuality, devicePixelRatio = 1) {
  const low = !!lowQuality;
  const dpr = Number.isFinite(devicePixelRatio) && devicePixelRatio > 0 ? devicePixelRatio : 1;
  return {
    low,
    pixelRatio: low ? 1 : Math.min(dpr, 2),
    shadows: !low,
  };
}
