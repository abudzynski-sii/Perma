import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Tree, TreeType } from './tree.model';
import { TreeCanvasComponent } from './tree-canvas/tree-canvas.component';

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
      (addTree)="add($event)"
    />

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

  add(ev: {xM:number;yM:number;type:TreeType}) {
    this.trees = [...this.trees, { id: crypto.randomUUID(), ...ev }];
  }

  reset() {
    this.trees = [];
  }

  get distances(): number[] {
    const out: number[] = [];
    for (let i=0;i<this.trees.length;i++) {
      for (let j=i+1;j<this.trees.length;j++) {
        const dx = this.trees[i].xM - this.trees[j].xM;
        const dy = this.trees[i].yM - this.trees[j].yM;
        out.push(Math.sqrt(dx*dx + dy*dy));
      }
    }
    return out;
  }
}
