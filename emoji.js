'use strict';
/* THE LAST STOKER — icon layer.
   Game code writes emoji in its strings; this file swaps every one of them for a painted icon from assets/icons/
   as soon as it reaches the DOM (MutationObserver), and hands the same images to the canvas renderers. */
window.Emo = (function () {
  const BASE = 'assets/icons/';
  /* emoji (without the FE0F variation selector) -> icon file slug */
  const M = {
    '💎': 'gems', '🍖': 'food', '🔩': 'steel', '🪨': 'coal', '📦': 'crate', '⚔': 'swords', '🎁': 'chest',
    '⏩': 'speedup', '⏭': 'speedup_big', '❄': 'snow', '🔥': 'fire', '🔒': 'lock', '🪙': 'coin', '⛏': 'pickaxe',
    '🔬': 'microscope', '🎟': 'ticket', '🌍': 'globe', '👑': 'crown', '🎯': 'target', '🧊': 'ice', '☠': 'skull', '💀': 'skull',
    '🍽': 'plate', '🎰': 'slot', '🛡': 'shield', '🔧': 'wrench', '🚃': 'wagon', '✨': 'sparkle', '🦸': 'hero', '⚒': 'hammers', '🛠': 'hammers',
    '🥊': 'glove', '♨': 'steam', '⚡': 'bolt', '🎖': 'medal', '😊': 'face_hi', '😐': 'face_mid', '😟': 'face_low', '🏅': 'medal_gold',
    '🚧': 'barrier', '⚙': 'gear', '☢': 'radiation', '🚀': 'rocket', '🎬': 'clapper', '⚠': 'warning', '❗': 'warning', '💥': 'boom',
    '✅': 'check', '🏆': 'trophy', '🚩': 'flag', '🥬': 'cabbage', '🎉': 'party', '⏱': 'stopwatch', '🔷': 'shard', '👥': 'crew',
    '📋': 'clipboard', '🔙': 'back', '🗝': 'key', '🔫': 'turret', '➕': 'plus', '⭐': 'star', '🖥': 'monitor', '💊': 'pill',
    '🤝': 'handshake', '🛸': 'ufo', '🤖': 'robot', '🎨': 'palette', '🧰': 'crate_rare', '📖': 'book', '🧪': 'flask', '💬': 'chat',
    '🛏': 'bed', '🏥': 'medkit', '🗡': 'dagger', '🪓': 'axe', '💰': 'moneybag', '🧩': 'puzzle', '🦺': 'vest', '🥽': 'goggles',
    '🥾': 'boot', '💧': 'drop', '🍲': 'pot', '🌱': 'sprout', '🥔': 'potato', '🫐': 'berries', '🪖': 'helmet', '🛰': 'satellite',
    '📈': 'chart', '🔍': 'magnifier', '👍': 'thumbs', '🛢': 'jerrycan', '🏴': 'pirate', '💪': 'muscle', '🐺': 'wolf', '👤': 'profile',
    '🎒': 'backpack', '🌾': 'wheat', '🥁': 'drum', '🚚': 'truck', '🏰': 'fortress', '🛒': 'cart', '📅': 'calendar', '⬆': 'arrow_up', '🏦': 'vault',
    '🐄': 'cow', '🐖': 'pig', '🐔': 'chicken', '🍄': 'mushroom', '⛓': 'chains', '📻': 'radio', '🏚': 'ruins', '👻': 'ghost', '🌨': 'storm', '🛤': 'rails', '📡': 'antenna', '🧨': 'dynamite', '🔌': 'wire', '⭕': 'seal', '📜': 'scroll', '🏗': 'oilrig', '🏯': 'citadel', '🚇': 'metro', '⚖': 'gavel',
  };
  const DOT = { '🟢': '#36d977', '🟡': '#ffd24a', '⚪': '#9aa3b2' };   // status dots are drawn with CSS
  const DROP = ['🙌', '🫡'];                                              // chat flourishes without an icon
  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const keys = Object.keys(M).concat(Object.keys(DOT), DROP).sort((a, b) => b.length - a.length);
  const SRC = '(' + keys.map(esc).join('|') + ')\\uFE0F?';
  const RE = new RegExp(SRC, 'u');
  const cache = {}, missing = {};
  function img(e) {
    const slug = M[(e || '').replace(/️/g, '')];
    if (!slug || missing[slug]) return null;
    let im = cache[slug];
    if (!im) { im = cache[slug] = new Image(); im.onerror = () => { missing[slug] = 1; }; im.src = BASE + slug + '.png'; }
    return im.complete && im.naturalWidth ? im : null;
  }
  const strip = s => String(s).replace(new RegExp(SRC, 'gu'), '').replace(/\s{2,}/g, ' ').trim();

  function build(text) {
    const frag = document.createDocumentFragment(), re = new RegExp(SRC, 'gu');
    let last = 0, m;
    while ((m = re.exec(text))) {
      if (m.index > last) frag.appendChild(document.createTextNode(text.slice(last, m.index)));
      const e = m[1];
      if (DOT[e]) { const d = document.createElement('i'); d.className = 'emo-dot'; d.style.background = DOT[e]; frag.appendChild(d); }
      else if (M[e] && !missing[M[e]]) {
        const im = document.createElement('img');
        im.className = 'emo'; im.alt = ''; im.draggable = false; im.src = BASE + M[e] + '.png';
        im.onerror = () => { missing[M[e]] = 1; im.replaceWith(document.createTextNode(e)); };
        frag.appendChild(im);
      } else if (DROP.indexOf(e) < 0) frag.appendChild(document.createTextNode(m[0]));
      last = m.index + m[0].length;
    }
    if (last < text.length) frag.appendChild(document.createTextNode(text.slice(last)));
    return frag;
  }
  const skip = el => !el || /^(SCRIPT|STYLE|TEXTAREA|INPUT)$/.test(el.nodeName) || (el.closest && el.closest('.emo-skip'));
  function fixText(node) {
    if (window.L10n && window.L10n.on) window.L10n.text(node);
    const txt = node.nodeValue;
    if (!txt || !RE.test(txt) || skip(node.parentNode)) return;
    // nothing to do when every emoji in this text has no icon file (avoids an endless replace loop)
    const found = txt.match(new RegExp(SRC, 'gu')).map(x => x.replace(/\uFE0F/g, ''));
    if (found.every(e => M[e] && missing[M[e]])) return;
    node.replaceWith(build(txt));
  }
  function walk(root) {
    if (root.nodeType === 3) return fixText(root);
    if (root.nodeType !== 1 || skip(root)) return;
    const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), list = [];
    while (tw.nextNode()) list.push(tw.currentNode);
    list.forEach(fixText);
  }
  function start() {
    walk(document.body);
    new MutationObserver(muts => {
      for (const mu of muts) {
        if (mu.type === 'characterData') fixText(mu.target);
        else mu.addedNodes.forEach(walk);
      }
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
    Object.keys(M).forEach(img);    // warm the cache for the canvas renderers
  }
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);

  /* draw an icon centred at (x, y) on a canvas; returns false when the image is not ready (caller falls back to text) */
  function draw(ctx, e, x, y, size) {
    const im = img(e); if (!im) return false;
    const k = size / Math.max(im.naturalWidth, im.naturalHeight);
    ctx.drawImage(im, x - im.naturalWidth * k / 2, y - im.naturalHeight * k / 2, im.naturalWidth * k, im.naturalHeight * k);
    return true;
  }
  return { img, draw, strip, walk };   /* walk: translate + swap icons in a detached copy, so window refreshes can compare like with like */
})();
