import { PointM } from './tree.model';

/** A reference point whose straight-line distance to the unknown point is known (meters). */
export interface Reference extends PointM {
  distanceM: number;
}

export type TrilaterationResult =
  | { ok: true; point: PointM; maxMismatchM: number }
  | { ok: false; reason: string };

/** Below this determinant the three references are treated as collinear. */
const MIN_DETERMINANT = 1e-9;

/**
 * Solves for the 2D point at the given distances from three reference points.
 *
 * Subtracting the circle equations pairwise gives a 2x2 linear system:
 *   2(x2-x1)·X + 2(y2-y1)·Y = c1 - c2
 *   2(x3-x1)·X + 2(y3-y1)·Y = c1 - c3
 * where c_i = r_i² - x_i² - y_i².
 *
 * If the measurements are inconsistent (field noise), the circles do not meet exactly;
 * the returned point is the radical-center solution and `maxMismatchM` reports how far
 * its distances to the references differ from the entered ones.
 */
export function trilaterate(refs: readonly [Reference, Reference, Reference]): TrilaterationResult {
  const [p1, p2, p3] = refs;

  const a11 = 2 * (p2.xM - p1.xM);
  const a12 = 2 * (p2.yM - p1.yM);
  const a21 = 2 * (p3.xM - p1.xM);
  const a22 = 2 * (p3.yM - p1.yM);
  const det = a11 * a22 - a12 * a21;
  if (Math.abs(det) < MIN_DETERMINANT) {
    return {
      ok: false,
      reason:
        'The three reference trees lie on one line, so the position cannot be determined. Choose references that are not collinear.',
    };
  }

  const c = (p: Reference) => p.distanceM ** 2 - p.xM ** 2 - p.yM ** 2;
  const b1 = c(p1) - c(p2);
  const b2 = c(p1) - c(p3);

  const point: PointM = {
    xM: (b1 * a22 - a12 * b2) / det,
    yM: (a11 * b2 - a21 * b1) / det,
  };

  const maxMismatchM = Math.max(
    ...refs.map(r => Math.abs(Math.hypot(point.xM - r.xM, point.yM - r.yM) - r.distanceM)),
  );

  return { ok: true, point, maxMismatchM };
}
