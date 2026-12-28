// Clear-card story panel: Mei-Lan, still held captive higher up the Pagoda, bound to a pillar.
// Painted ONCE per clear into a DOM canvas (no per-frame cost). 5-value ink on rice paper,
// jade ribbon (her story accent) + one small vermilion seal (the only red). Silhouette, dignified, never explicit.
import { INK } from '../config.js';
import { bakePaper, bakeSeal, rgba } from './bake.js';

const AW = 300, AH = 400; // art space

function wash(x, x0, y0, x1, y1, col, a0, a1) {
  const g = x.createLinearGradient(x0, y0, x1, y1);
  g.addColorStop(0, rgba(col, a0)); g.addColorStop(1, rgba(col, a1));
  return g;
}

export function paintMeiLanVignette(canvas, cssW, cssH, floor = 1) {
  const dpr = Math.min(2, globalThis.devicePixelRatio || 1);
  canvas.width = Math.round(cssW * dpr); canvas.height = Math.round(cssH * dpr);
  const x = canvas.getContext('2d');
  // Paper over the WHOLE canvas first (device space), then contain-fit the 3:4 art box so her hem, the chain's
  // floor ring and the vermilion seal are never cropped on any card shape (Proofer N3); any spare margin
  // is the same rice paper + wall wash, so there are no blank bars either.
  x.setTransform(1, 0, 0, 1, 0, 0);
  x.fillStyle = x.createPattern(bakePaper(), 'repeat'); x.fillRect(0, 0, canvas.width, canvas.height);
  x.fillStyle = wash(x, 0, 0, 0, canvas.height, INK.clear, 0.95, 0.35); x.fillRect(0, 0, canvas.width, canvas.height);
  const k = Math.min(cssW / AW, cssH / AH);
  x.setTransform(dpr * k, 0, 0, dpr * k, dpr * (cssW - AW * k) / 2, dpr * (cssH - AH * k) / 2);
  const now = floor * 7;

  // rice paper + interior wall wash
  x.fillStyle = x.createPattern(bakePaper(), 'repeat'); x.fillRect(-40, -40, AW + 80, AH + 80);
  x.fillStyle = wash(x, 0, 0, 0, AH, INK.clear, 0.95, 0.35); x.fillRect(-40, -40, AW + 80, AH + 80);

  // moon window: misty peaks far below (she is high up the Pagoda)
  const mx = 226, my = 132, mr = 68;
  x.save(); x.beginPath(); x.arc(mx, my, mr, 0, Math.PI * 2); x.clip();
  x.fillStyle = INK.paper; x.fillRect(mx - mr, my - mr, mr * 2, mr * 2);
  x.fillStyle = rgba(INK.pale, 0.7);
  x.beginPath(); x.moveTo(mx - mr, my + 34); x.quadraticCurveTo(mx - 30, my - 30, mx - 2, my + 10); x.quadraticCurveTo(mx + 22, my - 42, mx + mr, my + 24); x.lineTo(mx + mr, my + mr); x.lineTo(mx - mr, my + mr); x.fill();
  x.fillStyle = rgba(INK.heavy, 0.42);
  x.beginPath(); x.moveTo(mx - mr, my + 50); x.quadraticCurveTo(mx - 8, my + 8, mx + 30, my + 44); x.quadraticCurveTo(mx + 46, my + 30, mx + mr, my + 50); x.lineTo(mx + mr, my + mr); x.lineTo(mx - mr, my + mr); x.fill();
  x.fillStyle = wash(x, 0, my + 24, 0, my + mr, INK.paper, 0, 0.95); x.fillRect(mx - mr, my + 24, mr * 2, mr);
  x.fillStyle = rgba(INK.thick, 0.5); x.fillRect(mx + 30, my - 50, 4, 38); x.beginPath(); x.moveTo(mx + 20, my - 20); x.lineTo(mx + 44, my - 20); x.lineTo(mx + 32, my - 32); x.fill(); // far spire
  x.restore();
  x.strokeStyle = INK.charred; x.lineWidth = 7; x.beginPath(); x.arc(mx, my, mr, 0, Math.PI * 2); x.stroke();
  x.lineWidth = 2; x.strokeStyle = INK.thick; x.beginPath(); x.arc(mx, my, mr - 9, 0, Math.PI * 2); x.stroke();

  // eave beam + brackets across the top
  x.fillStyle = INK.charred; x.fillRect(-40, 0, AW + 80, 22);
  x.beginPath(); x.moveTo(-40, 22); x.lineTo(AW + 40, 22); x.lineTo(AW + 40, 27); x.quadraticCurveTo(AW / 2, 36, -40, 27); x.fill();
  for (const bx of [36, 118, 284]) { x.fillRect(bx - 14, 22, 28, 10); x.fillRect(bx - 7, 32, 14, 8); }
  for (const lx of [40]) { // one paper lantern
    x.fillStyle = INK.charred; x.fillRect(lx - 1, 28, 2, 18);
    x.fillStyle = INK.paper; x.strokeStyle = INK.thick; x.lineWidth = 2;
    x.beginPath(); x.ellipse(lx, 62, 11, 14, 0, 0, Math.PI * 2); x.fill(); x.stroke();
    x.fillStyle = INK.charred; x.fillRect(lx - 7, 46, 14, 4); x.fillRect(lx - 7, 75, 14, 4);
  }

  // floor + cast shadow
  x.fillStyle = INK.thick; x.fillRect(-40, 372, AW + 80, 4);
  x.fillStyle = rgba(INK.pale, 0.6); x.fillRect(-40, 376, AW + 80, 40);
  x.fillStyle = rgba(INK.heavy, 0.35); x.beginPath(); x.ellipse(170, 374, 96, 7, 0, 0, Math.PI * 2); x.fill();

  // the pillar: lacquered timber in HEAVY ink (a value step lighter than her silhouette), charred edges
  const P0 = 88, P1 = 140;
  x.fillStyle = INK.heavy; x.fillRect(P0, 32, P1 - P0, 342);
  x.fillStyle = INK.charred; x.fillRect(P0, 32, 4, 342); x.fillRect(P1 - 4, 32, 4, 342);
  x.fillStyle = rgba(INK.paper, 0.22); x.fillRect(P0 + 11, 40, 6, 330); // dry-brush highlight
  x.fillStyle = rgba(INK.charred, 0.35); for (let y = 52; y < 360; y += 27) x.fillRect(P0 + 24, y, 3, 12);
  x.fillStyle = INK.charred; x.fillRect(P0 - 10, 32, P1 - P0 + 20, 11); x.fillRect(P0 - 6, 360, P1 - P0 + 12, 14); // capital + plinth

  // ---- Mei-Lan: charred silhouette, profile to the right, chin up toward the window; wrists bound behind her to the pillar
  const C = 178; // her centre line
  // sleeves (thick ink, the back plane): long hanfu sleeves pulled back toward the pillar
  x.fillStyle = INK.thick;
  x.beginPath(); x.moveTo(C - 12, 150); x.quadraticCurveTo(C - 34, 176, C - 44, 222); x.quadraticCurveTo(C - 48, 246, C - 34, 252);
  x.quadraticCurveTo(C - 22, 236, C - 10, 200); x.fill();
  x.beginPath(); x.moveTo(C + 10, 150); x.quadraticCurveTo(C + 20, 190, C + 4, 236); x.quadraticCurveTo(C - 8, 246, C - 18, 240); x.quadraticCurveTo(C - 2, 206, C - 2, 160); x.fill();
  // long hair down her back
  x.fillStyle = INK.charred;
  x.beginPath(); x.moveTo(C - 10, 100); x.quadraticCurveTo(C - 26, 150, C - 20, 232); x.quadraticCurveTo(C - 12, 214, C - 8, 170); x.quadraticCurveTo(C - 2, 128, C, 108); x.fill();
  // bodice + skirt: slim waist, flaring hem swept right by the wind through the window
  x.beginPath();
  x.moveTo(C - 13, 146); x.quadraticCurveTo(C, 140, C + 12, 146);
  x.quadraticCurveTo(C + 15, 176, C + 9, 204);
  x.quadraticCurveTo(C + 22, 270, C + 40, 344); x.quadraticCurveTo(C + 58, 360, C + 78, 356); x.quadraticCurveTo(C + 62, 372, C + 30, 374);
  x.lineTo(C - 52, 374); x.quadraticCurveTo(C - 40, 300, C - 13, 206);
  x.quadraticCurveTo(C - 18, 176, C - 13, 146); x.fill();
  x.strokeStyle = rgba(INK.heavy, 0.95); x.lineWidth = 1.6; // robe folds in heavy ink
  for (const [a, b2, c, d] of [[C - 6, 216, C - 34, 366], [C + 2, 216, C + 4, 368], [C + 8, 214, C + 34, 352]]) { x.beginPath(); x.moveTo(a, b2); x.quadraticCurveTo((a + c) / 2 + 5, (b2 + d) / 2, c, d); x.stroke(); }
  x.strokeStyle = rgba(INK.heavy, 0.9); x.lineWidth = 1.4; // collar line
  x.beginPath(); x.moveTo(C - 8, 146); x.lineTo(C + 3, 170); x.lineTo(C + 10, 148); x.stroke();
  // sash: heavy band + long tails fluttering
  x.fillStyle = INK.heavy; x.fillRect(C - 13, 198, 25, 10);
  x.beginPath(); x.moveTo(C + 2, 207); x.quadraticCurveTo(C + 12, 240, C + 16, 286); x.lineTo(C + 11, 288); x.quadraticCurveTo(C + 6, 244, C - 3, 208); x.fill();
  x.beginPath(); x.moveTo(C + 6, 207); x.quadraticCurveTo(C + 20, 232, C + 28, 268); x.lineTo(C + 24, 270); x.quadraticCurveTo(C + 14, 236, C + 2, 209); x.fill();
  // neck + head in profile, chin lifted (defiant, looking out)
  x.fillStyle = INK.charred;
  x.save(); x.translate(C, 128); x.rotate(-0.12);
  x.fillRect(-5, -6, 10, 22);
  x.beginPath();
  x.moveTo(-11, -16); x.quadraticCurveTo(-12, -38, 6, -40); x.quadraticCurveTo(17, -39, 19, -28);
  x.lineTo(24, -19); x.lineTo(19, -17); x.quadraticCurveTo(21, -12, 17, -10); x.quadraticCurveTo(18, -5, 13, -2);
  x.quadraticCurveTo(4, 5, -4, 2); x.quadraticCurveTo(-12, -4, -11, -16); x.fill();
  x.beginPath(); x.ellipse(-6, -44, 12, 9, -0.25, 0, Math.PI * 2); x.fill(); // hair bun
  x.strokeStyle = INK.charred; x.lineWidth = 2.2; x.beginPath(); x.moveTo(-22, -38); x.lineTo(12, -54); x.stroke(); // hairpin
  x.fillStyle = INK.paper; x.beginPath(); x.ellipse(11, -24, 2.4, 1.2, -0.2, 0, Math.PI * 2); x.fill(); // eye glint (reserved paper)
  x.restore();

  // jade ribbon tied in her hair, streaming out across the window (her story accent)
  x.fillStyle = INK.jade;
  x.beginPath(); x.moveTo(C - 10, 86); x.bezierCurveTo(C + 20, 64, C + 50, 96, C + 96, 72); x.bezierCurveTo(C + 56, 104, C + 30, 80, C - 6, 94); x.fill();
  x.beginPath(); x.moveTo(C - 8, 90); x.bezierCurveTo(C + 16, 104, C + 44, 112, C + 70, 130); x.bezierCurveTo(C + 40, 122, C + 18, 112, C - 8, 96); x.fill();

  // chain: from her bound wrists (behind her back) to an iron band on the pillar, then sagging to a floor ring
  x.strokeStyle = INK.charred; x.lineWidth = 2.4;
  const link = (lx, ly, rot) => { x.save(); x.translate(lx, ly); x.rotate(rot); x.beginPath(); x.ellipse(0, 0, 5, 3, 0, 0, Math.PI * 2); x.stroke(); x.restore(); };
  x.fillStyle = INK.charred; x.fillRect(P0 - 3, 232, P1 - P0 + 6, 8); // iron band round the pillar
  const free = floor === 13; // the finale (L12 clear): the chain is snapped, the links lie on the boards
  if (!free) for (let i = 0; i < 4; i++) link(P1 + 5 + i * 8, 238 + i * 1.5, i % 2 ? 0 : 1.2);
  for (let i = 0; i <= 13; i++) { // catenary from the band down to the ring (finale: two snapped ends)
    const t = i / 13, lx = P0 - 4 - t * 40, ly = 240 + t * 128 - Math.sin(t * Math.PI) * 18;
    if (free && i > 3 && i < 11) continue;
    link(lx, ly, i % 2 ? 0.9 : -0.4);
  }
  x.lineWidth = 4; x.beginPath(); x.ellipse(P0 - 46, 368, 10, 5, 0, 0, Math.PI * 2); x.stroke();
  x.fillStyle = INK.charred; x.fillRect(P0 - 54, 366, 16, 8);

  // low mist rolling across the hem (gradient wash, no blur)
  x.fillStyle = wash(x, 0, 316, 0, 376, INK.paper, 0, 0.55); x.fillRect(-40, 316, AW + 80, 60);

  // one small vermilion seal, lower left
  const seal = bakeSeal(96, 'zhu', 30 + floor, INK.verm);
  x.save(); x.translate(262, 344); x.rotate(-0.06); x.drawImage(seal, -20, -20, 40, 40); x.restore();
  // frame
  x.setTransform(dpr, 0, 0, dpr, 0, 0);
  x.strokeStyle = INK.charred; x.lineWidth = 3; x.strokeRect(1.5, 1.5, cssW - 3, cssH - 3);
  return canvas;
}
