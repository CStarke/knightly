import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

/** Reads a client source file so layout invariants can be checked without rendering native views. */
const source = (relative: string) => readFileSync(join(__dirname, '..', 'src', relative), 'utf8');

describe('Header height parity with and without a back arrow', () => {
  const header = source('components/ui/app-header.tsx');
  const back = source('components/ui/header-back-button.tsx');

  it('pins the left slot to the title line height with no extra margin', () => {
    const titleLine = Number(header.match(/const TITLE_LINE_HEIGHT = (\d+);/)?.[1]);
    assert.equal(titleLine, 34);
    const leftStyle = header.match(/leftContainer: \{([^}]*)\}/)?.[1] ?? '';
    assert.match(leftStyle, /height: TITLE_LINE_HEIGHT/);
    assert.doesNotMatch(leftStyle, /marginBottom|marginTop|paddingVertical/);
    assert.match(header, /lineHeight: TITLE_LINE_HEIGHT/);
  });

  it('keeps the default back button within the title line', () => {
    const size = Number(back.match(/size = (\d+),/)?.[1]);
    const padding = Number(back.match(/backBtn: \{\s*padding: (\d+)/)?.[1]);
    assert.ok(size + padding * 2 <= 34, `back button is ${size + padding * 2}px, taller than the 34px title line`);
  });
});
