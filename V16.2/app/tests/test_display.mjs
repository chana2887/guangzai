import assert from 'node:assert/strict';
import test from 'node:test';
import { Display } from '../public/js/display.js';

class Video extends EventTarget {
  hidden = true;
  paused = true;
  readyState = 4;
  ended = false;
  classList = { add() {}, remove() {} };
  frame = null;

  async play() { this.paused = false; }

  pause() {
    this.paused = true;
    this.dispatchEvent(new Event('pause'));
  }

  requestVideoFrameCallback(callback) {
    this.frame = callback;
    return 1;
  }

  cancelVideoFrameCallback() { this.frame = null; }
}

function fixture() {
  globalThis.document = new EventTarget();
  globalThis.document.hidden = false;
  globalThis.window = new EventTarget();
  globalThis.window.matchMedia = () => ({ matches: true });
  globalThis.IntersectionObserver = class { observe() {} };
  const optics = new EventTarget();
  optics.style = { setProperty() {} };
  optics.dataset = {};
  const form = new EventTarget();
  form.elements = Object.assign([], {
    flipX: {}, flipY: {}, rotation: { value: 0 },
    x: { value: 0 }, y: { value: 0 }, scale: { value: 100 },
  });
  const character = new EventTarget();
  character.hidden = false;
  character.getAttribute = () => character.src;
  const sceneArt = new EventTarget();
  sceneArt.getAttribute = () => sceneArt.src;
  sceneArt.removeAttribute = () => { sceneArt.src = ''; };
  const videos = [new Video(), new Video()];
  const display = new Display({
    optics, character, videos, form, sceneArt,
  });
  display.clips = { idle: 'idle.webm', play: 'play.webm', sleep: 'sleep.webm' };
  return { display, character, videos };
}

async function firstFrame(video) {
  await Promise.resolve();
  video.frame();
}

test('keeps a still or the outgoing video until the first usable frame', async () => {
  const { display, character, videos: [idle, action] } = fixture();
  display.show('idle');
  assert.equal(character.hidden, false);
  await firstFrame(idle);
  assert.equal(character.hidden, true);

  display.show('play');
  assert.equal(idle.hidden, false);
  assert.equal(idle.paused, false);
  await firstFrame(action);
  assert.equal(action.hidden, false);
  assert.equal(idle.hidden, true);
  assert.equal(display.activeVideo, action);
});

test('restores the still on an unexpected pause and resumes when a frame arrives', async () => {
  const { display, character, videos: [idle] } = fixture();
  display.show('idle');
  await firstFrame(idle);
  idle.pause();
  assert.equal(character.hidden, false);
  assert.equal(display.activeVideo, null);
  await firstFrame(idle);
  assert.equal(character.hidden, true);
  assert.equal(display.activeVideo, idle);
});

test('a superseded frame cannot replace the current still during rapid switching', async () => {
  const { display, character, videos: [video] } = fixture();
  display.show('idle');
  await Promise.resolve();
  const staleFrame = video.frame;

  display.show('play');
  staleFrame();
  assert.equal(character.hidden, false);
  await firstFrame(video);
  assert.equal(display.activeVideo.src, '/animations/play.webm');
});

test('retains the final pose on a normal end without replaying the animation', async () => {
  const { display, character, videos: [sleep] } = fixture();
  display.show('sleep');
  await firstFrame(sleep);
  sleep.ended = true;
  sleep.pause();
  assert.equal(display.activeVideo, sleep);
  assert.equal(character.hidden, true);
});

test('reports only the active one-shot end so a queued movement can continue', async () => {
  const {display, videos:[first,second]}=fixture();
  display.clips['whitefox-run-left']='whitefox-run-left.webm';
  display.clips.idle='idle.webm';
  const completed=[];
  display.onClipEnd=clip=>completed.push(clip);
  display.show('whitefox-run-left');
  await firstFrame(first);
  first.ended=true;
  first.dispatchEvent(new Event('ended'));
  assert.deepEqual(completed,['whitefox-run-left.webm']);
  display.show('idle');
  await firstFrame(second);
  first.dispatchEvent(new Event('ended'));
  assert.deepEqual(completed,['whitefox-run-left.webm']);
});

