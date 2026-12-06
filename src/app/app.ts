import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Tree, TreeType, distanceM, pairKey } from './tree.model';
import { TreeCanvasComponent } from './tree-canvas/tree-canvas.component';

interface SelectedPair {
  key: string;
  a: Tree;
  b: Tree;
  indexA: number;
  indexB: number;
  calculatedM: number;
  fieldM: number | null;
}

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, FormsModule, TreeCanvasComponent],
  template: `
    <h1>Permaculture Designer — Tree Mapper</h1>
    <label>Width (m) <input type="number" [(ngModel)]="widthM" /></label>
    <label>Height (m) <input type="number" [(ngModel)]="heightM" /></label>
    <label>Scale (px/m) <input type="number" [(ngModel)]="scale" /></label>
    <label>Tree type
      <select [(ngModel)]="nextTreeType">
        <option *ngFor="let t of treeTypes" [value]="t">{{t}}</option>
      </select>
    </label>
    <button (click)="reset()">Reset</button>

    <app-tree-canvas
      [widthM]="widthM"
      [heightM]="heightM"
      [scale]="scale"
      [trees]="trees"
      [nextTreeType]="nextTreeType"
      [selectedIds]="selectedIds"
      [selectionLabel]="selectionLabel"
      (addTree)="add($event)"
      (selectTree)="toggleSelect($event)"
    />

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

    <h2>Distances</h2>
    <div *ngFor="let d of distances">
      {{d.toFixed(2)}} m
    </div>
  `,
})
export class AppComponent {
  widthM = 30;
  heightM = 20;
  scale = 20;
  treeTypes: TreeType[] = ['pine','oak','birch','spruce','other'];
  nextTreeType: TreeType = 'pine';
  trees: Tree[] = [];

  /** Selected tree ids, at most two, in selection order. */
  selectedIds: string[] = [];
  /** Field-measured distances in meters, keyed by pairKey(idA, idB). Kept apart from coordinates. */
  fieldDistances: Record<string, number> = {};
  /** Value of the field-measurement input box for the current selection. */
  measurementInput: number | null = null;

  add(ev: {xM:number;yM:number;type:TreeType}) {
    this.trees = [...this.trees, { id: crypto.randomUUID(), ...ev }];
  }

  toggleSelect(id: string) {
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

  clearSelection() {
    this.selectedIds = [];
    this.syncMeasurementInput();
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
    const pair = this.selectedPair;
    if (!pair) return null;
    return pair.fieldM !== null
      ? `${pair.fieldM.toFixed(2)} m (field)`
      : `${pair.calculatedM.toFixed(2)} m (calc.)`;
  }

  get measurementValid(): boolean {
    const v = this.measurementInput;
    return typeof v === 'number' && Number.isFinite(v) && v > 0;
  }

  saveFieldDistance() {
    const pair = this.selectedPair;
    const v = this.measurementInput;
    if (!pair || typeof v !== 'number' || !Number.isFinite(v) || v <= 0) return;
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

  reset() {
    this.trees = [];
    this.selectedIds = [];
    this.fieldDistances = {};
    this.measurementInput = null;
  }

  private syncMeasurementInput() {
    this.measurementInput = this.selectedPair?.fieldM ?? null;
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
