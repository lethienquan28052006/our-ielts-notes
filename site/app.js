'use strict';
const $ = s => document.querySelector(s);
const stage = $('#stage');
const byId = new Map();
let maps = [], here, week = '';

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
const items = lines => lines.filter(l => l.startsWith('- ')).map(l => `<li>${inline(l.slice(2))}</li>`).join('');

function cardBody(body) {
  const [front, more = ''] = body.split(/^---$/m).map(p => p.split('\n').map(l => l.trim()).filter(Boolean));
  let html = front.map(l =>
    l.startsWith('> ') ? `<p class="eg">${inline(l.slice(2))}</p>` :
    l.startsWith('x ') ? `<p class="eg wrong">✗ ${inline(l.slice(2))}</p>` :
    `<p class="rule">${inline(l)}</p>`).join('');
  if (more.length) {
    // no example on the front: the list is the content, so show it
    html += front.some(l => /^[>x] /.test(l))
      ? `<details><summary>Thêm</summary><br><ul>${items(more)}</ul></details>`
      : `<ul class="list">${items(more)}</ul>`;
  }
  return html;
}

function wordBody(e) {
  return `<p class="rule">${esc(e.word)}</p>`
    + (e.meaning ? `<p class="meaning">${esc(e.meaning)}</p>` : e.todo ? '<p class="meaning todo">Chưa có nghĩa</p>' : '')
    + (e.pattern ? `<p class="pattern">${esc(e.pattern)}</p>` : '')
    + (e.example ? `<p class="eg">${esc(e.example)}</p>` : '');
}

/* ---------- map: one idea in the middle, its children around it ---------- */
const colour = n => `--c:var(--c${n.colour});--t:var(--t${n.colour})`;

function drawMap(node, animate) {
  const w = stage.clientWidth, h = stage.clientHeight, small = w < 700;
  const D = small ? Math.min(100, h / 5) : Math.min(148, h / 4.2);
  const C = small ? D * 1.25 : D * 1.35;
  const rx = Math.min(w / 2 - D / 2 - (small ? 24 : 60), 390);
  const ry = Math.min(h / 2 - D / 2 - 22, small ? 230 : 250);
  const kids = node.children, n = kids.length;
  const turn = n === 2 && !small ? Math.PI : n === 4 ? -Math.PI * .75 : -Math.PI / 2;
  const at = (x, y, size, scale = 1) => `translate(${x - size / 2}px,${y - size / 2}px) scale(${scale})`;
  const cx = w / 2, cy = h / 2;

  stage.innerHTML = '<svg aria-hidden="true"></svg>';
  const svg = stage.firstChild, moves = [];
  const add = (el, x, y, size) => {
    el.style.transform = animate ? at(cx, cy, size, .3) : at(x, y, size);
    if (animate) el.style.opacity = 0;
    moves.push([el, at(x, y, size)]);
    stage.append(el);
  };

  kids.forEach((kid, i) => {
    const a = turn + i * 2 * Math.PI / n;
    const x = cx + rx * Math.cos(a), y = cy + ry * Math.sin(a);
    const next = kid.tag === 'next', faded = next ? !!week : !inWeek(kid);
    const el = document.createElement(next ? 'div' : 'button');
    el.className = `disc ${next ? 'next' : statusOf(kid)} ${faded ? 'faded' : ''}`;
    el.style.cssText = `${colour(kid)};width:${D}px;height:${D}px`;
    el.innerHTML = `<span>${esc(kid.title)}</span>${next ? '<small>sắp có</small>' : ''}`;
    if (!next) el.onclick = () => go(kid.id);
    add(el, x, y, D);

    // little buds show how much is inside
    const out = Math.atan2(y - cy, x - cx);
    kid.children.slice(0, 6).forEach((_, j, all) => {
      const b = out + (j - (all.length - 1) / 2) * .26;
      const bud = document.createElement('i');
      bud.className = `bud ${faded ? 'faded' : ''}`;
      bud.style.cssText = colour(kid);
      add(bud, x + (D / 2 + 13) * Math.cos(b), y + (D / 2 + 13) * Math.sin(b), 9);
    });

    const bend = .12, mx = (cx + x) / 2 - (y - cy) * bend, my = (cy + y) / 2 + (x - cx) * bend;
    svg.insertAdjacentHTML('beforeend',
      `<path class="${faded ? 'faded' : ''}" d="M${cx} ${cy}Q${mx} ${my} ${x} ${y}" style="stroke:var(--c${kid.colour})"/>`);
  });

  const centre = document.createElement(node.parent ? 'button' : 'div');
  centre.className = `disc centre ${node.parent ? 'tinted' : ''}`;
  centre.style.cssText = `${colour(node)};width:${C}px;height:${C}px;transform:${at(cx, cy, C)}`;
  centre.innerHTML = `<span>${esc(node.title)}</span>${node.parent ? '' : `<small>${inline(node.body)}</small>`}`;
  if (node.parent) { centre.title = 'Quay lại'; centre.onclick = () => go(node.parent.id); }
  stage.append(centre);

  if (animate) {
    const paths = [...svg.children];
    paths.forEach(p => p.style.opacity = 0);
    stage.offsetWidth; // start the transitions from the middle
    moves.forEach(([el, t], i) => {
      el.style.transitionDelay = i * 14 + 'ms';
      el.style.transform = t;
      el.style.opacity = '';
    });
    paths.forEach(p => p.style.opacity = '');
    setTimeout(() => moves.forEach(([el]) => el.style.transitionDelay = ''), 700);
  }
}

