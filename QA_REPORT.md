# personal-website 全站 QA 审计

**结论：建议审阅修复分支。** 桌面、笔记本、平板和手机共 248 个页面样本均可加载；修复后未检出页面级横向溢出、站内失效链接、重复 ID、非预期网络错误或未处理异常。最重要的修复是消除因子看板的请求竞争：快速切换因子、股票池或组合时，最后显示的数字来自最后一次选择。数学字体冷加载仍会引起部分章节换行，详见 QA-15。

分支：`codex/site-qa-audit`。修复前基线：`f43a7d6`，含 1.4.1-formal 的章节直达链接。审计范围为静态发布站点；未合并、部署或同步 Notion，未改动策略、研究数据或回测结果。

## 范围与证据

| 项目 | 实测范围 |
|---|---|
| 页面 | About、Work、Notes、Logs；FCN、Factor Dashboard、大类资产配置、TS–TL、美债期权；5 门笔记的 51 个章节；2 条保留的旧笔记网址。共 62 条入口，旧网址按重定向后的页面验收。 |
| 环境 | Windows NT 10.0.26300，Node.js 24.16.0，Playwright Core 1.66.0 启动 Microsoft Edge 158.0.4370.61。本地 HTTP 提供静态发布资源。 |
| 视口 | 1440×900、1280×800、820×1180、390×844；平板和手机启用触摸输入。每个入口在每个尺寸均实际打开并截图。 |
| 浏览器条件 | 标签页原生缩放 80%、125%、200%，最后恢复 100%；另测 150% 可视视口缩放。慢网禁用缓存，延迟 180 ms、下载 200,000 B/s、上传 90,000 B/s；独立注入 HTTP 503、业务脚本中断及请求乱序。 |
| 交互 | 章节跳转与目录定位、刷新与前进后退、Tab/Enter/Space/Escape、图幅调节与复制、菜单跨断点、图表筛选与悬停、连续操作、桌宠反应与拖动取消。视觉动画与研究数值分开验收。 |

**截图：** 本地保存在 `qa/before/`、`qa/after/`，对照索引为 `qa/SCREENSHOTS.md`；截图和索引不纳入 Git。**原始记录：** [修复前遍历](qa/before/results.json)、[修复后遍历](qa/after/results.json)、[修复前专项交互](qa/before/interactions/interactions.json)、[修复后专项交互](qa/after/interactions/interactions.json)、[缩放、慢网及乱序回包](qa/after/conditions/conditions.json)。

全站回归中，212 次从正文或旧网址进入另一章均成功；22 项专项浏览器交互通过。另有 22 项资源、日志及笔记渲染测试和 4 项 FCN 单元测试通过。

## 问题与回归结果

严重度按实际后果划分：**高**表示可能显示错误研究结果或主要入口不可用；**中**表示操作受阻、无法原地恢复或明显影响阅读；**低**表示信息、资源或动效不一致。下表列源文件；笔记 HTML 由模板离线重建，研究作品的发布包由对应前端入口重建。

