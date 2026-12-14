/**
 * Guards against selecting club columns the schema never created.
 * WHY: PostgREST rejects the whole query for one unknown column, which broke
 * membership lookups and therefore post edit / cancel / delete authorization.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('every public club column exists in the clubs table migrations', () => {
  const migrationsDir = path.resolve(__dirname, '../../db/migrations');
  const sql = fs.readdirSync(migrationsDir).sort()
    .map((file) => fs.readFileSync(path.join(migrationsDir, file), 'utf-8')).join('\n');

  // Step 1: Collect columns from CREATE TABLE clubs (...) plus any ALTER TABLE clubs ADD COLUMN.
  const createBlock = sql.match(/CREATE TABLE (?:IF NOT EXISTS )?clubs \(([\s\S]*?)\n\);/);
  assert.ok(createBlock, 'clubs table definition not found');
  const schemaColumns = new Set(
    createBlock[1].split('\n').map((line) => line.trim().match(/^([a-z_]+)\s+[A-Z]/)?.[1]).filter(Boolean)
  );
  for (const match of sql.matchAll(/ALTER TABLE (?:public\.)?clubs\s+ADD COLUMN (?:IF NOT EXISTS )?([a-z_]+)/gi)) {
    schemaColumns.add(match[1]);
  }

  // Step 2: Every selected column must be one of them.
  const dalSource = fs.readFileSync(path.resolve(__dirname, '../../dal/clubs-dal.js'), 'utf-8');
  const listBlock = dalSource.match(/const PUBLIC_CLUB_COLUMNS = \[([\s\S]*?)\]\.join/);
  assert.ok(listBlock, 'PUBLIC_CLUB_COLUMNS not found');
  const selected = [...listBlock[1].matchAll(/'([a-z_]+)'/g)].map((m) => m[1]);
  assert.ok(selected.length > 0);
  for (const column of selected) {
    assert.ok(schemaColumns.has(column), `clubs.${column} is selected but not defined in db/migrations`);
  }
  // follower_count must stay private (non-social invariant).
  assert.ok(!selected.includes('follower_count'));
});
