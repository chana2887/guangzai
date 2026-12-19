export const VERSION = '16.0.0';
export const ACTION_COOLDOWNS = Object.freeze({ pat: 4_000, feed: 6_000, play: 20_000, sleep: 1_000, focus: 1_000 });
export const NEED_DECAY_PER_HOUR = Object.freeze({ fullness: 3, energy: 2.5, company: 3.5 });
export const MODES = Object.freeze(['demo', 'life']);
export const MODE_LABELS = Object.freeze({ demo: '游园会体验', life: '日常养成' });
export const STORY_REWARD = Object.freeze({ xp: 18, bond: 12 });
export const TALENTS = Object.freeze({
  pursuit: { name: '追光', best: 3, action: 'play', xp: 2, bond: 0 },
  listening: { name: '倾听', best: 5, action: 'focus_done', xp: 0, bond: 3 },
});
