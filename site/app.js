'use strict';
const $ = s => document.querySelector(s);
const stage = $('#stage');
const byId = new Map();
let maps = [], here, week = ''; // here = the roadmap on screen

/* ---------- saved progress (this browser only) ---------- */
let status = {};
try { status = JSON.parse(localStorage.getItem('ielts-status')) || {}; } catch {}
function setStatus(id, value) {
  if (value === 'new') delete status[id]; else status[id] = value;
  try { localStorage.setItem('ielts-status', JSON.stringify(status)); } catch {}
}
const keyOf = n => n.key || n.id; // one word can sit in several decks
const leaves = n => n.children.length ? n.children.flatMap(leaves) : n.tag === 'next' ? [] : [n];
function statusOf(n) {
  const all = leaves(n).map(l => status[keyOf(l)]);
  if (all.length && all.every(s => s === 'known')) return 'known';
  return all.some(Boolean) ? 'learning' : '';
}
const inWeek = n => !week || leaves(n).some(l => l.tag === week);

/* ---------- small text format: **bold**, [link](map/branch), ~~wrong~~, {S ...} {FV ...} {M ...} ---------- */
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const inline = s => esc(s)
  .replace(/\{(S|FV|M) ([^}]+)\}/g, '<span class="$1">$2</span>')
  .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
  .replace(/~~(.+?)~~/g, '<s>$1</s>')
  .replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, t, id) => `<a href="#${encodeURIComponent(id)}">${t}</a>`);
const bullets = lines => lines.filter(l => l.startsWith('- ')).map(l => `<li>${inline(l.slice(2))}</li>`).join('');

function cardBody(body) {
  const [front, more = ''] = body.split(/^---$/m).map(p => p.split('\n').map(l => l.trim()).filter(Boolean));
  let html = front.map(l =>
    l.startsWith('> ') ? `<p class="eg">${inline(l.slice(2))}</p>` :
    l.startsWith('x ') ? `<p class="eg wrong">✗ ${inline(l.slice(2))}</p>` :
    `<p class="rule">${inline(l)}</p>`).join('');
  if (more.length) {
    // no example on the front: the list is the content, so show it
    html += front.some(l => /^[>x] /.test(l))
      ? `<details><summary>Thêm</summary><br><ul>${bullets(more)}</ul></details>`
      : `<ul class="list">${bullets(more)}</ul>`;
  }
  return html;
}

function wordBody(e) {
  return `<p class="rule">${esc(e.word)}</p>`
    + (e.meaning ? `<p class="meaning">${esc(e.meaning)}</p>` : e.todo ? '<p class="meaning todo">Chưa có nghĩa</p>' : '')
    + (e.pattern ? `<p class="pattern">${esc(e.pattern)}</p>` : '')
    + (e.example ? `<p class="eg">${esc(e.example)}</p>` : '');
}

/* ---------- roadmap: click a node to expand it, click again to reduce it ---------- */
const open = new Set();   // ids of expanded nodes
const deckAt = {};        // which word each deck shows
const items = new Map();  // what is on screen: key -> { el, x, y, w, h, ... }
const colour = n => `--c:var(--c${n.colour});--t:var(--t${n.colour})`;
const hasCard = n => n.deck || !n.children.length; // expands into a card, not into more nodes
const calm = matchMedia('(prefers-reduced-motion: reduce)');

function toggle(node) {
  if (!node.parent) return reduceAll();
  if (open.has(node.id)) open.delete(node.id);
  else expand(node);
  history.replaceState(null, '', '#' + encodeURIComponent(open.has(node.id) ? node.id : here.id));
  layout(node);
}

function expand(node) {
  if (hasCard(node)) for (const id of open) if (hasCard(byId.get(id))) open.delete(id); // one card at a time keeps it light
  open.add(node.id);
  if (node.deck && !(node.id in deckAt)) // start at the first word you do not know yet
    deckAt[node.id] = Math.max(0, node.children.findIndex(k => status[keyOf(k)] !== 'known'));
}

function reduceAll() {
  open.clear();
  history.replaceState(null, '', '#' + encodeURIComponent(here.id));
  layout(here);
}

