export type TreeType = 'pine' | 'oak' | 'birch' | 'spruce' | 'other';

export interface Tree {
  id: string;
  xM: number;
  yM: number;
  type: TreeType;
  /** Trunk diameter in meters; null when not recorded. */
  diameterM: number | null;
}

export interface PointM {
  xM: number;
  yM: number;
}

/** Straight-line distance between two coordinates, in meters. Calculated, not surveyed. */
export function distanceM(a: PointM, b: PointM): number {
  return Math.hypot(a.xM - b.xM, a.yM - b.yM);
}

/** Order-independent key for an unordered pair of tree ids. */
export function pairKey(idA: string, idB: string): string {
  return idA < idB ? `${idA}|${idB}` : `${idB}|${idA}`;
}
