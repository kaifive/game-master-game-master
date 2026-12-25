import { describe, expect, it } from "vitest";
import { encodeGif, GIF_SHADES } from "./gif";

/** A size×size RGBA frame: white, with the given pixels set to the ink. */
const frame = (size: number, inked: number[], ink: [number, number, number] = [26, 26, 46]) => {
  const px = new Uint8ClampedArray(size * size * 4).fill(255);
  for (const i of inked) {
    px[i * 4] = ink[0];
    px[i * 4 + 1] = ink[1];
    px[i * 4 + 2] = ink[2];
  }
  return px;
};

/** Walks the GIF's blocks: each frame's delay, and the loop setting. */
function parse(bytes: Uint8Array) {
  const text = (from: number, n: number) => String.fromCharCode(...bytes.slice(from, from + n));
  const width = bytes[6]! | (bytes[7]! << 8);
  const table = 3 * 2 ** ((bytes[10]! & 7) + 1);
  let at = 13 + table;
  const delays: number[] = [];
  let loops = false;
  let frames = 0;
  const skipBlocks = () => {
    while (bytes[at] !== 0) at += bytes[at]! + 1;
    at += 1;
  };
  for (;;) {
    const b = bytes[at];
    if (b === 0x3b) break;
    if (b === 0x21) {
      const label = bytes[at + 1];
      if (label === 0xf9) delays.push(bytes[at + 4]! | (bytes[at + 5]! << 8));
      if (label === 0xff && text(at + 3, 11) === "NETSCAPE2.0") loops = true;
      at += 2;
      skipBlocks();
    } else if (b === 0x2c) {
      frames += 1;
      at += 10 + 1; // descriptor, then the LZW code size
      skipBlocks();
    } else throw new Error(`bad block ${String(b)} at ${String(at)}`);
  }
  return { header: text(0, 6), width, delays, loops, frames, end: at === bytes.length - 1 };
}

describe("the drawings GIF (S18-AC13)", () => {
  it("S18-AC13: makes a looping GIF89a with a frame per drawing, each held for the chosen time and the last a little longer", () => {
    const size = 16;
    const frames = [frame(size, [0, 1, 2, 17]), frame(size, [40, 41, 200]), frame(size, [255])];
    const gif = parse(encodeGif(frames, size, { delayCs: 25, lastDelayCs: 150 }));
    expect(gif).toMatchObject({ header: "GIF89a", width: size, loops: true, frames: 3, end: true });
    expect(gif.delays).toEqual([25, 25, 150]);
  });

  it("S18-AC13: a large frame packs and parses the same way (the LZW table fills and resets)", () => {
    const size = 200;
    const r = (n: number) => (n * 2654435761) % (size * size);
    const busy = frame(
      size,
      Array.from({ length: 6000 }, (_, i) => r(i)),
    );
    const gif = parse(encodeGif([busy, busy], size, { delayCs: 10, lastDelayCs: 10 }));
    expect(gif).toMatchObject({ frames: 2, end: true });
    expect(GIF_SHADES).toBe(64);
  });
});