function nodeElement(n) {
  const next = n.tag === 'next', el = document.createElement(next ? 'div' : 'button');
  el.innerHTML = `<span>${esc(n.title)}${n.deck ? ` <small>${n.children.length}</small>` : ''}</span>`
    + (next ? '<small>sắp có</small>' : '')
    + (n.parent ? '' : `<small>${inline(n.body)}</small>`);
  el.style.cssText = colour(n);
  if (!next) el.onclick = () => toggle(n);
  return el;
}

function dressNode(n, el, side) {
  const next = n.tag === 'next', isOpen = open.has(n.id);
  el.className = ['node', !n.parent ? 'root' : n.parent.parent ? 'pill' : 'branch', side < 0 ? 'left' : '',
    next ? 'next' : statusOf(n), n.children.length ? 'more' : '', isOpen ? 'open' : '',
    week && (next || !inWeek(n)) ? 'faded' : ''].join(' ');
  if (!next && n.parent) el.setAttribute('aria-expanded', isOpen);
}

function fillCard(n, el) {
  const at = deckAt[n.id], leaf = n.deck ? n.children[at] : n, now = status[keyOf(leaf)] || 'new';
  if (el.dataset.leaf === leaf.id) return;
  el.dataset.leaf = leaf.id;
  el.style.cssText = colour(n);
  el.innerHTML = (leaf.entry ? (leaf.entry.form ? `<p class="form">${esc(leaf.entry.form)}</p>` : '') + wordBody(leaf.entry) : cardBody(leaf.body))
    + `<div class="status" role="group" aria-label="Mức độ nhớ">${[['new', 'Mới'], ['learning', 'Đang học'], ['known', 'Đã nhớ']]
      .map(([v, t]) => `<button data-v="${v}" aria-pressed="${v === now}">${t}</button>`).join('')}</div>`
    + (n.deck ? `<div class="steps"><button class="prev" aria-label="Từ trước">‹</button><span>${at + 1} / ${n.children.length}</span><button class="nextcard" aria-label="Từ sau">›</button></div>` : '');
  el.querySelectorAll('.status button').forEach(b => b.onclick = () => {
    setStatus(keyOf(leaf), b.dataset.v);
    el.querySelectorAll('.status button').forEach(o => o.setAttribute('aria-pressed', o === b));
    layout();
  });
  el.querySelector('details')?.addEventListener('toggle', () => layout(n));
  if (n.deck) [['.prev', -1], ['.nextcard', 1]].forEach(([c, d]) => {
    const b = el.querySelector(c);
    b.disabled = !n.children[at + d];
    b.onclick = () => { deckAt[n.id] += d; layout(n); };
  });
}

/* Work out where everything goes, then glide there. `focus` is the node that was clicked:
   it stays under the pointer when there is room, and what it opened is scrolled into view. */
