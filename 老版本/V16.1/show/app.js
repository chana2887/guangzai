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
let storageNoticeShown=false;
let renderedScene = '';
let renderedMenuRevision = -1;
let pendingKeys = null;
let submittingChat = false;
let lastReplySource = '';
let modelReady=false,useModel=false;
if(location.protocol==='http:'&&location.hostname==='127.0.0.1'){
  fetch('/api/ai/status').then(r=>r.json()).then(data=>{modelReady=data.enabled===true}).catch(()=>{});
}
element('ai-toggle').onclick=()=>{
  if(submittingChat||!modelReady||state.profile!=='life')return;
  if(!useModel&&!confirm('启用模型记忆？日常聊天将发送本次输入、近期对话、部分有效记忆和旅程摘要到本机配置的模型服务。可能产生 API 费用。展台始终离线，刷新后关闭。'))return;
  useModel=!useModel;lastReplySource='';render(state);
};
let memoryType = 'facts';
let searchTimer;
let historyRequest = 0;
let noticeTimer;

// Save calibration locally. Only the audience window applies its transform.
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
    const shown = Math.round(Math.min(value, target || 100));
    number.textContent = target ? `${shown}/${target}` : String(shown);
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
  next = stageState(next);
  if (!pendingOptics) display.loadOptics(next.optics);
  if(next.storageWarning&&!storageNoticeShown){storageNoticeShown=true;inform(next.storageWarning)}
  element('open-memory').hidden=next.profile==='demo';
  element('new-guest').hidden=next.profile!=='demo';
  element('ai-toggle').hidden=next.profile!=='life'||!modelReady;
  element('ai-toggle').setAttribute('aria-pressed',String(useModel));
  element('ai-toggle').textContent=useModel?'关闭 AI':'启用 AI';
  if(next.profile==='demo'&&memoryDialog.open)memoryDialog.close();
  element('profile-mode').value=next.profile;
  if(next.menu.kind==='room'&&dark)setBlack(false);
  // An explicit scene selection also exits the optional black backdrop.
  if (next.menu.kind === 'room') document.documentElement.classList.remove('black-backdrop');
  const room = artwork(next);
  const { outfit } = next.appearance;
  let clip = next.foxMotion || next.scene;
  let direction = next.direction;
  if (clip === 'play' && outfit !== 'plain') {
    const t = next.playElapsed;
    clip = t < 2.9 ? 'look' : 'idle_hop';
    direction = t < 1.42 ? 'left' : t < 2.9 ? 'right' : '';
  }
  const gesture = ['look', 'wave'].includes(next.scene) ? next.hardware.event : 0;
  const sceneKey = [clip, direction, gesture, outfit, next.motion, next.echo.side ? next.echo.index : null].join('/');
  if (sceneKey !== renderedScene || room !== display.appearance.room) {
    renderedScene = sceneKey;
    display.show(clip, direction, { room, outfit }, sceneKey);
  }
  element('mood').textContent = next.mood;
  const menu = next.menu;
  const stage = element('stage');
  stage.dataset.menu = menu.kind;
  stage.dataset.game = next.echo.phase || '';
  speech.show(menu.prompt || next.message, menu.source);
  const revisionKey = menu.kind + '/' + menu.revision + '/' + (next.echo.phase || '');
  if (renderedMenuRevision !== revisionKey) {
    renderedMenuRevision = revisionKey;
    const choices = element('stage-choices');
    const signature=JSON.stringify([menu.kind,menu.choices]);
    if(choices.dataset.signature!==signature){
      choices.dataset.signature=signature;
      choices.replaceChildren(...menu.choices.map((label,index)=>{
        const choice=document.createElement('li');
        const button=document.createElement('button');
        button.type='button';button.textContent=label;
        button.dataset.index=String(index);
        button.onclick=()=>command('center',Number(button.dataset.index),Number(choices.dataset.revision));
        choice.append(button);return choice;
      }));
      choices.scrollTop=0;
    }
    choices.dataset.revision=String(menu.revision);
    choices.hidden=!menu.choices.length;
    for(const [index,choice] of [...choices.children].entries()){
      if(index===menu.selected)choice.setAttribute('aria-current','true');
      else choice.removeAttribute('aria-current');
      choice.querySelector('button').disabled=next.echo.phase==='watch'&&index!==3;
    }
    const selected=choices.querySelector('[aria-current]');
    if(selected&&choices.scrollHeight>choices.clientHeight)
      choices.scrollTop=selected.offsetTop-(choices.clientHeight-selected.offsetHeight)/2;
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

  syncStage(next);
  const { zone, target, mode, connected, error } = next.hardware;
  const simulated = mode === 'sim';
  element('simulate').hidden = !simulated;
  element('connection').textContent = reader ? 'USB 已连接' : serialWanted ? '串口中断 · 正在重连' : simulated ? '模拟输入' : connected ? 'ESP32 已连接' : error || '等待 ESP32';
  element('left-light').classList.toggle('on', reader ? ['L','B'].includes(sensorZone()) : zone === 'left' || zone === 'both');
  element('right-light').classList.toggle('on', reader ? ['R','B'].includes(sensorZone()) : zone === 'right' || zone === 'both');
  if (!submittingChat && !lastReplySource) {
    chatStatus.textContent = useModel&&next.profile==='life' ? 'AI 已开启' : '本地对话';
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
  const epoch=inputEpoch;
  const round = state.echo.phase === 'answer' ? state.echo.start : null;
  // Rapid presses from this window follow its last confirmed selection.
  const previous = pendingKeys || Promise.resolve(state.menu.revision);
  const next = previous.then(async (revision) => {
    if (epoch!==inputEpoch||revision === null||pause) return null;
    const body = choice === undefined ? { key, revision } : { key, revision: shownRevision, choice };
    // A tap captured before a re-render can follow a queued tap only in this same round.
    if ((choice === 0 || choice === 2) && shownRevision !== revision &&
        round != null && state.echo.phase === 'answer' && state.echo.start === round) {
      body.revision = revision;
    }
    if (round != null && (state.echo.phase !== 'answer' || state.echo.start !== round)) return null;
    const result = await request('/api/button', { body });

    if(epoch!==inputEpoch)return null;
    if(result.selectedRoom){
      if(game)storyRoom=result.selectedRoom;
      previewDark=null;
    }
    if(result.episode)startShow(result.episode,result.state);
    else render(result.state);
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
  if(!beforeAction(name))return;
  if (name === 'trip' && state?.trip.visiting) {
    element('stage').scrollIntoView({ block:'nearest' });
    return;
  }
  try {
    const minutes = Number(element('focus-minutes').value);
    const result = await request('/api/interact', { body: {
      action:name,minutes,
      temporaryRoom:name==='room'&&game?storyRoom:undefined,
      restoreRoom:name==='room'&&game?state?.appearance.room:undefined
    } });
    if(result.selectedRoom){
      if(game)storyRoom=result.selectedRoom;
      if(previewDark!==null){setBlack(previewDark);previewDark=null}
    }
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
  if(playing())return askExit(()=>chat.requestSubmit(),'退出本局并发送消息吗？','退出并发送');
  endShow();
  submittingChat = true;
  element('send').disabled = true;
  element('profile-mode').disabled=true;
  chatStatus.textContent = '小白狐正在想…';
  chatInput.value = '';
  try {
    const result = await request('/api/chat', { body: { text, ai:useModel&&modelReady }, timeout: 12000 });
    render(result.state);
    lastReplySource = result.source;
    chatStatus.textContent = result.source === 'ai' ? '模型对话' : result.fallback?'模型不可用 · 本地回复':'本地对话';
    element('chat-reply').textContent = result.reply;
    if (memoryDialog.open) loadHistory();
  } catch (error) {
    if (!chatInput.value) chatInput.value = text;
    chatStatus.textContent = error.name === 'TimeoutError' ? '回复超时，请稍后再试' : '对话暂不可用';
  } finally {
    submittingChat = false;
    element('send').disabled = false;
    element('profile-mode').disabled=false;
  }
});

function historyRow(item) {
  const row = document.createElement('li');
  const meta = row.appendChild(document.createElement('time'));
  if (memoryType === 'diary') {
    meta.textContent = item.day || '未注明日期';
  } else {
    const date = new Date((item.updated_at || item.time) * 1000);
    meta.dateTime = date.toISOString();
    const formatted = date.toLocaleString('zh-CN', { dateStyle: 'short', timeStyle: 'short' });
    meta.textContent = `${formatted} · ${item.label}${item.current === 0 ? ' · 已更新或收起' : ''}`;
  }
  if (memoryType === 'facts' && (item.current || element('include-past').checked)) {
    const hide = row.appendChild(document.createElement('button'));
    hide.className = 'archive';
    hide.textContent = item.current ? '收起' : '重新打开';
    hide.title = item.current ? '停止引用，旧记录仍保留在本机' : '将这条事实恢复为当前记忆';
    hide.onclick = async () => {
      hide.disabled = true;
      try {
        await request(item.current ? '/api/archive' : '/api/reopen', { body: { id: item.id }, timeout: 12000 });
        loadHistory();
      } catch {
        hide.disabled = false;
        hide.textContent = '重试';
      }
    };
  }
  row.append(item.display || item.text);
  if (item.kind==='chat'&&item.data?.reply) row.appendChild(document.createElement('p')).textContent = `小白狐 · ${item.data.reply}`;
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
  if(state?.profile==='demo'){inform('展台体验的个人记忆簿已隔离，请切换日常养成查看。');return}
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
    const query = new URLSearchParams({type:memoryType,q:element('memory-search').value.trim(),past:element('include-past').checked?'1':'0'});
    const data = await request('/api/export?'+query, { timeout: 6000 });
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    const download = document.createElement('a');
    download.href = url;
    download.download = `光崽-V16-${memoryType}-记忆.json`;
    download.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  } catch {
    button.textContent = '重试导出';
  } finally {
    button.disabled = false;
  }
});
element('profile-mode').addEventListener('change',async e=>{if(playing()){e.target.value=state.profile;inform('请先结束当前这一局，再切换养成模式。');return}try{endShow();useModel=false;lastReplySource='';chatInput.value='';element('chat-reply').textContent='';element('memory-list').replaceChildren();element('memory-search').value='';historyRequest++;const result=await request('/api/profile',{body:{profile:e.target.value}});render(result.state);inform(e.target.value==='demo'?'已切换展台体验，体验记录独立保存。':'已切换日常养成，个人成长与记忆簿已载入。')}catch{inform('模式切换失败。')}});
element('open-growth').addEventListener('click', () => growthDialog.showModal());
element('open-optics').addEventListener('click', () => opticsDialog.showModal());
element('download-backup').onclick=async()=>{try{const data=await request('/api/backup');const download=(text,name)=>{const url=URL.createObjectURL(new Blob([text],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),5000)};download(data.text,`光崽-V16-${data.profile}-当前备份.json`);if(data.originalText)download(data.originalText,`光崽-V16-${data.profile}-迁移前原件.json`)}catch{inform('存档备份暂不可用。')}};
element('restore-backup').onchange=async e=>{const f=e.target.files?.[0];if(!f)return;try{await request('/api/restore',{body:{text:await f.text()}});inform('个人存档已恢复，刷新后显示。');location.reload()}catch(err){inform(err.message||'备份文件无效。')}finally{e.target.value=''}};