| 编号 / 严重度 | 页面与复现 | 根因、修改文件 | 回归结果 |
|---|---|---|---|
| QA-01 · 低 | FCN：检查页脚 Email 的目标。 | React 页脚单独写了旧 Outlook 地址。将页脚从 `frontend/fcn-research/src/App.tsx` 移至 `frontend/fcn-research/index.html` 并统一地址。 | 实际链接为 `mailto:yestyn_ma@163.com`，与 About 一致。 |
| QA-02 · 中 | 从 About、Work、Notes 和正文分别加载同一份 `style.css`，比较请求 URL。 | 静态入口、生成模板和研究项目模板各用不同版本。统一同一资源的版本；`scripts/public-assets.test.mjs` 在 Pages 工作流检查全部入口的公共资源路径及版本。涉及根目录四个 HTML、研究页入口、`frontend/scripts/sync-notion.js`、`.github/workflows/pages.yml`。 | 全部入口通过；独立版本的 KaTeX、Prism 及带指纹的 Vite 资源继续使用原机制。 |
| QA-03 · 中 | 长笔记访问 `#contact`，再手动滚回页首。 | `js/site-navigation.js` 只看 hash，没有判断页脚是否在视口。改为按实际位置同步栏目；短页首屏保留本栏目。 | 到页脚显示 Contact，滚回顶部恢复 Notes，即使地址仍含原 hash。 |
| QA-04 · 中 | 手机打开菜单，点击正文、移走焦点，或拉宽到桌面再缩回。 | 菜单状态只随菜单内操作变化。`js/site-navigation.js` 增加外部点击、焦点离开及断点切换关闭。 | 外部点击与跨断点后均关闭；Escape 关闭并把焦点还给按钮。 |
| QA-05 · 高 | 阻断研究作品的业务 JS，再从手机导航返回 Work。 | 公共导航由 React 业务入口导入，图表包失败连带导航失效。修改 `frontend/{fcn-research,portfolio-management,rates-showcase}/src/main.tsx` 及四个研究页 HTML 模板，改由页面壳加载公共脚本。 | FCN、大类资产配置、TS–TL、美债期权在业务包不可用时仍能打开菜单、定位 Contact 并返回 Work。 |
| QA-06 · 中 | 延迟 Notes 索引响应，再令首次请求返回 503。 | 初始状态为空、失败只能整页刷新。修改 `notes-blogs.html`、`js/notes-blogs.js`：显示加载状态、失败提示及原地重试，数据返回前不展示空博客栏目。 | 加载 → 失败 → 点击重试恢复 51 个色块；真实错误仍保留在 Console。 |
| QA-07 · 中 | 触屏点击相邻章节；放大页面后在边缘聚焦色块。 | 触摸目标只有 16×16 CSS px；提示框主要按布局视口定位。`css/style.css`、`js/notes-blogs.js` 调整粗指针目标、换行及可视视口限位。 | 手机实测 24×28 CSS px，保留 11 列、单击直达。51 个链接逐章匹配标题；首、中、末色块提示均在视口内，Escape 可关闭。缩放状态 |
| QA-08 · 低 | 触屏滑过标题；在桌面入场动画完成后移动鼠标。 | 触摸事件也写入位移；入场动画的终帧又覆盖了鼠标指定的 transform。`js/main.js`、`css/style.css` 区分输入设备、减少动态效果偏好及两种位移。 | 触摸不触发视差；桌面终帧后仍有轻微跟随；切换减少动态效果后复位。色块悬停中移出，提示和位移均收回。 |
| QA-09 · 高 | 依次选择 A、B，让 A 的真实静态 JSON 最后返回。相同方式切换 Barra 股票池和组合运行。 | 异步回调直接写共享面板状态，标签和数列可能来自不同选择。`factor-dashboard/static/app.js` 分开管理刷新、因子、区间、股票池及组合请求，过期响应不再写入当前面板。 | 基线实际出现标题已切换、数列仍为旧因子；修复后逐项比对最终因子的净值序列、股票池明细和组合详情，与最终选择的原始 JSON 一致。 |
| QA-10 · 中 | 看板加载超过 3 秒，再令汇总接口失败。 | 暂停维护仅通过短时 toast 通告，加载失败调用阻塞式 alert。`factor-dashboard/index.html`、`factor-dashboard/static/app.js` 改为常驻历史快照说明和页内错误，复用刷新按钮。 | 503 时无原生弹窗；失败状态可继续导航，恢复网络后刷新恢复。 |
| QA-11 · 中 | 看板从 Barra 切换到组合回测，后退、前进、刷新。 | 视图切换取消了链接默认行为，却不记录历史。`factor-dashboard/static/app.js` 复用原视图 hash，恢复对应面板。 | 后退返回 Barra；前进并刷新后仍是组合回测。 |
| QA-12 · 中 | 只用键盘选择看板因子行和组合卡片。 | 行与卡片只有点击监听，重绘时还会丢失焦点。`factor-dashboard/static/app.js`、`static/styles.css` 在名称位置使用原生按钮，重绘后恢复焦点，保留整行点击。 | Enter 选择因子，Space 选择组合；选中状态正确，焦点留在所选项。 |
| QA-13 · 中 | 默认停靠的桌宠与页脚 GitHub、正文 Copy 或图幅手柄相遇时，检查控件中心实际命中对象。 | 桌宠浮层高于操作控件；页脚右端也是默认停靠位置。`css/style.css` 为桌面页脚留出停靠空间，提升必要控件和提示框层级。 | 基线 15 个页面/尺寸样本发生命中冲突，修复后为 0。Copy 可复制、图幅可拖动及键盘调节；桌宠自身仍能点击和拖动。 |
| QA-14 · 中 | 390 px 手机打开随机过程第四章，滚到含 αP=α 的宽表。 | KaTeX 无障碍节点绝对定位时逃离了表格的局部滚动范围。`css/note-typography.css` 为表格滚动容器建立定位上下文。 | 修复前页面宽 500 px；修复后内容宽 375 px（其余为滚动条预留），表内单独滚动 60 px，公式及读屏文本均在。 |
| QA-15 · 中 | 冷加载最优化方法、随机过程等含公式和图片的章节，观察首屏及页脚锚点。 | 原生公式在浏览器二次排版，懒加载图片未预留固有尺寸。`frontend/scripts/sync-notion.js` 用现有 KaTeX 在生成时排原生公式、读取本地图片尺寸；`js/article.js`、`css/note-typography.css` 让首帧图幅与拖动组件一致。 | 逐章比对 1,522 个原生公式的 TeX、318 个代码块及已有标题 ID；157 张插图均有尺寸。锚点、复制、图幅调节通过。首屏偏移明显减少，数学字体加载仍有残余，见下节。 |
| QA-16 · 中 | 冷加载大类资产配置或 FCN，在数据返回前观察页脚位置。 | 业务容器初始为空，页脚先占首屏，研究正文挂载后被推走。两页共用 `css/style.css` 的根容器规则预留首屏高度，图表内部的挂载点不受影响。 | 平板首屏布局偏移采样由 0.177 降至 0，修复后四档视口本轮均为 0；图表悬停和市场方向切换正常。 |
| QA-17 · 低 | 新浏览器上下文首次打开 About，观察 Console 和默认图标请求。 | 页面没有声明站标，浏览器请求不存在的 favicon。增加 `images/site-mark.svg`，由四个主入口、看板、研究页和正文模板显式引用。 | 四档视口冷启动不再出现站标 404。 |

