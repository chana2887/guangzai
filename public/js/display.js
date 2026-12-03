const OPTICS_KEY = 'guangzai.optics.v1';
const ANIMATIONS = '/animations/manifest.json';
const LOOPING = new Set(['idle', 'focus', 'bored', 'think']);
const IDLE_MOTIONS = {
  idle_glance: 'idle', idle_lean: 'idle', idle_hop: 'idle',
  sleep_shift: 'sleep', focus_stretch: 'focus',
};
const ONE_SHOTS = new Set([
  'pat', 'feed', 'play', 'happy', 'sad', 'sleep', 'look', 'look-left', 'look-right',
  'wave', 'wave-left', 'wave-right', 'focus_invite',
  ...Object.keys(IDLE_MOTIONS),
]);
const CLIP_NAME = /^[a-zA-Z0-9_-]+\.(mp4|webm)$/;
const IMAGE_NAME = /^[a-zA-Z0-9_-]+\.(png|webp)$/;

function readClips(clips) {
  return Object.fromEntries(Object.entries(clips || {}).filter(([name, clip]) =>
    (LOOPING.has(name) || ONE_SHOTS.has(name)) && typeof clip === 'string' && CLIP_NAME.test(clip)
  ));
}

export class Display {
  constructor({ optics, character, videos, form, decor, sceneArt, lampArt, booksArt }) {
    this.optics = optics;
    this.character = character;
    this.videos = videos;
    this.activeVideo = null;
    this.loadingVideo = null;
    this.outgoingVideo = null;
    this.crossfade = null;
    this.form = form;
    this.decor = decor;
    this.roomImages = { scene: sceneArt, lamp: lampArt, books: booksArt };
    this.clips = {};
    this.scarfClips = {};
    this.studyArt = {};
    this.failed = new Set();
    this.scene = { state: 'idle', direction: '' };
    this.appearance = { room: 'plain', outfit: 'plain' };
    this.source = '';
    this.loadOptics();
    form.addEventListener('input', () => this.applyOptics());
    form.addEventListener('reset', () => setTimeout(() => this.applyOptics(), 0));
    window.addEventListener('storage', (event) => {
      if (event.key === OPTICS_KEY && event.newValue) this.loadOptics();
    });
    for (const video of videos) {
      video.addEventListener('playing', () => {
        if (video !== this.loadingVideo || video.currentSrc !== video.src) return;
        this.loadingVideo = null;
        this.present(video);
      });
      video.addEventListener('error', () => {
        if (video.error && (video === this.loadingVideo ||
            (!this.loadingVideo && video === this.activeVideo))) this.fallback(this.source);
      });
    }
    for (const image of Object.values(this.roomImages)) {
      image.addEventListener('load', () => { image.hidden = !image.hasAttribute('src'); });
      image.addEventListener('error', () => { image.hidden = true; });
    }
  }

  async loadClips() {
    try {
      const response = await fetch(ANIMATIONS, { cache: 'no-cache' });
      if (!response.ok) return;
      const manifest = await response.json();
      this.clips = readClips(manifest.clips);
      this.scarfClips = readClips(manifest.outfits?.scarf);
      const study = manifest.scenes?.study;
      this.studyArt = typeof study === 'string' ? { scene: study } : (study || {});
      this.show(this.scene.state, this.scene.direction);
    } catch (error) {
      console.warn('动画配置读取失败', error.message);
    }
  }

  show(state, direction = '', appearance = this.appearance) {
    this.scene = { state, direction };
    this.appearance = appearance;
    this.updateRoom(appearance.room);
    const directional = direction && `${state}-${direction}`;
    const scarf = appearance.outfit === 'scarf' ? this.scarfClips : {};
    const requested = [scarf[directional], scarf[state], this.clips[directional], this.clips[state]]
      .find((clip) => clip && !this.failed.has(clip));
    this.play(requested || this.baseClip(state, scarf), !requested || LOOPING.has(state));
  }

  updateRoom(room) {
    this.decor.dataset.room = room;
    for (const [kind, image] of Object.entries(this.roomImages)) {
      const filename = this.studyArt[kind];
      const url = room === 'study' && typeof filename === 'string' && IMAGE_NAME.test(filename)
        ? `/animations/${filename}` : '';
      if ((image.getAttribute('src') || '') === url) continue;
      image.hidden = true;
      if (url) image.src = url;
      else image.removeAttribute('src');
    }
  }

  baseClip(state, outfit) {
    const base = IDLE_MOTIONS[state];
    return [outfit[base], this.clips[base], outfit.idle, this.clips.idle]
      .find((clip) => clip && !this.failed.has(clip));
  }

  fallback(clip) {
    this.failed.add(clip);
    this.show(this.scene.state, this.scene.direction);
  }

  present(video) {
    this.outgoingVideo = this.activeVideo;
    this.outgoingVideo?.pause();
    this.outgoingVideo?.classList.remove('is-front');
    this.activeVideo = video;
    video.classList.add('is-front');
    video.hidden = false;
    this.character.hidden = true;
    if (!this.outgoingVideo || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.finishTransition();
      return;
    }
    this.crossfade = video.animate({ opacity: [0, 1] }, { duration: 140, easing: 'ease-out' });
    this.crossfade.onfinish = () => this.finishTransition();
  }

  finishTransition() {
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

  play(clip, loop) {
    const filename = clip || '';
    if (filename === this.source) {
      const video = this.loadingVideo || this.activeVideo;
      if (video) video.loop = loop;
      return;
    }
    this.finishTransition();
    this.loadingVideo?.pause();
    this.loadingVideo = null;
    this.source = filename;
    if (!clip) {
      for (const video of this.videos) {
        video.pause();
        video.hidden = true;
        video.classList.remove('is-front');
        video.removeAttribute('src');
        video.load();
      }
      this.activeVideo = null;
      this.character.hidden = false;
      return;
    }
    const url = `/animations/${clip}`;
    const video = this.videos.find((item) => item !== this.activeVideo);
    this.loadingVideo = video;
    video.loop = loop;
    video.src = url;
    video.play().catch((error) => {
      if (error.name === 'AbortError' || this.loadingVideo !== video || this.source !== clip) return;
      this.fallback(clip);
    });
  }

  loadOptics() {
    try {
      const saved = JSON.parse(localStorage.getItem(OPTICS_KEY) || '{}');
      for (const input of this.form.elements) {
        if (!Object.hasOwn(saved, input.name)) continue;
        if (input.type === 'checkbox') input.checked = saved[input.name] === true;
        else input.value = saved[input.name];
      }
    } catch { /* Defaults also work in private browsing. */ }
    this.applyOptics();
  }

  applyOptics() {
    const { flipX, flipY, rotation, x, y, scale } = this.form.elements;
    const zoom = Number(scale.value) / 100;
    const style = this.optics.style;
    style.setProperty('--scale-x', zoom * (flipX.checked ? -1 : 1));
    style.setProperty('--scale-y', zoom * (flipY.checked ? -1 : 1));
    style.setProperty('--move-x', `${x.value}%`);
    style.setProperty('--move-y', `${y.value}%`);
    style.setProperty('--rotation', `${Number(rotation.value)}deg`);
    try {
      localStorage.setItem(OPTICS_KEY, JSON.stringify({
        flipX: flipX.checked, flipY: flipY.checked, rotation: rotation.value,
        x: x.value, y: y.value, scale: scale.value,
      }));
    } catch { /* Keep this session's calibration. */ }
  }
}
