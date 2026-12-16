import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import Module from 'node:module';
import { join } from 'node:path';
import { describe, it, mock } from 'node:test';

import {
  randomTypingDelay,
  TYPEWRITER_MAX_DELAY_MS,
  TYPEWRITER_MIN_DELAY_MS,
  type TypewriterControls,
} from '../src/hooks/use-typewriter';

type Cell = { value?: unknown; deps?: readonly unknown[]; cleanup?: () => void };

/**
 * Runs the real hook against a minimal React stand-in (state cells, memoized callbacks, effects)
 * so its timer behavior can be stepped with mocked timers, without a renderer.
 */
function loadTypewriter(random: () => number) {
  const React = require('react') as Record<string, unknown>;
  const cells: Cell[] = [];
  let cursor = 0;
  let effects: Array<() => void> = [];
  const cell = (): Cell => cells[cursor++] ?? (cells[cursor - 1] = {});
  const changed = (previous: readonly unknown[] | undefined, next: readonly unknown[]) =>
    !previous || previous.length !== next.length || next.some((value, index) => !Object.is(value, previous[index]));
  const memo = (factory: () => unknown, deps: readonly unknown[]) => {
    const slot = cell();
    if (changed(slot.deps, deps)) { slot.value = factory(); slot.deps = deps; }
    return slot.value;
  };
  const stub = {
    ...React,
    useState: (initial: unknown) => {
      const slot = cell();
      if (!('value' in slot)) slot.value = initial;
      return [slot.value, (value: unknown) => { slot.value = value; }];
    },
    useRef: (initial: unknown) => memo(() => ({ current: initial }), []),
    useCallback: (callback: unknown, deps: readonly unknown[]) => memo(() => callback, deps),
    useEffect: (effect: () => void | (() => void), deps: readonly unknown[]) => {
      const slot = cell();
      if (changed(slot.deps, deps)) {
        slot.deps = deps;
        effects.push(() => { slot.cleanup?.(); slot.cleanup = effect() || undefined; });
      }
    },
  };
  const loader = Module as unknown as { _load: (request: string, ...args: unknown[]) => unknown };
  const originalLoad = loader._load;
  const loadMock = mock.method(loader, '_load', (request: string, ...args: unknown[]) =>
    request === 'react' ? stub : Reflect.apply(originalLoad, loader, [request, ...args]));
  const modulePath = require.resolve('../src/hooks/use-typewriter');
  delete require.cache[modulePath];
  const { useTypewriter } = require(modulePath) as { useTypewriter: (random?: () => number) => TypewriterControls };
  loadMock.mock.restore();

  const render = () => {
    cursor = 0;
    const controls = useTypewriter(random);
    const pending = effects;
    effects = [];
    pending.forEach((run) => run());
    return controls;
  };
  const unmount = () => cells.forEach((slot) => slot.cleanup?.());
  return { render, unmount };
}

describe('randomTypingDelay', () => {
  it('maps the random range onto 300-600 ms', () => {
    assert.equal(TYPEWRITER_MIN_DELAY_MS, 300);
    assert.equal(TYPEWRITER_MAX_DELAY_MS, 600);
    assert.equal(randomTypingDelay(() => 0), 300);
    assert.equal(randomTypingDelay(() => 0.5), 450);
    assert.equal(randomTypingDelay(() => 0.999999), 600);
  });

  it('clamps out-of-range random sources', () => {
    assert.equal(randomTypingDelay(() => -3), 300);
    assert.equal(randomTypingDelay(() => 7), 600);
  });

  it('stays within bounds for the default random source', () => {
    for (let i = 0; i < 500; i++) {
      const delay = randomTypingDelay();
      assert.ok(delay >= 300 && delay <= 600, `delay ${delay} out of range`);
    }
  });
});

describe('useTypewriter', () => {
  it('types one character at a time with randomized gaps, then reports completion', (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    // Gaps alternate 300 ms and 600 ms so both bounds are exercised.
    let flip = false;
    const { render } = loadTypewriter(() => { flip = !flip; return flip ? 0 : 1; });
    const typed: string[] = [];
    let done = 0;

    let controls = render();
    controls.type('AB12', (prefix) => typed.push(prefix), () => { done++; });
    controls = render();
    assert.deepEqual(typed, ['A'], 'first character appears immediately');
    assert.equal(controls.isTyping, true);

    t.mock.timers.tick(299);
    assert.deepEqual(typed, ['A'], 'nothing appears before the 300 ms gap ends');
    t.mock.timers.tick(1);
    assert.deepEqual(typed, ['A', 'AB']);
    t.mock.timers.tick(599);
    assert.deepEqual(typed, ['A', 'AB'], 'the next gap is 600 ms');
    t.mock.timers.tick(1);
    t.mock.timers.tick(300);
    assert.deepEqual(typed, ['A', 'AB', 'AB1', 'AB12']);
    assert.equal(done, 1);
    assert.equal(render().isTyping, false);

    t.mock.timers.tick(5000);
    assert.equal(typed.length, 4, 'no keystrokes after the text is complete');
  });

  it('restarting cancels the previous run, and cancel stops mid-run', (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const { render } = loadTypewriter(() => 0);
    const first: string[] = [];
    const second: string[] = [];

    let controls = render();
    controls.type('XXXX', (prefix) => first.push(prefix));
    t.mock.timers.tick(300);
    controls = render();
    controls.type('YY', (prefix) => second.push(prefix));
    t.mock.timers.tick(5000);
    assert.deepEqual(first, ['X', 'XX'], 'the old run never types again');
    assert.deepEqual(second, ['Y', 'YY']);

    const third: string[] = [];
    controls = render();
    controls.type('ZZZ', (prefix) => third.push(prefix));
    controls = render();
    controls.cancel();
    t.mock.timers.tick(5000);
    assert.deepEqual(third, ['Z']);
    assert.equal(render().isTyping, false);
  });

  it('empty text completes at once, and unmounting clears the pending keystroke', (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const { render, unmount } = loadTypewriter(() => 0);
    const typed: string[] = [];
    let done = false;

    const controls = render();
    controls.type('', (prefix) => typed.push(prefix), () => { done = true; });
    assert.deepEqual(typed, ['']);
    assert.equal(done, true);

    const later: string[] = [];
    render().type('ABC', (prefix) => later.push(prefix));
    unmount();
    t.mock.timers.tick(5000);
    assert.deepEqual(later, ['A']);
  });
});

describe('Claim club Quick Fill uses the typewriter', () => {
  const modal = readFileSync(join(__dirname, '..', 'src', 'components', 'claim-club-modal.tsx'), 'utf8');

  it('types demo codes instead of setting them at once', () => {
    assert.match(modal, /useTypewriter\(\)/);
    assert.match(modal, /typeCode\(clean, setRawCode\)/);
  });

  it('stops typing on manual edits, close, and reopen', () => {
    // Manual change handler, handleClose, and the open-reset effect each cancel the run.
    assert.equal(modal.match(/cancelTyping\(\);/g)?.length, 3);
  });
});
