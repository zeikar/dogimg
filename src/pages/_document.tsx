import { Html, Head, Main, NextScript } from "next/document";

// Visits on the published page only, in the Google Analytics property all of
// zeikar.dev shares. A browser that once opened zeikar.dev/?internal is tagged
// so the property's internal-traffic filter drops it. A ?url= meant for the API
// is taken out of the address first, since several events record the address. The
// rest of the query goes with it: unencoded, it is part of the same URL.
const ANALYTICS = `
if (location.hostname === "zeikar.dev") {
  var here = new URL(location.href);
  if (here.searchParams.has("url")) {
    here.search = "";
    history.replaceState(history.state, "", here);
  }
  var s = document.createElement("script");
  s.async = true;
  s.src = "https://www.googletagmanager.com/gtag/js?id=G-TL9N5ZKRN2";
  document.head.appendChild(s);
  window.dataLayer = window.dataLayer || [];
  window.gtag = function () { dataLayer.push(arguments); };
  gtag("js", new Date());
  var config = {};
  try { if (localStorage.getItem("ga_internal") === "1") config.traffic_type = "internal"; } catch (e) {}
  gtag("config", "G-TL9N5ZKRN2", config);
}
`;

export default function Document() {
  return (
    <Html lang="en">
      <Head>
        <script dangerouslySetInnerHTML={{ __html: ANALYTICS }} />
      </Head>
      <body className="antialiased">
        <Main />
        <NextScript />
      </body>
    </Html>
  );
}
