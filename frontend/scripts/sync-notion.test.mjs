import { strict as assert } from "node:assert";
import { mkdtemp, mkdir, readFile, readdir, rm, rmdir, unlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { buildArticleHtml, markdownToHtml, writeArticlePages, writeContentIndex } from "./sync-notion.js";

test("混合的二级列表仍位于父条目中，退出缩进后恢复原列表", () => {
  const html = markdownToHtml([
    "- 父项",
    "  1. 第一项",
    "  2. 第二项",
    "- 另一项",
    "",
    "尾段",
  ].join("\n"));
  assert.match(html, /<li>父项\s*<ol>\s*<li>第一项\s*<\/li>\s*<li>第二项\s*<\/li><\/ol>\s*<\/li>\s*<li>另一项/);
  assert.match(html, /<\/ul>\s*<p>尾段<\/p>/);
});

test("宽松列表中的缩进子项、备注及另起编号保留位置", () => {
  const html = markdownToHtml("1. 父项\n\n  - 子项\n\n    备注\n\n3. 新步骤");
  assert.match(html, /<li>父项\s*<ul>\s*<li>子项\s*<p>备注<\/p>\s*<\/li><\/ul>/);
  assert.match(markdownToHtml("3. 第三步\n4. 第四步"), /<ol start="3">/);
});

test("带续段和配图的知识点保持在同一个列表条目内", () => {
  const html = markdownToHtml("- 分布\n\n  分布说明\n\n  ![示意](plot.png)\n\n  图后备注\n- 数字特征\n\n独立正文");
  assert.match(html, /<ul>\s*<li>分布\s*<p>分布说明<\/p>\s*<figure>.*<\/figure>\s*<p>图后备注<\/p>\s*<\/li>\s*<li>数字特征\s*<\/li><\/ul>\s*<p>独立正文<\/p>/);
});

test("同一层级的不同标记不会让无编号列表吞掉后续编号", () => {
  assert.match(markdownToHtml("- 原则\n1. 步骤\n- 说明"), /<\/ul>\s*<ol>[\s\S]*<\/ol>\s*<ul>/);
});

test("多行公式整体输出，且不会把后续标题吞入公式", () => {
  const formula = String.raw`\begin{aligned}
a&=b\\
c&=d
\end{aligned}`;
  const article = buildArticleHtml({ title:"笔记", kind:"notes" }, "## 一\n\n$$"+formula+"$$\n\n## 二");
  assert.match(article, /class="math-block">\$\$\\begin\{aligned\}[\s\S]*\\end\{aligned\}\$\$<\/div>\s*<h2 id="二">二/);
  assert.ok(article.includes("../js/vendor/katex-0.16.11/katex.min.js"));
  assert.ok(article.includes("../css/vendor/katex-0.16.11/katex.min.css"));
  assert.doesNotMatch(article, /cdn\.jsdelivr\.net/);
});

test("保留行内公式、原样代码和列表中的强调", () => {
  const html = markdownToHtml(["- **父项**：\\(a<b\\)","  - \x60list[-1]\x60","","\x60\x60\x60text","  - 这里是代码","\x60\x60\x60"].join("\n"));
  assert.ok(html.includes("<strong>父项</strong>：\\(a&lt;b\\)"));
  assert.ok(html.includes("<code>list[-1]</code>"));
  assert.match(html, /<pre><code[^>]*>  - 这里是代码<\/code><\/pre>/);
});
test("长笔记的图片延迟加载，保留本地资源路径", () => {
  const html = markdownToHtml("![](../content/assets/notes/note/image-01.png)");
  assert.match(html, /<img loading="lazy" decoding="async" src="\.\.\/content\//);
});

test("重建索引时同时保留 Windows 检出的旧笔记和新生成的笔记", async (t) => {
  const root = await mkdtemp(path.join(tmpdir(), "website-index-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const notes = path.join(root, "notes");
  await mkdir(notes);
  const fixtures = [
    ["旧笔记", "2026-10-04", "Published", "\r\n"],
    ["新笔记", "2026-11-26", "Published", "\n"],
    ["草稿", "2026-11-25", "Draft", "\r\n"],
  ];
  for (const [title, date, status, newline] of fixtures) {
    const body = ["---", 'title: ' + JSON.stringify(title), 'date: ' + JSON.stringify(date),
      'status: ' + JSON.stringify(status), "---", "", "正文"].join(newline);
    await writeFile(path.join(notes, title + ".md"), body, "utf8");
  }

  await writeContentIndex(root);
  const index = JSON.parse(await readFile(path.join(root, "index.json"), "utf8"));
  assert.deepEqual(index.notes.map(({ href }) => href), ["notes/新笔记.html", "notes/旧笔记.html"]);
});

test("本地着色脚本只随有普通代码块的文章加载，保留原样代码", () => {
  const meta = { title: "代码笔记", kind: "notes" };
  const fence = String.fromCharCode(96).repeat(3);
  const article = buildArticleHtml(meta, [fence + "py", 'if x < 1:', '    print("<tag>")', fence].join("\n"));
  assert.match(article, /<pre><code class="language-py">if x &lt; 1:\n    print\(&quot;&lt;tag&gt;&quot;\)<\/code><\/pre>/);
  assert.match(article, /src="\.\.\/js\/vendor\/prism-1\.30\.0\/prism-core\.min\.js"[\s\S]*prism-python\.min\.js[\s\S]*article-code\.js/);
  const noCode = buildArticleHtml(meta, [fence + "mermaid", "graph LR", "A --> B", fence].join("\n"));
  assert.doesNotMatch(noCode, /prism-|article-code\.js/);
});

test("参数表的标识符是代码，表头有列语义，原图链接与缩略图对应", () => {
  const tick = String.fromCharCode(96);
  const table = markdownToHtml("| 参数 | 作用 |\n| --- | --- |\n| " + tick + "index_col" + tick + " | 索引列 |");
  assert.match(table, /<thead>\s*<tr><th scope="col">参数/);
  assert.match(table, /<tbody>\s*<tr><td><code>index_col<\/code>/);
  const image = markdownToHtml("![示意图](../content/assets/notes/test/1.png)");
  assert.match(image, /<a href="([^"]+)"[^>]*><img[^>]* src="\1" alt="示意图">/);
});

test("同源图片按各自排版宽度渲染", () => {
  const html = markdownToHtml("![原宽](logo.png)\n\n![缩窄](logo.png){width=36px}");
  assert.match(html, /<figure><img[^>]+alt="原宽"/);
  assert.match(html, /<figure style="--notion-width:36px" data-notion-width="36"><img[^>]+alt="缩窄"/);
});

test("原生块区分行头与列头，并保留嵌套列表内的复合文字样式", async()=>{
  const {nativeHtml}=await import("./notion-blocks.js");
  const rich=[{type:"text",plain_text:"<key>",annotations:{bold:true,code:true,color:"red"}}];
  const item={type:"bulleted_list_item",bulleted_list_item:{rich_text:rich}};
  const html=nativeHtml([{...item,children:[{type:"quote",quote:{rich_text:rich}}]},item,
    {type:"table",table:{has_row_header:true},children:[{table_row:{cells:[rich,rich]}}]}]);
  assert.match(html,/<ul><li>.*<strong><code>&lt;key&gt;<\/code><\/strong>.*<blockquote>/);
  assert.match(html,/<\/blockquote><\/li><li>/);
  assert.match(html,/<th scope="row">/);assert.doesNotMatch(html,/scope="col"/);
});

test("笔记分章后仅保留正文内的分隔线，旧章节锚点仍能定位", async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), "website-chapters-"));
  t.after(async () => {
    for (const file of await readdir(dir)) await unlink(path.join(dir, file));
    await rmdir(dir);
  });
  const meta = { title: "笔记", kind: "notes" };
  const entry = path.join(dir, "note.html");
  const markdown = "## 第一章\n\n甲\n\n---\n\n乙\n\n---\n\n## 第二章\n\n### A & B\n\n第二章正文";
  await writeArticlePages(entry, meta, markdown);
  let first = await readFile(entry, "utf8");
  const second = await readFile(path.join(dir, "note.chapter-2.html"), "utf8");
  assert.match(first, /<hr>\s*<p>乙<\/p>\s*<\/div>\s*<nav class="chapter-pagination"/);
  assert.doesNotMatch(first, /第二章正文/);
  assert.match(first, /\["a-b","note\.chapter-2\.html"\]/);
  assert.match(second, /<h3 id="a-b">A &amp; B<\/h3>/);

  const nativeBody = "<h2>第一章</h2><p>甲</p><hr><p>乙</p><p><br></p><hr><p><br></p><h2>第二章</h2>";
  await writeArticlePages(entry, meta, "", nativeBody);
  first = await readFile(entry, "utf8");
  assert.match(first, /<hr><p>乙<\/p><\/div>\s*<nav class="chapter-pagination"/);
});
