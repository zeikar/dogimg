// The hosted DOGimg is split: its page is on GitHub Pages, its API on Vercel.
// An instance of your own serves both from one origin, NEXT_PUBLIC_SITE_URL.
// Inlined at build time, so it must carry the NEXT_PUBLIC prefix to survive
// into the browser bundle.
const ownUrl = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/+$/, "");

export const SITE_URL = ownUrl || "https://zeikar.dev/dogimg";
export const API_URL = ownUrl || "https://dogimg.vercel.app";

// Set by next.config.js, and only for the static export. next/image and plain
// tags don't add it to the files in public/ themselves.
export const BASE_PATH = process.env.SITE_BASE_PATH ?? "";

// Query params in the target URL must be encoded, otherwise they leak into
// DOGimg's own query string and the target URL gets truncated.
export const getOgImagePath = (url: string) =>
  `/api/og?url=${encodeURIComponent(url)}`;

export const getOgImageUrl = (url: string) => `${API_URL}${getOgImagePath(url)}`;

// Where the page itself asks for a card: its own origin, unless it was exported
// without the API.
export const getPreviewUrl = (url: string) =>
  BASE_PATH ? getOgImageUrl(url) : getOgImagePath(url);

// Set to "1" on a fallback card. It is a 200 and a PNG like any other card, so
// without this a caller can't tell that it says nothing about the page.
export const FALLBACK_HEADER = "x-dogimg-fallback";
