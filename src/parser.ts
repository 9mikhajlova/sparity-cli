import { createReadStream } from 'node:fs';
import { createInterface } from 'node:readline';

export interface ParsedRecord {
  line: number;
  event: string;
  id: string | null;
  fields: Record<string, unknown>;
  raw: string;
}

export class ParseError extends Error {
  line: number;
  reason: string;

  constructor(line: number, reason: string) {
    super(`line ${line}: ${reason}`);
    this.name = 'ParseError';
    this.line = line;
    this.reason = reason;
  }
}

export function coercePayload(value: string): Record<string, unknown> {
  const trimmed = value.trim();
  if (trimmed.length === 0) return {};
  if (trimmed.startsWith('{') || trimmed.startsWith('[') || trimmed === 'null') {
    try {
      const decoded = JSON.parse(trimmed) as unknown;
      if (typeof decoded === 'object' && decoded !== null && !Array.isArray(decoded)) {
        return decoded as Record<string, unknown>;
      }
      return { value: decoded };
    } catch {
      return { text: trimmed };
    }
  }
  if (trimmed === 'true' || trimmed === 'false') {
    return { value: trimmed === 'true' };
  }
  const numeric = Number(trimmed);
  if (Number.isFinite(numeric)) return { value: numeric };
  return { text: trimmed };
}

export function parseLine(line: number, text: string): ParsedRecord | null {
  const trimmed = text.trim();
  if (trimmed.length === 0 || trimmed.startsWith('#')) return null;
  let event = 'unknown';
  let id: string | null = null;
  let fields: Record<string, unknown> = {};
  if (trimmed.startsWith('{')) {
    let decoded: unknown;
    try {
      decoded = JSON.parse(trimmed);
    } catch {
      throw new ParseError(line, 'invalid json');
    }
    if (typeof decoded !== 'object' || decoded === null || Array.isArray(decoded)) {
      throw new ParseError(line, 'expected object');
    }
    const obj = decoded as Record<string, unknown>;
    const label = obj['event'] ?? obj['type'];
    if (typeof label === 'string' && label.length > 0) {
      event = label;
    }
    const rawId = obj['id'];
    if (typeof rawId === 'string') {
      id = rawId;
    } else if (typeof rawId === 'number') {
      id = String(rawId);
    }
    for (const [key, value] of Object.entries(obj)) {
      if (key === 'event' || key === 'type' || key === 'id') continue;
      fields[key] = value;
    }
  } else {
    const sep = trimmed.indexOf(':');
    if (sep <= 0) throw new ParseError(line, 'missing separator');
    event = trimmed.slice(0, sep).trim();
    fields = coercePayload(trimmed.slice(sep + 1));
  }
  if (event.length === 0) throw new ParseError(line, 'empty event name');
  return { line, event, id, fields, raw: trimmed };
}

export interface StreamOptions {
  event?: string;
  field?: string;
  limit?: number;
  strict?: boolean;
}

export async function* parseStream(
  path: string,
  options: StreamOptions = {},
): AsyncGenerator<ParsedRecord> {
  const input = createInterface({
    input: createReadStream(path, { encoding: 'utf8' }),
    crlfDelay: Infinity,
  });
  let line = 0;
  let emitted = 0;
  try {
    for await (const text of input) {
      line += 1;
      let record: ParsedRecord | null;
      try {
        record = parseLine(line, text);
      } catch (error) {
        if (options.strict) throw error;
        continue;
      }
      if (record === null) continue;
      if (options.event !== undefined && record.event !== options.event) continue;
      if (options.field !== undefined && !(options.field in record.fields)) continue;
      yield record;
      emitted += 1;
      if (options.limit !== undefined && emitted >= options.limit) break;
    }
  } finally {
    input.close();
  }
}

export interface Summary {
  total: number;
  events: Record<string, number>;
}

export function summarize(records: ParsedRecord[]): Summary {
  const events: Record<string, number> = {};
  for (const record of records) {
    events[record.event] = (events[record.event] ?? 0) + 1;
  }
  return { total: records.length, events };
}
