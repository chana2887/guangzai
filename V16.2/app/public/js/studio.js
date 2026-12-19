const icons = {
  book: 'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5Q17 3 12 6v14',
  settings:'M3 6h4m4 0h10M3 17h10m4 0h4M11 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0m6 11a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  full: 'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
  projection: 'M3 4h18v13H3Zm5 17h8m-4-4v4',
  outfit: 'M8 3 2 7l3 5 2-1v10h10V11l2 1 3-5-6-4a4 4 0 0 1-8 0Z',
  mountain:'M2 19 10 6l8 13Zm12-6 3-5 5 11h-4M16 4h.1',
  heart:'M12 21 4 13C-3 5 7 0 12 7c5-7 15-2 8 6Z',
  apple:'M12 8C1 2 2 17 8 21q2 1 4-1 2 2 4 1c6-4 7-19-4-13Zm0 0Q12 3 9 2m4 3q0-4 5-3-1 4-5 3',
  ball:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M5 5a9 9 0 0 0 14 0m0 14a9 9 0 0 0-14 0M2 12h20',
  moon:'M21 14A9.5 9.5 0 0 1 10 3 9.4 9.4 0 1 0 21 14Zm-3-11v6m-3-3h6',
  sun: 'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2m0-16-2 2M6 18l-2 2',
  clock: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2',
  idea:'M9 17h6v-2a7 7 0 1 0-6 0Zm1 4h4M9 8q0-2 3-2',
  smile:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M8 14q4 5 8 0M9 9v1m6-1v1',
  chat:'M3 12a9.5 8.7 0 1 1 5 7.6L3 21l1-5Zm5 0h.1m4 0h.1m4 0h.1',
  send:'m3 10 18-7-7 18-3-8Zm8 3L21 3',
  spark:'m10 4 2.4 6L19 13l-6.6 2.5L10 22l-2.5-6.5L1 13l6.5-3ZM19 2v6m-3-3h6',
  next:'M4 12h16m-6-6 6 6-6 6',
  pin:'M20 10q0 5-8 12-8-7-8-12a8 8 0 1 1 16 0Zm-5 0a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
};
export function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 24 24');
  svg.setAttribute('aria-hidden','true');
  const path = document.createElementNS(svg.namespaceURI,'path');
  path.setAttribute('d',icons[name]);
  svg.append(path);
  return svg;
}
for (const el of document.querySelectorAll('[data-icon]')) el.prepend(icon(el.dataset.icon));

const el = id => document.getElementById(id);
const places = {plain:'原野',field:'原野',lotus:'仙池',forest:'幽林',library:'书房',meadow:'萤火草地',study:'月窗书房',woods:'幽光森林',maple:'秋枫小径',snow:'雪山神社',crystal:'极光冰洞',cloudscape:'云端遗迹'};
export function artwork(state) {
  const projection = document.documentElement.classList.contains('projection');
  const room = state.appearance.room;
  const place = room === 'plain' ? 'field' : room;
  el('place').textContent = places[place];
  return projection && document.documentElement.classList.contains('black-backdrop') ? 'plain' : place;
}

let gainTimer, lastEffect, lastSignal, signalSequence=0;
export function effect(scene, serial) {
  const key = scene + serial;
  if (key === lastEffect) return;
  lastEffect = key;
  const fx = el('effects');
  fx.replaceChildren();
  fx.dataset.action = scene;
  const type = {idle_hop:'spark',pat:'heart',feed:'apple',play:'ball',sleep:'moon',wake:'sun',happy:'spark',
    idle_lean:'book',focus_stretch:'sun',focus:'book',think:'idea',wave:'spark',sad:'heart'}[scene];
  if (!type) return;
  const total = ['pat','happy'].includes(scene) ? 5 : 1;
  for (let i=0;i<total;i++) {
    const bubble = document.createElement('span');
    bubble.style.setProperty('--i',i);
    bubble.append(icon(type));
    fx.append(bubble);
  }
}

