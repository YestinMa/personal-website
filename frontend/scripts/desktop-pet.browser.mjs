// 启动本地站点后执行 node frontend/scripts/desktop-pet.browser.mjs；浏览器环境需提供 playwright-core 和 Edge。
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";

const { chromium } = createRequire(import.meta.url)("playwright-core");
const base = process.argv[2] || "http://127.0.0.1:8000";

async function openPage(t) {
  const browser = await chromium.launch({ channel: process.env.QA_BROWSER || "msedge" });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.setDefaultTimeout(5000);
  page.on("pageerror", error => assert.fail(error.message));
  return page;
}

async function checkDog(page) {
  // 状态名正确并不代表图片已绘制；透明画布或零星残留像素不算成功。
  const pixels = await page.locator("canvas.desktop-pet-sprite").evaluate(el => {
    const data = el.getContext("2d").getImageData(0, 0, el.width, el.height).data;
    let count = 0;
    for (let i = 3; i < data.length; i += 4) if (data[i] > 128) count++;
    return count;
  });
  assert.ok(pixels > 5000, "柴犬画布未完整绘制");
}

test("画布恢复后狗窝两层立即重绘，拖回窝的趴姿不残留站姿", async t => {
  const page = await openPage(t);
  // 固定在趴姿首帧，回窝后可直接比对同一帧的全部像素，包括透明区域。
  const start = new Date("2026-01-01T00:00:00Z");
  await page.clock.install({ time: start });
  await page.clock.pauseAt(start.getTime() + 1000);
  await page.goto(base + "/work.html");
  const actor = page.locator(".desktop-pet-actor");
  await actor.waitFor();
  await page.locator(".desktop-pet-bed--visual-front[width='256']:not([hidden])").waitFor();
  const layers = page.locator(".desktop-pet-root canvas");
  const snapshot = () => layers.evaluateAll(nodes => nodes.map(canvas => canvas.toDataURL()));
  const initial = await snapshot();
  assert.equal(initial.length, 3);
  // 模拟浏览器回收并恢复画布：像素被清空，合成模式等绘图状态也恢复默认值。
  await layers.evaluateAll(nodes => {
    for (const canvas of nodes) {
      canvas.getContext("2d").reset();
      canvas.dispatchEvent(new Event("contextrestored"));
    }
  });
  const restored = await snapshot();
  const box = await actor.boundingBox();
  const x = box.x + box.width / 2;
  await page.mouse.move(x, box.y + box.height / 3);
  await page.mouse.down();
  await page.mouse.move(x, box.y - 80, { steps: 4 });
  await page.mouse.up();
  await page.clock.runFor(900);
  assert.equal(await page.locator("[data-pet-state=enterBed]").count(), 1);
  await page.clock.runFor(1300);
  assert.equal(await page.locator("[data-pet-state=idle]").count(), 1);
  const returned = await snapshot();
  assert.ok(returned.every((pixels, i) => pixels === initial[i]), "回窝后有残影或狗窝缺失");
  assert.ok(restored.every((pixels, i) => pixels === initial[i]), "画布恢复时未立即重绘当前画面");
});

test("特效延迟不阻塞首帧，坐姿连续失败后保留原姿态并自动恢复", async t => {
  const page = await openPage(t);
  await page.clock.install();
  let releaseHeart, releaseSit, attempts = 0;
  const heart = new Promise(resolve => { releaseHeart = resolve; });
  const sit = new Promise(resolve => { releaseSit = resolve; });
  await page.route("**/effects-hearts.png*", async route => {
    await heart;
    await route.continue();
  });
  await page.route("**/shiba-sit.png*", async route => {
    if (++attempts <= 3) return route.abort();
    await sit;
    await route.continue();
  });
  try {
    await page.goto(base + "/index.html", { waitUntil: "domcontentloaded" });
    await page.locator("canvas.desktop-pet-sprite").waitFor();
    await checkDog(page);
    releaseHeart();
    // 首次自然坐下发生在 6～14 秒，逐步推进计时，留出网络回调间隙。
    for (let i = 0; i < 16; i++) {
      await page.clock.runFor(1000);
      if (await page.locator("[data-pet-state=sit]").count()) break;
    }
    await page.clock.runFor(320);
    assert.equal(await page.locator("[data-pet-state=sit]").count(), 1);
    await checkDog(page);
    releaseSit();
    await page.waitForFunction(() =>
      document.querySelector(".desktop-pet-sprite-stage").style.getPropertyValue("--bed-offset") === "-16px");
    await checkDog(page);
    assert.equal(attempts, 4);
  } finally {
    releaseHeart();
    releaseSit();
  }
});

test("拖出窝后落地，视口缩小时回窝且保持可见", async t => {
  const page = await openPage(t);
  await page.goto(base + "/index.html");
  const actor = page.locator(".desktop-pet-actor");
  await actor.waitFor();
  const box = await actor.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 3);
  await page.mouse.down();
  await page.mouse.move(box.x - 280, box.y - 160, { steps: 6 });
  await page.locator("[data-drag-target=dog]").waitFor();
  await checkDog(page);
  await page.mouse.up();
  await page.locator("[data-fall-target=dog]").waitFor();
  await page.setViewportSize({ width: 390, height: 740 });
  await page.locator("[data-pet-location=bed][data-pet-state=idle]:not([data-fall-target])").waitFor();
  const landed = await actor.boundingBox();
  assert.ok(landed.y >= 0 && landed.y + landed.height <= 740);
  await checkDog(page);
});

test("柴犬经过页脚邮箱时保持原有落点，在文字前方正常显示", async t => {
  const page = await openPage(t);
  await page.goto(base + "/index.html");
  const actor = page.locator(".desktop-pet-actor");
  await actor.waitFor();
  const start = await actor.boundingBox();
  const mail = await page.locator('.footer-contact a[href^="mailto:"]').boundingBox();
  const x = mail.x + mail.width / 2;
  const y = mail.y + mail.height / 2;
  await page.mouse.move(start.x + start.width / 2, start.y + start.height / 3);
  await page.mouse.down();
  await page.mouse.move(x, start.y - 100, { steps: 6 });
  await page.mouse.up();
  // 等到真正开始横向行走，排除拖拽、落地和换帧期间的临时姿势。
  await page.waitForFunction(center => {
    const dog = document.querySelector('[data-pet-state="walk"] .desktop-pet-actor');
    if (!dog) return false;
    const rect = dog.getBoundingClientRect();
    return Math.abs(rect.x + rect.width / 2 - center) > 5;
  }, x);
  const result = await actor.evaluate((dog, point) => ({
    front: dog.contains(document.elementFromPoint(point.x, point.y)),
    opacity: getComputedStyle(dog).opacity,
    layerOpacity: getComputedStyle(dog.closest("[data-desktop-pet]")).opacity,
    bottom: innerHeight - dog.getBoundingClientRect().bottom,
  }), { x, y });
  assert.ok(result.front);
  assert.equal(result.opacity, "1");
  assert.equal(result.layerOpacity, "1");
  assert.ok(Math.abs(result.bottom - 18) < 1);
});
