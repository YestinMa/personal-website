(() => {
  const header = document.querySelector(".site-header");
  const toggle = header.querySelector(".nav-toggle");
  const nav = header.querySelector(".site-nav");
  const section = nav.querySelector('[aria-current="page"]');
  const contact = nav.querySelector('a[href="#contact"]');

  function setMenu(open) {
    toggle.setAttribute("aria-expanded", String(open));
    nav.classList.toggle("is-open", open);
  }

  function syncLocation() {
    // Contact 是页内位置；离开页脚锚点后恢复本页原属的栏目。
    const footer = contact && document.getElementById("contact");
    // 短页初次展示仍属于本栏目；长页滚入页脚时才切换为 Contact。
    const atFooter = footer && footer.getBoundingClientRect().top < innerHeight - 1
      && (scrollY > 1 || location.hash === "#contact");
    const current = atFooter ? contact : section;
    for (const link of nav.querySelectorAll("a")) {
      link.classList.toggle("active", link === current);
      if (link === current) link.setAttribute("aria-current", link === contact ? "location" : "page");
      else link.removeAttribute("aria-current");
    }
  }

  toggle.addEventListener("click", () => setMenu(toggle.getAttribute("aria-expanded") !== "true"));
  nav.addEventListener("click", (event) => {
    if (event.target.closest("a")) setMenu(false);
  });
  header.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && toggle.getAttribute("aria-expanded") === "true") {
      setMenu(false);
      toggle.focus();
    }
  });
  document.addEventListener("pointerdown", event => { if (!header.contains(event.target)) setMenu(false); });
  header.addEventListener("focusout", event => { if (!header.contains(event.relatedTarget)) setMenu(false); });
  matchMedia("(max-width: 720px)").addEventListener("change", () => setMenu(false));
  let pending = false;
  function scheduleSync() {
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => { pending = false; syncLocation(); });
  }
  const footer = contact && document.getElementById("contact");
  if (footer) new IntersectionObserver(scheduleSync).observe(footer);
  window.addEventListener("scroll", scheduleSync, {passive:true});
  window.addEventListener("resize", scheduleSync);
  window.addEventListener("hashchange", syncLocation);
  window.addEventListener("pageshow", () => {
    setMenu(false);
    syncLocation();
  });
  syncLocation();
})();
