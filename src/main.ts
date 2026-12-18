/*
 * Manus Xmas QR — page logic.
 * Flow: type a link -> it assembles as a QR code (top-down) -> pick a tree ->
 * the camera tilts up and the tree grows on the code -> tap to look straight
 * down again (a scannable code in the tree's colours).
 *
 * Shareable state lives in the page URL: ?link=<url>&tree=<style>
 */
import './style.css';
import { draw, easeInOut, getCloud } from './engine';
import { toQRText } from './qr';
import { PLAIN, STYLES, STYLE_ORDER, type TreeStyle } from './styles';

const DEFAULT_LINK = 'manus.im';
const TILT = 1.0; // seconds for the tree <-> QR camera move
const BUILD = 1.5; // seconds for the code to assemble
const GROW = 2.0; // seconds for a tree to grow
const SPIN = 0.32; // radians per second

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>('scene');
const stage = $<HTMLButtonElement>('stage');
const hint = $<HTMLParagraphElement>('hint');
const urlInput = $<HTMLInputElement>('url');
const shareBtn = $<HTMLButtonElement>('share');
const menu = $<HTMLDivElement>('menu');
const toast = $<HTMLDivElement>('toast');
const snowBox = $<HTMLInputElement>('snow');
const baublesBox = $<HTMLInputElement>('baubles');
const treesBox = $<HTMLDivElement>('trees');
const treeName = $<HTMLSpanElement>('tree-name');

const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

// ---- state -------------------------------------------------------------------
const params = new URLSearchParams(location.search);
const initialTree = params.get('tree');
const state = {
  link: params.get('link')?.trim() || DEFAULT_LINK,
  tree: initialTree && STYLES[initialTree] ? initialTree : (null as string | null),
  view: 'tree' as 'tree' | 'qr',
  snow: true,
  baubles: true,
};
const anim = {
  p: 0, // 0 = looking down at the code, 1 = side-on tree (linear in time)
  yaw: 0,
  build: reduceMotion ? 1 : 0,
  grow: state.tree ? (reduceMotion ? 1 : 0) : 0,
};

urlInput.value = state.link === DEFAULT_LINK ? '' : state.link;

const currentStyle = (): TreeStyle => (state.tree ? STYLES[state.tree] : PLAIN);

// ---- tree picker ---------------------------------------------------------------
for (const key of STYLE_ORDER) {
  const s = STYLES[key];
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'chip';
  b.dataset.tree = key;
  b.title = s.label;
  b.setAttribute('aria-label', s.label);
  const dot = document.createElement('span');
  dot.className = 'dot';
  dot.style.setProperty('--c', s.sig);
  const label = document.createElement('span');
  label.className = 'chip-label';
  label.textContent = s.label;
  b.append(dot, label);
  b.addEventListener('click', () => pickTree(key));
  treesBox.appendChild(b);
}

function syncUI() {
  treeName.textContent = state.tree ? STYLES[state.tree].label : 'Pick a tree';
  treesBox.querySelectorAll<HTMLButtonElement>('.chip').forEach((c) => {
    c.setAttribute('aria-pressed', c.dataset.tree === state.tree ? 'true' : 'false');
  });
  const text = !state.tree
    ? 'Pick a tree to grow it from your QR code'
    : state.view === 'qr'
      ? 'Tap to grow the tree back'
      : 'Tap the tree to see its QR code';
  hint.textContent = text;
  stage.setAttribute('aria-label', text);
}

function writeURL() {
  const p = new URLSearchParams();
  if (state.link !== DEFAULT_LINK) p.set('link', state.link);
  if (state.tree) p.set('tree', state.tree);
  const q = p.toString();
  try {
    history.replaceState(null, '', location.pathname + (q ? '?' + q : ''));
  } catch {
    /* sandboxed preview frames may refuse */
  }
}

function pickTree(key: string) {
  const first = !state.tree;
  if (first) state.view = 'tree'; // the first pick grows the tree; after that, stay in the current view
  if (key !== state.tree) anim.grow = reduceMotion ? 1 : first ? 0 : 0.2;
  state.tree = key;
  writeURL();
  syncUI();
}

// ---- interactions ----------------------------------------------------------------
stage.addEventListener('click', () => {
  closeMenu();
  if (!state.tree) {
    hint.animate?.([{ color: '#FFFFFF' }, { color: '' }], { duration: 700 });
    return;
  }
  state.view = state.view === 'qr' ? 'tree' : 'qr';
  syncUI();
});

let debounce = 0;
urlInput.addEventListener('input', () => {
  clearTimeout(debounce);
  debounce = window.setTimeout(() => {
    const clean = urlInput.value.trim() || DEFAULT_LINK; // a cleared box falls back to the default link
    if (clean === state.link) return;
    state.link = clean;
    anim.build = reduceMotion ? 1 : 0; // the new code assembles again
    writeURL();
    syncUI();
  }, 450);
});
urlInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') urlInput.blur();
});

snowBox.addEventListener('change', () => { state.snow = snowBox.checked; });
baublesBox.addEventListener('change', () => { state.baubles = baublesBox.checked; });

