import test from 'node:test';
import assert from 'node:assert/strict';
import { parseLine } from '../src/parser.ts';

test('keeps numeric ids as strings', () => {
  const record = parseLine(1, '{"event":"delta","id":42}');
  assert.ok(record);
  assert.equal(record.id, '42');
});

test('stores scalar payloads under value', () => {
  const record = parseLine(2, 'delta: 3.5');
  assert.ok(record);
  assert.deepEqual(record.fields, { value: 3.5 });
});

test('keeps boolean payloads typed', () => {
  const record = parseLine(3, 'done: true');
  assert.ok(record);
  assert.deepEqual(record.fields, { value: true });
});
