import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import manifest from '../public/animations/manifest.json' with {type:'json'};
import {StageMovement} from '../show/movement.js';

test('center to either side runs out, then holds on the matching peek loop', () => {
  for (const side of ['left', 'right']) {
    const movement = new StageMovement(manifest.movement);
    assert.equal(movement.request(side), `whitefox-run-${side}`);
    assert.equal(movement.complete(`whitefox-run-${side}`), `whitefox-side-${side}`);
    assert.equal(movement.complete(`whitefox-run-${side}`), `whitefox-side-${side}`);
  }
});

test('returning from either side finishes centered without a smooth slide', () => {
  for (const side of ['left', 'right']) {
    const movement = new StageMovement(manifest.movement);
    movement.request(side);
    movement.complete(`whitefox-run-${side}`);
    assert.equal(movement.request('center'), `whitefox-return-${side}`);
    assert.equal(movement.complete(`whitefox-return-${side}`), '');
    assert.equal(movement.position, 'center');
  }
});

test('a change to the opposite side queues a return before the next run', () => {
  const movement = new StageMovement(manifest.movement);
  movement.request('left');
  assert.equal(movement.request('right'), 'whitefox-run-left');
  assert.equal(movement.complete('whitefox-run-left'), 'whitefox-return-left');
  assert.equal(movement.complete('whitefox-return-left'), 'whitefox-run-right');
  assert.equal(movement.complete('whitefox-run-right'), 'whitefox-side-right');
});

test('retargeting during a run replaces only its pending route', () => {
  const movement = new StageMovement(manifest.movement);
  movement.request('left');
  movement.request('right');
  movement.request('center');
  assert.equal(movement.complete('whitefox-run-left'), 'whitefox-return-left');
  assert.equal(movement.complete('whitefox-return-left'), '');
  assert.equal(movement.position, 'center');
});

test('an idle side position resumes its edge loop after another pose was shown', () => {
  const movement = new StageMovement(manifest.movement);
  movement.snap('left');
  assert.equal(movement.request('left'), 'whitefox-side-left');
});

test('all directional clips share one calibrated frame size and anchor', () => {
  const names = ['left', 'right'].flatMap(side => [
    `whitefox-run-${side}.webm`, `whitefox-side-${side}.webm`, `whitefox-return-${side}.webm`,
  ]);
  const anchor = manifest.anchors[names[0]];
  for (const name of names) {
    assert.ok(fs.existsSync(new URL(`../public/animations/${name}`, import.meta.url)));
    assert.deepEqual(manifest.anchors[name], anchor, `${name} keeps the same foot line and scale`);
  }
  for (const side of ['left','right']) {
    for (const alias of Object.values(manifest.movement[side]))
      assert.equal(manifest.clips[alias], `${alias}.webm`);
  }
});
