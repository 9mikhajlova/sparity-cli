#!/usr/bin/env node
import { resolve } from 'node:path';
import { parseStream, ParseError, summarize } from './parser.ts';
import type { ParsedRecord } from './parser.ts';

interface Options {
  file: string;
  event?: string;
  field?: string;
  limit?: number;
  count: boolean;
  json: boolean;
  strict: boolean;
}

const USAGE = [
  'usage: sparity <stream.log> [options]',
  '',
  'options:',
  '  --event <name>   keep only records with this event name',
  '  --field <name>   keep only records that contain this field',
  '  --limit <n>      stop after n matching records',
  '  --count          print event counts instead of records',
  '  --json           print records as JSON lines',
  '  --strict         exit 1 on the first malformed line',
  '  -h, --help       show this message',
].join('\n');

function usageError(message: string): never {
  process.stderr.write(`sparity: ${message}\n\n${USAGE}\n`);
  process.exit(2);
}

function parseArgs(argv: string[]): Options | null {
  const options: Options = { file: '', count: false, json: false, strict: false };
  const positional: string[] = [];
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '-h' || arg === '--help') return null;
    if (arg === '--count') {
      options.count = true;
      continue;
    }
    if (arg === '--json') {
      options.json = true;
      continue;
    }
    if (arg === '--strict') {
      options.strict = true;
      continue;
    }
    if (arg === '--event' || arg === '--field' || arg === '--limit') {
      const value = argv[index + 1];
      if (value === undefined || value.startsWith('--')) {
        usageError(`${arg} needs a value`);
      }
      index += 1;
      if (arg === '--event') {
        options.event = value;
      } else if (arg === '--field') {
        options.field = value;
      } else {
        const parsed = Number(value);
        if (!Number.isInteger(parsed) || parsed <= 0) {
          usageError('--limit must be a positive integer');
        }
        options.limit = parsed;
      }
      continue;
    }
    if (arg.startsWith('-')) usageError(`unknown flag ${arg}`);
    positional.push(arg);
  }
  if (positional.length === 0) usageError('missing log file');
  options.file = positional[0];
  return options;
}

async function main(argv: string[]): Promise<number> {
  const options = parseArgs(argv);
  if (options === null) {
    process.stdout.write(`${USAGE}\n`);
    return 0;
  }
  const records: ParsedRecord[] = [];
  try {
    const stream = parseStream(resolve(options.file), {
      event: options.event,
      field: options.field,
      limit: options.limit,
      strict: options.strict,
    });
    for await (const record of stream) {
      records.push(record);
    }
  } catch (error) {
    if (error instanceof ParseError) {
      process.stderr.write(`sparity: ${error.message}\n`);
      return 1;
    }
    throw error;
  }
  if (options.count) {
    const summary = summarize(records);
    for (const name of Object.keys(summary.events).sort()) {
      process.stdout.write(`${name}\t${summary.events[name]}\n`);
    }
    process.stdout.write(`total\t${summary.total}\n`);
    return 0;
  }
  for (const record of records) {
    if (options.json) {
      const payload = {
        line: record.line,
        event: record.event,
        id: record.id,
        fields: record.fields,
      };
      process.stdout.write(`${JSON.stringify(payload)}\n`);
    } else {
      process.stdout.write(`${record.line}\t${record.event}\t${JSON.stringify(record.fields)}\n`);
    }
  }
  return 0;
}

const code = await main(process.argv.slice(2));
process.exit(code);
