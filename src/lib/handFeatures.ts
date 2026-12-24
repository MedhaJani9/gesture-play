export interface Point3 {
  x: number;
  y: number;
  z: number;
}

/** 21 landmarks × (x, y, z) */
export const FEATURE_LENGTH = 63;

/**
 * Turn 21 hand landmarks into a pose descriptor that ignores where the hand is
 * and how big it looks, but keeps its shape and rotation (so 👍 and 👎 differ).
 *
 * - Translation: every point is made relative to the wrist (landmark 0).
 * - Scale: divided by the largest wrist-to-point distance.
 * - Handedness: left hands are mirrored onto right hands, so a gesture taught
 *   with one hand is recognized with the other.
 *
 * Works best with MediaPipe's `worldLandmarks` (metric 3D, no aspect-ratio distortion).
 */
export function handFeatures(points: Point3[], handedness: string): number[] {
  if (points.length !== 21) throw new Error(`Expected 21 landmarks, got ${points.length}`);
  const wrist = points[0];
  const mirror = handedness === "Left" ? -1 : 1;
  const rel = points.map((p) => [(p.x - wrist.x) * mirror, p.y - wrist.y, p.z - wrist.z]);
  let scale = 0;
  for (const [x, y, z] of rel) scale = Math.max(scale, Math.hypot(x, y, z));
  if (scale === 0) scale = 1;
  return rel.flatMap(([x, y, z]) => [x / scale, y / scale, z / scale]);
}

export function distance(a: number[], b: number[]): number {
  let sum = 0;
  for (let i = 0; i < a.length; i++) {
    const d = a[i] - b[i];
    sum += d * d;
  }
  return Math.sqrt(sum);
}
