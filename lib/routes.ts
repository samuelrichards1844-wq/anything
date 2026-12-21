// Links saved before Celeray 2.0 (notification action URLs, old bookmarks)
// point at /dashboard/... pages. toV2 sends them to the 2.0 screen that
// replaced them; anything not remade yet keeps its legacy address.

const MAP: [RegExp, string][] = [
  [/^\/dashboard\/?$/, "/home"],
  [/^\/dashboard\/profile\/?$/, "/profile"],
  [/^\/dashboard\/settings\/?$/, "/settings"],
  [/^\/dashboard\/wallet\/?$/, "/wallet"],
  [/^\/dashboard\/community\/?$/, "/community"],
  [/^\/dashboard\/notifications\/?$/, "/notifications"],
  [/^\/dashboard\/search\/?$/, "/search"],
  [/^\/dashboard\/users\/([^/?#]+)/, "/u/$1"],
];

export function toV2(url: string | null | undefined): string | null {
  if (!url) return null;
  const [path, rest = ""] = url.split(/(?=[?#])/, 2);
  for (const [re, to] of MAP) {
    if (re.test(path)) return path.replace(re, to) + rest;
  }
  return url;
}
