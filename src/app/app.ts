import { Component } from '@angular/core';
import {
  AbstractControl,
  FormArray,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  ValidationErrors,
} from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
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
 * edit: create trees, and edit or delete a selected tree
 *       (moving trees by dragging is planned, not implemented yet)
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

/** Form value for a tree's type and diameter. */
function createTreeForm(): FormGroup<{
  type: FormControl<TreeType>;
  diameterM: FormControl<number | null>;
}> {
  return new FormGroup({
    type: new FormControl<TreeType>('pine', { nonNullable: true }),
    diameterM: new FormControl<number | null>(null, positiveOrEmpty),
  });
}

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    MatButtonModule,
    MatButtonToggleModule,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    TreeCanvasComponent,
  ],
  template: `
    <h1>Permaculture Designer — Tree Mapper</h1>

    <form class="row" [formGroup]="dimensionsForm">
      <mat-form-field appearance="outline">
        <mat-label>Width (m)</mat-label>
        <input matInput type="number" min="0" step="0.5" formControlName="widthM" />
        <mat-error>Enter a positive number.</mat-error>
      </mat-form-field>
      <mat-form-field appearance="outline">
        <mat-label>Height (m)</mat-label>
        <input matInput type="number" min="0" step="0.5" formControlName="heightM" />
        <mat-error>Enter a positive number.</mat-error>
      </mat-form-field>
      <mat-form-field appearance="outline">
        <mat-label>Scale (px/m)</mat-label>
        <input matInput type="number" min="0" step="1" formControlName="scale" />
        <mat-error>Enter a positive number.</mat-error>
      </mat-form-field>
      <button mat-stroked-button type="button" (click)="reset()">Reset</button>
    </form>

    <mat-button-toggle-group
      class="modes"
      aria-label="Mode"
      [value]="mode"
      (change)="setMode($event.value)"
    >
      @for (m of modes; track m) {
        <mat-button-toggle [value]="m">{{ modeLabels[m] }}</mat-button-toggle>
      }
    </mat-button-toggle-group>

    <app-tree-canvas
      [widthM]="widthM"
      [heightM]="heightM"
      [scale]="scale"
      [trees]="trees"
      [selectedIds]="displayedSelection"
      [selectionLabel]="selectionLabel"
      [showMeasureLine]="mode === 'measure'"
      [hint]="hint"
      (addTree)="add($event)"
      (selectTree)="toggleSelect($event)"
    />

    <mat-card appearance="outlined" class="panel">
      <mat-card-content>
        @switch (mode) {
          @case ('edit') {
            <h2>New tree</h2>
            <form class="row" [formGroup]="newTreeForm">
              <mat-form-field appearance="outline">
                <mat-label>Tree type</mat-label>
                <mat-select formControlName="type">
                  @for (t of treeTypes; track t) {
                    <mat-option [value]="t">{{ t }}</mat-option>
                  }
                </mat-select>
              </mat-form-field>
              <mat-form-field appearance="outline">
                <mat-label>Diameter (m, optional)</mat-label>
                <input matInput type="number" min="0" step="0.01" formControlName="diameterM" />
                <mat-error>Enter a positive number of meters, or leave empty.</mat-error>
              </mat-form-field>
            </form>
            <p class="muted">Click an empty spot on the map to place a tree.</p>

            <h2>Selected tree</h2>
            @if (editTree; as et) {
              <p>{{ describe(et) }}</p>
              <form class="row" [formGroup]="editForm" (ngSubmit)="saveEdit()">
                <mat-form-field appearance="outline">
                  <mat-label>Tree type</mat-label>
                  <mat-select formControlName="type">
                    @for (t of treeTypes; track t) {
                      <mat-option [value]="t">{{ t }}</mat-option>
                    }
                  </mat-select>
                </mat-form-field>
                <mat-form-field appearance="outline">
                  <mat-label>Diameter (m, optional)</mat-label>
                  <input matInput type="number" min="0" step="0.01" formControlName="diameterM" />
                  <mat-error>Enter a positive number of meters, or leave empty.</mat-error>
                </mat-form-field>
                <div class="actions">
                  <button mat-flat-button type="submit" [disabled]="editForm.invalid">Save changes</button>
                  <button mat-stroked-button type="button" (click)="clearSelection()">Deselect</button>
                  <button mat-stroked-button color="warn" type="button" (click)="deleteSelectedTree()">
                    Delete tree
                  </button>
                </div>
              </form>
            } @else {
              <p class="muted">Click a tree on the map to edit its type and diameter.</p>
            }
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
              <form class="row" [formGroup]="measureForm" (ngSubmit)="saveFieldDistance()">
                <mat-form-field appearance="outline">
                  <mat-label>Field-measured distance (m)</mat-label>
                  <input matInput type="number" min="0" step="0.01" formControlName="distanceM" />
                  <mat-error>Enter a positive number of meters.</mat-error>
                </mat-form-field>
                <div class="actions">
                  <button mat-flat-button type="submit" [disabled]="measureForm.invalid">
                    Save field distance
                  </button>
                  @if (pair.fieldM !== null) {
                    <button mat-stroked-button type="button" (click)="clearFieldDistance()">
                      Clear field distance
                    </button>
                  }
                </div>
              </form>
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
              <div class="actions">
                <button mat-stroked-button type="button" (click)="clearSelection()">Clear selection</button>
              </div>
            }
          }

          @case ('locate') {
            <h2>Locate a tree by trilateration</h2>
            @if (locateSelection; as sel) {
              <p>
                Move {{ describe(sel.target) }} to the position that matches its
                field-measured distances to the three reference trees below.
              </p>
              <div class="row">
                @for (r of sel.refs; track r.tree.id; let k = $index) {
                  <mat-form-field appearance="outline">
                    <mat-label>Distance to {{ describe(r) }} (m)</mat-label>
                    <input matInput type="number" min="0" step="0.01" [formControl]="locateForm.controls[k]" />
                    <mat-error>Enter a positive number of meters.</mat-error>
                  </mat-form-field>
                }
              </div>
              <div class="actions">
                <button mat-flat-button type="button" [disabled]="!locateValid" (click)="moveByTrilateration()">
                  Move tree
                </button>
              </div>
            } @else {
              <p>
                Click the tree to move, then three reference trees whose distances to it you know
                (selected: {{ locateIds.length }}/{{ locateSelectionSize }}).
              </p>
            }
            @if (locateIds.length > 0) {
              <div class="actions">
                <button mat-stroked-button type="button" (click)="clearSelection()">Clear selection</button>
              </div>
            }
            @if (locateMessage) {
              <p>{{ locateMessage }}</p>
            }
          }
        }
      </mat-card-content>
    </mat-card>

    <h2>Distances</h2>
    @for (d of distances; track $index) {
      <div>{{ d.toFixed(2) }} m</div>
    }
  `,
  styles: [`
    :host { display: block; max-width: 960px; margin: 0 auto; padding: 16px; }
    .row { display: flex; flex-wrap: wrap; gap: 12px; align-items: baseline; }
    .row mat-form-field { width: 220px; }
    .actions { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
    .modes { margin: 12px 0; }
    .panel { margin-top: 12px; }
    .muted { opacity: 0.75; }
  `],
})
export class AppComponent {
  readonly treeTypes: TreeType[] = ['pine', 'oak', 'birch', 'spruce', 'other'];
  trees: Tree[] = [];

