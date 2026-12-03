function formatDate(value) {
  if (!value) return "Undated";
  return String(value).slice(0, 10).replaceAll("-", ".");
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
    link.append(title, tag, arrow);
    return link;
  }));
}

async function loadContentIndex() {
  const status = document.querySelector(".sync-status");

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
    console.error(error);
  }
}

document.addEventListener("DOMContentLoaded", loadContentIndex);
