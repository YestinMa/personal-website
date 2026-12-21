(() => {
  const content = document.querySelector(".article-content");
  const current = location.origin + location.pathname;
  const trigger = document.createElement("button");
  trigger.className = "note-find-open";
  trigger.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg>搜索笔记 <kbd>Ctrl F</kbd>';
  if (navigator.platform.includes("Mac")) trigger.querySelector("kbd").textContent = "⌘ F";
  document.querySelector(".article-breadcrumb, .work-main .eyebrow").append(trigger);

  const panel = document.createElement("section");
  panel.className = "note-find";
  panel.hidden = true;
  panel.setAttribute("role", "search");
  panel.innerHTML = [
    '<div class="find-row"><input type="search" aria-label="搜索笔记" placeholder="输入关键词…" autocomplete="off">',
    '<button aria-label="上一个" title="上一个 (Shift+Enter)">↑</button>',
    '<button aria-label="下一个" title="下一个 (Enter)">↓</button>',
    '<button aria-label="关闭搜索" title="关闭 (Esc)">×</button></div>',
    '<div class="find-row"><select aria-label="搜索范围"><option value="all">整个笔记</option>',
    '<option value="local">当前及子页面</option></select><output></output></div>',
    '<div class="find-results"></div>'
  ].join("");
  document.body.append(panel);
  const input = panel.querySelector("input");
  const scope = panel.querySelector("select");
  if (!content) {
    scope.options[0].text = "全部笔记";
    scope.disabled = true;
    scope.options[1].remove();
  }
  const status = panel.querySelector("output");
  const list = panel.querySelector(".find-results");
  const [prev, next, close] = panel.querySelectorAll("button");
  const cache = new Map();
  let hits = [], active = -1, revision = 0, timer, priorFocus;

  // 按段落拼接相邻文字，允许命中跨粗体、链接和代码着色节点的词组。
  function collect(root, live) {
    const blocks = [];
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let block;
    while (walker.nextNode()) {
      const node = walker.currentNode;
      const parent = node.parentElement;
      if (parent.closest(".katex-mathml, .article-code-bar, .article-construction-placeholder, script, style, svg, button")) continue;
      const owner = parent.closest("p, li, h1, h2, h3, h4, h5, h6, pre, td, th, figcaption, summary, div, blockquote");
      if (owner !== block?.owner) {
        block = { owner, text: "", nodes: [] };
        blocks.push(block);
      }
      if (live) block.nodes.push({ node, start: block.text.length });
      block.text += node.data;
    }
    // 其他章节只缓存纯文本，避免常驻整棵公式 DOM。
    return live ? blocks : blocks.map(({ text }) => ({ text }));
  }

  async function readPage(url) {
    if (url === current) return collect(content, true);
    if (!cache.has(url)) {
      const task = fetch(url).then(async response => {
        if (!response.ok) throw Error(response.status);
        // template 中的图片、脚本不会在检索时加载或执行。
        const template = document.createElement("template");
        template.innerHTML = await response.text();
        const article = template.content.querySelector(".article-content");
        if (!article) throw Error("缺少章节正文");
        return collect(article, false);
      });
      cache.set(url, task);
      task.catch(() => cache.delete(url));
    }
    return cache.get(url);
  }

  function pages() {
    if (!content) {
      return [...document.querySelectorAll(".note-row")].flatMap(row => {
        const title = row.querySelector(".note-title");
        const chapters = [...row.querySelectorAll(".chapter-cell")];
        return (chapters.length ? chapters : [title]).map(a => ({
          url: a.href, label: [title.textContent, a.ariaLabel?.split(" · ")[0]].filter(Boolean).join(" / ")
        }));
      });
    }
    const links = [...document.querySelectorAll("[data-chapter-links] > li > a")];
    const chapters = new Map(links.map(a => [a.href, a.textContent]));
    if (!chapters.has(current)) chapters.set(current, document.querySelector(".article-title").textContent);
    if (scope.value === "local") return [{ url: current, label: chapters.get(current) }];
    return Array.from(chapters, ([url, label]) => ({ url, label }));
  }

  function rangeFor(hit) {
    const { nodes } = hit.block;
    const first = nodes.findLast(n => n.start <= hit.start);
    const last = nodes.findLast(n => n.start < hit.end);
    const range = new Range();
    range.setStart(first.node, hit.start - first.start);
    range.setEnd(last.node, hit.end - last.start);
    return range;
  }

  function clearPaint() {
    CSS.highlights?.delete("note-match");
    CSS.highlights?.delete("note-selected");
  }

  function paint() {
    if (!CSS.highlights) return;
    const matches = new Highlight();
    const selected = new Highlight();
    for (const hit of hits) {
      if (hit.url === current) (hit === hits[active] ? selected : matches).add(rangeFor(hit));
    }
    CSS.highlights.set("note-match", matches);
    CSS.highlights.set("note-selected", selected);
  }

  function count() {
    prev.disabled = next.disabled = !hits.length;
    status.textContent = hits.length ? (active < 0 ? hits.length + " 处匹配" : (active + 1) + " / " + hits.length) : "没有匹配结果";
  }

  function select(index) {
    if (!hits.length) return;
    active = (index + hits.length) % hits.length;
    const hit = hits[active];
    if (hit.url !== current) {
      // 片段只在浏览器内传递；按章内序号定位，不依赖其他章节的加载顺序。
      location.assign(hit.url + "#find=" + encodeURIComponent(input.value.trim()) + "&hit=" + hit.ordinal);
      return;
    }
    list.hidden = true;
    input.focus({ preventScroll: true });
    count();
    paint();
    const range = rangeFor(hit);
    for (let el = range.startContainer.parentElement; el; el = el.parentElement) {
      if (el.tagName === "DETAILS") el.open = true;
    }
    range.startContainer.parentElement.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
    const pre = range.startContainer.parentElement.closest("pre");
    if (pre && pre.scrollWidth > pre.clientWidth) {
      pre.scrollLeft += range.getBoundingClientRect().left - pre.getBoundingClientRect().left - 24;
    }
    window.scrollBy({ top: range.getBoundingClientRect().top - innerHeight * 0.45, behavior: "instant" });
  }

  function renderMore(start = 0) {
    const end = Math.min(start + 50, hits.length);
    for (let i = start; i < end; i++) {
      const { block, label, start: from, end: to } = hits[i];
      const row = document.createElement("button");
      const title = document.createElement("small");
      title.textContent = label;
      const mark = document.createElement("mark");
      mark.textContent = block.text.slice(from, to);
      row.append(title, (from > 24 ? "…" : "") + block.text.slice(Math.max(0, from - 24), from),
        mark, block.text.slice(to, to + 38) + (to + 38 < block.text.length ? "…" : ""));
      row.onclick = () => select(i);
      list.append(row);
    }
    if (end < hits.length) {
      const more = document.createElement("button");
      more.textContent = "显示更多";
      more.onclick = () => { more.remove(); renderMore(end); };
      list.append(more);
    }
  }

  async function search(id, target) {
    const query = input.value.trim();
    const pattern = new RegExp(query.replace(/[.*+?^$(){}|[\]\\]/g, "\\$&"), "gi");
    const sources = pages();
    const results = await Promise.allSettled(sources.map(page => readPage(page.url)));
    // 快速连续输入时，较早的请求不能覆盖新范围或重新打开搜索栏。
    if (id !== revision) return;
    results.forEach((result, i) => {
      if (result.status !== "fulfilled") return;
      let ordinal = 0;
      for (const block of result.value) {
        for (const match of block.text.matchAll(pattern)) {
          hits.push({ ...sources[i], block, ordinal: ordinal++, start: match.index, end: match.index + match[0].length });
        }
      }
    });
    count();
    renderMore();
    const index = hits.findIndex(hit => hit.url === current && hit.ordinal === target);
    if (index >= 0) select(index);
    else paint();
    const failed = results.filter(r => r.status === "rejected").length;
    if (failed) status.textContent += " · " + failed + " 章未加载";
    if (!sources.length) status.textContent = "目录未加载，请重试";
  }

  function update(target) {
    clearTimeout(timer);
    revision++;
    hits = [];
    active = -1;
    clearPaint();
    list.replaceChildren();
    list.hidden = false;
    prev.disabled = next.disabled = true;
    status.textContent = input.value.trim() ? "正在查找…" : "";
    if (input.value.trim()) timer = setTimeout(search, 100, revision, target);
  }

  function openSearch(target) {
    if (panel.hidden) {
      priorFocus = document.activeElement;
      panel.hidden = false;
      update(target);
    }
    list.hidden = false;
    input.focus();
    input.select();
  }

  function dismiss() {
    revision++;
    clearTimeout(timer);
    panel.hidden = true;
    clearPaint();
    priorFocus?.focus({ preventScroll: true });
  }

  trigger.onclick = () => openSearch();
  input.oninput = scope.onchange = () => update();
  input.onclick = () => { list.hidden = false; };
  prev.onclick = () => select(active < 0 ? hits.length - 1 : active - 1);
  next.onclick = () => select(active + 1);
  close.onclick = dismiss;
  document.addEventListener("keydown", event => {
    if (event.isComposing) return;
    if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === "f") {
      event.preventDefault();
      preview.close();
      openSearch();
    } else if (!panel.hidden && !preview.open) {
      if (event.key === "Escape") dismiss();
      if (event.target === input && event.key === "Enter") {
        event.preventDefault();
        (event.shiftKey ? prev : next).click();
      }
    }
  });

  // Prism 在进入视口时替换代码节点，按原文重新绑定高亮。
  if (content) new MutationObserver(records => {
    if (panel.hidden || !hits.length) return;
    const changed = new Map();
    for (const record of records) {
      const pre = record.target.closest("pre");
      if (pre) changed.set(pre, collect(pre, true)[0]);
    }
    if (!changed.size) return;
    for (const hit of hits) {
      const block = changed.get(hit.block.owner);
      if (block && block.text === hit.block.text) hit.block = block;
    }
    paint();
  }).observe(content, { childList: true, subtree: true });

  const params = new URLSearchParams(location.hash.slice(1));
  if (content && params.get("find")?.trim()) {
    input.value = params.get("find");
    history.replaceState(history.state, "", location.pathname + location.search);
    openSearch(Number(params.get("hit")));
  }

  const preview = document.createElement("dialog");
  preview.className = "note-preview";
  preview.setAttribute("aria-label", "图片预览");
  preview.innerHTML = '<img alt=""><button aria-label="关闭图片">×</button>';
  document.body.append(preview);
  const enlarged = preview.querySelector("img");
  let source, closing = false;
  function animateZoom(reverse) {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const a = source.getBoundingClientRect(), b = enlarged.getBoundingClientRect();
    // 从原图中心平移并缩放，关闭时按当前视口重新计算落点。
    const dx = a.left + a.width / 2 - b.left - b.width / 2;
    const dy = a.top + a.height / 2 - b.top - b.height / 2;
    return enlarged.animate([
      { transform: "translate(" + dx + "px," + dy + "px) scale(" + a.width / b.width + ")" },
      { transform: "none" }
    ], { duration: 230, direction: reverse ? "reverse" : "normal", easing: "cubic-bezier(.22,.7,.2,1)" });
  }
  preview.onclick = preview.oncancel = async event => {
    event.preventDefault();
    if (closing) return;
    closing = true;
    await animateZoom(true)?.finished;
    preview.close();
    closing = false;
  };
  document.addEventListener("DOMContentLoaded", () => {
    content?.querySelectorAll("img").forEach(img => {
      const link = img.closest("a");
      if (link && link.href !== img.src) return;
      const control = link || img;
      control.setAttribute("role", "button");
      control.setAttribute("aria-label", "放大图片 " + img.alt);
      control.tabIndex = 0;
      if (link) link.removeAttribute("target");
      control.onkeydown = event => {
        if (event.key === " " || event.key === "Enter") {
          event.preventDefault();
          control.click();
        }
      };
      control.onclick = event => {
        event.preventDefault();
        if (!img.naturalWidth) return;
        source = img;
        enlarged.src = img.currentSrc;
        enlarged.alt = img.alt;
        enlarged.style.aspectRatio = img.naturalWidth + "/" + img.naturalHeight;
        enlarged.style.width = "min(94vw, " + 88 * img.naturalWidth / img.naturalHeight + "dvh)";
        preview.showModal();
        animateZoom(false);
      };
    });
  });
})();
