# sparity-cli

Parse newline-delimited stream logs into structured records. Each line is either a JSON object with an `event` field or a `name: payload` pair, so mixed exports from shell tooling and agent logs read in one pass.

```sh
node --experimental-strip-types src/cli.ts stream.log --event delta
```

Records print as `line<TAB>event<TAB>json`. Use `--count` for per-event totals, `--field` to filter by payload key, and `--limit` to stop early.

Tests run with `node --test --experimental-strip-types tests/`.
