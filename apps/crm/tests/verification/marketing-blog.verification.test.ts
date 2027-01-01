/**
 * Verejný blog žije na www.revolis.ai (apps/marketing), nie v CRM /blog
 * (ten ostáva redirect na /landing). Sitemap musí indexovať listing aj článok.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { BlogArticle } from "../../../../apps/marketing/lib/blog";
import { checkBlogSeo, checkExistingBlog } from "../../../../apps/marketing/lib/blog-seo-check";

const ROOT = join(__dirname, "../../../..");
const SLUG = "ceny-nehnutelnosti-2026-sadzby-nove-ltv";
const Q3_SLUG = "ceny-nehnutelnosti-3-stvrtrok-2026-male-byty";
const CHECKLIST_SLUG = "crm-pre-realitnych-maklerov-ako-vybrat";
const LISTING_SLUG = "ai-inzerat-nehnutelnosti";
const HYPOTEKY_SLUG = "hypoteky-2027-nove-pravidla-ltv-nbs";

function read(rel: string) {
  return readFileSync(join(ROOT, rel), "utf8");
}

describe("marketing public blog", () => {
  it("keeps published articles on the marketing host and in the sitemap contract", () => {
    const blog = read("apps/marketing/lib/blog.ts");
    const seo = read("apps/marketing/__tests__/seo.test.ts");
    const crmIndex = read("apps/crm/src/app/(marketing)/blog/page.tsx");
    const crmArticle = read("apps/crm/src/app/(marketing)/blog/[slug]/page.tsx");

    expect(blog).toContain(`slug: FIRST_ARTICLE_SLUG`);
    expect(blog).toContain(SLUG);
    expect(blog).toContain(Q3_SLUG);
    expect(blog).toContain("Andrej Ondruš");
    expect(blog).toContain("2026-10-19");
    expect(blog).toContain("2026-11-30");
    expect(blog).toContain("https://app.revolis.ai/register");
    expect(blog).not.toMatch(/pilot/i);
    expect(blog).toMatch(/slug: CRM_CHECKLIST_ARTICLE_SLUG[\s\S]{0,500}published: true/);
    expect(blog).toMatch(/slug: AI_LISTING_ARTICLE_SLUG[\s\S]{0,500}published: true/);
    expect(blog).toMatch(/slug: HYPOTEKY_2027_ARTICLE_SLUG[\s\S]{0,500}published: true/);
    expect(blog).toContain(HYPOTEKY_SLUG);

    expect(seo).toContain("'/blog'");
    expect(seo).toContain(`'/blog/${SLUG}'`);
    expect(seo).toContain(`https://www.revolis.ai/blog/${SLUG}`);
    expect(seo).toContain(`https://www.revolis.ai/blog/${Q3_SLUG}`);
    expect(seo).toContain(`https://www.revolis.ai/blog/${CHECKLIST_SLUG}`);
    expect(seo).toContain(`https://www.revolis.ai/blog/${LISTING_SLUG}`);
    expect(seo).toContain(`https://www.revolis.ai/blog/${HYPOTEKY_SLUG}`);

    expect(crmIndex).toContain('redirect("/landing")');
    expect(crmArticle).toContain('redirect("/landing")');
  });

  // CI nespúšťa testy v apps/marketing, preto deterministická SEO kontrola beží aj tu.
  it("passes the deterministic SEO check", () => {
    const report = checkExistingBlog();
    expect(report.checked).toBeGreaterThan(0);
    expect(report.findings.filter((finding) => finding.severity === "error")).toEqual([]);
  });

  it("keeps the SEO check guards active on synthetic articles", () => {
    const article: BlogArticle = {
      slug: "synteticky-clanok",
      title: "Syntetický článok",
      description: "Syntetický popis.",
      keyword: "syntetický článok",
      author: "Testovací Autor",
      date: "2026-01-15",
      published: true,
      body: "# Syntetický článok\n\nÚvod podľa NBS.\n\n## Čo to znamená pre makléra\n\n[Ukážka](/demo)\n\n## Zdroje\n\n- NBS",
    };
    const paths = ["/demo", "/blog", "/blog/synteticky-clanok"];
    const errors = (articles: BlogArticle[], sitemapPaths = paths) =>
      checkBlogSeo({ articles, sitemapPaths })
        .findings.filter((finding) => finding.severity === "error")
        .map((finding) => finding.rule);
    const withBody = (from: string, to: string) => errors([{ ...article, body: article.body.replace(from, to) }]);

    expect(errors([article])).toEqual([]);
    expect(withBody("(/demo)", "(/demo) [iná\nstránka](/chyba)")).toContain("link-broken");
    expect(withBody("## Zdroje", "## Iné")).toContain("sources-missing");
    expect(errors([{ ...article, date: "2026-02-30" }])).toContain("date-format");
    expect(errors([article, article])).toContain("duplicate-slug");
    expect(errors([article], [...paths, "/blog/koncept"])).toContain("sitemap-unpublished");
    expect(errors([article], ["/demo", "/blog"])).toContain("sitemap-missing");
  });
});
