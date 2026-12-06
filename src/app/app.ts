import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Tree, TreeType, distanceM, pairKey } from './tree.model';
import { TreeCanvasComponent } from './tree-canvas/tree-canvas.component';
import { Reference, trilaterate } from './trilateration';

interface SelectedPair {
  key: string;
  a: Tree;
  b: Tree;
  indexA: number;
  indexB: number;
  calculatedM: number;
  fieldM: number | null;
}

interface IndexedTree {
  tree: Tree;
  index: number;
}

/**
 * edit: create trees (editing and deleting are planned, not implemented yet)
 * measure: select two trees and record/see the distance between them
 * locate: move a tree using distances to three reference trees
 */
type Mode = 'edit' | 'measure' | 'locate';

const MODE_LABELS: Record<Mode, string> = {
  edit: 'Create / edit / delete',
  measure: 'Measure distance',
  locate: 'Trilateration',
};

/** Locate mode: the tree to move, followed by three reference trees. */
const LOCATE_SELECTION_SIZE = 4;

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, FormsModule, TreeCanvasComponent],
  template: `
    <h1>Permaculture Designer — Tree Mapper</h1>
    <label>Width (m) <input type="number" [(ngModel)]="widthM" /></label>
    <label>Height (m) <input type="number" [(ngModel)]="heightM" /></label>
    <label>Scale (px/m) <input type="number" [(ngModel)]="scale" /></label>
    <button (click)="reset()">Reset</button>

    <nav role="tablist">
      @for (m of modes; track m) {
        <button
          role="tab"
          [attr.aria-selected]="mode === m"
          [class.active]="mode === m"
          (click)="setMode(m)"
        >{{ modeLabels[m] }}</button>
      }
    </nav>

    <app-tree-canvas
      [widthM]="widthM"
      [heightM]="heightM"
      [scale]="scale"
      [trees]="trees"
      [nextTreeType]="nextTreeType"
      [selectedIds]="displayedSelection"
      [selectionLabel]="selectionLabel"
      [showMeasureLine]="mode === 'measure'"
      [hint]="hint"
      (addTree)="add($event)"
      (selectTree)="toggleSelect($event)"
    />

    @switch (mode) {
      @case ('edit') {
        <h2>Create / edit / delete trees</h2>
        <label>Tree type
          <select [(ngModel)]="nextTreeType">
            @for (t of treeTypes; track t) {
              <option [value]="t">{{ t }}</option>
            }
          </select>
        </label>
        <p>
          Click an empty spot on the map to place a tree.
          Editing and deleting trees is not implemented yet.
        </p>
      }

      @case ('measure') {
        <h2>Distance between two trees</h2>
        @if (selectedPair; as pair) {
          <p>
            {{ pair.a.type }} #{{ pair.indexA + 1 }} ↔ {{ pair.b.type }} #{{ pair.indexB + 1 }}
          </p>
          <p>
            Calculated from coordinates: {{ pair.calculatedM.toFixed(2) }} m
            <em>(not a surveyed measurement)</em>
          </p>
          <p>
            @if (pair.fieldM !== null) {
              Field-measured: {{ pair.fieldM.toFixed(2) }} m
            } @else {
              No field-measured distance recorded yet.
            }
          </p>
          <label>Field-measured distance (m)
            <input type="number" min="0" step="0.01" [(ngModel)]="measurementInput" />
          </label>
          <button [disabled]="!measurementValid" (click)="saveFieldDistance()">Save field distance</button>
          @if (pair.fieldM !== null) {
            <button (click)="clearFieldDistance()">Clear field distance</button>
          }
        } @else {
          <p>
            @if (selectedIds.length === 0) {
              Click two trees on the map to select them.
            } @else {
              Select one more tree (selected: {{ selectedIds.length }}/2).
            }
          </p>
        }
        @if (selectedIds.length > 0) {
          <button (click)="clearSelection()">Clear selection</button>
        }
      }

      @case ('locate') {
        <h2>Locate a tree by trilateration</h2>
        @if (locateSelection; as sel) {
          <p>
            Move {{ describe(sel.target) }} to the position that matches its
            field-measured distances to the three reference trees below.
          </p>
          @for (r of sel.refs; track r.tree.id; let k = $index) {
            <label>Distance to {{ describe(r) }} (m)
              <input type="number" min="0" step="0.01" [(ngModel)]="locateInputs[k]" />
            </label>
          }
          <button [disabled]="!locateValid" (click)="moveByTrilateration()">Move tree</button>
        } @else {
          <p>
            Click the tree to move, then three reference trees whose distances to it you know
            (selected: {{ locateIds.length }}/{{ locateSelectionSize }}).
          </p>
        }
        @if (locateIds.length > 0) {
          <button (click)="clearSelection()">Clear selection</button>
        }
        @if (locateMessage) {
          <p>{{ locateMessage }}</p>
        }
      }
    }

    <h2>Distances</h2>
    <div *ngFor="let d of distances">
      {{d.toFixed(2)}} m
    </div>
  `,
  styles: [`
    nav { display: flex; gap: 4px; margin: 12px 0; }
    nav button { font-weight: normal; }
    nav button.active { font-weight: bold; text-decoration: underline; }
  `],
})
export class AppComponent {
  widthM = 30;
  heightM = 20;
  scale = 20;
  treeTypes: TreeType[] = ['pine','oak','birch','spruce','other'];
  nextTreeType: TreeType = 'pine';
  trees: Tree[] = [];