## 仍需区分的现象

- **布局偏移并未清零。** 以页面打开后的 Layout Shift 事件求和（排除近期用户输入），这是本地首屏样本，不是线上用户的 Core Web Vitals。修复前有 43/248 个样本超过 0.1，修复后为 8/248；最大样本约从 0.433 降至 0.234。最优化方法第六章在延迟数学字体时仍有行高及换行变化。对照测试中，预加载四个数学字体未消除这次重排，因此未增加该项请求，也未隐藏正文来压低指标。
- **桌宠动画本身未复现卡死。** 用键盘触发反应，记录开始、反应中、结束和拖动打断。状态从 idle 进入 react 后恢复；取消拖动后没有残留拖动标记。已复现的是控件遮挡（QA-13），不是桌宠状态机故障。
- **研究图表未复现全屏遮挡或数据变化。** FCN 的 8 个图区逐一滚入视口并挂载，筛选后可绘制；大类资产配置、TS–TL 和美债期权实测图表悬停及改宽后重排。当前研究项目壳未挂载桌宠，图表与桌宠同时出现不是这些页面的实际运行状态。
- **边界。** 四档尺寸和触摸输入均使用真实 Edge；不是 iOS Safari、Android 实机或线上流量测试。站内资源与页面内锚点已检查；正文和页脚出现的 GitHub、regex101 两个外部目标在检查时最终返回 200。故障注入的 503、业务包中断只用于验证恢复，不计入正常加载错误。

## 复跑

从仓库根目录执行；`PUBLIC_DIR` 指向按 Pages 清单准备的公开目录，含 `VERSION` 和生成好的 `content/logs.json`。专项测试的 URL 应指向同一目录的本地 HTTP 预览。脚本将截图和 JSON 写入指定证据目录。

```powershell
npm install --prefix "$env:TEMP/pw-site-qa" playwright-core@1.66.0 --no-audit --no-fund
$env:NODE_PATH = "$env:TEMP/pw-site-qa/node_modules"
$env:QA_GATE = "1"
node scripts/qa-site.cjs $env:PUBLIC_DIR qa/after
node scripts/qa-interactions.cjs http://127.0.0.1:18972 qa/after/interactions
node scripts/qa-conditions.cjs http://127.0.0.1:18972 qa/after/conditions
node --test scripts/generate-logs.test.mjs scripts/logs-ui.test.mjs scripts/public-assets.test.mjs frontend/scripts/sync-notion.test.mjs frontend/scripts/reading-blocks.test.mjs
npm --prefix frontend run fcn:test
```
