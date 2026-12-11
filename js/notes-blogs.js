function formatDate(value) {
  if (!value) return "Undated";
  return String(value).slice(0, 10).replaceAll("-", ".");
}

function chapterGrid(noteHref, chapters = []) {
  const grid = document.createElement("span");
  grid.className = "chapter-grid";
  if (!chapters.length) {
    grid.setAttribute("aria-hidden", "true");
    return grid;
  }
  grid.setAttribute("role", "group");
  grid.setAttribute("aria-label", "章节进度");
  const tip = document.getElementById("chapter-tip");
  for (const [index, chapter] of chapters.entries()) {
    const cell = document.createElement("a");
    // 第一章沿用课程入口，其余章节使用静态分页的章号。
    cell.href = index === 0 ? noteHref : noteHref.replace(/\.html$/, `.chapter-${index + 1}.html`);
    cell.className = "chapter-cell";
    const status = ["Ready", "Draft"].includes(chapter.status) ? chapter.status : "Not ready";
    cell.dataset.state = status;
    cell.setAttribute("aria-label", chapter.title + " · " + status);
    const hide = () => { if (tip.anchor === cell) { tip.hidden = true; tip.anchor = null; } };
    const show = () => {
      tip.querySelector("strong").textContent = chapter.title;
      tip.querySelector("small").textContent = status;
      tip.dataset.state = status;
      tip.anchor = cell;
      tip.hidden = false;
      const rect = cell.getBoundingClientRect();
      // 双指缩放时以可视视口为界，而不是仍保持原宽度的布局视口。
      const view = window.visualViewport;
      const x = view?.offsetLeft || 0, y = view?.offsetTop || 0;
      const w = view?.width || innerWidth, h = view?.height || innerHeight;
      tip.style.maxWidth = `min(21rem, ${w - 16}px)`;
      tip.style.left = Math.max(x+8, Math.min(x+w-tip.offsetWidth-8, rect.left+(rect.width-tip.offsetWidth)/2)) + "px";
      tip.style.top = Math.max(y+8, Math.min(y+h-tip.offsetHeight-8, rect.top-y > tip.offsetHeight+10 ? rect.top-tip.offsetHeight-8 : rect.bottom+8)) + "px";
    };
    cell.addEventListener("pointerenter", show);
    cell.addEventListener("pointerleave", hide);
    cell.addEventListener("focus", show);
    cell.addEventListener("blur", hide);
    cell.addEventListener("keydown", event => { if (event.key === "Escape") hide(); });
    grid.append(cell);
  }
  return grid;
}

function renderList(listId, items) {
  const list = document.getElementById(listId);
  if (!list) return;

  list.replaceChildren(...items.map((item, index) => {
    const link = document.createElement("a");
    link.className = "work-row reveal";
    link.style.animationDelay = `${120 + index * 80}ms`;
    link.href = item.href;
    const title = document.createElement("span");
    title.textContent = item.title;
    const tag = document.createElement("small");
    tag.className = "work-tag";
    tag.textContent = item.category || item.kind;
    if (item.date) tag.title = formatDate(item.date);
    const arrow = document.createElement("span");
    arrow.className = "work-arrow";
    arrow.setAttribute("aria-hidden", "true");
    arrow.textContent = "↗";
    if (listId === "notes-list") {
      const row = document.createElement("div");
      row.className = "work-row note-row reveal";
      row.style.animationDelay = link.style.animationDelay;
      link.className = "note-title";
      link.append(title);
      row.append(link, chapterGrid(item.href, item.chapters), tag, arrow);
      return row;
    }
    link.append(title, tag, arrow);
    return link;
  }));
}

async function loadContentIndex() {
  const status = document.querySelector(".sync-status");

  const retry = document.getElementById("retry-notes");
  retry.hidden = true;
  status.textContent = "正在加载笔记目录…";
  try {
    const response = await fetch("content/index.json", { cache: "no-store" });
    if (!response.ok) throw new Error(`Content index returned ${response.status}`);

    const data = await response.json();
    const notes = Array.isArray(data.notes) ? data.notes : [];
    const blogs = Array.isArray(data.blog) ? data.blog : [];
    renderList("notes-list", notes);
    renderList("blog-list", blogs);
    document.getElementById("blogs-section").hidden = !blogs.length;
    if (status) status.textContent = notes.length || blogs.length ? "" : "暂无已发布的笔记。";
  } catch (error) {
    renderList("notes-list", []);
    renderList("blog-list", []);
    if (status) status.textContent = "笔记目录暂时无法加载。";
    retry.hidden = false;
    console.error(error);
  }
}

document.addEventListener("DOMContentLoaded", () => {
  const tip = document.getElementById("chapter-tip");
  const dismiss = () => { tip.hidden = true; tip.anchor = null; };
  window.addEventListener("scroll", dismiss, {passive:true});
  window.addEventListener("resize", dismiss);
  window.visualViewport?.addEventListener("resize", dismiss);
  window.visualViewport?.addEventListener("scroll", dismiss);
  document.addEventListener("pointerdown", e => { if (!e.target.closest(".chapter-cell")) dismiss(); });
  document.getElementById("retry-notes").addEventListener("click", loadContentIndex);
  loadContentIndex();
});