export function renderStudio(s, prev) {
  const g = s.growth;
  el('exp').textContent = g.xp + (g.next ? ' / ' + g.next : '') + ' XP';
  el('next-level').textContent = g.next ? '还差 ' + (g.next - g.xp) + ' 经验解锁' + ({60:'红披风',180:'新场景',400:'月纹斗篷'})[g.next] : '已解锁全部装扮';
  el('daily-label').textContent = s.variety.claimed ? '已获得 12 经验 · 10 亲密' : '互动 ' + s.variety.activities.length + ' / 3 类 · 奖励 12 经验';
  el('record').textContent = s.echo.best ? '纪录 ' + s.echo.best + ' 只  ·  成功 ' + s.echo.wins + ' 次' : '看萤火，记住左右顺序';
  el('talent').textContent = (s.echo.best >= 3 ? '已学会' : '接住 3 只学会') + '「追光」· 玩耍完成多得 2 经验\n' +
    (s.echo.best >= 5 ? '已学会' : '接住 5 只学会') + '「倾听」· 完成自习多得 3 亲密';
  const echo = s.echo;
  const playing = Boolean(echo.phase);
  const watch = echo.phase === 'watch';
  el('key-tip').textContent = playing ? '左右作答 · 中键重看' : '左右切换 · 回车确认';
  document.querySelector('[data-key=center]').textContent = playing ? '再看一次' : '确认';
  for (const key of document.querySelectorAll('[data-key]')) key.disabled = watch;
  el('touch').disabled = Boolean(s.menu.kind) || s.focus.phase === 'work';
  renderEcho(echo);
  for (const b of document.querySelectorAll('.actions button')) {
    const time = Math.ceil(s.cooldowns[b.dataset.action] || 0);
    b.disabled = time > 0;
    b.dataset.wait = time ? time + 's' : '';
  }
  effect(s.scene, s.motion);
  if (!prev) return;
  const delta = g.xp - prev.growth.xp;
  const bond = s.bond - prev.bond;
  if (delta > 0 || bond > 0) {
    const line = [delta && '+' + delta + ' 经验',bond && '+' + bond + ' 亲密'].filter(Boolean);
    if (g.stage !== prev.growth.stage) line.push('长大啦 · ' + g.stage);
    if (s.variety.claimed && !prev.variety.claimed) line.push('今日奖励');
    const gain = el('gain');
    gain.textContent = line.join('   ');
    gain.hidden = false;
    clearTimeout(gainTimer);
    gainTimer = setTimeout(()=>gain.hidden = true, 2600);
  }
}

export function bindPet(action, state) {
  const pet = el('touch');
  const HOLD_MS = 650;
  let timer, frame, downAt = 0, holdTriggered = false;
  const clearVisual = () => {
    cancelAnimationFrame(frame);
    frame = null;
    pet.removeAttribute('data-holding');
    pet.style.removeProperty('--hold-progress');
  };
  const cancel = () => {
    clearTimeout(timer);
    timer = null;
    clearVisual();
    downAt = 0;
  };
  const paintProgress = () => {
    if (!downAt || holdTriggered) return;
    const value = Math.min(1, (performance.now() - downAt) / HOLD_MS);
    pet.style.setProperty('--hold-progress', `${(value * 100).toFixed(1)}%`);
    frame = requestAnimationFrame(paintProgress);
  };
  pet.onpointerdown = e => {
    if (e.button !== 0) return;
    holdTriggered = false;
    cancel();
    downAt = performance.now();
    pet.dataset.holding = 'true';
    pet.style.setProperty('--hold-progress', '0%');
    frame = requestAnimationFrame(paintProgress);
    timer = setTimeout(() => {
      if (!pet.disabled && state()?.mode !== 'sleep') {
        holdTriggered = true;
        pet.dataset.holding = 'done';
        pet.style.setProperty('--hold-progress', '100%');
        action('play');
      }
    }, HOLD_MS);
  };
  pet.onpointerleave = pet.onpointerup = pet.onpointercancel = cancel;
  pet.oncontextmenu = e => e.preventDefault();
  pet.onclick = e => {
    if (holdTriggered && e.detail) {
      holdTriggered = false;
      return;
    }
    holdTriggered = false;
    action(state()?.mode === 'sleep' ? 'sleep' : 'pat');
  };
}

export function renderEcho(echo){
  const playing=!!echo.phase,watch=echo.phase==='watch';
  el('echo-dots').hidden = !playing;
  if (playing) {
    const dots = Array.from({length:echo.size},(_,i)=>i < (watch ? echo.index + 1 : echo.step) ? '●' : '○');
    el('echo-dots').textContent = (watch ? '示范  ' : '接力  ') + dots.join('  ');
  }
  const cue = echo.side ? echo.start + '/' + echo.index : '';
  if (cue !== lastSignal) {
    lastSignal = cue;
    const signal = el('signal');
    signal.getAnimations?.().forEach(animation => animation.cancel());
    signal.hidden = !cue;
    signal.dataset.side = echo.side || '';
    signal.dataset.pulse=String(++signalSequence);
    if (cue) {
      signal.replaceChildren(icon('spark'));
      signal.setAttribute('data-step', String(echo.index + 1));
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
        signal.animate([{opacity:0,transform:'scale(.4)'},{opacity:1,transform:'scale(1.15)',offset:.25},
          {opacity:1,transform:'scale(1)',offset:.7},{opacity:0,transform:'scale(.65)'}],{duration:1410,fill:'forwards'});
      }
    }
  }
}
