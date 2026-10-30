/** Public URL of a CMS page by kind (about/contact have their own routes). */
export function publicPagePath(p: { slug: string; kind: string }) {
  if (p.kind === "ABOUT") return "/about";
  if (p.kind === "CONTACT") return "/contact";
  return `/p/${p.slug}`;
}