  readonly modes: Mode[] = ['edit', 'measure', 'locate'];
  readonly modeLabels = MODE_LABELS;
  readonly locateSelectionSize = LOCATE_SELECTION_SIZE;
  mode: Mode = 'edit';

  /** Measure mode: selected tree ids, at most two, in selection order. */
  selectedIds: string[] = [];
  /** Field-measured distances in meters, keyed by pairKey(idA, idB). Kept apart from coordinates. */
  fieldDistances: Record<string, number> = {};
  /** Value of the field-measurement input box for the current selection. */
  measurementInput: number | null = null;

  /** Locate mode: [tree to move, ref 1, ref 2, ref 3]. */
  locateIds: string[] = [];
  /** Locate mode: distance inputs for the three references, in meters. */
  locateInputs: (number | null)[] = [null, null, null];
  locateMessage: string | null = null;

  add(ev: {xM:number;yM:number;type:TreeType}) {
    if (this.mode !== 'edit') return;
    this.trees = [...this.trees, { id: crypto.randomUUID(), ...ev }];
  }

  setMode(mode: Mode) {
    this.mode = mode;
    this.clearSelection();
  }

  toggleSelect(id: string) {
    switch (this.mode) {
      case 'measure':
        this.toggleMeasureSelect(id);
        break;
      case 'locate':
        this.toggleLocateSelect(id);
        break;
      default:
        // Edit mode: tree editing/deletion is not implemented yet.
        break;
    }
  }

  private toggleMeasureSelect(id: string) {
    if (this.selectedIds.includes(id)) {
      this.selectedIds = this.selectedIds.filter(x => x !== id);
    } else if (this.selectedIds.length < 2) {
      this.selectedIds = [...this.selectedIds, id];
    } else {
      // Already two selected: drop the older one and keep the newest.
      this.selectedIds = [this.selectedIds[1], id];
    }
    this.syncMeasurementInput();
  }

  private toggleLocateSelect(id: string) {
    if (this.locateIds.includes(id)) {
      this.locateIds = this.locateIds.filter(x => x !== id);
    } else if (this.locateIds.length < LOCATE_SELECTION_SIZE) {
      this.locateIds = [...this.locateIds, id];
    } else {
      this.locateMessage = `Select at most ${LOCATE_SELECTION_SIZE} trees: the tree to move, then three references.`;
      return;
    }
    this.locateMessage = null;
    this.syncLocateInputs();
  }

  clearSelection() {
    this.selectedIds = [];
    this.locateIds = [];
    this.locateMessage = null;
    this.syncMeasurementInput();
    this.syncLocateInputs();
  }

  get hint(): string {
    switch (this.mode) {
      case 'edit': return 'Click an empty spot to place a tree.';
      case 'measure': return 'Click two trees to select them and measure the distance between them.';
      case 'locate': return 'Click the tree to move first, then three reference trees.';
    }
  }

  /** Ids shown as selected on the map, depending on the active mode. */
  get displayedSelection(): string[] {
    switch (this.mode) {
      case 'measure': return this.selectedIds;
      case 'locate': return this.locateIds;
      default: return [];
    }
  }

  get selectedPair(): SelectedPair | null {
    if (this.selectedIds.length !== 2) return null;
    const indexA = this.trees.findIndex(t => t.id === this.selectedIds[0]);
    const indexB = this.trees.findIndex(t => t.id === this.selectedIds[1]);
    if (indexA < 0 || indexB < 0) return null;
    const a = this.trees[indexA];
    const b = this.trees[indexB];
    const key = pairKey(a.id, b.id);
    return {
      key,
      a,
      b,
      indexA,
      indexB,
      calculatedM: distanceM(a, b),
      fieldM: this.fieldDistances[key] ?? null,
    };
  }

