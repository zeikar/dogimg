const startsWith = (bytes, signature) =>
  signature.every((byte, index) => bytes[index] === byte);

// The type an icon's bytes say it is, or "" when it is nothing @vercel/og can
// draw. The declared type is not trusted: a PNG served as image/jpeg is common
// enough, and being handed the wrong parser costs the card its icon.
export function detectIconMimeType(bytes, contentType) {
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return "image/png";
  }
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) {
    return "image/jpeg";
  }

  const head = new TextDecoder().decode(bytes.subarray(0, 512));
  if (/^GIF8[79]a/.test(head)) {
    return "image/gif";
  }
  // SVG has no signature, and a long comment can push its root element out of
  // reach, so here the header counts too.
  if (/<svg[\s>]/i.test(head) || /^\s*image\/svg\+xml/i.test(contentType)) {
    return "image/svg+xml";
  }

  return "";
}
