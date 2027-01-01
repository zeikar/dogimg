// `npm run build:site` exports the home page alone, as the static files GitHub
// Pages serves at zeikar.dev/dogimg. Every other build has the page and the API.
const siteOnly = process.env.SITE_ONLY === "1";
const basePath = siteOnly ? "/dogimg" : "";

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // `next dev` would otherwise write its own block into AGENTS.md whenever it
  // runs under a coding agent. That file is maintained by hand here, and it
  // already points at the bundled docs.
  agentRules: false,
  basePath,
  env: { SITE_BASE_PATH: basePath },
  // The API is route.server.tsx, which the static export has to leave out.
  pageExtensions: siteOnly ? ["tsx"] : ["tsx", "server.tsx"],
  ...(siteOnly
    ? {
        output: "export",
        images: { unoptimized: true },
        // Pages serves the page at /dogimg/. Without this the router drops the
        // slash from an address that has a query.
        trailingSlash: true,
      }
    : {
        // The home page on zeikar.dev reads cards from here: their status, the
        // fallback header and a pixel of their color.
        headers: async () => [
          {
            source: "/api/og",
            headers: [
              { key: "Access-Control-Allow-Origin", value: "*" },
              { key: "Access-Control-Expose-Headers", value: "x-dogimg-fallback" },
            ],
          },
        ],
      }),
};

module.exports = nextConfig;
