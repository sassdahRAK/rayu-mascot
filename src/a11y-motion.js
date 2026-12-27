// RAYU · Mascot Studio — motion + ARIA layer (loaded after src/main.js):
//   <script type="module" src="./src/a11y-motion.js"></script>
// Event-driven only: no timers, no observers, no network, no window.__mascot changes.

const byId = (id) => document.getElementById(id);

/* 1 ── reduced motion: scrollIntoView jumps instead of gliding. */
const reduceMotion = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
if (
  typeof Element === 'function' &&
  Element.prototype &&
  typeof Element.prototype.scrollIntoView === 'function' &&
  !Element.prototype.scrollIntoView.__a11yMotion
) {
  const nativeScrollIntoView = Element.prototype.scrollIntoView;
  const wrapped = function scrollIntoView(arg, ...rest) {
    if (reduceMotion && reduceMotion.matches) {
      if (arg && typeof arg === 'object') arg = { ...arg, behavior: 'auto' };
      else if (arg === undefined) arg = { behavior: 'auto' };
    }
    return nativeScrollIntoView.call(this, arg, ...rest);
  };
  wrapped.__a11yMotion = true;
  Element.prototype.scrollIntoView = wrapped;
}

/* 2 ── listbox semantics for the action library. */
const actionsEl = byId('actions');
if (actionsEl) {
  if (!actionsEl.hasAttribute('role')) actionsEl.setAttribute('role', 'listbox');
  if (!actionsEl.hasAttribute('aria-label')) actionsEl.setAttribute('aria-label', 'Mascot actions');
}

/* 3 ── polite live region announcing the current clip. */
const nowTitle = byId('nowTitle');
const nowMeta = byId('nowMeta');
let clipLive = null;
if (nowTitle && !nowTitle.hasAttribute('aria-live')) {
  clipLive = byId('clip-live');
  if (!clipLive) {
    clipLive = document.createElement('p');
    clipLive.id = 'clip-live';
    clipLive.className = 'visually-hidden';
    clipLive.setAttribute('aria-live', 'polite');
    const host = nowTitle.closest('.clip-now') || nowTitle.parentElement || nowTitle;
    host.insertAdjacentElement('afterend', clipLive);
  }
}
let lastClipText = '';
function syncClipLive() {
  if (!clipLive || !nowTitle) return;
  const title = (nowTitle.textContent || '').trim();
  if (!title) return;
  const meta = nowMeta ? (nowMeta.textContent || '').trim() : '';
  const text = meta ? `${title} — ${meta}` : title;
  if (text !== lastClipText) {
    lastClipText = text;
    clipLive.textContent = text;
  }
}

/* 2 ── pressed-state groups (stage background, camera views), derived from `.on`.
   Buttons outside a group (the lone HUD reset `[data-view]`) are left alone. */
const seenOn = new WeakSet();
function syncPressed(container, selector, clicked) {
  if (!container) return;
  const btns = Array.from(container.querySelectorAll(selector));
  if (!btns.length) return;
  const anyOn = btns.some((b) => b.classList.contains('on'));
  if (anyOn) seenOn.add(container);
  const fromOn = anyOn || seenOn.has(container);
  if (!fromOn && !clicked) return;
  for (const b of btns) {
    const on = fromOn ? b.classList.contains('on') : b === clicked;
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
  }
}

let queued = 0;
let pendingClick = null;

function sync() {
  queued = 0;
  const clicked = pendingClick;
  pendingClick = null;

  const bgSeg = byId('bgSeg');
  syncPressed(bgSeg, 'button', clicked && bgSeg && bgSeg.contains(clicked) ? clicked : null);
  for (const seg of document.querySelectorAll('.seg')) {
    if (seg === bgSeg) continue;
    syncPressed(seg, '[data-view]', clicked && seg.contains(clicked) ? clicked : null);
  }

  const list = actionsEl && actionsEl.isConnected ? actionsEl : byId('actions') || actionsEl;
  if (list) {
    for (const row of list.querySelectorAll('.act')) {
      if (row.getAttribute('role') !== 'option') row.setAttribute('role', 'option');
      const selected = row.classList.contains('active') ? 'true' : 'false';
      if (row.getAttribute('aria-selected') !== selected) row.setAttribute('aria-selected', selected);
    }
  }

  const playBtn = byId('btnPlay');
  if (playBtn) {
    const pressed = /pause/i.test(playBtn.textContent || '') ? 'true' : 'false';
    if (playBtn.getAttribute('aria-pressed') !== pressed) playBtn.setAttribute('aria-pressed', pressed);
  }

  syncClipLive();
}

function schedule() {
  if (!queued) queued = requestAnimationFrame(sync);
}

document.addEventListener('click', (e) => {
  const t = e.target;
  pendingClick = t && t.nodeType === 1 && typeof t.closest === 'function' ? t.closest('button, [role="option"]') : null;
  schedule();
}, true);
document.addEventListener('keydown', () => schedule(), true);
schedule();
