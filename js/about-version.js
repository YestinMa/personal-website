async function showSiteVersion() {
  const label = document.getElementById("site-version");
  try {
    const response = await fetch("./VERSION", { cache: "no-cache" });
    if (!response.ok) throw new Error(`VERSION returned ${response.status}`);
    const version = (await response.text()).trim();
    if (!/^\d+\.\d+(?:\.\d+)?(?:-formal|-add-fix)?$/.test(version)) throw new Error("Invalid website version");
    label.textContent = ` · v${version}`;
    label.hidden = false;
  } catch (error) {
    console.error("Unable to load the website version.", error);
  }
}

void showSiteVersion();
