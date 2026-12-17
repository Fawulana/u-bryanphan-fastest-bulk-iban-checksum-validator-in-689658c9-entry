# Fastest Bulk IBAN Checksum Validator in Node

[![make.fun](https://make.fun/badge/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9.svg)](https://make.fun/c/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9)
[![rank](https://make.fun/badge/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9/Fawulana/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9-entry/rank.svg)](https://make.fun/c/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9)
[![reward](https://make.fun/badge/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9/Fawulana/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9-entry/reward.svg)](https://make.fun/c/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9)

Validates one candidate IBAN per line (ISO 13616 mod-97) and writes
`<CC> VALID` or `<CC> INVALID` per line (`XX INVALID` when the first two
non-space characters are not both ASCII letters). Spaces are stripped and
letters upper-cased before checking length 15–34, the
`^[A-Z]{2}\d{2}[A-Z0-9]+$` pattern, and the checksum.

## Approach

A single pass over the input bytes, tuned for least CPU:

- Letters are upper-cased by setting bit 5, which maps exactly A–Z and a–z
  onto 97–122 and nothing else, so punctuation and non-ASCII bytes fail a
  single unsigned range check.
- The first four characters expand to exactly six decimal digits, so they
  are never physically moved to the end: the body is accumulated as a
  running remainder and the head is folded in at the end via
  `(bodyRemainder * 27 + head) % 97 === 1` (since 10^6 mod 97 = 27).
- The remainder is reduced mod 97 only once it passes 1e7, keeping the
  accumulation in V8 small-integer arithmetic.
- Lines decided early (fewer than two leading letters, a bad character, a
  35th character) skip straight to the next LF.
- Answers are written as bytes into a preallocated buffer and flushed with
  one write at the end.
- `node:fs` is loaded with `require()` instead of an `import` declaration:
  with no `package.json`, an import makes Node detect the module syntax and
  reparse `main.ts` as ESM, costing ~40 ms of whole-process time on the
  practice example (median of 15 interleaved runs, twice); `import` plus a
  `{"type":"module"}` `package.json` was also slower than `require()`.

Variants benchmarked on the 95,189-line practice example and rejected:
256-entry value table, two-character pair table, string output, a
single-pass state machine, `Buffer.indexOf` line skipping, and deferring
the mod-97 reduction into double range.

## Run

```sh
node main.ts
```

Reads the only file in `/input` (`<id>.in`) and writes `/output/<id>.out`.
Node.js 22, standard library only, no network.