function layout(focus, instant) {
  const phone = stage.clientWidth < 700;
  const W = stage.clientWidth / zoom, H = stage.clientHeight / zoom; // everything below is in unzoomed pixels
  stage.classList.toggle('phone', phone);
  const seen = new Set(), canvas = $('#canvas');

  const put = (key, make, parentKey) => {
    let it = items.get(key);
    if (!it || it.leaving) {
      it?.el.remove(); it?.path?.remove();
      it = { el: make(), key, fresh: true };
      canvas.append(it.el);
      items.set(key, it);
    }
    it.parentKey = parentKey;
    seen.add(key);
    return it;
  };
  const measure = it => { it.w = it.el.offsetWidth; it.h = it.el.offsetHeight; };

  // 1. gather what is visible
  const gather = (n, side, parentKey) => {
    const it = put(n.id, () => nodeElement(n), parentKey);
    dressNode(n, it.el, side);
    measure(it);
    const box = { n, it, side, kids: [], card: null };
    if (open.has(n.id) && hasCard(n)) {
      box.card = put(n.id + '#card', () => document.createElement('article'), n.id);
      box.card.el.className = 'card';
      fillCard(n, box.card.el);
      measure(box.card);
    } else if (!n.parent || open.has(n.id)) {
      const half = Math.ceil(n.children.length / 2);
      box.kids = n.children.map((k, i) => gather(k, n.parent ? side : i < half ? 1 : -1, n.id));
    }
    return box;
  };
  const root = gather(here, 1, null);
  const order = b => b.kids.forEach((k, i) => { k.it.prevKey = i ? b.kids[i - 1].it.key : null; order(k); });
  order(root);

  // 2. place it
  if (phone) {
    let y = 12;
    const place = (box, x) => {
      box.it.tx = x; box.it.ty = y; y += box.it.h + 14;
      if (box.card) { box.card.tx = 18; box.card.ty = y - 4; y += box.card.h + 14; }
      box.kids.forEach(k => place(k, x + (box === root ? 46 : 26)));
    };
    place(root, 18);
  } else {
    const own = b => b.it.h + (b.card ? 10 + b.card.h : 0);
    const gap = b => b === root ? 34 : 12;
    const span = (list, g) => list.reduce((s, k) => s + tall(k), 0) + g * Math.max(0, list.length - 1);
    const tall = b => b.tall ??= Math.max(own(b), span(b.kids, gap(b)));
    const place = (b, edge, top) => { // edge = the side of the node that faces the middle
      const s = b.side, w = b.it.w;
      b.it.tx = s > 0 ? edge : edge - w;
      b.it.ty = b.kids.length ? top + (tall(b) - b.it.h) / 2 : top + (tall(b) - own(b)) / 2;
      if (b.card) { b.card.tx = s > 0 ? edge : edge - b.card.w; b.card.ty = b.it.ty + b.it.h + 10; }
      let y = top + (tall(b) - span(b.kids, 12)) / 2;
      b.kids.forEach(k => { place(k, edge + s * (w + 44), y); y += tall(k) + 12; });
    };
    root.it.tx = -root.it.w / 2; root.it.ty = -root.it.h / 2;
    [1, -1].forEach(s => {
      const list = root.kids.filter(k => k.side === s);
      let y = -span(list, 34) / 2;
      list.forEach((k, i) => {
        const t = list.length > 1 ? 2 * i / (list.length - 1) - 1 : 0; // a gentle bow, like petals
        place(k, s * (root.it.w / 2 + 64 + 56 * (1 - t * t)), y);
        y += tall(k) + 34;
      });
    });
  }

  // 3. centre it on the canvas, or let the stage scroll when it is bigger
  const live = [...seen].map(k => items.get(k));
  const x0 = Math.min(...live.map(i => i.tx)), x1 = Math.max(...live.map(i => i.tx + i.w));
  const y0 = Math.min(...live.map(i => i.ty)), y1 = Math.max(...live.map(i => i.ty + i.h));
  const cw = phone ? Math.max(W, stage.clientWidth) : Math.max(W, x1 - x0 + 80), ch = Math.max(H, y1 - y0 + (phone ? 24 : 48));
  const dx = phone ? (cw - stage.clientWidth) / 2 : (cw - x1 - x0) / 2, dy = phone ? 0 : (ch - y1 - y0) / 2;
  live.forEach(i => { i.tx += dx; i.ty += dy; });

  view = { dx, dy, w: phone ? stage.clientWidth : x1 - x0 + 80, h: y1 - y0 + 48 };

  const sx = stage.scrollLeft / zoom, sy = stage.scrollTop / zoom;
  canvas.style.width = cw + 'px'; canvas.style.height = ch + 'px';
  canvas.style.transform = `scale(${zoom})`;
  $('#sizer').style.width = Math.floor(cw * zoom) + 'px'; $('#sizer').style.height = Math.floor(ch * zoom) + 'px';
  let nx = sx, ny = sy;
  const f = focus && items.get(focus.id);
  if (f) {
    if (!f.fresh) { nx = f.tx - (f.x - sx); ny = f.ty - (f.y - sy); }
    const group = live.filter(i => i === f || i.parentKey === f.key);
    const fit = (pos, lo, hi, view, first) => {
      if (hi - pos > view - 24) pos = hi - view + 24;
      return pos > first - 24 ? Math.min(pos, first - 24) : Math.min(pos, lo - 24);
    };
    const lo = k => Math.min(...group.map(i => i[k])), hi = (k, d) => Math.max(...group.map(i => i[k] + i[d]));
    if (!phone) nx = hi('tx', 'w') - lo('tx') < W ? fit(nx, lo('tx'), hi('tx', 'w'), W, lo('tx')) : nx;
    ny = hi('ty', 'h') - lo('ty') < H - 48 ? fit(ny, lo('ty'), hi('ty', 'h'), H, lo('ty')) : fit(ny, f.ty, f.ty + f.h, H, f.ty);
  }
  if (f) { stage.scrollLeft = nx * zoom; stage.scrollTop = ny * zoom; }
  const mx = stage.scrollLeft / zoom - sx, my = stage.scrollTop / zoom - sy;

  // 4. glide: new nodes grow out of their parent, closed ones go back into it
  for (const [key, it] of items) {
    const from = items.get(it.parentKey);
    if (it.fresh) {
      const p = from && !from.fresh ? from : null;
      it.x = p ? p.x + (p.w - it.w) / 2 : it.tx; it.y = p ? p.y + (p.h - it.h) / 2 : it.ty;
      if (p && p.moved) { it.x -= mx; it.y -= my; }
      it.o = 0; it.to = 1; it.fresh = false;
    }
    if (!seen.has(key)) {
      it.leaving = true; it.to = 0; it.el.inert = true;
      let p = from; while (p && !seen.has(p.key)) p = items.get(p.parentKey);
      it.tx = p ? p.tx + (p.w - it.w) / 2 : it.x; it.ty = p ? p.ty + (p.h - it.h) / 2 : it.y;
    }
    it.x += mx; it.y += my; it.moved = true;
    it.fx = it.x; it.fy = it.y; it.fo = it.o;
  }
  items.forEach(it => it.moved = false);
  $('#reduce').hidden = !open.size;
  glide(phone, instant);
}

