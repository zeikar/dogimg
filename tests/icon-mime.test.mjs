import test from "node:test";
import assert from "node:assert/strict";
import { detectIconMimeType } from "../src/lib/icon-mime.js";

const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);
const JPEG = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0]);
const text = (value) => new TextEncoder().encode(value);

test("believes the bytes over the declared type", () => {
  // Seen in the wild: a PNG named .jpeg, which @vercel/og refuses to parse.
  assert.equal(detectIconMimeType(PNG, "image/jpeg"), "image/png");
  assert.equal(detectIconMimeType(JPEG, "image/png"), "image/jpeg");
  assert.equal(detectIconMimeType(text("GIF89a"), "image/png"), "image/gif");
});

test("recognizes an icon served without a useful type", () => {
  assert.equal(detectIconMimeType(PNG, ""), "image/png");
  assert.equal(detectIconMimeType(text('<svg xmlns="x">'), "text/plain"), "image/svg+xml");
});

test("refuses bytes that are not the image they claim to be", () => {
  assert.equal(detectIconMimeType(text("RIFF....WEBP"), "image/png"), "");
  assert.equal(detectIconMimeType(text("not found"), "image/jpeg"), "");
});

test("takes the header's word for an svg that opens with a long comment", () => {
  const svg = text(`<!-- ${"license ".repeat(100)}--><svg>`);
  assert.equal(detectIconMimeType(svg, "image/svg+xml; charset=utf-8"), "image/svg+xml");
});
