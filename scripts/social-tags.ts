// The link-preview tags (Open Graph + Twitter card) added to the built page when SITE_URL is set at build time.
// They need an absolute address, so a build without a domain gets none.
const TITLE = "Word Golf";
const DESCRIPTION =
  "A daily word game: play from the tee word to the pin word, one edit per stroke. Beat par for a birdie.";

const esc = (s: string): string => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

/** The tags for a site at `siteUrl` (e.g. "https://example.com"), or "" when there is none. */
export function socialTags(siteUrl: string | undefined): string {
  const base = (siteUrl ?? "").trim().replace(/\/+$/, "");
  if (!/^https:\/\/[^\s"<>]+$/.test(base)) return "";
  const image = `${base}/og.png`;
  const tags: [string, string, string][] = [
    ["property", "og:type", "website"],
    ["property", "og:site_name", TITLE],
    ["property", "og:title", TITLE],
    ["property", "og:description", DESCRIPTION],
    ["property", "og:url", base + "/"],
    ["property", "og:image", image],
    ["property", "og:image:width", "1200"],
    ["property", "og:image:height", "630"],
    ["property", "og:image:alt", "Word Golf: a daily word puzzle, one edit per stroke"],
    ["name", "twitter:card", "summary_large_image"],
    ["name", "twitter:title", TITLE],
    ["name", "twitter:description", DESCRIPTION],
    ["name", "twitter:image", image],
  ];
  // meta tags only: the build guard rejects any `href="https:` link, and og:url already names the canonical address
  return tags.map(([k, n, v]) => `<meta ${k}="${n}" content="${esc(v)}">`).join("\n");
}