let frame;
function glide(phone, instant) {
  cancelAnimationFrame(frame);
  const start = performance.now(), time = instant || calm.matches ? 0 : 460;
  const step = now => {
    const t = time ? Math.min(1, Math.max(0, (now - start) / time)) : 1, e = 1 - (1 - t) ** 3;
    items.forEach(it => {
      it.x = it.fx + (it.tx - it.fx) * e; it.y = it.fy + (it.ty - it.fy) * e; it.o = it.fo + (it.to - it.fo) * e;
      it.el.style.transform = `translate(${it.x}px,${it.y}px)`;
      it.el.style.opacity = it.o === 1 ? '' : it.o;
    });
    items.forEach(it => drawLine(it, phone));
    if (t < 1) frame = requestAnimationFrame(step);
    else items.forEach((it, k) => { if (it.leaving) { it.el.remove(); it.path?.remove(); items.delete(k); } });
  };
  step(start);
}

function drawLine(it, phone) {
  const p = items.get(it.parentKey);
  if (!p || it.el.classList.contains('card')) return;
  if (!it.path) {
    it.path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    it.path.style.stroke = `var(--c${byId.get(it.key).colour})`;
    $('#lines').append(it.path);
  }
  const y = it.y + it.h / 2, py = p.y + p.h / 2;
  let d;
  if (phone) {
    const x = p.x + 18, r = Math.min(14, Math.max(0, y - py));
    const before = items.get(it.prevKey); // continue the line of the node above, so lines never stack
    const from = before ? Math.min(y - r, before.y + before.h / 2 - 14) : py;
    d = `M${x} ${from}V${y - r}Q${x} ${y} ${x + r} ${y}H${it.x + 8}`;
  } else {
    const s = it.x + it.w / 2 > p.x + p.w / 2 ? 1 : -1;
    const a = p.parentKey ? p.x + (s > 0 ? p.w : 0) : p.x + p.w / 2, b = it.x + (s > 0 ? 0 : it.w), m = (a + b) / 2;
    d = `M${a} ${py}C${m} ${py} ${m} ${y} ${b} ${y}`;
  }
  it.path.setAttribute('d', d);
  it.path.style.opacity = it.o * (it.el.classList.contains('faded') ? .1 : .4);
}