  readonly modes: Mode[] = ['edit', 'measure', 'locate'];
  readonly modeLabels = MODE_LABELS;
  readonly locateSelectionSize = LOCATE_SELECTION_SIZE;
  mode: Mode = 'edit';

  /** Canvas dimensions. Invalid form values never reach the canvas; the last valid ones are kept. */
  readonly dimensionsForm = new FormGroup({
    widthM: new FormControl<number | null>(30, positiveRequired),
    heightM: new FormControl<number | null>(20, positiveRequired),
    scale: new FormControl<number | null>(20, positiveRequired),
  });
  private canvasSize = { widthM: 30, heightM: 20, scale: 20 };

  /** Edit mode: type and diameter for the next placed tree. */
  readonly newTreeForm = createTreeForm();

  /** Edit mode: the selected tree's type and diameter. */
  readonly editForm = createTreeForm();
  editId: string | null = null;

  /** Measure mode: selected tree ids, at most two, in selection order. */
  selectedIds: string[] = [];
  /** Field-measured distances in meters, keyed by pairKey(idA, idB). Kept apart from coordinates. */
  fieldDistances: Record<string, number> = {};
  readonly measureForm = new FormGroup({
    distanceM: new FormControl<number | null>(null, positiveRequired),
  });

  /** Locate mode: [tree to move, ref 1, ref 2, ref 3]. */
  locateIds: string[] = [];
  /** Locate mode: distance inputs for the three references, in meters. */
  readonly locateForm = new FormArray(
    Array.from({ length: 3 }, () => new FormControl<number | null>(null, positiveRequired)),
  );
  locateMessage: string | null = null;

  constructor() {
    this.dimensionsForm.valueChanges.subscribe(() => this.syncCanvasSize());
  }

  get widthM(): number { return this.canvasSize.widthM; }
  get heightM(): number { return this.canvasSize.heightM; }
  get scale(): number { return this.canvasSize.scale; }

  add(ev: { xM: number; yM: number }) {
    if (this.mode !== 'edit' || this.newTreeForm.invalid) return;
    const { type, diameterM } = this.newTreeForm.getRawValue();
    this.trees = [
      ...this.trees,
      { id: crypto.randomUUID(), xM: ev.xM, yM: ev.yM, type, diameterM },
    ];
  }

  setMode(mode: Mode) {
    this.mode = mode;
    this.clearSelection();
  }

  toggleSelect(id: string) {
    switch (this.mode) {
      case 'edit':
        this.toggleEditSelect(id);
        break;
      case 'measure':
        this.toggleMeasureSelect(id);
        break;
      case 'locate':
        this.toggleLocateSelect(id);
        break;
    }
  }

