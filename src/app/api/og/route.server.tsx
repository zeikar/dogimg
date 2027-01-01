import { ImageResponse } from "next/og";
import { NextRequest } from "next/server";
import { fetchHTML } from "@/lib/fetch";
import { getSiteMetaDataFromHTML } from "@/lib/parser";
import { resolveRenderableFavicon } from "@/lib/favicon";
import { InvalidTargetUrlError, normalizeTargetUrl } from "@/lib/target-url";
import {
  ZERO_WIDTH_SPACE,
  breakLongWords,
  getCardPalette,
  getHostnameLabel,
  getMonogram,
  getTitleLayout,
  shortenString,
  stripSiteName,
} from "@/lib/og-card";
import { FONT_STACK, loadCardFonts } from "@/lib/og-fonts";
import { FALLBACK_HEADER } from "@/lib/og-url";

const DEFAULT_TARGET_URL = "https://github.com/zeikar/dogimg";

// Long enough that crawlers hit the CDN, short enough that an edited page
// gets a refreshed card. The previous default was immutable for a year.
const CARD_CACHE_CONTROL =
  "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800";
// A fallback card reflects a transient failure, so it must expire quickly.
const FALLBACK_CACHE_CONTROL = "public, max-age=60, s-maxage=300";
const REJECTED_CACHE_CONTROL = "public, max-age=3600";

const IMAGE_SIZE = { width: 1200, height: 630 };

function getTargetUrl(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const requested = searchParams.get("url")?.trim();

  return normalizeTargetUrl(requested || DEFAULT_TARGET_URL);
}

interface OgCardProps {
  siteName: string;
  hostnameLabel: string;
  title: string;
  description: string;
  favicon: string;
  palette: ReturnType<typeof getCardPalette>;
}

// Korean may break between any two syllables by default, which splits words
// mid-way ("백/과사전"). keep-all wraps at spaces, the way Korean is typeset.
// Not for Korean written without spaces, which would run off the card, nor for
// text with a zero-width space, after which Satori misplaces every word. Never
// break-word: see breakLongWords.
function getWordBreak(text: string) {
  return /[\uac00-\ud7af]/.test(text) &&
    !/[\uac00-\ud7af]{11}/.test(text) &&
    !text.includes(ZERO_WIDTH_SPACE)
    ? "keep-all"
    : "normal";
}

// Link previews are shown about 300px wide, a quarter of the size drawn here.
// Anything under 32px is a smudge by then.
const ICON_SIZE = 116;
// What the icon and the gap after it leave of a line.
const LABEL_WIDTH = 930;
const DESCRIPTION_SIZE = 36;

function SiteIcon({ favicon, hostnameLabel, palette }: OgCardProps) {
  const box = {
    display: "flex",
    flexShrink: 0,
    width: `${ICON_SIZE}px`,
    height: `${ICON_SIZE}px`,
    borderRadius: "26px",
    overflow: "hidden",
  } as const;

  return favicon ? (
    <div style={box}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        width={ICON_SIZE}
        height={ICON_SIZE}
        alt=""
        src={favicon}
        style={{ width: "100%", height: "100%" }}
      />
    </div>
  ) : (
    <div
      style={{
        ...box,
        alignItems: "center",
        justifyContent: "center",
        fontSize: "52px",
        fontWeight: 700,
        color: "#ffffff",
        background: palette.accent,
      }}
    >
      {getMonogram(hostnameLabel)}
    </div>
  );
}

