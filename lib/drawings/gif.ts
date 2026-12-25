/**
 * A small GIF89a encoder for the drawings montage (S18-AC13): frames of the
 * kept drawings, dark ink on white, become one looping animated GIF in the
 * host's browser. No library: drawings are two colors plus their soft edges,
 * so a fixed ramp of shades from white to the ink is all the palette needs.
 */

/** Shades from white to the ink (the colour table holds 2^6). */
export const GIF_SHADES = 64;
const CODE_BITS = 6;

export type GifOptions = {
  /** How long each frame shows, in hundredths of a second. */
  delayCs: number;
  /** How long the last frame shows, so the loop pauses before it starts again. */
  lastDelayCs: number;
  /** The ink, as RGB; the drawings' own navy by default. */
  ink?: readonly [number, number, number];
};

/** `frames` are size×size RGBA pixels (a canvas's getImageData().data). */
export function encodeGif(
  frames: readonly Uint8ClampedArray[],
  size: number,
  { delayCs, lastDelayCs, ink = [26, 26, 46] }: GifOptions,
): Uint8Array {
  const out: number[] = [];
  const byte = (b: number) => out.push(b & 255);
  const word = (v: number) => {
    byte(v);
    byte(v >> 8);
  };
  const ascii = (s: string) => {
    for (const ch of s) byte(ch.charCodeAt(0));
  };
  const [ir, ig, ib] = ink;
  const inkLight = 0.299 * ir + 0.587 * ig + 0.114 * ib;

  ascii("GIF89a");
  word(size);
  word(size);
  byte(0xf0 | (CODE_BITS - 1)); // a global colour table of 2^6
  byte(0);
  byte(0);
  for (let k = 0; k < GIF_SHADES; k++) {
    const t = k / (GIF_SHADES - 1);
    byte(Math.round(255 + (ir - 255) * t));
    byte(Math.round(255 + (ig - 255) * t));
    byte(Math.round(255 + (ib - 255) * t));
  }
  // Loop for ever.
  byte(0x21);
  byte(0xff);
  byte(11);
  ascii("NETSCAPE2.0");
  byte(3);
  byte(1);
  word(0);
  byte(0);

  frames.forEach((px, f) => {
    byte(0x21);
    byte(0xf9);
    byte(4);
    byte(0);
    word(f === frames.length - 1 ? lastDelayCs : delayCs);
    byte(0);
    byte(0);
    byte(0x2c);
    word(0);
    word(0);
    word(size);
    word(size);
    byte(0);
    // Each pixel to its shade: how far it is from white toward the ink.
    const shades = new Uint8Array(size * size);
    for (let p = 0, q = 0; p < shades.length; p++, q += 4) {
      const light =
        0.299 * (px[q] ?? 255) + 0.587 * (px[q + 1] ?? 255) + 0.114 * (px[q + 2] ?? 255);
      const t = Math.min(1, Math.max(0, (255 - light) / Math.max(1, 255 - inkLight)));
      shades[p] = Math.round(t * (GIF_SHADES - 1));
    }
    lzw(shades, byte);
  });
  byte(0x3b);
  return new Uint8Array(out);
}

/** Variable-length LZW, in sub-blocks of up to 255 bytes, as the GIF format packs image data. */
function lzw(pixels: Uint8Array, byte: (b: number) => void) {
  byte(CODE_BITS);
  const clear = 1 << CODE_BITS;
  const end = clear + 1;
  let width = CODE_BITS + 1;
  let next = end + 1;
  let table = new Map<number, number>();
  let bits = 0;
  let held = 0;
  const block: number[] = [];
  const flush = () => {
    byte(block.length);
    for (const b of block) byte(b);
    block.length = 0;
  };
  const emit = (code: number) => {
    held |= code << bits;
    bits += width;
    while (bits >= 8) {
      block.push(held & 255);
      held >>= 8;
      bits -= 8;
      if (block.length === 255) flush();
    }
  };
  emit(clear);
  let run = pixels[0] ?? 0;
  for (let p = 1; p < pixels.length; p++) {
    const k = pixels[p] ?? 0;
    const key = run * 4096 + k;
    const known = table.get(key);
    if (known !== undefined) {
      run = known;
      continue;
    }
    emit(run);
    if (next < 4096) {
      table.set(key, next++);
      if (next > 1 << width && width < 12) width++;
    } else {
      emit(clear);
      table = new Map();
      width = CODE_BITS + 1;
      next = end + 1;
    }
    run = k;
  }
  emit(run);
  emit(end);
  if (bits > 0) block.push(held & 255);
  if (block.length > 0) flush();
  byte(0);
}
