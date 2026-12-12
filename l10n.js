'use strict';
/* THE LAST STOKER — language layer.
   The game code writes English. When another language is active, every piece of text is translated on its way to the screen:
   DOM text nodes (hooked from emoji.js, before icons are swapped in), title / placeholder attributes, and canvas text.
   Dictionaries live in lang/<code>-*.js and call L10n.add({ 'English text': 'translation', ... }).
   Key syntax:  {n} = any number (12, 1,234, 4.5k, 12:30)   {} = any text (translated on its own if it has an entry)
   Translations may reorder with {n1} {n2} … and {1} {2} …  */
window.L10n = (function () {
  const KEY = 'frostline.lang', LANGS = [['en', 'English'], ['cs', 'Čeština']];
  let lang = 'en';
  try { lang = localStorage.getItem(KEY) || ((navigator.language || '').toLowerCase().indexOf('cs') === 0 ? 'cs' : 'en'); } catch (e) { /* storage unavailable */ }
  if (!LANGS.some(l => l[0] === lang)) lang = 'en';
  const on = lang !== 'en';
  const NUM_SRC = '\\d+(?:[.,:]\\d+)*(?:(?:[kMBT]|[a-z]{2})(?![A-Za-z]))?', NUM = new RegExp(NUM_SRC, 'g'), NCH = '\u0001';
  const EMO = /(\p{Extended_Pictographic}️?)/u, EMO1 = /^\p{Extended_Pictographic}️?$/u;
  const exact = new Map(), lower = new Map(), cache = new Map(), outs = new Set(), misses = new Map();
  let pats = [], dirty = false;
  const rx = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const hasWord = s => /[A-Za-z]{2}/.test(s);

  function add(d) { if (!d) return; cache.clear(); misses.clear(); for (const k in d) if (typeof d[k] === 'string' && k) addOne(k.trim(), d[k].trim()); }
  function addOne(key, val) {
    if (key.indexOf('{}') >= 0) {
      const types = []; let lit = 0;
      const src = key.split(/(\{\}|\{n\})/).map(tok => { if (tok === '{}') { types.push('t'); return '(.+?)'; } if (tok === '{n}') { types.push('n'); return '(' + NUM_SRC + ')'; } lit += tok.length; return rx(tok); }).join('');
      pats.push({ re: new RegExp('^' + src + '$', 's'), types, t: val, lit }); dirty = true; return;
    }
    const dyn = [], norm = key.replace(new RegExp('\\{n\\}|' + NUM_SRC, 'g'), m => { dyn.push(m === '{n}'); return NCH; });
    const e = { t: val, dyn };
    exact.set(norm, e); const lk = norm.toLowerCase(); if (!lower.has(lk) || norm === lk) lower.set(lk, e);
  }
  function fill(tpl, nums, caps, depth) {
    let ni = 0, ci = 0;
    return tpl.replace(/\{(n?)(\d*)\}/g, (m, isN, idx) => {
      if (isN) { const v = nums[idx ? +idx - 1 : ni++]; return v == null ? '' : v; }
      const c = caps[idx ? +idx - 1 : ci++]; if (c == null) return '';
      const t = one(c.trim(), depth + 1); return t == null ? c : c.replace(c.trim(), t);
    });
  }
  const isUpper = s => s === s.toUpperCase() && /[A-Z]/.test(s);
  function core(s, depth) {
    const nums = s.match(NUM) || [], n = s.replace(NUM, NCH);
    let e = exact.get(n), viaLower = false;
    if (!e) { e = lower.get(n.toLowerCase()); viaLower = !!e; }
    if (e) {
      let out = fill(e.t, nums.filter((_, i) => e.dyn[i]), [], depth);
      if (viaLower) { if (isUpper(n)) out = out.toUpperCase(); else if (isUpper(out) && out.length > 3) out = out[0] + out.slice(1).toLowerCase(); }
      return out;
    }
    if (dirty) { pats.sort((a, b) => b.lit - a.lit); dirty = false; }
    for (let i = 0; i < pats.length; i++) {
      const p = pats[i], m = p.re.exec(s); if (!m) continue;
      const ns = [], cs = []; p.types.forEach((t, k) => (t === 'n' ? ns : cs).push(m[k + 1]));
      return fill(p.t, ns, cs, depth);
    }
    if (isUpper(s)) for (let i = 0; i < pats.length; i++) {   // ALL-CAPS headings built with toUpperCase()
      const p = pats[i], m = (p.reI || (p.reI = new RegExp(p.re.source, 'si'))).exec(s); if (!m) continue;
      const ns = [], cs = []; p.types.forEach((t, k) => (t === 'n' ? ns : cs).push(m[k + 1]));
      return fill(p.t, ns, cs, depth).toUpperCase();
    }
    return null;
  }
  function pieces(s, parts, sep, depth) {
    let any = false;
    const out = parts.map(p => {
      if (EMO1.test(p) || !hasWord(p)) return p;
      const b = p.trim(), t = one(b, depth + 1);
      if (t == null) { miss(b); return p; }
      any = true; return p.replace(b, () => t);
    });
    return any ? out.join(sep) : null;
  }
  function one(s, depth) {
    if (!s || !hasWord(s)) return null;
    const r = core(s, depth); if (r != null) return r;
    if (depth > 3) return null;
    let parts = s.split(EMO); if (parts.length > 1) return pieces(s, parts, '', depth);
    parts = s.split(/(\s·\s|^·\s|\s·$)/); if (parts.length > 1) return pieces(s, parts, '', depth);
    return null;
  }
  function miss(s) { if (misses.size < 4000 && !/[áčďéěíňóřšťúůýž]/i.test(s)) { const k = s.replace(NUM, '{n}'); misses.set(k, (misses.get(k) || 0) + 1); } }
  function tr(src) {
    if (!on || src == null) return src;
    const str = String(src);
    if (!hasWord(str) || outs.has(str)) return str;
    const hit = cache.get(str); if (hit !== undefined) return hit;
    const lead = str.match(/^\s*/)[0], body = str.slice(lead.length).replace(/\s+$/, ''), trail = str.slice(lead.length + body.length);
    const out = one(body, 0), res = out == null ? str : lead + out + trail;
    if (out == null) miss(body);
    if (cache.size > 8000) cache.clear(); cache.set(str, res);
    if (outs.size > 8000) outs.clear(); if (res !== str) outs.add(res);
    return res;
  }

  /* DOM text node (called from emoji.js before the icon swap) */
  function text(node) {
    if (!on) return;
    const p = node.parentNode; if (!p || /^(SCRIPT|STYLE|TEXTAREA)$/.test(p.nodeName) || (p.closest && p.closest('.no-tr'))) return;
    const v = node.nodeValue, t = tr(v); if (t !== v) node.nodeValue = t;
  }
  function attrs(el) {
    if (el.nodeType !== 1) return;
    const fix = e => ['title', 'placeholder'].forEach(a => { const v = e.getAttribute(a); if (v) { const t = tr(v); if (t !== v) e.setAttribute(a, t); } });
    fix(el); el.querySelectorAll('[title],[placeholder]').forEach(fix);
  }
  function start() {
    document.documentElement.lang = lang;
    if (!on) return;
    attrs(document.body);
    new MutationObserver(ms => ms.forEach(m => { if (m.type === 'attributes') attrs(m.target); else m.addedNodes.forEach(attrs); }))
      .observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['title', 'placeholder'] });
  }
  if (on && window.CanvasRenderingContext2D) {
    const P = CanvasRenderingContext2D.prototype;
    ['fillText', 'strokeText', 'measureText'].forEach(fn => { const o = P[fn]; P[fn] = function () { if (typeof arguments[0] === 'string') arguments[0] = tr(arguments[0]); return o.apply(this, arguments); }; });
  }
  /* wait until every dictionary script has run */
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
  function set(l) { try { localStorage.setItem(KEY, l); } catch (e) { /* ignore */ } location.reload(); }
  return { lang, on, LANGS, add, tr, text, set, misses, dump: n => Array.from(misses.entries()).sort((a, b) => b[1] - a[1]).slice(0, n || 200).map(x => x[0]) };
})();
