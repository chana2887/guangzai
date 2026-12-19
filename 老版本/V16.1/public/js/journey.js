import {asset} from '../../show/assets.js';
const el = id => document.getElementById(id);
const passport = el('passport');
let signature;
let selected = -1;
let trip;

function showAlbum(index) {
  if (!passport) return;
  selected = index;
  if (!passport.open) passport.showModal();
  const entries = Array.from(el('pages').children);
  for (const [i, row] of entries.entries()) row.classList.toggle('marked', i === selected);
  if (selected >= 0) entries[selected].scrollIntoView({block:'nearest'});
  else passport.scrollTop = 0;
}
el('album').onclick = () => showAlbum(-1);

function fillAlbum(data) {
  el('album').textContent = '纪念册  ' + data.count + ' / 14  ›';
  el('collection').textContent = '已寄出 ' + data.trips + ' 封信  ·  ' + data.count + ' / 14 件纪念品  ·  ' +
    (data.endings.length ? data.endings.join('、') : '等待第一封回信');
  el('route').replaceChildren();
  el('pages').replaceChildren();
  for (const [index, stop] of data.stops.entries()) {
    const photo = document.createElement('img');
    photo.src = asset('scene-'+stop.room+'.webp');
    photo.alt = '';
    const tile = document.createElement('button');
    tile.title = stop.name + (stop.gift ? ' · ' + stop.gift : '');
    tile.setAttribute('aria-label', tile.title);
    tile.onclick = () => showAlbum(index);
    tile.append(photo);
    if (stop.gift) tile.classList.add('visited');
    if (data.index === index) tile.setAttribute('aria-current','step');
    const seal = tile.appendChild(document.createElement('span'));
    seal.textContent = stop.gift ? '✓' : String(index + 1).padStart(2,'0');
    el('route').append(tile);

    const row = document.createElement('li');
    row.append(photo.cloneNode());
    const copy = row.appendChild(document.createElement('div'));
    copy.appendChild(document.createElement('strong')).textContent = (index + 1) + ' · ' + stop.name;
    copy.appendChild(document.createElement('p')).textContent =
      stop.note || (stop.found.length ? '这趟还没走到这里。' : '等你和小白狐一起抵达。');
    copy.appendChild(document.createElement('small')).textContent = stop.found.join('  /  ') || '尚未收集';
    el('pages').append(row);
  }
}

export function renderJourney(state) {
  const next = state.trip;
  const key = JSON.stringify([next, state.menu.kind, state.guide, state.motion]);
  if (key === signature) return;
  signature = key;
  if (JSON.stringify(next) !== JSON.stringify(trip)) {
    trip = next;
    fillAlbum(next);
    if (passport?.open) showAlbum(selected);
  }
  const stop = next.stops[next.index];
  const completed = next.completed === next.stops.length;
  const caption = (completed ? '回到书房 · 查看回信' :
      (next.completed ? '继续前往' : '从这里出发') + ' · ' + stop.name);
  const visiting = next.visiting;
  const label = visiting ? '正在探索 · ' + stop.name : caption;
  el('depart').textContent = visiting ? '回到画面继续选择' : label;
  el('trail-caption').textContent = label;
  const guide = el('guide');
  guide.hidden = !state.guide;
  if (state.guide) {
    guide.dataset.side = state.guide;
    guide.textContent = state.guide === 'left' ? '←' : '→';
  }
  const feature = document.querySelector('.feature.trail');
  feature.style.setProperty('--vista', 'url("'+asset('scene-'+stop.room+'.webp')+'")');
  const badge = el('place');
  if (visiting) badge.textContent = stop.name;
}
