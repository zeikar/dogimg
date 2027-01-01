import test from "node:test";
import assert from "node:assert/strict";
import {
  breakLongWords,
  getCardPalette,
  getTitleLayout,
  shortenString,
  stripSiteName,
} from "../src/lib/og-card.ts";

// Same seed throughout, so any difference comes from the color argument.
const paletteFor = (color) => getCardPalette(color, "example.com");

test("reads rgb() the same way it reads the equivalent hex", () => {
  assert.deepEqual(
    paletteFor("rgb(255, 0, 0)"),
    paletteFor("#ff0000")
  );
  // Space separated percentages are the modern CSS syntax.
  assert.deepEqual(
    paletteFor("rgb(100% 0% 0%)"),
    paletteFor("#ff0000")
  );
});

test("ignores the alpha channel of rgba()", () => {
  assert.deepEqual(
    paletteFor("rgba(0, 128, 255, 0.5)"),
    paletteFor("#0080ff")
  );
});

test("falls back to the accent color for values it cannot parse", () => {
  const fallback = paletteFor("");
  for (const value of ["garbage", "rgb(300, 0, 0)", "rgb(1, 2)", "#12345"]) {
    assert.deepEqual(paletteFor(value), fallback);
  }
});

test("collapses whitespace and leaves short strings untouched", () => {
  assert.equal(shortenString("  spaced   out   text ", 40), "spaced out text");
  assert.equal(shortenString("", 40), "");
});

test("cuts on a word boundary only when the boundary is late enough", () => {
  // lastSpace at 18 of 20 clears the 0.6 threshold, so the word survives.
  assert.equal(
    shortenString("one two three four five", 20),
    "one two three four..."
  );
  // lastSpace at 7 of 12 does not, so it cuts mid word rather than losing half.
  assert.equal(shortenString("one two three four five", 12), "one two thre...");
});

test("resolves CSS named colors, case and padding insensitively", () => {
  assert.deepEqual(
    paletteFor("red"),
    paletteFor("#ff0000")
  );
  assert.deepEqual(
    paletteFor("  ReBeccaPurple "),
    paletteFor("#663399")
  );
  // Synonyms must not drift apart.
  assert.deepEqual(paletteFor("grey"), paletteFor("gray"));
  assert.deepEqual(paletteFor("aqua"), paletteFor("cyan"));
});

test("still rejects words that are not colors", () => {
  const fallback = paletteFor("");
  for (const value of ["not-a-color", "bluish", "transparent"]) {
    assert.deepEqual(paletteFor(value), fallback);
  }
});

test("keeps the hue of a usable theme-color", () => {
  // Pure blue is too dark to sit on white as is, so lightness moves — but the
  // accent must still be blue-dominant, not a hashed replacement.
  const [r, g, b] = getCardPalette("#0000ff", "example.com")
    .accent.match(/\d+/g)
    .map(Number);
  assert.ok(b > r && b > g);
});

test("treats black, white and gray theme-colors as no color at all", () => {
  const undeclared = getCardPalette("", "example.com");
  // #fffbeb is fully saturated in HSL terms and still reads as white.
  for (const value of ["#000000", "#ffffff", "#1e2327", "#bbbbbb", "#fffbeb"]) {
    assert.deepEqual(getCardPalette(value, "example.com"), undeclared);
  }
});

test("picks a stable accent per hostname when a page declares none", () => {
  assert.deepEqual(
    getCardPalette("", "github.com"),
    getCardPalette("", "github.com")
  );

  const accents = new Set(
    ["github.com", "naver.com", "stripe.com", "nextjs.org", "youtube.com"].map(
      (hostname) => getCardPalette("", hostname).accent
    )
  );
  assert.ok(accents.size > 1);
});

const titleSize = (title) => getTitleLayout(title).fontSize;

test("steps the title size down as the title gets longer", () => {
  assert.equal(titleSize("YouTube"), 132);
  assert.equal(titleSize("Singular Gadget Lab"), 100);
  assert.equal(titleSize("Next.js by Vercel - The React Framework"), 80);
  assert.equal(titleSize("GitHub · Change is constant. GitHub keeps you ahead."), 66);
  assert.equal(titleSize("BBC News - Breaking news, video and the latest top stories from..."), 60);
});

test("sizes a title by the width of its letters, not their number", () => {
  assert.equal(titleSize("release notes"), 132);
  assert.equal(titleSize("RELEASE NOTES"), 100);
  // Two lines in lower case, three in capitals.
  const title = "management communication workshop for women";
  assert.equal(getTitleLayout(title).balance, true);
  assert.equal(getTitleLayout(`${title} managers`.toUpperCase()).balance, false);
});

test("never picks a size that would split a word", () => {
  assert.equal(titleSize("internationalization"), 80);
  assert.equal(titleSize("가나다라마바사아자차카타파"), 66);
  // Balancing would narrow the lines below the longest word.
  assert.equal(getTitleLayout("Understanding Internationalization").balance, false);
  assert.equal(getTitleLayout("How we cut our build time in half").balance, true);
  // Japanese breaks anywhere, so the same length can stay large.
  assert.equal(titleSize("これはとても長い見出しです"), 100);
});

