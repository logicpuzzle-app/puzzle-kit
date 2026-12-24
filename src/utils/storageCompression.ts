import LZString from 'lz-string';

/**
 * Emit the existing lz-string UTF-16 stream. A phrase is its prefix code and
 * one UTF-16 unit, so a lookup does not have to build or hash a growing string.
 * Only used on large snapshots, including synchronous writes during pagehide.
 */
export function compressStorageText(text: string): string {
  // lz-string 1.5 uses a plain object. A phrase named __proto__ does not
  // become a normal entry in that dictionary. Keep its exact behavior.
  if (!text || text.includes('__proto__')) return LZString.compressToUTF16(text);

  // Reserve at most 24 MiB for fast lookups. Check the full pair even when
  // the initial slot collides. Longer runs of collisions go into the Map.
  const capacity = 1 << Math.min(21, Math.max(4, Math.ceil(Math.log2(text.length)) - 3));
  const mask = capacity - 1;
  const keys = new Float64Array(capacity);
  const codes = new Uint32Array(capacity);
  const overflow = new Map<number, number>();
  const singles = new Uint32Array(65536);

  const chunks: string[] = [];
  const block = new Uint16Array(4096);
  let length = 0;
  let buffer = 0;
  let used = 0;
  // Low bits first, packed from the high end of each 15-bit output word.
  function write(value: number, count: number) {
    for (let i = 0; i < count; i++) {
      buffer = (buffer << 1) | (value & 1);
      value >>>= 1;
      if (++used === 15) {
        block[length++] = buffer + 32;
        if (length === block.length) {
          chunks.push(String.fromCharCode(...block));
          length = 0;
        }
        buffer = used = 0;
      }
    }
  }

  // Codes 0 and 1 introduce a new unit. Code 2 terminates the stream.
  // Keep the reader's code width separate from the writer's next code.
  let lastReadable = 2;
  let nextCode = 4;
  let literal = text.charCodeAt(0);
  let prefix = 3;
  singles[literal] = prefix;
  function emit() {
    const width = 32 - Math.clz32(lastReadable);
    if (literal < 0) {
      write(prefix, width);
    } else {
      write(literal < 256 ? 0 : 1, width);
      write(literal, literal < 256 ? 8 : 16);
      lastReadable++;
    }
    lastReadable++;
  }

  for (let i = 1; i < text.length; i++) {
    const unit = text.charCodeAt(i);
    const key = prefix * 65536 + unit;
    let slot = (prefix ^ Math.imul(unit, 0x9e3779b1)) & mask;
    for (let skip = 0; skip < 4 && codes[slot] && keys[slot] !== key; skip++) {
      slot = (slot + 1) & mask;
    }
    const found = keys[slot] === key ? codes[slot] : codes[slot] && overflow.get(key);
    if (found) {
      prefix = found;
      continue;
    }

    emit();
    // A new single unit gets a code before the pair that first contains it.
    literal = singles[unit] ? -1 : unit;
    if (literal >= 0) singles[unit] = nextCode++;
    if (codes[slot]) {
      overflow.set(key, nextCode++);
    } else {
      keys[slot] = key;
      codes[slot] = nextCode++;
    }
    prefix = singles[unit];
  }

  emit();
  write(2, 32 - Math.clz32(lastReadable));
  write(0, 15 - used);
  chunks.push(String.fromCharCode(...block.subarray(0, length)));
  return chunks.join('') + ' ';
}
