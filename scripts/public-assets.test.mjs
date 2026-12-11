import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import test from "node:test";

test("所有公开入口对同一公共资源使用相同缓存版本", () => {
  const projects = ["factor-dashboard", "fcn-research", "portfolio-management", "ts-tl", "treasury-options"];
  const entries = ["index.html", "work.html", "notes-blogs.html", "logs.html",
    ...projects.map(p => p + "/index.html"), ...readdirSync("notes").filter(p => p.endsWith(".html")).map(p => "notes/" + p)];
  const versions = new Map();
  for (const page of entries) {
    const html = readFileSync(page, "utf8");
    if (html.includes('class="site-nav"')) assert.match(html, /<script src="(?:\.\.\/)?js\/site-navigation\.js\?v=[^"]+"><\/script>/, page);
    for (const [, url] of html.matchAll(/(?:href|src)="((?:\.\.\/)?(?:js|css)\/[^"]+)"/g)) {
      const [asset, query] = url.split("?");
      const file = resolve(dirname(page), asset);
      assert.ok(existsSync(file), page + ": " + asset);
      if (asset.includes("/vendor/")) continue;
      assert.ok(query?.startsWith("v="), page + ": " + url);
      if (versions.has(file)) assert.equal(query, versions.get(file), page + ": " + url);
      versions.set(file, query);
    }
  }
});
