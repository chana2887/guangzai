import {asset} from '../../show/assets.js';
const ANIMATIONS = '/animations/manifest.json';
const FRAME_TIMEOUT_MS = 3000;
const LOOPING = new Set(['idle', 'focus', 'bored', 'think', 'whitefox-idle-calm', 'whitefox-sleep',
  'whitefox-idle-tail', 'whitefox-sleep-loop', 'whitefox-side-left', 'whitefox-side-right']);
const IDLE_MOTIONS = {
  idle_glance: 'idle', idle_lean: 'idle', idle_hop: 'idle',
  sleep_shift: 'sleep', focus_stretch: 'focus', doze: 'idle',
};
const ONE_SHOTS = new Set([
  'pat', 'feed', 'play', 'happy', 'sad', 'sleep', 'wake', 'look', 'look-left', 'look-right',
  'wave', 'wave-left', 'wave-right', 'focus_invite',
  'whitefox-field-intro','whitefox-intro', 'whitefox-grumpy', 'whitefox-play', 'whitefox-pat',
  'whitefox-calm', 'whitefox-hop', 'whitefox-sit', 'whitefox-idle',
  'whitefox-run-left', 'whitefox-run-right', 'whitefox-return-left', 'whitefox-return-right',
  'whitefox-pat-paw', 'whitefox-play-spin', 'whitefox-grumpy-tired', 'whitefox-sleep-intro',
  ...Object.keys(IDLE_MOTIONS),
]);
const CLIP_NAME = /^[a-zA-Z0-9_-]+\.webm$/;
const IMAGE_NAME = /^[a-zA-Z0-9_-]+\.(png|webp)$/;
const DEFAULT_POSTER = 'fox-idle.png';
const ALPHA_POSTER = 'fox-idle-alpha.png';

function readClips(clips) {
  return Object.fromEntries(Object.entries(clips || {}).filter(([name, clip]) =>
    (LOOPING.has(name) || ONE_SHOTS.has(name)) && typeof clip === 'string' && CLIP_NAME.test(clip)
  ));
}

