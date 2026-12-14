/**
 * Post Manage Menu (Edit / Cancel / Delete) Tests
 *
 * Verifies:
 * 1. Only leaders of a server-backed post's club can manage it.
 * 2. The edit form sends only changed, trimmed fields.
 * 3. Template invariants: the card renders one Manage menu instead of the old
 *    stacked buttons, and no leaf component opens its own <Modal>.
 */

import { describe, it } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';

import { canManagePost } from '@/components/post-manage-menu';
import { buildPostTextChanges, POST_EDIT_LIMITS } from '@/components/post-edit-form';

const SERVER_ID = '3f2b8c1e-9a4d-4e7b-8c21-5d6e7f8a9b0c';
const readSource = (relative: string) =>
  fs.readFileSync(path.resolve(__dirname, '../src/components', relative), 'utf-8');

describe('Post Manage Menu', () => {
  describe('canManagePost', () => {
    const leaderOf = (id: string) => id === 'chess-club';

    it('allows a leader to manage a server-backed post of their club', () => {
      assert.strictEqual(canManagePost({ id: SERVER_ID, clubId: 'chess-club' }, leaderOf), true);
    });

    it('rejects posts from clubs the student does not lead', () => {
      assert.strictEqual(canManagePost({ id: SERVER_ID, clubId: 'ski-club' }, leaderOf), false);
    });

    it('rejects local (non-UUID) posts and posts without a club', () => {
      assert.strictEqual(canManagePost({ id: 'local-123', clubId: 'chess-club' }, leaderOf), false);
      assert.strictEqual(canManagePost({ id: SERVER_ID, clubId: undefined }, leaderOf), false);
    });
  });

  describe('buildPostTextChanges', () => {
    const original = { headline: 'Chess Night', body: 'Bring a board', when: 'Fri 7 PM', where: undefined };

    it('returns no changes for an untouched draft', () => {
      const changes = buildPostTextChanges(original, {
        headline: 'Chess Night', body: 'Bring a board', whenText: 'Fri 7 PM', whereText: '',
      });
      assert.deepStrictEqual(changes, {});
    });

    it('sends only changed fields, trimmed', () => {
      const changes = buildPostTextChanges(original, {
        headline: 'Chess Night', body: 'Bring a board', whenText: 'Fri 7 PM', whereText: '  Commons  ',
      });
      assert.deepStrictEqual(changes, { whereText: 'Commons' });
    });

    it('treats clearing an optional field as a change to an empty string', () => {
      const changes = buildPostTextChanges(original, {
        headline: 'Chess Night', body: 'Bring a board', whenText: '', whereText: '',
      });
      assert.deepStrictEqual(changes, { whenText: '' });
    });

    it('keeps the established server length limits', () => {
      assert.deepStrictEqual(POST_EDIT_LIMITS, { headline: 50, body: 280, whenText: 160, whereText: 25 });
    });
  });

  describe('Template invariants', () => {
    it('post card renders one PostManageMenu instead of stacked action buttons', () => {
      const card = readSource('post-card.tsx');
      assert.ok(card.includes('<PostManageMenu post={post} />'));
      assert.ok(!card.includes('PostEditButton'));
      assert.ok(!card.includes('PostCancelButton'));
      assert.ok(!card.includes('PostDeleteButton'));
    });

    it('menu, edit form and confirm panel share one ModalDialog with no raw <Modal>', () => {
      const menu = readSource('post-manage-menu.tsx');
      assert.strictEqual(menu.match(/<ModalDialog\b/g)?.length, 1);
      for (const file of ['post-manage-menu.tsx', 'post-edit-form.tsx', 'post-confirm-action.tsx']) {
        // Check the import (not raw text) so doc comments mentioning <Modal> don't trip it.
        assert.ok(
          !/import\s*\{[^}]*\bModal\b[^}]*\}\s*from\s*'react-native'/.test(readSource(file)),
          `${file} must not import a raw react-native Modal`
        );
      }
      // Leaf panels are content only; they must not open their own dialog.
      assert.ok(!readSource('post-edit-form.tsx').includes('<ModalDialog'));
      assert.ok(!readSource('post-confirm-action.tsx').includes('<ModalDialog'));
    });

    it('pads the shared dialog card, since ModalDialog adds no inner padding', () => {
      const menu = readSource('post-manage-menu.tsx');
      const dialogStyle = menu.match(/dialog: \{([\s\S]*?)\},/);
      assert.ok(dialogStyle, 'post-manage-menu must define a dialog card style');
      assert.ok(/\bpadding: DIALOG_PADDING\b/.test(dialogStyle[1]));
      // Menu rows bleed to the card edges by the same amount.
      assert.ok(menu.includes('marginHorizontal: -DIALOG_PADDING'));
    });

    it('toggles the status row: Restore for canceled posts, Mark as canceled otherwise', () => {
      const menu = readSource('post-manage-menu.tsx');
      assert.ok(/post\.isCancelled \?[\s\S]*?label="Restore post"[\s\S]*?:[\s\S]*?label="Mark as canceled"/.test(menu));
      // Restoring is non-destructive, so its confirm button must not be red.
      assert.ok(/title="Restore post\?"[\s\S]*?confirmVariant="primary"/.test(menu));
      assert.ok(menu.includes('restorePost(post.id)'));
    });
  });
});
