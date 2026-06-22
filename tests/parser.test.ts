import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseLine, parseStream, summarize, ParseError } from '../src/parser.ts';

test('parses json records', () => {
  const record = parseLine(3, '{"event":"delta","id":"a1","text":"hi"}');
  assert.ok(record);
  assert.equal(record.line, 3);
  assert.equal(record.event, 'delta');
  assert.equal(record.id, 'a1');
  assert.deepEqual(record.fields, { text: 'hi' });
});

test('parses plain event lines', () => {
  const record = parseLine(1, 'delta: {"text":"hi"}');
  assert.ok(record);
  assert.equal(record.event, 'delta');
  assert.deepEqual(record.fields, { text: 'hi' });
});

test('skips blank and comment lines', () => {
  assert.equal(parseLine(1, '   '), null);
  assert.equal(parseLine(2, '# note'), null);
});

test('reports malformed json with line number', () => {
  assert.throws(
    () => parseLine(7, '{"event":'),
    (error: unknown) => {
      assert.ok(error instanceof ParseError);
      assert.equal(error.line, 7);
      return true;
    },
  );
});

test('filters a stream by event and limit', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'sparity-'));
  const file = join(dir, 'stream.log');
  writeFileSync(
    file,
    '# export\ndelta: one\ndone: two\ndelta: three\n',
    'utf8',
  );
  try {
    const seen: string[] = [];
    for await (const record of parseStream(file, { event: 'delta', limit: 1 })) {
      seen.push(record.raw);
    }
    assert.deepEqual(seen, ['delta: one']);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('summarizes event counts', () => {
  const records = [
    { line: 1, event: 'delta', id: null, fields: {}, raw: 'a' },
    { line: 2, event: 'delta', id: null, fields: {}, raw: 'b' },
    { line: 3, event: 'done', id: null, fields: {}, raw: 'c' },
  ];
  const summary = summarize(records);
  assert.equal(summary.total, 3);
  assert.deepEqual(summary.events, { delta: 2, done: 1 });
});
