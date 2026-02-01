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
        Click/tap to place a tree. Coordinates are stored in meters.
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

  @Output() addTree = new EventEmitter<{ xM: number; yM: number; type: Tree['type'] }>();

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
    if (xM < 0 || yM < 0 || xM > this.widthM || yM > this.heightM) return;
    this.addTree.emit({ xM, yM, type: this.nextTreeType });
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
    for (const t of this.trees) {
      const x = t.xM * this.scale;
      const y = t.yM * this.scale;
      this.ctx.beginPath();
      this.ctx.arc(x, y, 5, 0, Math.PI * 2);
      this.ctx.fillStyle = '#2b7';
      this.ctx.fill();
      this.ctx.fillStyle = '#222';
      this.ctx.font = '12px system-ui';
      this.ctx.fillText(t.type, x + 8, y - 8);
    }
  }
}