// Shareable Vermilion Seal Run Card: 1200x630 Canvas 2D card drawn on demand (no external libs, no blur).
import { INK } from './config.js';

export const SEAL_GRADE = { vermilion: 'S', ink: 'A', brush: 'B' };
export function sealGrade(grade, cleared = true) { return cleared ? (SEAL_GRADE[grade] || 'B') : 'C'; }
export function fmtTime(sec) { const s = Math.max(0, Math.round(Number(sec) || 0)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }

export function shareBlurb(d) {
  return 'FÙCHÓU · ' + d.title + ' · Grade ' + d.grade + ' · Score ' + Number(d.score || 0).toLocaleString('en-US') + ' · Best combo ' + (d.combo || 0) + ' · ' + d.time + ' — climb the twelve-story Ink Pagoda: https://red-seal-playtest.pages.dev/';
}

// d: { title, level, score, combo, time, grade, cleared, boss }
export function drawSealCard(canvas, d, sealImg = null) {
  const W = 1200, H = 630;
  canvas.width = W; canvas.height = H;
  const x = canvas.getContext('2d');
  x.fillStyle = '#F3EBD8'; x.fillRect(0, 0, W, H);
  // paper grain stripes (deterministic)
  x.fillStyle = 'rgba(22,19,16,0.035)';
  for (let i = 0; i < 40; i++) x.fillRect(0, i * 16 + (i % 3) * 3, W, 2);
  // ink wash mountains
  x.fillStyle = 'rgba(22,19,16,0.10)';
  x.beginPath(); x.moveTo(0, 470); x.quadraticCurveTo(180, 330, 360, 440); x.quadraticCurveTo(520, 300, 720, 430); x.quadraticCurveTo(900, 340, 1200, 450); x.lineTo(1200, 630); x.lineTo(0, 630); x.fill();
  x.fillStyle = 'rgba(22,19,16,0.16)';
  x.beginPath(); x.moveTo(0, 540); x.quadraticCurveTo(260, 450, 520, 530); x.quadraticCurveTo(820, 440, 1200, 540); x.lineTo(1200, 630); x.lineTo(0, 630); x.fill();
  // border + brush rules
  x.strokeStyle = '#161310'; x.lineWidth = 10; x.strokeRect(22, 22, W - 44, H - 44);
  x.fillStyle = '#C5261A'; x.fillRect(60, 150, 520, 8);
  x.fillStyle = '#161310';
  x.font = '900 92px Georgia, serif'; x.textBaseline = 'alphabetic'; x.textAlign = 'left';
  x.fillText('FÙCHÓU', 60, 128);
  x.font = '700 30px Georgia, serif'; x.fillStyle = '#C5261A';
  x.textAlign = 'right'; x.fillText(d.cleared ? 'SEAL RUN CARD' : 'SEAL RUN CARD · DOWN, NOT OUT', W - 64, 118); x.textAlign = 'left';
  x.fillStyle = '#161310'; x.font = '900 54px Georgia, serif';
  x.fillText(d.title, 60, 222, 760);
  if (d.boss) { x.font = 'italic 700 28px Georgia, serif'; x.fillStyle = '#3a332c'; x.fillText(d.boss, 62, 266, 720); }
  const cells = [['SCORE', Number(d.score || 0).toLocaleString('en-US')], ['BEST COMBO', String(d.combo || 0)], ['CLEAR TIME', d.time || '0:00']];
  cells.forEach(([k, v], i) => {
    const cx = 60 + i * 250, cy = 320;
    x.fillStyle = 'rgba(243,235,216,0.85)'; x.fillRect(cx, cy, 226, 150);
    x.strokeStyle = '#161310'; x.lineWidth = 4; x.strokeRect(cx, cy, 226, 150);
    x.fillStyle = '#C5261A'; x.font = '900 22px Georgia, serif'; x.fillText(k, cx + 18, cy + 40);
    x.fillStyle = '#161310'; x.font = '900 58px Georgia, serif'; x.fillText(v, cx + 18, cy + 112, 196);
  });
  // grade seal
  const gx = 985, gy = 330;
  x.save(); x.translate(gx, gy); x.rotate(-0.07);
  if (sealImg) x.drawImage(sealImg, -140, -140, 280, 280);
  else { x.fillStyle = '#C5261A'; x.fillRect(-120, -120, 240, 240); }
  x.fillStyle = '#F4ECD8'; x.beginPath(); x.arc(0, 0, 92, 0, Math.PI * 2); x.fill();
  x.strokeStyle = '#C5261A'; x.lineWidth = 6; x.stroke();
  x.fillStyle = '#C5261A'; x.textAlign = 'center'; x.font = '900 140px Georgia, serif';
  x.fillText(d.grade, 0, 50);
  x.restore();
  x.textAlign = 'center'; x.fillStyle = '#161310'; x.font = '900 26px Georgia, serif';
  x.fillText('GRADE ' + d.grade, gx, 520);
  x.textAlign = 'left'; x.font = '700 24px Georgia, serif'; x.fillStyle = '#3a332c';
  x.fillText('red-seal-playtest.pages.dev', 60, 575);
  return canvas;
}

export async function shareSealCard(d, sealImg) {
  const text = shareBlurb(d);
  // WebKit/iOS Safari drops clipboard user-gesture activation across async canvas.toBlob().
  // Start the clipboard write synchronously inside the click handler before any await.
  let copyPromise = Promise.resolve(false);
  try {
    if (globalThis.navigator?.clipboard?.writeText) {
      copyPromise = globalThis.navigator.clipboard.writeText(text).then(() => true, () => false);
    }
  } catch { copyPromise = Promise.resolve(false); }

  const c = document.createElement('canvas');
  drawSealCard(c, d, sealImg);
  const blob = await new Promise(res => c.toBlob(res, 'image/png'));
  let saved = false;
  if (blob) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'fuchou-seal-card-' + String(d.level || 'run').toLowerCase().replace(/[^a-z0-9]+/g, '-') + '.png';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    saved = true;
  }
  let copied = await copyPromise;
  if (!copied) {
    try {
      const ta = document.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', '');
      ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      copied = !!document.execCommand('copy');
      ta.remove();
    } catch { copied = false; }
  }
  return { saved, copied, blob, text, canvas: c };
}
void INK;
