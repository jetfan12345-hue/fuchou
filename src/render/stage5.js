// Floor 5 - Iron Blossom Spire . An open armory roof high on the pagoda: flagstone deck, weapon racks,
// sweeping pagoda eaves overhead, iron petals blown across the wind. Same rules as the other stages: flat ink values +
// cheap paths, washes are gradients, never blur. Vermilion appears only in the declared Floor 5 danger tells
// (the high-blade ribbon trail + its sight line), drawn by the renderer, never in the set.
import { INK, CFG5 } from '../config.js';
import { rgba } from './bake.js';

const ARENA = CFG5.arena[0];

// distant spire tiers in pale wash (the far plate shows through: this floor is outdoors)
export function drawMid5(x, camX, vw, gy, now) {
  const base = -camX * 0.25;
  x.fillStyle = rgba(INK.pale, 0.55);
  for (let i = -1; i < vw / 420 + 2; i++) {
    const px = ((base % 420) + 420) % 420 + i * 420 - 420, h = 150 + ((i * 97) & 63);
    x.fillRect(px + 150, gy - h, 40, h);
    for (let t = 0; t < 3; t++) { const ty = gy - h + t * 46, w = 120 - t * 22; x.beginPath(); x.moveTo(px + 170 - w / 2 - 14, ty + 8); x.quadraticCurveTo(px + 170, ty - 10, px + 170 + w / 2 + 14, ty + 8); x.lineTo(px + 170 + w / 2, ty + 14); x.lineTo(px + 170 - w / 2, ty + 14); x.fill(); }
  }
}

function rack(x, sx, gy, v) { // weapon rack: two posts, a rail, spears / halberd / crescent spade leaning
  x.fillStyle = INK.charred; x.fillRect(sx - 60, gy - 120, 8, 120); x.fillRect(sx + 52, gy - 120, 8, 120); x.fillRect(sx - 66, gy - 112, 132, 7); x.fillRect(sx - 66, gy - 40, 132, 6);
  x.strokeStyle = INK.thick; x.lineWidth = 3;
  for (let i = 0; i < 5; i++) {
    const wx = sx - 44 + i * 22, top = gy - 200 - ((i + v) % 3) * 18;
    x.beginPath(); x.moveTo(wx, gy - 4); x.lineTo(wx + 6, top); x.stroke();
    x.fillStyle = INK.charred;
    if ((i + v) % 3 === 0) { x.beginPath(); x.moveTo(wx + 6, top - 18); x.lineTo(wx + 1, top + 4); x.lineTo(wx + 11, top + 4); x.fill(); } // spear tip
    else if ((i + v) % 3 === 1) { x.beginPath(); x.arc(wx + 6, top + 6, 12, Math.PI * 1.1, Math.PI * 1.9); x.lineTo(wx + 6, top + 6); x.fill(); } // crescent spade
    else { x.fillRect(wx + 6, top, 14, 18); } // halberd blade
  }
}

function eave(x, sx, y, w) { // overhanging pagoda eave: charred sweep with upturned tips + tile ribs
  x.fillStyle = INK.charred;
  x.beginPath(); x.moveTo(sx - w / 2 - 40, y + 26); x.quadraticCurveTo(sx - w / 2, y + 8, sx - w / 2 + 30, y - 6);
  x.lineTo(sx + w / 2 - 30, y - 6); x.quadraticCurveTo(sx + w / 2, y + 8, sx + w / 2 + 40, y + 26);
  x.lineTo(sx + w / 2 + 10, y + 22); x.lineTo(sx - w / 2 - 10, y + 22); x.closePath(); x.fill();
  x.fillStyle = rgba(INK.heavy, 0.32); const top = Math.min(y - 400, -40); x.fillRect(sx - w / 2 + 30, top, w - 60, y - 6 - top); // the tier above, always running off the top of a tall portrait view
  x.fillStyle = rgba(INK.heavy, 0.6); for (let r = sx - w / 2 + 40; r < sx + w / 2 - 40; r += 18) x.fillRect(r, y - 2, 3, 20);
}

export function drawStage5(x, camX, viewW, viewH, gy, now) {
  const L = camX - 80, R = camX + viewW + 80, sx = (wx) => wx - camX;
  // flagstone deck + balustrade
  x.fillStyle = rgba(INK.pale, 0.7); x.fillRect(sx(L), gy, R - L, 44);
  x.fillStyle = rgba(INK.thick, 0.35); for (let p = Math.floor(L / 96) * 96; p < R; p += 96) x.fillRect(sx(p), gy, 2, 44);
  x.fillStyle = INK.thick; x.fillRect(sx(L), gy - 2, R - L, 4);
  x.fillStyle = rgba(INK.heavy, 0.75); x.fillRect(sx(L), gy - 64, R - L, 6);
  for (let p = Math.floor(L / 80) * 80; p < R; p += 80) x.fillRect(sx(p) - 3, gy - 64, 6, 62);
  // weapon racks along the armory, then the open duel deck under the great eave
  for (let p = Math.floor(L / 560) * 560 + 280; p < Math.min(R, ARENA - 100); p += 560) rack(x, sx(p), gy, (p / 560) | 0);
  for (let p = Math.floor(L / 900) * 900 + 450; p < R; p += 900) eave(x, sx(p), gy - 430, p > ARENA ? 620 : 380);
  // banners whipping in the wind (thick ink)
  x.fillStyle = INK.thick;
  for (let p = Math.floor(L / 700) * 700 + 120; p < R; p += 700) {
    const bx = sx(p), w = Math.sin(now * 0.08 + p) * 10;
    x.fillRect(bx - 2, gy - 330, 4, 266);
    x.beginPath(); x.moveTo(bx + 2, gy - 326); x.quadraticCurveTo(bx + 40 + w, gy - 300, bx + 80 + w * 1.5, gy - 316); x.lineTo(bx + 72 + w, gy - 250); x.quadraticCurveTo(bx + 36 + w, gy - 236, bx + 2, gy - 262); x.fill();
  }
  // iron petals drifting on the wind (heavy ink, deterministic from time)
  x.fillStyle = rgba(INK.heavy, 0.7);
  for (let i = 0; i < 14; i++) {
    const px = ((i * 211 - now * (1.6 + (i % 3) * 0.5)) % (viewW + 120) + viewW + 120) % (viewW + 120) - 60;
    const py = gy - 80 - ((i * 53) % 300) - Math.sin(now * 0.05 + i) * 20;
    x.save(); x.translate(px, py); x.rotate(now * 0.06 + i); x.beginPath(); x.ellipse(0, 0, 6, 2.5, 0, 0, Math.PI * 2); x.fill(); x.restore();
  }
}