  get selectionLabel(): string | null {
    if (this.mode !== 'measure') return null;
    const pair = this.selectedPair;
    if (!pair) return null;
    return pair.fieldM !== null
      ? `${pair.fieldM.toFixed(2)} m (field)`
      : `${pair.calculatedM.toFixed(2)} m (calc.)`;
  }

  get measurementValid(): boolean {
    return isPositiveNumber(this.measurementInput);
  }

  get locateSelection(): { target: IndexedTree; refs: IndexedTree[] } | null {
    if (this.locateIds.length !== LOCATE_SELECTION_SIZE) return null;
    const found = this.locateIds.map(id => this.findIndexed(id));
    if (found.some(x => x === null)) return null;
    const [target, ...refs] = found as IndexedTree[];
    return { target, refs };
  }

  get locateValid(): boolean {
    return this.locateSelection !== null && this.locateInputs.every(isPositiveNumber);
  }

  describe(item: IndexedTree): string {
    return `#${item.index + 1} ${item.tree.type}`;
  }

  saveFieldDistance() {
    const pair = this.selectedPair;
    const v = this.measurementInput;
    if (!pair || !isPositiveNumber(v)) return;
    this.fieldDistances = { ...this.fieldDistances, [pair.key]: v };
    this.syncMeasurementInput();
  }

  clearFieldDistance() {
    const pair = this.selectedPair;
    if (!pair) return;
    const next = { ...this.fieldDistances };
    delete next[pair.key];
    this.fieldDistances = next;
    this.syncMeasurementInput();
  }

  /**
   * Solves the target's position from the three entered distances and moves it there.
   * The entered distances are saved as field-measured distances for the three pairs.
   */
  moveByTrilateration() {
    const sel = this.locateSelection;
    if (!sel || !this.locateValid) return;

    const refs = sel.refs.map((r, k): Reference => ({
      xM: r.tree.xM,
      yM: r.tree.yM,
      distanceM: this.locateInputs[k] as number,
    })) as [Reference, Reference, Reference];

    const result = trilaterate(refs);
    if (!result.ok) {
      this.locateMessage = result.reason;
      return;
    }

    const { xM, yM } = result.point;
    if (xM < 0 || yM < 0 || xM > this.widthM || yM > this.heightM) {
      this.locateMessage =
        `Computed position (${xM.toFixed(2)}, ${yM.toFixed(2)}) m is outside the ` +
        `${this.widthM} × ${this.heightM} m canvas. Nothing was moved.`;
      return;
    }

    const targetId = sel.target.tree.id;
    const nextDistances = { ...this.fieldDistances };
    sel.refs.forEach((r, k) => {
      nextDistances[pairKey(targetId, r.tree.id)] = this.locateInputs[k] as number;
    });
    this.fieldDistances = nextDistances;

    this.trees = this.trees.map(t => (t.id === targetId ? { ...t, xM, yM } : t));

    this.locateMessage =
      `Moved ${this.describe(sel.target)} to (${xM.toFixed(2)}, ${yM.toFixed(2)}) m. ` +
      `Largest mismatch with the entered distances: ${result.maxMismatchM.toFixed(2)} m.`;
    this.locateIds = [];
    this.syncLocateInputs();
  }

  reset() {
    this.trees = [];
    this.fieldDistances = {};
    this.clearSelection();
    this.measurementInput = null;
  }

  private findIndexed(id: string): IndexedTree | null {
    const index = this.trees.findIndex(t => t.id === id);
    return index < 0 ? null : { tree: this.trees[index], index };
  }

  private syncMeasurementInput() {
    this.measurementInput = this.selectedPair?.fieldM ?? null;
  }

  /** Pre-fills the locate inputs with saved field distances for the current selection. */
  private syncLocateInputs() {
    const sel = this.locateSelection;
    this.locateInputs = sel
      ? sel.refs.map(r => this.fieldDistances[pairKey(sel.target.tree.id, r.tree.id)] ?? null)
      : [null, null, null];
  }

  get distances(): number[] {
    const out: number[] = [];
    for (let i=0;i<this.trees.length;i++) {
      for (let j=i+1;j<this.trees.length;j++) {
        out.push(distanceM(this.trees[i], this.trees[j]));
      }
    }
    return out;
  }
}

function isPositiveNumber(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v) && v > 0;
}