/* ---------- zoom: buttons, pinch, Ctrl + wheel, or the + - 0 keys ---------- */
let zoom = 1, view = { dx: 0, dy: 0, w: 1, h: 1 }, zoomFrame;
const MIN = .4, MAX = 2;

/* Whatever is at screen point (ax, ay) of the stage moves to (bx, by) at the new zoom. */
function setZoom(z, ax = stage.clientWidth / 2, ay = stage.clientHeight / 2, bx = ax, by = ay) {
  z = Math.min(MAX, Math.max(MIN, z));
  const x = (stage.scrollLeft + ax) / zoom - view.dx, y = (stage.scrollTop + ay) / zoom - view.dy;
  zoom = z;
  layout(null, true);
  stage.scrollLeft = (x + view.dx) * zoom - bx;
  stage.scrollTop = (y + view.dy) * zoom - by;
  $('#out').disabled = zoom <= MIN; $('#in').disabled = zoom >= MAX;
}

function glideZoom(to) {
  cancelAnimationFrame(zoomFrame);
  const from = zoom, start = performance.now(), time = calm.matches ? 0 : 220;
  const step = now => {
    const t = time ? Math.min(1, Math.max(0, (now - start) / time)) : 1;
    setZoom(from + (to - from) * (1 - (1 - t) ** 3));
    if (t < 1) zoomFrame = requestAnimationFrame(step);
  };
  step(start);
}
const zoomBy = d => glideZoom(Math.min(MAX, Math.max(MIN, zoom * d)));
function zoomFit() { // whole roadmap on screen; press again for normal size
  const fit = Math.max(MIN, Math.min(1, stage.clientWidth / view.w, stage.clientHeight / view.h));
  glideZoom(Math.abs(zoom - fit) < .01 ? 1 : fit);
}

$('#in').onclick = () => zoomBy(1.25);
$('#out').onclick = () => zoomBy(1 / 1.25);
$('#fit').onclick = zoomFit;
const inStage = (x, y) => { const r = stage.getBoundingClientRect(); return [x - r.left, y - r.top]; };
stage.addEventListener('wheel', e => { // a trackpad pinch arrives as Ctrl + wheel
  if (!e.ctrlKey && !e.metaKey) return;
  e.preventDefault();
  setZoom(zoom * Math.exp(-Math.max(-40, Math.min(40, e.deltaY)) * .008), ...inStage(e.clientX, e.clientY));
}, { passive: false });
let pinch;
const fingers = e => {
  const [a, b] = e.touches;
  return { size: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), mid: inStage((a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2) };
};
stage.addEventListener('touchstart', e => { pinch = e.touches.length === 2 ? fingers(e) : null; }, { passive: true });
stage.addEventListener('touchmove', e => {
  if (!pinch || e.touches.length !== 2) return;
  e.preventDefault();
  const now = fingers(e);
  setZoom(zoom * now.size / pinch.size, ...pinch.mid, ...now.mid);
  pinch = now;
}, { passive: false });
stage.addEventListener('touchend', () => { pinch = null; });
stage.addEventListener('gesturestart', e => e.preventDefault()); // Safari's own page zoom

/* ---------- page ---------- */
const go = id => { if (decodeURIComponent(location.hash.slice(1)) === id) show(); else location.hash = encodeURIComponent(id); };

function drawBars() {
  $('#tabs').replaceChildren(...maps.map(m => {
    const b = document.createElement('button');
    b.textContent = m.id[0].toUpperCase() + m.id.slice(1);
    if (m === here) b.setAttribute('aria-current', 'page');
    b.onclick = () => go(m.id);
    return b;
  }));
  const tags = [...new Set(leaves(here).map(l => l.tag).filter(Boolean))].sort();
  if (!tags.includes(week)) week = '';
  $('#weeks').replaceChildren(...tags.map(t => {
    const b = document.createElement('button');
    b.textContent = t;
    b.setAttribute('aria-pressed', t === week);
    b.onclick = () => { week = week === t ? '' : t; drawBars(); layout(); };
    return b;
  }));
}

