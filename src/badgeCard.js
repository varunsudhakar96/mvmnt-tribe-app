// Builds the shareable badge card (1080×1350 PNG) on a canvas. Dark card, Mvmnt Tribe wordmark,
// the badge big in the middle with a soft glow, name, description, who earned it and when.
import logo from './assets/logo.png';

export const TIER_RING = {
  PACER: ['#f0c27a', '#c4842a', '#8a5a1c'],
  STRIDER: ['#ff6ec4', '#7873f5', '#4ade80', '#06b6d4'],
  RANGER: ['#ff8a8a', '#f43f5e', '#be123c'],
  WAYFARER: ['#a7f3d0', '#34d399', '#059669'],
  VOYAGER: ['#ffffff', '#cdd6ea', '#d7c9ff', '#c9ecff'],
};
const TIER_KM = { PACER: 25, STRIDER: 50, RANGER: 100, WAYFARER: 200, VOYAGER: 300 };

function load(src, cors) {
  return new Promise((res, rej) => { const i = new Image(); if (cors) i.crossOrigin = 'anonymous'; i.onload = () => res(i); i.onerror = rej; i.src = src; });
}
function wrap(g, text, x, y, maxW, lineH, maxLines) {
  const words = String(text || '').split(/\s+/); let line = ''; let n = 0;
  for (const w of words) {
    const t = line ? `${line} ${w}` : w;
    if (g.measureText(t).width > maxW && line) {
      g.fillText(line, x, y + n * lineH); n += 1; line = w;
      if (n === maxLines - 1) { line = `${line}…`; break; }
    } else line = t;
  }
  g.fillText(line, x, y + n * lineH);
  return y + (n + 1) * lineH;
}

export async function buildBadgeCard({ tier, src, name, description, who, when, file = 'badge.png' }) {
  if (document.fonts?.load) { try { await Promise.all(['900 80px "DM Sans"', '700 40px "DM Sans"', '500 36px "DM Sans"'].map((f) => document.fonts.load(f))); } catch { /* fallback font */ } }
  const W = 1080, H = 1350;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  // background
  const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#16171c'); bg.addColorStop(1, '#050608');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  const glow = g.createRadialGradient(W / 2, 560, 40, W / 2, 560, 520); glow.addColorStop(0, 'rgba(255,255,255,.16)'); glow.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = glow; g.fillRect(0, 0, W, H);
  // wordmark (white on transparent)
  try { const l = await load(logo); const lw = 420; g.drawImage(l, (W - lw) / 2, 92, lw, lw * (l.height / l.width)); } catch { /* skip */ }
  // badge
  const cx = W / 2, cy = 560, R = 270;
  g.save(); g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 60; g.shadowOffsetY = 30;
  if (tier) {
    const cols = TIER_RING[tier] || ['#ddd', '#999'];
    const grad = g.createLinearGradient(cx - R, cy - R, cx + R, cy + R);
    cols.forEach((col, i) => grad.addColorStop(i / (cols.length - 1), col));
    g.fillStyle = grad; g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.fill();
    g.shadowColor = 'transparent';
    g.fillStyle = '#fff'; g.beginPath(); g.arc(cx, cy, R - 22, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#0a0a0a'; g.textAlign = 'center';
    g.font = '900 150px "DM Sans", system-ui, sans-serif'; g.fillText(String(TIER_KM[tier] || ''), cx, cy + 40);
    g.font = '700 44px "DM Sans", system-ui, sans-serif'; g.fillStyle = '#6b6b6b'; g.fillText('K M', cx, cy + 110);
  } else if (src) {
    const img = await load(src, true);
    const s = Math.min(2 * R / img.width, 2 * R / img.height);
    const w = img.width * s, h = img.height * s;
    g.drawImage(img, cx - w / 2, cy - h / 2, w, h);
  }
  g.restore();
  // text
  g.textAlign = 'center'; g.fillStyle = '#fff';
  g.font = '900 80px "DM Sans", system-ui, sans-serif';
  let y = wrap(g, name, cx, 960, W - 160, 86, 2);
  if (description) { g.font = '500 36px "DM Sans", system-ui, sans-serif'; g.fillStyle = 'rgba(255,255,255,.72)'; y = wrap(g, description, cx, y + 14, W - 200, 46, 3); }
  g.font = '700 34px "DM Sans", system-ui, sans-serif'; g.fillStyle = '#fff';
  g.fillText([who, when].filter(Boolean).join(' · '), cx, Math.max(y + 36, 1190));
  g.font = '500 28px "DM Sans", system-ui, sans-serif'; g.fillStyle = 'rgba(255,255,255,.5)';
  g.fillText('mvmnttribe.com', cx, 1286);
  const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
  if (!blob) throw new Error('no_blob');
  return new File([blob], file, { type: 'image/png' });
}

// Share sheet when the phone has one (WhatsApp, Instagram, Save Image…); otherwise download.
export async function shareFile(file, title) {
  if (navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title }); return 'shared'; }
    catch (e) { if (e?.name === 'AbortError') return 'cancelled'; }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a'); a.href = url; a.download = file.name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return 'downloaded';
}
