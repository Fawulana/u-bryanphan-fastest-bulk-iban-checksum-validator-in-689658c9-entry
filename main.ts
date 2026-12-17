// Fastest Bulk IBAN Checksum Validator
//
// One pass over the input bytes. Spaces are skipped as they come and
// letters are upper-cased by setting bit 5, which maps exactly A-Z and
// a-z onto 97..122 and nothing else (so '[', '{', '`', '@' and every
// non-ASCII byte fail the letter test, which is a single unsigned
// range check). The first two letters and the two check digits expand
// to exactly six decimal digits, so instead of physically moving them
// to the end, the body (everything from the fifth character on) is
// accumulated as a running remainder and the head is folded in at the
// end: the rearranged number is body * 10^6 + head, and 10^6 mod 97
// = 27, so the line is valid iff (bodyRemainder * 27 + head) % 97
// === 1. The remainder is reduced mod 97 once it passes 1e7: the next
// step multiplies by at most 100, so it stays below 2^30 and V8 keeps
// the whole accumulation in fast small-integer arithmetic (benchmarked
// faster than deferring the reduction into double range, and much
// faster than reducing at every character). Lines that are decided
// early (fewer than two leading letters, a bad character, a 35th
// character) skip straight to the next LF with a plain byte loop,
// which benchmarked faster than Buffer.indexOf at these line lengths
// because it avoids the native call overhead. Answers are written as
// bytes into a preallocated buffer and flushed with a single write.
// The fs import uses require() rather than an import declaration:
// with no package.json beside main.ts, an import makes Node detect
// the module syntax and reparse the file as ESM, which cost about
// 40 ms of whole-process time on the practice example (median of 15
// interleaved runs, twice) -- more than the import plus a
// {"type":"module"} package.json, which still pays ESM loading.

const { readFileSync, writeFileSync, readdirSync } = require('node:fs');

const name = readdirSync('/input')[0];
const raw = readFileSync('/input/' + name);
const n = raw.length;

// Every line ends with an LF, so the inner loops need no
// end-of-buffer checks. If a final line ever lacked its LF, append a
// sentinel LF so that line still gets its answer; the sentinel itself
// starts no extra line because the outer loop only runs while i < n.
const buf = raw[n - 1] === 10 ? raw : Buffer.concat([raw, Buffer.from([10])]);

let out = Buffer.allocUnsafe(n > 1024 ? n : 1024);
let o = 0;

let i = 0;
while (i < n) {
  if (o + 11 > out.length) {
    const bigger = Buffer.allocUnsafe(out.length * 2 + 11);
    out.copy(bigger);
    out = bigger;
  }

  // First non-space character: must be a letter.
  let b = buf[i];
  while (b === 32) b = buf[++i];
  let u = b | 32;
  if (((u - 97) >>> 0) > 25) {
    // XX INVALID
    out[o] = 88; out[o + 1] = 88; out[o + 2] = 32; out[o + 3] = 73;
    out[o + 4] = 78; out[o + 5] = 86; out[o + 6] = 65; out[o + 7] = 76;
    out[o + 8] = 73; out[o + 9] = 68; out[o + 10] = 10;
    o += 11;
    while (buf[i] !== 10) i++;
    i++;
    continue;
  }
  const cc0 = u - 32;
  let head = (u - 87) * 100;

  // Second non-space character: must be a letter.
  b = buf[++i];
  while (b === 32) b = buf[++i];
  u = b | 32;
  if (((u - 97) >>> 0) > 25) {
    out[o] = 88; out[o + 1] = 88; out[o + 2] = 32; out[o + 3] = 73;
    out[o + 4] = 78; out[o + 5] = 86; out[o + 6] = 65; out[o + 7] = 76;
    out[o + 8] = 73; out[o + 9] = 68; out[o + 10] = 10;
    o += 11;
    while (buf[i] !== 10) i++;
    i++;
    continue;
  }
  const cc1 = u - 32;
  head = (head + (u - 87)) * 10;

  // Check digits: positions 3 and 4 must be digits.
  b = buf[++i];
  while (b === 32) b = buf[++i];
  if (b < 48 || b > 57) {
    out[o] = cc0; out[o + 1] = cc1; out[o + 2] = 32; out[o + 3] = 73;
    out[o + 4] = 78; out[o + 5] = 86; out[o + 6] = 65; out[o + 7] = 76;
    out[o + 8] = 73; out[o + 9] = 68; out[o + 10] = 10;
    o += 11;
    while (buf[i] !== 10) i++;
    i++;
    continue;
  }
  head = (head + (b - 48)) * 10;

  b = buf[++i];
  while (b === 32) b = buf[++i];
  if (b < 48 || b > 57) {
    out[o] = cc0; out[o + 1] = cc1; out[o + 2] = 32; out[o + 3] = 73;
    out[o + 4] = 78; out[o + 5] = 86; out[o + 6] = 65; out[o + 7] = 76;
    out[o + 8] = 73; out[o + 9] = 68; out[o + 10] = 10;
    o += 11;
    while (buf[i] !== 10) i++;
    i++;
    continue;
  }
  head += b - 48;
  i++;

  // Body: letters and digits only, total length at most 34.
  let len = 4;
  let rem = 0;
  let bad = false;
  for (;;) {
    b = buf[i++];
    if (b >= 48 && b <= 57) {
      rem = rem * 10 + (b - 48);
      len++;
    } else if (b === 32) {
      continue;
    } else if (b === 10) {
      break;
    } else {
      u = b | 32;
      if (((u - 97) >>> 0) < 26) {
        rem = rem * 100 + (u - 87);
        len++;
      } else {
        bad = true;
        break;
      }
    }
    if (len > 34) {
      bad = true;
      break;
    }
    if (rem > 1e7) rem %= 97;
  }
  if (bad) {
    i--;
    while (buf[i] !== 10) i++;
    i++;
  }

  out[o] = cc0;
  out[o + 1] = cc1;
  out[o + 2] = 32;
  if (!bad && len >= 15 && (rem * 27 + head) % 97 === 1) {
    // VALID
    out[o + 3] = 86; out[o + 4] = 65; out[o + 5] = 76; out[o + 6] = 73;
    out[o + 7] = 68; out[o + 8] = 10;
    o += 9;
  } else {
    // INVALID
    out[o + 3] = 73; out[o + 4] = 78; out[o + 5] = 86; out[o + 6] = 65;
    out[o + 7] = 76; out[o + 8] = 73; out[o + 9] = 68; out[o + 10] = 10;
    o += 11;
  }
}

writeFileSync('/output/' + name.slice(0, -3) + '.out', out.subarray(0, o));