/* The address points at a roadmap, or at one node of it: then the way to that node is expanded. */
function show() {
  let id = '';
  try { id = decodeURIComponent(location.hash.slice(1)); } catch {}
  let n = byId.get(id);
  const intro = !n || n.tag === 'next';
  document.body.classList.toggle('at-intro', intro);
  if (intro) return;
  if (n.parent?.deck) { deckAt[n.parent.id] = n.parent.children.indexOf(n); n = n.parent; }
  let top = n;
  while (top.parent) top = top.parent;
  if (top !== here) {
    here = top;
    cancelAnimationFrame(frame);
    items.clear();
    $('#canvas').innerHTML = '<svg id="lines" aria-hidden="true"></svg>';
    stage.scrollTo(0, 0);
    drawBars();
  }
  if (n.parent) {
    expand(n);
    for (let p = n.parent; p.parent; p = p.parent) open.add(p.id);
  }
  layout(n.parent ? n : null);
}

/* ---------- search, with or without Vietnamese accents ---------- */
const plain = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
$('#search').oninput = e => {
  const q = plain(e.target.value.trim()), box = $('#results');
  box.hidden = !q;
  if (!q) return;
  const text = n => plain(n.title + ' ' + (n.entry ? n.entry.meaning : '') + ' ' + n.body.replace(/\*\*|~~|\{(S|FV|M) |\}/g, ''));
  const hits = [...byId.values()].filter(n => n.parent && !n.key && n.tag !== 'next' && text(n).includes(q))
    .sort((a, b) => plain(b.title).includes(q) - plain(a.title).includes(q)).slice(0, 6);
  box.innerHTML = hits.map(n => `<li><button data-id="${esc(n.id)}">${esc(n.title)}<small>${esc(n.parent.title)}</small></button></li>`).join('')
    || '<p>Chưa có trong ghi chú.</p>';
  box.querySelectorAll('button').forEach(b => b.onclick = () => { closeSearch(); go(b.dataset.id); });
};
function closeSearch() { $('#search').value = ''; $('#results').hidden = true; }
$('#search').onkeydown = e => { if (e.key === 'Enter') $('#results button')?.click(); };
document.addEventListener('click', e => { if (!e.target.closest('header')) $('#results').hidden = true; });
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && !$('#results').hidden) return closeSearch();
  if (e.target.matches('input') || document.body.classList.contains('at-intro')) return;
  const card = [...open].map(id => byId.get(id)).find(hasCard);
  if (e.key === 'Escape' && card) toggle(card);
  if (!e.ctrlKey && !e.metaKey) {
    if (e.key === '+' || e.key === '=') zoomBy(1.25);
    if (e.key === '-') zoomBy(1 / 1.25);
    if (e.key === '0') zoomFit();
  }
  if (e.key === 'ArrowLeft') $('.card .prev')?.click();
  if (e.key === 'ArrowRight') $('.card .nextcard')?.click();
});

/* drag the empty space to move around */
let grab;
stage.addEventListener('pointerdown', e => {
  if (e.pointerType === 'mouse' && e.button === 0 && !e.target.closest('.node,.card')) grab = [e.clientX + stage.scrollLeft, e.clientY + stage.scrollTop];
});
addEventListener('pointermove', e => { if (grab) stage.scrollTo(grab[0] - e.clientX, grab[1] - e.clientY); });
addEventListener('pointerup', () => { grab = null; });

function start(data) {
  maps = data;
  const link = (n, parent, c) => {
    n.parent = parent; n.colour = c; byId.set(n.id, n);
    n.children.forEach((k, i) => link(k, n, parent ? c : i % 6 + 1));
  };
  maps.forEach(m => link(m, null, 1));
  addEventListener('hashchange', show);
  addEventListener('resize', () => { if (here) layout(); });
  document.fonts?.ready.then(() => { if (here) layout(); });
  $('#enter').onclick = () => go(maps[0].id);
  $('#home').onclick = () => { location.hash = ''; };
  $('#reduce').onclick = reduceAll;
  show();
}
if (window.DATA) start(window.DATA);
else fetch('data.json').then(r => r.json()).then(start)
  .catch(() => { stage.textContent = 'Không tải được data.json. Chạy scripts/build.py trước.'; });
