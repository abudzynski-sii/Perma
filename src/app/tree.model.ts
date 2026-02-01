export type TreeType = 'pine' | 'oak' | 'birch' | 'spruce' | 'other';

export interface Tree {
  id: string;
  xM: number;
  yM: number;
  type: TreeType;
}