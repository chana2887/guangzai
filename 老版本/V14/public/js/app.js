import { artwork, renderStudio, bindPet } from './studio.js';
import { renderJourney } from './journey.js';
import { Display } from './display.js';
import { SpeechBubble } from './speech.js';

const element = (id) => document.getElementById(id);
const display = new Display({
  optics: element('optics'), character: element('character'),
  videos: [...document.querySelectorAll('video.pet-clip')], form: element('optics-form'),
  sceneArt: element('scene-art'),
});
const speech = new SpeechBubble(element('stage'), element('stage-bubble'));
const chat = element('chat');
const chatStatus = element('chat-status');
const chatInput = element('say');
const memoryDialog = element('memory-dialog');
const growthDialog = element('growth-dialog');
const opticsDialog = element('optics-dialog');
const turns = { center: '居中', left: '向左', right: '向右' };
const cachedMetrics = new WeakMap();
let state;
let renderedScene = '';
let renderedMenuRevision = -1;
let pendingKeys = null;
let submittingChat = false;
let lastReplySource = '';
let memoryType = 'facts';
let searchTimer;
let historyRequest = 0;
let noticeTimer;

async function request(path, { body, timeout = 2400 } = {}) {
  const options = { signal: AbortSignal.timeout(timeout) };
  if (body) {
    options.method = 'POST';
    options.headers = { 'Content-Type': 'application/json' };
    options.body = JSON.stringify(body);
  }
  const response = await fetch(path, options);
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || '本地服务暂不可用');
  return data;
}

// The kiosk uses a different browser profile. Save to the local host so the
// other screen follows the sliders and the same alignment survives reboot.
let pendingOptics = false;
let syncTimer;
let saveQueue = Promise.resolve();
let revision = 0;
display.onOpticsChange = (values) => {
  pendingOptics = true;
  const id = ++revision;
  clearTimeout(syncTimer);
  syncTimer = setTimeout(() => {
    saveQueue = saveQueue.then(async () => {
      if (id !== revision) return;
      try {
        await request('/api/optics', { body: values });
      } catch {
        inform('投影设置保存失败，请重试。');
      } finally {
        if (id === revision) pendingOptics = false;
      }
    });
  }, 100);
};

