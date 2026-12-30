(() => {
  const currentMainScript = document.currentScript;
  if (!(currentMainScript instanceof HTMLScriptElement)) return;
  const siteRoot = new URL("../", currentMainScript.src);

  document.addEventListener("DOMContentLoaded", () => {
    if (document.querySelector('link[data-desktop-pet-style]')) return;
    const petStyles = document.createElement("link");
    petStyles.rel = "stylesheet";
    petStyles.href = new URL("css/desktop-pet.css?v=1.9.3", siteRoot).href;
    petStyles.dataset.desktopPetStyle = "true";
    const petModuleUrl = new URL("js/desktop-pet.js?v=1.9.4", siteRoot).href;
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
