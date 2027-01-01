import test from "node:test";
import assert from "node:assert/strict";
import { getImageSize } from "../src/lib/image-size.js";

const size = (mimeType, ...bytes) => getImageSize(Uint8Array.from(bytes.flat()), mimeType);
const zeros = (count) => Array(count).fill(0);
// SOF0 for a 300x200 image, after an APP0 segment that has to be skipped.
const JPEG_START = [0xff, 0xd8, 0xff, 0xe0, 0, 4, 0xff, 0xc0];
const JPEG_FRAME = [0xff, 0xc0, 0, 17, 8, 0, 200, 1, 44, 3];

test("reads the size a png, gif or jpeg declares", () => {
  assert.deepEqual(size("image/png", zeros(16), [0, 0, 4, 176], [0, 0, 2, 118]), {
    width: 1200,
    height: 630,
  });
  assert.deepEqual(size("image/gif", zeros(6), [44, 1, 200, 0]), { width: 300, height: 200 });
  assert.deepEqual(size("image/jpeg", JPEG_START, JPEG_FRAME), { width: 300, height: 200 });
  assert.deepEqual(size("image/jpeg", JPEG_START, [0xff, 0xff], JPEG_FRAME), {
    width: 300,
    height: 200,
  });
});

test("reads a size above the signed 32-bit range as a positive number", () => {
  assert.equal(size("image/png", zeros(16), [255, 255, 255, 255], [0, 0, 0, 1]).width, 0xffffffff);
});

test("has no size for an svg or a file cut short", () => {
  assert.equal(size("image/svg+xml", zeros(64)), null);
  assert.equal(size("image/png", zeros(20)), null);
  assert.equal(size("image/gif", zeros(8)), null);
  assert.equal(size("image/jpeg", JPEG_START), null);
  assert.equal(size("image/jpeg", [0xff, 0xd8], zeros(64)), null);
});