// ---- share menu -------------------------------------------------------------------
function openMenu() {
  menu.hidden = false;
  shareBtn.setAttribute('aria-expanded', 'true');
  menu.querySelector<HTMLButtonElement>('button')?.focus();
}
function closeMenu() {
  menu.hidden = true;
  shareBtn.setAttribute('aria-expanded', 'false');
}
shareBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  if (menu.hidden) openMenu();
  else closeMenu();
});
document.addEventListener('click', (e) => {
  if (!menu.hidden && !menu.contains(e.target as Node) && e.target !== shareBtn) closeMenu();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !menu.hidden) { closeMenu(); shareBtn.focus(); }
});

const shareURL = () => { writeURL(); return location.href; };
const shareText = () => 'My link grew into a Christmas tree. Look straight down and it scans.';

let toastTimer = 0;
function showToast(msg: string) {
  toast.textContent = msg;
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => { toast.hidden = true; }, 1800);
}

function downloadQR() {
  // render the straight-down code in the chosen tree's colours to a square PNG
  const size = 1200;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) { showToast('Download failed'); return; }
  draw(ctx, size, size, getCloud(toQRText(state.link), currentStyle()), {
    cam: 0, yaw: 0, time: 0, build: 1, grow: 1, fs: 14, dpr: 1, fill: 1, cx: size / 2, areaW: size,
    snow: false, baubles: state.baubles, bloom: 0, sky: false,
  });
  c.toBlob((blob) => {
    if (!blob) { showToast('Download failed'); return; }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `manus-xmas-qr${state.tree ? '-' + state.tree : ''}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    showToast('QR downloaded');
  }, 'image/png');
}

menu.addEventListener('click', (e) => {
  const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-action]');
  if (!btn) return;
  const url = encodeURIComponent(shareURL()), text = encodeURIComponent(shareText());
  switch (btn.dataset.action) {
    case 'copy':
      (navigator.clipboard ? navigator.clipboard.writeText(shareURL()) : Promise.reject(new Error('no clipboard')))
        .then(() => showToast('Link copied'), () => showToast('Copy failed, use the address bar instead'));
      break;
    case 'download':
      downloadQR();
      break;
    case 'x':
      window.open(`https://twitter.com/intent/tweet?url=${url}&text=${text}`, '_blank', 'noopener');
      showToast('Opening X');
      break;
    case 'facebook':
      window.open(`https://www.facebook.com/sharer/sharer.php?u=${url}`, '_blank', 'noopener');
      showToast('Opening Facebook');
      break;
    case 'whatsapp':
      window.open(`https://wa.me/?text=${text}%20${url}`, '_blank', 'noopener');
      showToast('Opening WhatsApp');
      break;
  }
  closeMenu();
});

// ---- render loop ---------------------------------------------------------------------
function fit() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h) return null;
  const W = Math.round(w * dpr), H = Math.round(h * dpr);
  if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
  const ctx = canvas.getContext('2d');
  return ctx ? { ctx, w, h, dpr } : null;
}

const TAU = Math.PI * 2;
const t0 = performance.now();
let last = 0;

function frame(now: number) {
  requestAnimationFrame(frame);
  const dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
  last = now;

  const toTree = !!state.tree && state.view === 'tree';
  const target = toTree ? 1 : 0;
  if (reduceMotion) anim.p = target;
  else anim.p += Math.max(-dt / TILT, Math.min(dt / TILT, target - anim.p));

  // spin in the tree view; unwind to upright on the way down so the code reads straight
  if (reduceMotion) anim.yaw = toTree ? 0.5 : 0;
  else if (toTree) anim.yaw += dt * SPIN * anim.p;
  else {
    anim.yaw = ((((anim.yaw + Math.PI) % TAU) + TAU) % TAU) - Math.PI;
    anim.yaw += (0 - anim.yaw) * Math.min(1, dt * 4.5);
    if (anim.p < 0.02) anim.yaw = 0;
  }

  if (!reduceMotion) {
    anim.build = Math.min(1, anim.build + dt / BUILD);
    if (state.tree) anim.grow = Math.min(1, anim.grow + dt / GROW);
  }

  const f = fit();
  if (!f) return;
  const small = f.w <= 720;
  const panelW = small ? 0 : 336 + 48;
  const areaW = small ? f.w : Math.max(320, f.w - panelW);
  draw(f.ctx, f.w, f.h, getCloud(toQRText(state.link), currentStyle()), {
    cam: easeInOut(Math.max(0, Math.min(1, anim.p))),
    yaw: anim.yaw,
    time: reduceMotion ? 0 : (now - t0) / 1000,
    build: anim.build,
    grow: anim.grow,
    fs: small ? 6.5 : f.w < 1250 ? 11 : 12,
    dpr: f.dpr,
    fill: small ? 0.9 : 0.82,
    cx: small ? f.w / 2 : Math.min(f.w / 2, areaW / 2 + 16),
    areaW,
    treeDrop: small ? f.h * 0.03 : 0,
    snow: state.snow,
    baubles: state.baubles,
    bloom: small ? 0.6 : 1,
    sky: true,
  });
}

syncUI();
// wait briefly for the mono font so the first frames use the right glyph metrics
(document.fonts?.load('12px "Geist Mono"') ?? Promise.resolve()).finally(() => requestAnimationFrame(frame));