test("drops the site name from either end of a title", () => {
  assert.equal(
    stripSiteName("Agentic Infrastructure - Vercel", "Vercel", "vercel.com"),
    "Agentic Infrastructure"
  );
  assert.equal(
    stripSiteName("GitHub · Change is constant.", "GitHub", "github.com"),
    "Change is constant."
  );
  for (const separator of ["|", "-", "–", "—", "·", "•"]) {
    assert.equal(
      stripSiteName(`Pricing ${separator} Acme`, "Acme", "acme.io"),
      "Pricing"
    );
  }
});

test("recognizes the site by its hostname when the page names no site", () => {
  // Without og:site_name the site name is the hostname itself.
  assert.equal(
    stripSiteName("Stripe | Financial Infrastructure", "stripe.com", "stripe.com"),
    "Financial Infrastructure"
  );
});

test("accepts the leading words of a longer site name", () => {
  assert.equal(
    stripSiteName(
      "CSS grid layout - CSS | MDN",
      "MDN Web Docs",
      "developer.mozilla.org"
    ),
    "CSS grid layout - CSS"
  );
});

test("leaves a title alone when neither end names the site", () => {
  for (const [title, siteName, hostname] of [
    ["대한민국 - 위키백과, 우리 모두의 백과사전", "ko.wikipedia.org", "ko.wikipedia.org"],
    ["Next.js by Vercel - The React Framework", "nextjs.org", "nextjs.org"],
    // A hyphen inside a word is not a separator.
    ["Self-hosting Acme", "Acme", "acme.io"],
    // "co" is a hostname label here, but far too short to mean the site.
    ["Co - Working spaces", "example.co.kr", "example.co.kr"],
  ]) {
    assert.equal(stripSiteName(title, siteName, hostname), title);
  }
});

test("never strips a title down to nothing", () => {
  assert.equal(stripSiteName("YouTube", "YouTube", "youtube.com"), "YouTube");
  assert.equal(stripSiteName("Acme | Acme", "Acme", "acme.io"), "Acme");
});

test("splits on the separators Japanese and Korean sites use", () => {
  // A full-width or tight pipe needs no spaces around it.
  assert.equal(stripSiteName("ニュース｜Acme", "Acme", "acme.jp"), "ニュース");
  assert.equal(stripSiteName("Pricing|Acme", "Acme", "acme.io"), "Pricing");
  for (const separator of [":", "::", "»", "/"]) {
    assert.equal(
      stripSiteName(`공지사항 ${separator} Acme`, "Acme", "acme.kr"),
      "공지사항"
    );
  }
  // ...but a colon or slash inside running text is not a separator.
  assert.equal(stripSiteName("Acme: a history", "Acme", "acme.io"), "Acme: a history");
  assert.equal(stripSiteName("TCP/IP basics", "IP basics", "x.io"), "TCP/IP basics");
});

test("takes only the registrable label of a hostname for the site", () => {
  // "com" and "co" belong to the public suffix, not to the brand.
  assert.equal(
    stripSiteName("COM - Component Object Model", "example.com.au", "example.com.au"),
    "COM - Component Object Model"
  );
  assert.equal(
    stripSiteName("Example - About", "example.com.au", "example.com.au"),
    "About"
  );
  // A short brand is still the brand: only known suffix labels are skipped.
  assert.equal(stripSiteName("IBM - Cloud", "news.ibm.com", "news.ibm.com"), "Cloud");
  // A subdomain is not the brand either.
  assert.equal(
    stripSiteName("News - Today's stories", "news.example.com", "news.example.com"),
    "News - Today's stories"
  );
});

test("handles a title padded with a huge run of whitespace in linear time", () => {
  // `\s+sep\s+` backtracked quadratically here: 3s at 80k spaces.
  // The run must NOT end in a separator, or the first attempt just succeeds.
  const title = `Pricing${" ".repeat(200_000)}plans | Acme`;
  const start = performance.now();
  assert.equal(stripSiteName(title, "Acme", "acme.io"), "Pricing plans");
  assert.ok(performance.now() - start < 500);
});

test("breaks only the words that are wider than a line", () => {
  const breakAt = String.fromCodePoint(0x200b);
  const title = "Supercalifragilistic words, 日本語の見出し and 한국어 제목";
  assert.equal(breakLongWords(title, 60), title);

  const pieces = breakLongWords(`See ${"W".repeat(60)}`, 60).split(breakAt);
  assert.equal(pieces.join(""), `See ${"W".repeat(60)}`);
  assert.ok(pieces.length >= 4 && pieces.every((piece) => piece.length <= 20));

  // A character is never cut from its marks, however wide they make it.
  const stacked = "க" + "ௌ".repeat(60);
  assert.equal(breakLongWords(stacked, 60), stacked);
});