  private toggleEditSelect(id: string) {
    this.editId = this.editId === id ? null : id;
    this.syncEditForm();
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
    this.editId = null;
    this.selectedIds = [];
    this.locateIds = [];
    this.locateMessage = null;
    this.syncEditForm();
    this.syncMeasurementInput();
    this.syncLocateInputs();
  }

  get hint(): string {
    switch (this.mode) {
      case 'edit': return 'Click an empty spot to place a tree, or click a tree to edit it.';
      case 'measure': return 'Click two trees to select them and measure the distance between them.';
      case 'locate': return 'Click the tree to move first, then three reference trees.';
    }
  }

  /** Ids shown as selected on the map, depending on the active mode. */
  get displayedSelection(): string[] {
    switch (this.mode) {
      case 'edit': return this.editId ? [this.editId] : [];
      case 'measure': return this.selectedIds;
      case 'locate': return this.locateIds;
    }
  }

  get editTree(): IndexedTree | null {
    return this.editId ? this.findIndexed(this.editId) : null;
  }

  saveEdit() {
    const target = this.editTree;
    if (!target || this.editForm.invalid) return;
    const { type, diameterM } = this.editForm.getRawValue();
    const id = target.tree.id;
    this.trees = this.trees.map(t => (t.id === id ? { ...t, type, diameterM } : t));
  }

  /** Removes the selected tree and any field distances recorded for it. */
  deleteSelectedTree() {
    const target = this.editTree;
    if (!target) return;
    const id = target.tree.id;
    if (!confirm(`Delete ${this.describe(target)}? This cannot be undone.`)) return;
    this.trees = this.trees.filter(t => t.id !== id);
    // Pair keys are "idA|idB", and tree ids contain no "|".
    this.fieldDistances = Object.fromEntries(
      Object.entries(this.fieldDistances).filter(([key]) => !key.split('|').includes(id)),
    );
    this.clearSelection();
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

  get locateSelection(): { target: IndexedTree; refs: IndexedTree[] } | null {
    if (this.locateIds.length !== LOCATE_SELECTION_SIZE) return null;
    const found = this.locateIds.map(id => this.findIndexed(id));
    if (found.some(x => x === null)) return null;
    const [target, ...refs] = found as IndexedTree[];
    return { target, refs };
  }

  get locateValid(): boolean {
    return this.locateSelection !== null && this.locateForm.valid;
  }

  describe(item: IndexedTree): string {
    return `#${item.index + 1} ${item.tree.type}`;
  }

  saveFieldDistance() {
    const pair = this.selectedPair;
    const v = this.measureForm.controls.distanceM.value;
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
    if (!sel || this.locateForm.invalid) return;

    const distances = this.locateForm.controls.map(c => c.value);
    if (!distances.every(isPositiveNumber)) return;

    const refs = sel.refs.map((r, k): Reference => ({
      xM: r.tree.xM,
      yM: r.tree.yM,
      distanceM: distances[k],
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
      nextDistances[pairKey(targetId, r.tree.id)] = distances[k];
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
  }

  private findIndexed(id: string): IndexedTree | null {
    const index = this.trees.findIndex(t => t.id === id);
    return index < 0 ? null : { tree: this.trees[index], index };
  }

  private syncCanvasSize() {
    const v = this.dimensionsForm.getRawValue();
    if (isPositiveNumber(v.widthM)) this.canvasSize.widthM = v.widthM;
    if (isPositiveNumber(v.heightM)) this.canvasSize.heightM = v.heightM;
    if (isPositiveNumber(v.scale)) this.canvasSize.scale = v.scale;
  }

  /** Loads the selected tree's properties into the edit form. */
  private syncEditForm() {
    const target = this.editTree;
    this.editForm.reset({
      type: target?.tree.type ?? 'pine',
      diameterM: target?.tree.diameterM ?? null,
    });
  }

  private syncMeasurementInput() {
    this.measureForm.controls.distanceM.setValue(this.selectedPair?.fieldM ?? null);
  }

  /** Pre-fills the locate inputs with saved field distances for the current selection. */
  private syncLocateInputs() {
    const sel = this.locateSelection;
    this.locateForm.controls.forEach((control, k) => {
      const ref = sel?.refs[k];
      control.setValue(
        sel && ref ? this.fieldDistances[pairKey(sel.target.tree.id, ref.tree.id)] ?? null : null,
      );
    });
  }

  get distances(): number[] {
    const out: number[] = [];
    for (let i = 0; i < this.trees.length; i++) {
      for (let j = i + 1; j < this.trees.length; j++) {
        out.push(distanceM(this.trees[i], this.trees[j]));
      }
    }
    return out;
  }
}

function isPositiveNumber(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v) && v > 0;
}

/** Required positive number of meters. */
function positiveRequired(control: AbstractControl): ValidationErrors | null {
  return isPositiveNumber(control.value) ? null : { positive: true };
}

/** Optional: empty is valid, otherwise a positive number of meters. */
function positiveOrEmpty(control: AbstractControl): ValidationErrors | null {
  return control.value === null || isPositiveNumber(control.value) ? null : { positive: true };
}
