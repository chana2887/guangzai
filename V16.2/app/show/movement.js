const sideOf = (value) => value === 'left' || value === 'right' ? value : 'center';

function destination(clip, clips) {
  for (const side of ['left', 'right']) {
    if (clip === clips[side].out || clip === clips[side].hold) return side;
    if (clip === clips[side].return) return 'center';
  }
  return null;
}

function isOneShot(clip, clips) {
  return ['left', 'right'].some(side => clip === clips[side].out || clip === clips[side].return);
}

function route(from, to, clips) {
  if (from === to) return [];
  if (from === 'center') return [clips[to].out];
  if (to === 'center') return [clips[from].return];
  return [clips[from].return, clips[to].out];
}

// Side changes use the transparent hop/return clips instead of sliding the
// whole character canvas. A destination is held with its looping idle clip.
export class StageMovement {
  constructor(clips) {
    this.clips = clips;
    this.position = 'center';
    this.target = 'center';
    this.clip = '';
    this.queue = [];
    this.revision = 0;
  }

  request(target) {
    const next = sideOf(target);
    if (next === this.target) {
      if (!this.clip && next !== 'center' && this.position === next) {
        this.clip = this.clips[next].hold;
        this.revision++;
      }
      return this.clip;
    }
    this.target = next;

    const afterCurrent = destination(this.clip, this.clips) || this.position;
    this.queue = route(afterCurrent, next, this.clips);
    if (!isOneShot(this.clip, this.clips)) {
      this.position = afterCurrent;
      this.advance();
    }
    return this.clip;
  }

  complete(clip) {
    const name = clip?.replace(/\.webm$/, '');
    if (name !== this.clip || !isOneShot(name, this.clips)) return this.clip;
    this.position = destination(name, this.clips) || this.position;
    this.advance();
    return this.clip;
  }

  snap(target) {
    const next = sideOf(target);
    if (next !== this.position || this.clip || this.queue.length) this.revision++;
    this.position = this.target = next;
    this.clip = '';
    this.queue = [];
    return '';
  }

  advance() {
    if (this.queue.length) {
      this.clip = this.queue.shift();
    } else if (this.target !== this.position) {
      this.queue = route(this.position, this.target, this.clips);
      this.clip = this.queue.shift() || '';
    } else {
      this.clip = this.position === 'center' ? '' : this.clips[this.position].hold;
    }
    this.revision++;
  }
}
