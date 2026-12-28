import type { Graphics } from 'pixi.js';
import { PALETTE } from '../../../config/look/palette';

// The marker badge's icons, centred on the badge; `s` is half their size in px.

export function iconDrop(g: Graphics, s: number): void {
  g.moveTo(0, -s)
    .bezierCurveTo(s * 0.9, -0.1 * s, s * 0.7, s * 0.8, 0, s * 0.8)
    .bezierCurveTo(-s * 0.7, s * 0.8, -s * 0.9, -0.1 * s, 0, -s)
    .stroke({ width: 2, color: PALETTE.FIXED.plateInk, join: 'round' });
}

export function iconHourglass(g: Graphics, s: number): void {
  g.moveTo(-0.6 * s, -s).lineTo(0.6 * s, -s).lineTo(-0.6 * s, s).lineTo(0.6 * s, s).closePath().stroke({ width: 2, color: PALETTE.FIXED.plateInk, join: 'round' });
}

export function iconCheck(g: Graphics, s: number): void {
  g.moveTo(-0.75 * s, 0).lineTo(-0.2 * s, 0.6 * s).lineTo(0.8 * s, -0.6 * s).stroke({ width: 2.5, color: PALETTE.FIXED.plateInk, cap: 'round', join: 'round' });
}

export function iconAway(g: Graphics, s: number): void {
  g.moveTo(-0.6 * s, 0.6 * s)
    .lineTo(0.6 * s, -0.6 * s)
    .moveTo(-0.1 * s, -0.6 * s)
    .lineTo(0.6 * s, -0.6 * s)
    .lineTo(0.6 * s, 0.1 * s)
    .stroke({ width: 2, color: PALETTE.FIXED.plateInk, cap: 'round', join: 'round' });
}

export function iconFlame(g: Graphics, x: number, y: number, s: number): void {
  g.circle(x, y, s * 1.3).fill({ color: PALETTE.FIXED.plate });
  g.moveTo(x, y - s)
    .quadraticCurveTo(x + s, y, x + 0.5 * s, y + s * 0.8)
    .lineTo(x - 0.5 * s, y + s * 0.8)
    .quadraticCurveTo(x - s, y, x, y - s)
    .fill({ color: PALETTE.FIXED.dangerRing });
}
