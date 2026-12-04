// D-pad / keyboard spatial navigation for the whole app (Android TV, keyboards, remotes).
// Works with existing markup: anything clickable (links, buttons, inputs, or elements with a pointer cursor)
// becomes focusable. No per-component changes needed.
const SEL = 'a[href],button,input:not([type=hidden]),select,textarea,[role=button],[role=tab],[role=link],[tabindex]:not([tabindex="-1"])';
let last = null;          // last focused element
let lastRect = null;      // where it was (used if it disappears)
let started = false;

export function isTvDevice() {
  const ua = navigator.userAgent || '';
  if (/\b(TV|AFTT|AFTM|AFTB|AFTS|BRAVIA|SHIELD|MiBOX|Chromecast|Tizen|Web0S|SmartTV|GoogleTV)\b/i.test(ua)) return true;
  const native = !!window.Capacitor?.isNativePlatform?.();
  return native && navigator.maxTouchPoints === 0 && window.matchMedia?.('(pointer: none), (any-pointer: none)').matches;
}

const visible = (el, r) => {
  if (r.width < 4 || r.height < 4) return false;
  const cs = getComputedStyle(el);
  if (cs.visibility === 'hidden' || cs.display === 'none' || cs.opacity === '0' || cs.pointerEvents === 'none') return false;
  if (el.disabled || el.getAttribute('aria-hidden') === 'true') return false;
  return true;
};

function candidates() {
  const vw = innerWidth, vh = innerHeight;
  const modal = [...document.querySelectorAll('[role=dialog],[aria-modal=true],[data-tv-modal]')].pop();
  const root = modal || document;
  const out = new Set(root.querySelectorAll(SEL));
  // elements that only have a click handler are detected by their pointer cursor (cursor is inherited, so take the outermost)
  for (const el of root.querySelectorAll('div,span,li,img,section,article,label,p,h1,h2,h3')) {
    if (out.has(el)) continue;
    if (getComputedStyle(el).cursor !== 'pointer') continue;
    const p = el.parentElement;
    if (p && getComputedStyle(p).cursor === 'pointer' && p !== document.body) continue;
    out.add(el);
  }
  const list = [];
  for (const el of out) {
    if (el.type === 'range' && false) continue;
    const r = el.getBoundingClientRect();
    if (!visible(el, r)) continue;
    if (r.width * r.height > vw * vh * 0.7) continue;           // full-screen backdrops
    const inView = r.bottom > 0 && r.top < vh && r.right > 0 && r.left < vw;
    if (inView) {                                                // skip anything covered by another layer
      const cx = Math.min(Math.max(r.left + r.width / 2, 1), vw - 1), cy = Math.min(Math.max(r.top + r.height / 2, 1), vh - 1);
      const top = document.elementFromPoint(cx, cy);
      if (top && !(el === top || el.contains(top) || top.contains(el))) continue;
    }
    list.push({ el, r });
  }
  return list;
}

function pick(cur, curRect, list, dir) {
  const cx = curRect.left + curRect.width / 2, cy = curRect.top + curRect.height / 2;
  let best = null, bestScore = Infinity;
  for (const c of list) {
    if (c.el === cur || (cur && (c.el.contains(cur) || cur.contains(c.el)))) continue;
    const r = c.r, x = r.left + r.width / 2, y = r.top + r.height / 2;
    let main, cross;
    if (dir === 'ArrowRight') { main = r.left - curRect.right + 2; cross = Math.max(0, Math.max(curRect.top - r.bottom, r.top - curRect.bottom)); if (x <= cx) continue; }
    else if (dir === 'ArrowLeft') { main = curRect.left - r.right + 2; cross = Math.max(0, Math.max(curRect.top - r.bottom, r.top - curRect.bottom)); if (x >= cx) continue; }
    else if (dir === 'ArrowDown') { main = r.top - curRect.bottom + 2; cross = Math.max(0, Math.max(curRect.left - r.right, r.left - curRect.right)); if (y <= cy) continue; }
    else { main = curRect.top - r.bottom + 2; cross = Math.max(0, Math.max(curRect.left - r.right, r.left - curRect.right)); if (y >= cy) continue; }
    if (main < -curRect.height) continue;
    const off = (dir === 'ArrowLeft' || dir === 'ArrowRight') ? Math.abs(y - cy) : Math.abs(x - cx);
    const score = Math.max(main, 0) + cross * 3 + off * 0.5;
    if (score < bestScore) { bestScore = score; best = c; }
  }
  return best;
}

function setFocus(el) {
  if (last && last !== el) last.removeAttribute('data-tv-focus');
  last = el;
  if (!el) return;
  el.setAttribute('data-tv-focus', '1');
  lastRect = el.getBoundingClientRect();
  try { el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'smooth' }); } catch (e) { /* ignore */ }
}