/* ---------- card: the last level ---------- */
function drawCard(node) {
  const row = node.parent.children.filter(k => !k.children.length && k.tag !== 'next');
  const i = row.indexOf(node), now = status[keyOf(node)] || 'new';
  stage.innerHTML = `<div class="card" style="${colour(node)}"><article>
    ${node.entry ? (node.entry.form ? `<h1>${esc(node.entry.form)}</h1>` : '') + wordBody(node.entry) : `<h1>${esc(node.title)}</h1>${cardBody(node.body)}`}
    <div class="status" role="group" aria-label="Mức độ nhớ">
      ${[['new', 'Mới'], ['learning', 'Đang học'], ['known', 'Đã nhớ']].map(([v, t]) =>
        `<button data-v="${v}" aria-pressed="${v === now}">${t}</button>`).join('')}
    </div>${node.parent.deck ? `<p class="count">${i + 1} / ${row.length}</p>` : ''}</article></div>`;
  stage.querySelectorAll('.status button').forEach(b => b.onclick = () => {
    setStatus(keyOf(node), b.dataset.v);
    stage.querySelectorAll('.status button').forEach(o => o.setAttribute('aria-pressed', o === b));
  });
  [['prev', '‹', row[i - 1], 'Thẻ trước'], ['nextcard', '›', row[i + 1], 'Thẻ sau']].forEach(([c, t, to, label]) => {
    if (!to) return;
    const b = document.createElement('button');
    b.className = `step ${c}`; b.textContent = t; b.ariaLabel = label;
    b.onclick = () => go(to.id);
    stage.append(b);
  });
}

/* ---------- page ---------- */
const go = id => { location.hash = encodeURIComponent(id); };

function draw(animate) {
  const path = [];
  for (let n = here; n; n = n.parent) path.unshift(n);

  $('#tabs').replaceChildren(...maps.map(m => {
    const b = document.createElement('button');
    b.textContent = m.id[0].toUpperCase() + m.id.slice(1);
    if (m === path[0]) b.setAttribute('aria-current', 'page');
    b.onclick = () => go(m.id);
    return b;
  }));

  $('#trail').replaceChildren(...path.slice(0, -1).filter(n => !n.deck).map((n, i, all) => {
    const b = document.createElement('button');
    b.textContent = (i ? '' : '← ') + n.title + (i < all.length - 1 ? '  ·' : '');
    b.onclick = () => go(n.id);
    return b;
  }));

  const tags = [...new Set(leaves(path[0]).map(l => l.tag).filter(Boolean))].sort();
  if (week && !tags.includes(week)) week = '';
  $('#weeks').hidden = false;
  $('#weeks').replaceChildren(...(here.children.length ? tags : []).map(t => {
    const b = document.createElement('button');
    b.textContent = t;
    b.setAttribute('aria-pressed', t === week);
    b.onclick = () => { week = week === t ? '' : t; draw(false); };
    return b;
  }));

  here.children.length ? drawMap(here, animate) : drawCard(here);
}

function open() {
  let id = '';
  try { id = decodeURIComponent(location.hash.slice(1)); } catch {}
  const n = byId.get(id);
  document.body.classList.toggle('at-intro', !n || n.tag === 'next');
  if (!n || n.tag === 'next') return;
  if (n.deck) { // a deck opens on the first word you do not know yet
    const card = n.children.find(k => status[keyOf(k)] !== 'known') || n.children[0];
    return location.replace('#' + encodeURIComponent(card.id));
  }
  here = n;
  draw(true);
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
  if (e.target.matches('input')) return;
  if (document.body.classList.contains('at-intro')) return;
  if (e.key === 'Escape' && here.parent) go((here.parent.deck ? here.parent.parent : here.parent).id);
  if (e.key === 'ArrowLeft') $('.prev')?.click();
  if (e.key === 'ArrowRight') $('.nextcard')?.click();
});

function start(data) {
  maps = data;
  const link = (n, parent, c) => {
    n.parent = parent; n.colour = c; byId.set(n.id, n);
    n.children.forEach((k, i) => link(k, n, parent ? c : i % 6 + 1));
  };
  maps.forEach(m => link(m, null, 1));
  addEventListener('hashchange', open);
  addEventListener('resize', () => { if (here?.children.length) draw(false); });
  $('#enter').onclick = () => go(maps[0].id);
  $('#home').onclick = () => { location.hash = ''; };
  open();
}
if (window.DATA) start(window.DATA);
else fetch('data.json').then(r => r.json()).then(start)
  .catch(() => { stage.textContent = 'Không tải được data.json. Chạy scripts/build.py trước.'; });
