import assert from "node:assert/strict";
import test from "node:test";
import {nativeHtml} from "./notion-blocks.js";
import {readingBlocks} from "./fixtures/reading-blocks.mjs";

test("原生块保留嵌套范围、编号、任务状态和列宽", () => {
  const html=nativeHtml(readingBlocks);
  assert.match(html,/<ol><li>第一步<ul><li>取样<\/li><\/ul><p>保留观测值。<\/p>[\s\S]+?<figure data-notion-width="160">[\s\S]+?<pre><code class="language-python">[\s\S]+?<\/pre><\/li><li>第二步<\/li><\/ol>/);
  assert.match(html,/<ul class="note-tasks"><li><input[^>]+checked>[\s\S]+?<li><input[^>]+任务状态">/);
  assert.match(html,/<aside class="note-callout"[\s\S]*限定于闭区间。<\/p><\/div><\/aside>/);
  assert.match(html,/<details[^>]*><summary>展开推导<\/summary><p>代入上式。<\/p><\/details>/);
  assert.equal((html.match(/class="note-column" style="--column-weight:/g)||[]).length,2);
  assert.match(html,/<a href="https:\/\/example.org\/"><span style="background:[^"]+"><s><u><em><strong>来源/);
  assert.match(html,/<th scope="col">样本列 0/);
  assert.match(html,/<th scope="row">0/);
  assert.ok(html.includes('data-tex="display">\\begin{aligned}a&amp;=1\\\\b&amp;=2\\end{aligned}'));
  assert.ok(html.includes('data-tex="inline">x_i</span>'));
});