export function focusFirst() {
  const list = candidates();
  if (!list.length) return false;
  const pref = document.querySelector('[data-tv-autofocus]');
  if (pref && list.some(c => c.el === pref)) { setFocus(pref); return true; }
  // prefer content over navigation chrome: the first item that is not inside <nav>/<header>
  const main = list.filter(c => !c.el.closest('nav,header,[data-tv-chrome]')).sort((a, b) => a.r.top - b.r.top || a.r.left - b.r.left)[0];
  setFocus((main || list[0]).el);
  return true;
}

const isText = (el) => el && (el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && !['range', 'checkbox', 'radio', 'button', 'submit', 'file', 'color'].includes(el.type)));

function setRange(el, delta) {
  const step = Number(el.step) || 1, min = Number(el.min) || 0, max = el.max === '' ? 100 : Number(el.max);
  const v = Math.min(max, Math.max(min, Number(el.value) + delta * step));
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, String(v));
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
}

function activate(el) {
  if (isText(el) || el.tagName === 'SELECT') { el.focus(); return; }
  el.click();
}

export function goBack() {
  if (window.__tvPlayer?.back?.()) return true;
  const modal = [...document.querySelectorAll('[role=dialog],[aria-modal=true],[data-tv-modal]')].pop();
  if (modal) {
    const close = modal.querySelector('[aria-label=Close],[aria-label=close],[data-tv-close]');
    if (close) { close.click(); return true; }
  }
  if (location.pathname === '/' || location.pathname === '') return false;
  history.back();
  return true;
}

function onKey(e) {
  if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key;
  const dirs = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
  const isDir = dirs.includes(k);
  if (isDir && !document.documentElement.classList.contains('tv-nav')) document.documentElement.classList.add('tv-nav');

  const ae = document.activeElement;
  const typing = isText(ae);
  if (typing) {
    if (k === 'Escape') { ae.blur(); e.preventDefault(); return; }
    if (k === 'ArrowUp' || k === 'ArrowDown') { ae.blur(); /* fall through to navigate */ }
    else return;       // let the text field handle everything else
  }

  // video player gets first refusal (play/pause, seeking, media keys)
  if (window.__tvPlayer?.handle?.(e)) { e.preventDefault(); e.stopPropagation(); return; }

  if (k === 'Escape' || k === 'GoBack' || k === 'BrowserBack') { if (goBack()) e.preventDefault(); return; }
  if (!isDir && k !== 'Enter' && k !== ' ') return;

  if (!last || !document.contains(last)) {
    if (!isDir && !(k === 'Enter')) return;
    if (last && lastRect && isDir) {                     // current element vanished: continue from where it was
      const best = pick(null, lastRect, candidates(), k);
      if (best) { setFocus(best.el); e.preventDefault(); return; }
    }
    if (focusFirst()) e.preventDefault();
    return;
  }

  if (k === 'Enter' || k === ' ') {
    if (last.tagName === 'A' || last.tagName === 'BUTTON' || last.getAttribute('role') === 'button' || k === 'Enter') { activate(last); e.preventDefault(); }
    return;
  }

  // sliders and seek bars handle left/right themselves
  if (last.type === 'range' && (k === 'ArrowLeft' || k === 'ArrowRight')) { setRange(last, k === 'ArrowRight' ? 1 : -1); e.preventDefault(); return; }
  if (last.hasAttribute('data-tv-seek') && (k === 'ArrowLeft' || k === 'ArrowRight')) { window.__tvPlayer?.seek?.(k === 'ArrowRight' ? 10 : -10); e.preventDefault(); return; }

  const rect = last.getBoundingClientRect();
  const best = pick(last, rect, candidates(), k);
  if (best) setFocus(best.el);
  else if (k === 'ArrowDown' || k === 'ArrowUp') scrollBy({ top: k === 'ArrowDown' ? 240 : -240, behavior: 'smooth' });
  e.preventDefault();
}

export function startTvNav() {
  if (started) return () => {};
  started = true;
  addEventListener('keydown', onKey, true);
  const onMouse = () => { document.documentElement.classList.remove('tv-nav'); if (last) { last.removeAttribute('data-tv-focus'); last = null; } };
  addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse' || e.pointerType === 'touch') onMouse(); }, true);
  if (isTvDevice()) document.documentElement.classList.add('tv-nav', 'tv-device');
  return () => { removeEventListener('keydown', onKey, true); started = false; };
}

// after a page change, put the focus somewhere sensible once content has rendered
export function refocusSoon() {
  if (!document.documentElement.classList.contains('tv-nav')) return () => {};
  if (last) { last.removeAttribute('data-tv-focus'); last = null; }
  const ts = [350, 1200, 2500].map(ms => setTimeout(() => { if (!last || !document.contains(last)) focusFirst(); }, ms));
  return () => ts.forEach(clearTimeout);
}
