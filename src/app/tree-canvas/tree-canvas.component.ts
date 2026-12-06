import {
  AfterViewInit,
  Component,
  ElementRef,
  Input,
  ViewChild,
  OnChanges,
  SimpleChanges,
  Output,
  EventEmitter,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { Tree } from '../tree.model';

/** Click radius (in screen pixels) used to decide whether a click hits an existing tree. */
const HIT_RADIUS_PX = 10;

@Component({
  selector: 'app-tree-canvas',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="wrap">
      <canvas
        #canvas
        class="canvas"
        (pointerdown)="onPointerDown($event)"
      ></canvas>
      <div class="hint">
        Click/tap an empty spot to place a tree. Click a tree to select it (select two to measure).
      </div>
    </div>
  `,
  styles: [`
    .wrap { display: grid; gap: 8px; }
    .canvas { border: 1px solid #999; border-radius: 8px; touch-action: none; }
    .hint { font-size: 12px; opacity: 0.8; }
  `],
})
export class TreeCanvasComponent implements AfterViewInit, OnChanges {
  @ViewChild('canvas', { static: true }) canvasRef!: ElementRef<HTMLCanvasElement>;

  @Input({ required: true }) widthM!: number;
  @Input({ required: true }) heightM!: number;
  @Input({ required: true }) scale!: number;
  @Input({ required: true }) trees: Tree[] = [];
  @Input({ required: true }) nextTreeType!: Tree['type'];
  /** Ids of currently selected trees (highlighted on the map). */
  @Input() selectedIds: string[] = [];
  /** Text drawn at the midpoint of the line between two selected trees, or null. */
  @Input() selectionLabel: string | null = null;
  /** Whether two selected trees are joined by a measurement line. */
  @Input() showMeasureLine = true;

  @Output() addTree = new EventEmitter<{ xM: number; yM: number; type: Tree['type'] }>();
  @Output() selectTree = new EventEmitter<string>();

  private ctx!: CanvasRenderingContext2D;

  ngAfterViewInit(): void {
    const ctx = this.canvasRef.nativeElement.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context not available');
    this.ctx = ctx;
    this.resizeCanvas();
    this.redraw();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (!this.ctx) return;
    if (changes['widthM'] || changes['heightM'] || changes['scale']) {
      this.resizeCanvas();
    }
    this.redraw();
  }

  onPointerDown(ev: PointerEvent): void {
    const canvas = this.canvasRef.nativeElement;
    const rect = canvas.getBoundingClientRect();
    const px = ev.clientX - rect.left;
    const py = ev.clientY - rect.top;
    const xM = px / this.scale;
    const yM = py / this.scale;

    const hit = this.findTreeNear(xM, yM);
    if (hit) {
      this.selectTree.emit(hit.id);
      return;
    }

    if (xM < 0 || yM < 0 || xM > this.widthM || yM > this.heightM) return;
    this.addTree.emit({ xM, yM, type: this.nextTreeType });
  }

  private findTreeNear(xM: number, yM: number): Tree | undefined {
    const radiusM = HIT_RADIUS_PX / this.scale;
    let best: Tree | undefined;
    let bestDist = radiusM;
    for (const t of this.trees) {
      const d = Math.hypot(t.xM - xM, t.yM - yM);
      if (d <= bestDist) {
        best = t;
        bestDist = d;
      }
    }
    return best;
  }

  private resizeCanvas(): void {
    const canvas = this.canvasRef.nativeElement;
    const dpr = window.devicePixelRatio || 1;
    const cssW = Math.round(this.widthM * this.scale);
    const cssH = Math.round(this.heightM * this.scale);
    canvas.style.width = `${cssW}px`;
    canvas.style.height = `${cssH}px`;
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  private redraw(): void {
    const canvas = this.canvasRef.nativeElement;
    const w = parseInt(canvas.style.width, 10);
    const h = parseInt(canvas.style.height, 10);
    this.ctx.clearRect(0, 0, w, h);
    this.ctx.fillStyle = '#fafafa';
    this.ctx.fillRect(0, 0, w, h);

    const selected = this.trees.filter(t => this.selectedIds.includes(t.id));
    if (this.showMeasureLine && selected.length === 2) {
      this.drawMeasureLine(selected[0], selected[1]);
    }

    for (const [i, t] of this.trees.entries()) {
      const x = t.xM * this.scale;
      const y = t.yM * this.scale;
      if (this.selectedIds.includes(t.id)) {
        this.ctx.beginPath();
        this.ctx.arc(x, y, 9, 0, Math.PI * 2);
        this.ctx.strokeStyle = '#e90';
        this.ctx.lineWidth = 2;
        this.ctx.stroke();
      }
      this.ctx.beginPath();
      this.ctx.arc(x, y, 5, 0, Math.PI * 2);
      this.ctx.fillStyle = '#2b7';
      this.ctx.fill();
      this.ctx.fillStyle = '#222';
      this.ctx.font = '12px system-ui';
      this.ctx.fillText(`#${i + 1} ${t.type}`, x + 8, y - 8);
    }
  }

  private drawMeasureLine(a: Tree, b: Tree): void {
    const ax = a.xM * this.scale;
    const ay = a.yM * this.scale;
    const bx = b.xM * this.scale;
    const by = b.yM * this.scale;

    this.ctx.beginPath();
    this.ctx.moveTo(ax, ay);
    this.ctx.lineTo(bx, by);
    this.ctx.strokeStyle = '#e90';
    this.ctx.lineWidth = 1.5;
    this.ctx.setLineDash([6, 4]);
    this.ctx.stroke();
    this.ctx.setLineDash([]);

    if (!this.selectionLabel) return;
    const mx = (ax + bx) / 2;
    const my = (ay + by) / 2;
    this.ctx.font = '12px system-ui';
    const textW = this.ctx.measureText(this.selectionLabel).width;
    this.ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
    this.ctx.fillRect(mx - textW / 2 - 4, my - 16, textW + 8, 18);
    this.ctx.fillStyle = '#222';
    this.ctx.textAlign = 'center';
    this.ctx.fillText(this.selectionLabel, mx, my - 3);
    this.ctx.textAlign = 'start';
  }
}