function OgCard(props: OgCardProps) {
  const { siteName, hostnameLabel, title, description, palette } = props;
  // A home page is often titled with the site's name, and most sites omit
  // og:site_name, in which case siteName is already the hostname. Either way
  // the header has one thing left to say, not two.
  const label = siteName === title ? hostnameLabel : siteName;
  const showHostname =
    label.toLowerCase().replace(/^www\./, "") !== hostnameLabel.toLowerCase();
  const labelSize = label.length > 16 ? 38 : 46;
  const labelText = breakLongWords(label, labelSize, LABEL_WIDTH);
  const { fontSize, balance } = getTitleLayout(title);
  const titleText = breakLongWords(title, fontSize);
  const descriptionText = breakLongWords(description, DESCRIPTION_SIZE);

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        // The header pins to the top and the text to the bottom, so a page
        // with a one-word title still fills the card instead of leaving the
        // lower half empty.
        justifyContent: "space-between",
        width: "100%",
        height: "100%",
        padding: "56px 60px 56px 68px",
        fontFamily: FONT_STACK,
        color: palette.ink,
        backgroundColor: palette.surface,
        backgroundImage: palette.glow,
      }}
    >
      <div style={{ display: "flex", alignItems: "center" }}>
        <SiteIcon {...props} />
        {siteName ? (
          <div
            style={{ display: "flex", flexDirection: "column", flex: 1, marginLeft: "26px" }}
          >
            <div
              style={{
                display: "block",
                lineClamp: showHostname ? 1 : 2,
                fontSize: `${labelSize}px`,
                fontWeight: 700,
                lineHeight: 1.15,
                wordBreak: getWordBreak(labelText),
              }}
            >
              {labelText}
            </div>
            {showHostname ? (
              <div
                style={{
                  display: "block",
                  lineClamp: 1,
                  fontSize: "32px",
                  lineHeight: 1.3,
                  color: palette.muted,
                  wordBreak: "break-all",
                }}
              >
                {hostnameLabel}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
      <div style={{ display: "flex", flexDirection: "column" }}>
        <div
          style={{
            display: "block",
            lineClamp: 3,
            fontSize: `${fontSize}px`,
            fontWeight: 700,
            lineHeight: 1.1,
            letterSpacing: "-0.025em",
            wordBreak: getWordBreak(titleText),
            ...(balance ? { textWrap: "balance" } : {}),
          }}
        >
          {titleText}
        </div>
        {description ? (
          <div
            style={{
              display: "block",
              lineClamp: 2,
              marginTop: "18px",
              fontSize: `${DESCRIPTION_SIZE}px`,
              lineHeight: 1.35,
              color: palette.muted,
              wordBreak: getWordBreak(descriptionText),
            }}
          >
            {descriptionText}
          </div>
        ) : null}
      </div>
    </div>
  );
}

// An ImageResponse draws while it is being sent, when it is too late to answer
// with anything else. Drawing it to the end first lets a failure be caught,
// such as the Arabic text @vercel/og can't shape.
async function renderCard(
  ...args: ConstructorParameters<typeof ImageResponse>
) {
  const image = new ImageResponse(...args);
  return new Response(await image.arrayBuffer(), { headers: image.headers });
}

// A crawler that gets a 500 shows nothing at all, so a page that can't be read
// or drawn still gets a card — just a bare one built from the hostname.
async function renderFallbackCard(url: string) {
  const hostnameLabel = getHostnameLabel(url);

  return renderCard(
    (
      <OgCard
        siteName=""
        hostnameLabel={hostnameLabel}
        title={hostnameLabel}
        description=""
        favicon=""
        palette={getCardPalette("", hostnameLabel)}
      />
    ),
    {
      ...IMAGE_SIZE,
      fonts: await loadCardFonts(hostnameLabel),
      headers: { "cache-control": FALLBACK_CACHE_CONTROL, [FALLBACK_HEADER]: "1" },
    }
  );
}

export async function GET(req: NextRequest) {
  let url: string;
  try {
    url = getTargetUrl(req);
  } catch (e) {
    const message =
      e instanceof InvalidTargetUrlError ? e.message : "Invalid url parameter.";
    console.error("[og] rejected target url:", e);
    return new Response(message, {
      status: 400,
      headers: { "cache-control": REJECTED_CACHE_CONTROL },
    });
  }

  const hostnameLabel = getHostnameLabel(url);

  try {
    const html = await fetchHTML(url);
    const metaData = getSiteMetaDataFromHTML(url, html);
    const siteName = shortenString(metaData.site_name, 30) || "Website";
    const title =
      shortenString(
        stripSiteName(metaData.title, metaData.site_name, hostnameLabel),
        66
      ) || siteName;
    const description = shortenString(metaData.description, 180);
    const [favicon, fonts] = await Promise.all([
      resolveRenderableFavicon(metaData.favicon, url),
      loadCardFonts(siteName + hostnameLabel + title + description),
    ]);
    const palette = getCardPalette(metaData.color, hostnameLabel, favicon.color);

    // Never log `favicon.src` itself: it is a base64 data URL, often megabytes.
    console.log(
      `[og] url=${url} site="${siteName}" title="${title}" desc=${description.length} ` +
        `color=${metaData.color} faviconSrc=${metaData.favicon || "none"} ` +
        `faviconResolved=${favicon.src ? "yes" : "no"} ` +
        `iconColor=${favicon.color ? Object.values(favicon.color).join(",") : "none"}`
    );

    const render = (icon: string) =>
      renderCard(
        (
          <OgCard
            siteName={siteName}
            hostnameLabel={hostnameLabel}
            title={title}
            description={description}
            favicon={icon}
            palette={palette}
          />
        ),
        { ...IMAGE_SIZE, fonts, headers: { "cache-control": CARD_CACHE_CONTROL } }
      );

    try {
      return await render(favicon.src);
    } catch (e) {
      if (!favicon.src) {
        throw e;
      }
      // A broken icon must not cost the card its title. Cut short because the
      // message can quote the whole data URL.
      console.warn(`[og] drawing ${url} again without its icon: ${String(e).slice(0, 200)}`);
      return await render("");
    }
  } catch (e) {
    console.error(`[og] falling back to a bare card for ${url}:`, e);

    try {
      return await renderFallbackCard(url);
    } catch (fallbackError) {
      console.error("[og] fallback card failed:", fallbackError);
      return new Response("Failed to generate the image", { status: 500 });
    }
  }
}
