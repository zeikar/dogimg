// What a file may decode to, whatever it weighs: a 230KB PNG of 9000x9000
// pixels takes 800MB to draw. No icon comes near this.
export const MAX_PIXELS = 16_000_000;

const uint16 = (bytes, offset) => (bytes[offset] << 8) | bytes[offset + 1];

function getJpegSize(bytes) {
  let offset = 2;
  while (offset + 8 < bytes.length && bytes[offset] === 0xff) {
    const marker = bytes[offset + 1];
    // SOF0 to SOF15 carry the size; three codes in that range mean other things.
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      return { width: uint16(bytes, offset + 7), height: uint16(bytes, offset + 5) };
    }
    // Any number of 0xff may pad the space before a marker.
    offset += marker === 0xff ? 1 : 2 + uint16(bytes, offset + 2);
  }
  return null;
}

// The pixel size a PNG, JPEG or GIF declares, read without decoding it. null
// for an SVG, which has none, and for a file cut short before its size.
export function getImageSize(bytes, mimeType) {
  if (mimeType === "image/png" && bytes.length >= 24) {
    const view = new DataView(bytes.buffer, bytes.byteOffset);
    return { width: view.getUint32(16), height: view.getUint32(20) };
  }
  if (mimeType === "image/gif" && bytes.length >= 10) {
    return { width: bytes[6] | (bytes[7] << 8), height: bytes[8] | (bytes[9] << 8) };
  }
  return mimeType === "image/jpeg" ? getJpegSize(bytes) : null;
}
