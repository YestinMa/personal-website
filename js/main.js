document.addEventListener("DOMContentLoaded", () => {
  const parallaxTitles = document.querySelectorAll(".display-name, [data-pointer-parallax]");
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const finePointer = matchMedia("(hover: hover) and (pointer: fine)");
  if (!parallaxTitles.length) return;

  let frame = 0;
  let targetX = 0;
  let targetY = 0;

  // 将指针位置映射到极小位移，并通过动画帧合并高频事件，保持排版稳定。
  const renderOffset = () => {
    parallaxTitles.forEach((title) => {
      // reveal 动画保留自己的 transform，独立位移不会被 forwards 的终帧覆盖。
      title.style.translate = `${targetX}px ${targetY}px`;
    });
    frame = 0;
  };

  window.addEventListener("pointermove", (event) => {
    if (event.pointerType === "touch") { if (targetX || targetY) reset(); return; }
    if (!finePointer.matches || reduceMotion.matches) return;
    targetX = ((event.clientX / window.innerWidth) - 0.5) * 8;
    targetY = ((event.clientY / window.innerHeight) - 0.5) * 8;
    if (!frame) frame = window.requestAnimationFrame(renderOffset);
  }, { passive: true });

  const reset = () => {
    targetX = 0;
    targetY = 0;
    if (!frame) frame = window.requestAnimationFrame(renderOffset);
  };
  document.addEventListener("mouseleave", reset);
  finePointer.addEventListener("change", reset);
  reduceMotion.addEventListener("change", reset);
});

(() => {
  const currentMainScript = document.currentScript;
  if (!(currentMainScript instanceof HTMLScriptElement)) return;
  const siteRoot = new URL("../", currentMainScript.src);

  document.addEventListener("DOMContentLoaded", () => {
    if (document.querySelector('link[data-desktop-pet-style]')) return;
    const petStyles = document.createElement("link");
    petStyles.rel = "stylesheet";
    petStyles.href = new URL("css/desktop-pet.css?v=1.8.5", siteRoot).href;
    petStyles.dataset.desktopPetStyle = "true";
    const petModuleUrl = new URL("js/desktop-pet.js?v=1.8.5", siteRoot).href;
    // 样式就绪后再加载组件，避免慢速网络下未应用 CSS 的桌宠短暂闪现。
    petStyles.addEventListener("load", () => {
      void import(petModuleUrl).catch((error) => console.error(`桌宠模块加载失败：${petModuleUrl}`, error));
    }, { once: true });
    petStyles.addEventListener("error", () => {
      console.error(`桌宠样式加载失败：${petStyles.href}`);
    }, { once: true });
    document.head.append(petStyles);
  });
})();
