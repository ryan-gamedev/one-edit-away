import { test } from "vitest";
import assert from "node:assert/strict";
import { socialTags } from "../../scripts/social-tags";

test("no domain, no tags", () => {
  for (const url of [undefined, "", "   ", "http://insecure.example", "not a url", 'https://x.example/"><script>'])
    assert.equal(socialTags(url), "", String(url));
});

test("an https site gets absolute preview tags", () => {
  const html = socialTags("https://example.com/");
  assert.match(html, /<meta property="og:image" content="https:\/\/example\.com\/og\.png">/);
  assert.match(html, /<meta property="og:url" content="https:\/\/example\.com\/">/);
  assert.match(html, /<meta name="twitter:card" content="summary_large_image">/);
  assert.doesNotMatch(html, /href=/, "the single-file build guard rejects external hrefs");
});