export class Display {
  constructor({ optics, character, videos, form, sceneArt }) {
    this.optics = optics;
    this.character = character;
    this.videos = videos;
    this.activeVideo = null;
    this.loading = null;
    this.outgoingVideo = null;
    this.crossfade = null;
    this.crossfadeOut = null;
    this.lastRetryAt = -Infinity;
    this.form = form;
    this.sceneArt = sceneArt;
    this.clips = {};
    this.loops = LOOPING;
    this.outfits = new Map();
    this.scenes = {};
    this.transparent = new Set();
    this.withBackground = false;
    this.failed = new Set();
    this.scene = { state: 'idle', direction: '' };
    this.appearance = { room: 'plain', outfit: 'plain' };
    this.source = '';
    this.applyOptics();
    form.addEventListener('input', () => this.applyOptics(true));
    form.addEventListener('reset', () => setTimeout(() => this.applyOptics(true), 0));
    character.addEventListener('error', () => {
      const fallback = asset((this.withBackground || this.onFrame) ? ALPHA_POSTER : DEFAULT_POSTER);
      if (character.getAttribute('src') !== fallback) character.src = fallback;
    });
    const resume = () => {
      if (document.hidden) return;
      this.lastRetryAt = -Infinity;
      if (this.activeVideo?.paused && !this.activeVideo.ended) this.recover(this.activeVideo);
      else if (this.activeVideo && this.activeVideo.readyState < 2 && !this.loading)
        this.activeVideo.dispatchEvent(new Event('waiting'));
      if (this.activeVideo || this.loading) return;
      this.show(this.scene.state, this.scene.direction);
    };
    document.addEventListener('visibilitychange', resume);
    optics.addEventListener('pointerdown', resume);
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) resume();
    });
    observer.observe(optics);
    for (const video of videos) {
      video.addEventListener('pause', () => {
        if (video.paused && !video.ended) this.recover(video);
      });
      // Native loops briefly seek with readyState < HAVE_CURRENT_DATA.
      // Keep the last frame visible. Only reload after a real stall.
      let stall;
      const cancelStall = () => { clearTimeout(stall); stall = null; };
      for (const event of ['playing', 'canplay', 'emptied', 'pause', 'error'])
        video.addEventListener(event, cancelStall);
      video.addEventListener('waiting', () => {
        if (video !== this.activeVideo || stall || video.readyState >= 2) return;
        stall = setTimeout(() => {
          stall = null;
          if (video !== this.activeVideo || this.loading || video.readyState >= 2 || document.hidden) return;
          this.play(this.source, video.loop, true);
        }, FRAME_TIMEOUT_MS);
      });
      video.addEventListener('error', () => {
        if (!video.error) return;
        if (video === this.loading?.video) this.fallback(this.loading.clip);
        else if (video === this.activeVideo) {
          this.clearActive();
          if (!this.loading) this.fallback(this.source);
        }
      });
      video.addEventListener('ended', () => {
        if (video !== this.activeVideo || video.loop) return;
        this.onClipEnd?.(video.dataset?.source || this.source);
      });
    }
    sceneArt.addEventListener('load', () => { sceneArt.hidden = !sceneArt.hasAttribute('src'); });
    sceneArt.addEventListener('error', () => { sceneArt.hidden = true; });
  }

  async loadClips(config) {
    try {
      let manifest=config;
      if(!manifest){
      const response = await fetch(ANIMATIONS, { cache: 'no-cache' });
      if (!response.ok) return;
      manifest = await response.json();
      }
      if(manifest.looping)this.loops=new Set(manifest.looping);
      this.clips = readClips(manifest.clips);
      this.outfits = new Map(Object.entries(manifest.outfits || {}).map(([key, outfit]) => [
        key, { clips: readClips(outfit?.clips || outfit), poster: outfit?.poster },
      ]));
      this.scenes = manifest.scenes || {};
      this.transparent = new Set(manifest.transparent || []);
      this.show(this.scene.state, this.scene.direction);
    } catch (error) {
      console.warn('动画配置读取失败', error.message);
    }
  }

  show(state, direction = '', appearance = this.appearance, token = this.token) {
    const fresh = this.token !== token;
    this.token = token;
    this.scene = { state, direction };
    this.appearance = appearance;
    this.updateRoom(appearance.room);
    const directional = direction && `${state}-${direction}`;
    const outfit = this.outfits.get(appearance.outfit);
    const basePoster = typeof outfit?.poster === 'string' && IMAGE_NAME.test(outfit.poster)
      ? outfit.poster : DEFAULT_POSTER;
    const poster = asset((this.withBackground || this.onFrame) ? basePoster.replace(/\.(png|webp)$/, '-alpha.png') : basePoster);
    if (this.character.getAttribute('src') !== poster) this.character.src = poster;
    const dressed = this.availableClip(outfit?.clips[directional], outfit?.clips[state]);
    const dressedIdle = this.availableClip(outfit?.clips.idle);
    const requested = this.availableClip(this.clips[directional], this.clips[state]);
    // Successive gestures can map to the very same file, especially in costume.
    if (fresh && !this.loops.has(state) && !this.loading && this.activeVideo &&
        (dressed || (!dressedIdle && requested)) === this.source) {
      this.activeVideo.currentTime = 0;
      this.activeVideo.play().catch(() => {});
    }
    if (dressed) this.play(dressed, this.loops.has(state));
    else if (dressedIdle) this.play(dressedIdle, true);
    else this.play(requested || this.baseClip(state), !requested || this.loops.has(state));
  }

  updateRoom(room) {
    const filename = this.scenes[room];
    const url = typeof filename === 'string' && IMAGE_NAME.test(filename) ? asset(filename) : '';
    if (this.withBackground !== Boolean(url)) {
      this.withBackground = Boolean(url);
      this.clearLoading();
      this.clearActive();
    }
    this.optics.dataset.room = room;
    const image = this.sceneArt;
    if (!url) {
      image.hidden = true;
      if (image.getAttribute('src')) image.removeAttribute('src');
      return;
    }
    // Keep the previous frame painted while the new background decodes.
    if (image.getAttribute('src') !== url) image.src = url;
    if (image.complete && image.naturalWidth) image.hidden = false;
  }

  availableClip(...clips) {
    for (const clip of clips) {
      if (!clip) continue;
      const path = this.withBackground ? (this.transparent.has(clip) ? clip : null) : clip;
      if (path && !this.failed.has(path)) return path;
    }
  }

  baseClip(state) {
    return this.availableClip(this.clips[IDLE_MOTIONS[state]], this.clips.idle);
  }

  fallback(clip) {
    this.failed.add(clip);
    this.show(this.scene.state, this.scene.direction);
  }

  present(video) {
    const edge=/^whitefox-(run|return|side)-(left|right)\./.exec(this.source);
    if(video.dataset){
      video.dataset.edge=edge?.[2]||'';
      video.dataset.leg=edge?.[1]||'';
    }
    if(video.dataset)video.dataset.source=this.source;
    this.outgoingVideo = this.activeVideo;
    this.activeVideo = video;
    this.outgoingVideo?.pause();
    this.outgoingVideo?.classList.remove('is-front');
    video.classList.remove('is-loading');
    video.classList.add('is-front');
    this.character.hidden = true;
    this.onFrame?.();
    if (this.onFrame || edge || this.outgoingVideo?.dataset?.edge || !this.outgoingVideo || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.finishTransition();
      return;
    }
    this.crossfade = video.animate({ opacity: [0, 1] }, { duration: 140, easing: 'ease-out' });
    if (this.withBackground) {
      this.crossfadeOut = this.outgoingVideo.animate({ opacity: [1, 0] }, { duration: 140, easing: 'ease-out' });
    }
    this.crossfade.onfinish = () => this.finishTransition();
  }

  finishTransition() {
    this.crossfadeOut?.cancel();
    this.crossfadeOut = null;
    if (this.crossfade) {
      this.crossfade.onfinish = null;
      this.crossfade.cancel();
      this.crossfade = null;
    }
    if (this.outgoingVideo) {
      this.outgoingVideo.hidden = true;
      this.outgoingVideo = null;
    }
  }

  clearActive() {
    this.finishTransition();
    const video = this.activeVideo;
    this.activeVideo = null;
    this.character.hidden = false;
    if (video) {
      video.hidden = true;
      video.classList.remove('is-front');
      video.pause();
    }
  }

  recover(video) {
    if (video !== this.activeVideo) return;
    this.clearActive();
    const now = performance.now();
    if (this.loading || document.hidden || now - this.lastRetryAt < FRAME_TIMEOUT_MS) return;
    this.lastRetryAt = now;
    this.show(this.scene.state, this.scene.direction);
  }

  clearLoading() {
    const loading = this.loading;
    this.loading = null;
    if (!loading) return;
    clearTimeout(loading.timeout);
    clearTimeout(loading.probe);
    if (loading.frame !== undefined) loading.video.cancelVideoFrameCallback(loading.frame);
    loading.video.classList.remove('is-loading');
    loading.video.hidden = true;
    loading.video.pause();
  }

  play(clip, loop, retry = false) {
    const filename = clip || '';
    const current = this.loading?.video || this.activeVideo;
    if (!retry && filename === this.source && current) {
      current.loop = loop;
      return;
    }
    if (filename !== this.source) this.lastRetryAt = -Infinity;
    this.finishTransition();
    this.clearLoading();
    this.source = filename;
    if (!clip) {
      this.clearActive();
      return;
    }
    const video = this.videos.find((item) => item !== this.activeVideo);
    const loading = { video, clip };
    this.loading = loading;
    loading.timeout = setTimeout(() => {
      if (this.loading !== loading) return;
      this.clearLoading();
      this.clearActive();
    }, FRAME_TIMEOUT_MS);
    video.classList.add('is-loading');
    video.hidden = false;
    video.loop = loop;
    video.src = asset(clip);
    video.playbackRate = /^whitefox-(run|return)-/.test(clip) ? 1.75 : 1;
    video.play().then(() => {
      if (this.loading !== loading) return;
      const frameReady = () => {
        if (this.loading !== loading || video.paused || video.readyState < 2) return;
        clearTimeout(loading.timeout);
        clearTimeout(loading.probe);
        this.loading = null;
        this.present(video);
      };
      if (this.onFrame && video.readyState >= 2 && video.videoWidth) {
        frameReady();
      } else if (video.requestVideoFrameCallback) {
        loading.frame = video.requestVideoFrameCallback(frameReady);
        // A decoder outside the operator's viewport may be omitted from
        // composition even though it has a frame ready for the second screen.
        if (this.onFrame) loading.probe = setTimeout(frameReady, 180);
      } else {
        frameReady();
      }
    }).catch((error) => {
      if (this.loading !== loading) return;
      if (error.name === 'NotSupportedError') this.fallback(clip);
      else {
        this.clearLoading();
        this.clearActive();
      }
    });
  }

  loadOptics(saved) {
    if (!saved || this.settingsKey === JSON.stringify(saved)) return;
    for (const [name, value] of Object.entries(saved)) {
      const field = this.form.elements[name];
      if (!field) continue;
      if (typeof value === 'boolean') field.checked = value;
      else field.value = value;
    }
    this.applyOptics();
    this.settingsKey = JSON.stringify(saved);
  }

  applyOptics(changed = false) {
    const { flipX, flipY, rotation, x, y, scale, grid } = this.form.elements;
    const zoom = Number(scale.value) / 100;
    const style = this.optics.style;
    style.setProperty('--scale-x', zoom * (flipX.checked ? -1 : 1));
    style.setProperty('--scale-y', zoom * (flipY.checked ? -1 : 1));
    style.setProperty('--move-x', x.value + '%');
    style.setProperty('--move-y', y.value + '%');
    style.setProperty('--rotation', Number(rotation.value) + 'deg');
    this.optics.dataset.grid = String(Boolean(grid?.checked));
    if (changed) {
      this.settingsKey = '';
      this.onOpticsChange?.({
        flipX: flipX.checked, flipY: flipY.checked, grid: Boolean(grid?.checked),
        x: Number(x.value), y: Number(y.value), scale: Number(scale.value),
        rotation: Number(rotation.value),
      });
    }
  }
}