function clock(seconds) {
  const minutes = Math.floor(seconds / 60);
  return `${String(minutes).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}

function metrics(container, values) {
  const signature = JSON.stringify(values);
  if (cachedMetrics.get(container) === signature) return;
  cachedMetrics.set(container, signature);
  container.replaceChildren(...values.map(({ label, value, target }) => {
    const metric = document.createElement('div');
    metric.className = 'metric';
    const caption = metric.appendChild(document.createElement('span'));
    const number = document.createElement('strong');
    number.textContent = target ? `${Math.min(value, target)}/${target}` : value;
    caption.append(label, number);
    const bar = metric.appendChild(document.createElement('progress'));
    bar.setAttribute('aria-label', label);
    bar.max = target || 100;
    bar.value = Math.min(value, bar.max);
    return metric;
  }));
}

function render(next) {
  if (state && next.serverTime < state.serverTime) return;
  const previous = state;
  state = next;
  if (!pendingOptics) display.loadOptics(next.optics);
  // An explicit scene selection also exits the optional black backdrop.
  if (next.menu.kind === 'room') document.documentElement.classList.remove('black-backdrop');
  const room = artwork(state);
  const { outfit } = next.appearance;
  let clip = next.foxMotion || next.scene;
  let direction = next.direction;
  if (clip === 'play' && outfit !== 'plain') {
    const t = next.playElapsed;
    clip = t < 2.9 ? 'look' : 'idle_hop';
    direction = t < 1.42 ? 'left' : t < 2.9 ? 'right' : '';
  }
  const gesture = ['look', 'wave'].includes(next.scene) ? next.hardware.event : 0;
  const sceneKey = [clip, direction, gesture, room, outfit, next.motion, next.echo.side ? next.echo.index : null].join('/');
  if (sceneKey !== renderedScene) {
    renderedScene = sceneKey;
    display.show(clip, direction, { room, outfit }, sceneKey);
  }
  element('mood').textContent = next.mood;
  const menu = next.menu;
  const stage = element('stage');
  stage.dataset.menu = menu.kind;
  stage.dataset.game = next.echo.phase || '';
  speech.show(menu.prompt || next.message, menu.source);
  const revisionKey = menu.revision + '/' + (next.echo.phase || '');
  if (renderedMenuRevision !== revisionKey) {
    renderedMenuRevision = revisionKey;
    const choices = element('stage-choices');
    choices.hidden = !menu.choices.length;
    choices.replaceChildren(...menu.choices.map((label, index) => {
      const choice = document.createElement('li');
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = label;
      button.disabled = next.echo.phase === 'watch' && index !== 3;
      button.onclick = () => pressKey('center', index, menu.revision);
      choice.append(button);
      if (index === menu.selected) choice.setAttribute('aria-current', 'true');
      return choice;
    }));
    const selected = choices.querySelector('[aria-current]');
    choices.scrollTop = 0;
    if (selected && choices.scrollHeight > choices.clientHeight) {
      choices.scrollTop = selected.offsetTop
        - (choices.clientHeight - selected.offsetHeight) / 2;
    }
  }

  renderStudio(next, previous);
  renderJourney(next);
  element('open-growth').textContent = `${next.growth.stage} · ${next.personality}  ›`;
  const bond = next.growth.bond;
  element('bond').textContent = `${bond.value} / ${bond.max}`;
  element('bond-rank').textContent = bond.rank;
  element('bond-progress').max = bond.max;
  element('bond-progress').value = bond.value;
  element('bond-summary').textContent = bond.next
    ? `${bond.rank} · 距离「${bond.next.rank}」还差 ${bond.next.value - bond.value} 点亲密度`
    : `${bond.rank} · 亲密度已满`;
  element('growth').value = next.growth.percent;
  const xp = next.growth.next ? `${next.growth.xp} / ${next.growth.next} 经验` : `${next.growth.xp} 经验 · 已成熟`;
  element('growth').title = xp;
  element('growth-summary').textContent = `${next.growth.stage} · ${xp}`;
  element('growth-rewards').textContent = next.growth.rewards.map(({ xp, labels }) =>
    `${next.growth.xp >= xp ? '已解锁' : xp + ' 经验解锁'} · ${labels.join('、')}`
  ).join('\n');
  const { activities, target: varietyTarget, claimed } = next.variety;
  element('variety-summary').textContent = claimed
    ? '今日的多样陪伴奖励已领取 · +12 经验 / +10 亲密度'
    : `今日不同互动 ${activities.length}/${varietyTarget}${activities.length ? ' · ' + activities.join('、') : ''} · 集齐获得 12 经验和 10 亲密度`;
  const { greetings, jokes, answered, solved, quotes } = next.growth.collection;
  metrics(element('collection-progress'), [
    ['听过的问候', greetings], ['听过的笑话', jokes],
    ['答过的题', answered], ['答对的题', solved], ['读过的金句', quotes],
  ].map(([label, [value, target]]) => ({ label, value, target })));
  metrics(element('needs'), next.needs);
  metrics(element('traits'), next.traits);
  metrics(element('today'), next.today);

  const focus = next.focus;
  const focusClock = element('focus-clock');
  focusClock.hidden = !focus.phase;
  focusClock.textContent = focus.phase ? `${focus.phase === 'work' ? '自习' : '休息'} ${clock(focus.remaining)}` : '';
  element('focus-minutes').disabled = Boolean(focus.phase);
  element('focus').setAttribute('aria-pressed', String(Boolean(focus.phase)));
  element('focus-label').textContent = focus.phase ? '结束计时' : '一起自习';
  element('sleep-label').textContent = next.mode === 'sleep' ? '叫醒它' : '睡觉';

  const { zone, target, mode, connected, error } = next.hardware;
  const simulated = mode === 'sim';
  element('simulate').hidden = !simulated;
  element('connection').textContent = simulated ? '模拟输入' : connected ? 'ESP32 已连接' : error || '等待 ESP32';
  element('left-light').classList.toggle('on', zone === 'left' || zone === 'both');
  element('right-light').classList.toggle('on', zone === 'right' || zone === 'both');
  const lastKey = next.hardware.lastKey;
  element('target').textContent = '目标：' + (turns[target] || '—') +
    (lastKey ? '  ·  ' + ({left:'左键',center:'中键',right:'右键'})[lastKey] + ' #' + next.hardware.keySequence : '');
  if (!submittingChat && !lastReplySource) {
    chatStatus.textContent = next.aiAvailable ? '模型已配置' : '本地对话';
  }
}

function inform(text) {
  const notice = element('stage-notice');
  notice.textContent = text;
  notice.hidden = false;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => { notice.hidden = true; }, 4000);
}

function pressKey(key, choice, shownRevision = state?.menu.revision) {
  if (!state) return;
  const round = state.echo.phase === 'answer' ? state.echo.start : null;
  // Rapid presses from this window follow its last confirmed selection.
  const previous = pendingKeys || Promise.resolve(state.menu.revision);
  const next = previous.then(async (revision) => {
    if (revision === null) return null;
    const body = choice === undefined ? { key, revision } : { key, revision: shownRevision, choice };
    // A tap captured before a re-render can follow a queued tap only in this same round.
    if ((choice === 0 || choice === 2) && shownRevision !== revision &&
        round != null && state.echo.phase === 'answer' && state.echo.start === round) {
      body.revision = revision;
    }
    if (round != null && (state.echo.phase !== 'answer' || state.echo.start !== round)) return null;
    const result = await request('/api/button', { body });
    render(result.state);
    return result.accepted ? result.state.menu.revision : null;
  }).catch(() => {
    inform('这次按键没有收到回复，请再试一次。');
    return null;
  });
  pendingKeys = next;
  next.then(() => { if (pendingKeys === next) pendingKeys = null; });
}

async function poll() {
  try {
    render(await request('/api/state'));
  } catch {
    element('connection').textContent = '本地服务未连接';
    if (!state) inform('正在等待本地服务');
  } finally {
    setTimeout(poll, state?.echo.phase === 'watch' || state?.scene === 'play' ? 130 : state?.hardware.mode === 'serial' ? 250 : 400);
  }
}

async function action(name) {
  if (name === 'trip' && state?.trip.visiting) {
    element('stage').scrollIntoView({ block:'nearest' });
    return;
  }
  try {
    const minutes = Number(element('focus-minutes').value);
    const result = await request('/api/interact', { body: { action: name, minutes } });
    render(result.state);
    if (!result.accepted || result.state.menu.kind || matchMedia('(max-width:780px)').matches) {
      element('stage').scrollIntoView({ block: 'nearest' });
    }
  } catch {
    inform('互动暂未完成。请检查本地服务。');
  }
}

async function gesture(zone) {
  if (state?.hardware.mode !== 'sim') return;
  try {
    const result = await request('/api/gesture', { body: { zone } });
    render(result.state);
  } catch {
    inform('模拟输入暂不可用。');
  }
}

chat.addEventListener('submit', async (event) => {
  event.preventDefault();
  const text = chatInput.value.trim();
  if (!text || submittingChat) return;
  submittingChat = true;
  element('send').disabled = true;
  chatStatus.textContent = '小白狐正在想…';
  chatInput.value = '';
  try {
    const result = await request('/api/chat', { body: { text }, timeout: 12000 });
    render(result.state);
    lastReplySource = result.source;
    chatStatus.textContent = result.source === 'ai' ? '模型对话' : '本地对话';
    element('chat-reply').textContent = result.reply;
    if (memoryDialog.open) loadHistory();
  } catch (error) {
    if (!chatInput.value) chatInput.value = text;
    chatStatus.textContent = error.name === 'TimeoutError' ? '回复超时，请稍后再试' : '对话暂不可用';
  } finally {
    submittingChat = false;
    element('send').disabled = false;
  }
});

function historyRow(item) {
  const row = document.createElement('li');
  const meta = row.appendChild(document.createElement('time'));
  if (memoryType === 'diary') {
    meta.textContent = item.day;
  } else {
    const date = new Date((item.updated_at || item.time) * 1000);
    meta.dateTime = date.toISOString();
    const formatted = date.toLocaleString('zh-CN', { dateStyle: 'short', timeStyle: 'short' });
    meta.textContent = `${formatted} · ${item.label}${item.current === 0 ? ' · 已更新或收起' : ''}`;
  }
  if (memoryType === 'facts' && item.current) {
    const hide = row.appendChild(document.createElement('button'));
    hide.className = 'archive';
    hide.textContent = '收起';
    hide.title = '停止引用，旧记录仍保留在本机';
    hide.onclick = async () => {
      hide.disabled = true;
      try {
        await request('/api/archive', { body: { id: item.id }, timeout: 12000 });
        loadHistory();
      } catch {
        hide.disabled = false;
        hide.textContent = '重试';
      }
    };
  }
  row.append(item.display || item.text);
  if (item.data?.reply) row.appendChild(document.createElement('p')).textContent = `小白狐 · ${item.data.reply}`;
  return row;
}

async function loadHistory() {
  const id = ++historyRequest;
  const query = element('memory-search').value.trim();
  const params = new URLSearchParams({ type: memoryType, q: query });
  if (element('include-past').checked) params.set('past', '1');
  const list = element('memory-list');
  try {
    const { items } = await request(`/api/history?${params}`);
    if (historyRequest !== id) return;
    list.replaceChildren(...items.map(historyRow));
    if (!items.length) {
      list.appendChild(document.createElement('li')).textContent =
        query ? '没有找到相关记录。' : '还没有记录。试着告诉小白狐一件你喜欢的事。';
    }
  } catch {
    if (historyRequest === id) {
      list.replaceChildren(document.createElement('li'));
      list.firstChild.textContent = '暂时读不到记忆簿。';
    }
  }
}

element('open-memory').addEventListener('click', () => {
  memoryDialog.showModal();
  loadHistory();
});
element('memory-search').addEventListener('input', () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(loadHistory, 160);
});
element('include-past').addEventListener('change', loadHistory);
const tabs = document.querySelectorAll('[data-memory]');
for (const tab of tabs) {
  tab.addEventListener('click', () => {
    memoryType = tab.dataset.memory;
    element('old-facts').hidden = memoryType !== 'facts';
    element('memory-search').value = '';
    for (const entry of tabs) entry.setAttribute('aria-pressed', String(entry === tab));
    loadHistory();
  });
}
element('export-memory').addEventListener('click', async () => {
  const button = element('export-memory');
  button.disabled = true;
  try {
    const data = await request('/api/export', { timeout: 6000 });
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    const download = document.createElement('a');
    download.href = url;
    download.download = 'guangzai-memory.json';
    download.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  } catch {
    button.textContent = '重试导出';
  } finally {
    button.disabled = false;
  }
});
element('open-growth').addEventListener('click', () => growthDialog.showModal());
element('open-optics').addEventListener('click', () => opticsDialog.showModal());

function toggleProjection() {
  document.activeElement?.blur();
  const root = document.documentElement;
  root.classList.remove('black-backdrop');
  if (root.classList.toggle('projection')) inform('按 B 切换黑底或场景，按 G 返回');
  if (state) render(state);
  speech.layout();
}

async function toggleFullscreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    inform('浏览器全屏可用 F11。');
  }
}
element('fullscreen').addEventListener('click', toggleFullscreen);
element('projection').addEventListener('click', async () => {
  toggleProjection();
  if (!document.fullscreenElement) await toggleFullscreen();
});
element('stage').addEventListener('dblclick', event => {
  if (!event.target.closest('button, a')) toggleProjection();
});
document.addEventListener('fox-ir',e=>{
  if(['left','right'].includes(e.detail)&&!state?.menu.kind)gesture(e.detail);
});
document.documentElement.dataset.inputsReady='1';
bindPet(action, () => state);
for (const button of document.querySelectorAll('button[data-action]')) {
  button.addEventListener('click', () => action(button.dataset.action));
}
for (const button of document.querySelectorAll('[data-zone]')) {
  button.addEventListener('click', () => gesture(button.dataset.zone));
}
for (const button of document.querySelectorAll('[data-key]')) {
  button.addEventListener('click', () => pressKey(button.dataset.key));
}
document.addEventListener('keydown', (event) => {
  if (document.querySelector('dialog[open]') || event.isComposing || event.altKey || event.ctrlKey || event.metaKey ||
      event.target.closest?.('input, select, textarea, dialog, [contenteditable]')) return;
  if (event.key === 'PageUp' || event.key === 'PageDown') {
    if (speech.turn(event.key === 'PageUp' ? -1 : 1)) event.preventDefault();
    return;
  }
  if (event.key === 'Enter' && event.target.closest?.('#stage-bubble button, #stage-bubble a')) return;
  if (event.key === 'Enter' && !state?.menu.choices.length &&
      event.target.closest?.('button:not([data-key]), a')) return;
  if (event.key === 'Enter' && event.target.closest?.('#stage-choices button')) return;
  const handlers = {
    escape: () => {
      if (state?.menu.kind === 'echo') pressKey('center',3);
      else if (state?.menu.choices.length) pressKey('center',state.menu.choices.length - 1);
    },
    b: () => {
      const root = document.documentElement;
      if (!root.classList.contains('projection') || !state || state.menu.kind === 'room') return;
      const black = root.classList.toggle('black-backdrop');
      render(state);
      inform(black ? '黑底投影 · 按 B 恢复场景' : '已显示场景');
    },
    t: () => action('trip'), g: toggleProjection, '1': () => action('pat'), '2': () => action('feed'),
    '3': () => action('play'), '4': () => action('sleep'), '5': () => action('focus'),
    arrowleft: () => pressKey('left'), arrowright: () => pressKey('right'), enter: () => pressKey('center'),
    a: () => gesture('left'), arrowdown: () => gesture('both'), d: () => gesture('right'),
  };
  const handle = handlers[event.key.toLowerCase()];
  if (handle) {
    event.preventDefault();
    if (!event.repeat) handle();
  }
});

display.show('idle');
display.loadClips();
poll();