test('a video with no first frame times out to the still instead of covering it', async () => {
  const { display, character, videos: [video] } = fixture();
  display.show('idle');
  await new Promise((resolve) => setTimeout(resolve, 3100));
  assert.equal(character.hidden, false);
  assert.equal(video.hidden, true);
  assert.equal(video.paused, true);
});

test('equipped outfits keep their look direction and fall back to their own idle and poster', async () => {
  const { display, character, videos: [first, second] } = fixture();
  display.outfits.set('forest', {
    clips: { idle: 'forest-idle.webm', 'look-right': 'forest-right.webm' },
    poster: 'forest-poster.png',
  });
  display.show('look', 'right', { room: 'plain', outfit: 'forest' });
  await firstFrame(first);
  assert.equal(first.src, '/animations/forest-right.webm');
  display.show('play');
  await firstFrame(second);
  assert.equal(second.src, '/animations/forest-idle.webm');
  assert.equal(second.loop, true);
  assert.equal(character.src, '/animations/forest-poster.png');
});

test('scenes use transparent video and keep the backdrop if an animation is missing', async () => {
  const { display, character, videos: [video] } = fixture();
  display.scenes = { study: 'scene-study.webp' };
  display.transparent.add('idle.webm');
  display.show('idle');
  await firstFrame(video);
  display.show('idle', '', { room: 'study', outfit: 'plain' });
  assert.equal(character.hidden, false);
  assert.equal(character.src, '/animations/fox-idle-alpha.png');
  assert.equal(video.src, '/animations/idle.webm');
  await firstFrame(video);
  display.fallback('idle.webm');
  assert.equal(character.hidden, false);
  assert.equal(video.hidden, true);
  assert.equal(display.sceneArt.src, '/animations/scene-study.webp');
});

test('replay a new event that reuses the current clip, but never rewind during polling', async () => {
  const {display, videos: [video]} = fixture();
  display.show('play', '', undefined, 'first');
  await firstFrame(video);
  video.currentTime = 1.7;
  display.show('play', '', undefined, 'first');
  assert.equal(video.currentTime, 1.7);
  display.show('play', '', undefined, 'second');
  assert.equal(video.currentTime, 0);
  assert.equal(display.activeVideo, video);
});

test('dressed gestures sharing one file restart even when their labels differ', async () => {
  const {display, videos:[video]} = fixture();
  display.outfits.set('test', {clips:{ idle:'idle.webm', pat:'hop.webm', happy:'hop.webm' }});
  display.show('pat','',{room:'plain',outfit:'test'},'pat-1');
  await firstFrame(video);
  video.currentTime = 2;
  display.show('happy','',undefined,'happy-2');
  assert.equal(video.currentTime, 0);
  assert.equal(display.activeVideo, video);
});

test('mirrors the floor LCD vertically and applies shared calibration', () => {
  const { display } = fixture();
  display.form.elements.grid = {};
  const props = new Map();
  display.optics.style.setProperty = (name, value) => props.set(name, value);
  const options = { x: -5, y: 8, rotation: 90, scale: 90, flipX: false, flipY: true, grid: true };
  display.loadOptics(options);
  assert.equal(props.get('--scale-x'), 0.9);
  assert.equal(props.get('--scale-y'), -0.9);
  assert.equal(props.get('--move-x'), '-5%');
  assert.equal(props.get('--rotation'), '90deg');
  assert.equal(display.optics.dataset.grid, 'true');
  let sent;
  display.onOpticsChange = next => { sent = next; };
  display.applyOptics(true);
  assert.deepEqual(sent, options);
});

for (const dir of ['left', 'right']) test('side loop survives repeated buffer waits on '+dir, async () => {
  const {display,character,videos:[v]}=fixture();
  const name='whitefox-side-'+dir;
  display.clips[name]=name+'.webm';
  display.show(name);
  await firstFrame(v);
  for(let i=0;i<10;i++){
    v.readyState=1;
    v.dispatchEvent(new Event('waiting'));
    assert.equal(display.activeVideo,v);
    assert.equal(character.hidden,true);
    assert.equal(v.paused,false);
    assert.equal(v.loop,true);
    v.readyState=4;
    v.dispatchEvent(new Event('playing'));
  }
});
