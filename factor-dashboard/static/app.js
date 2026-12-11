const state = {
  summary: null,
  factors: [],
  barraFactors: [],
  barraDetails: {},
  barraUniverse: "ALL",
  // 每张风格卡独立保存折叠状态和曲线显示偏好，切换股票池后仍保持研究视图。
  barraCardOptions: {},
  jobs: [],
  status: null,
  portfolioBacktests: [],
  selectedPortfolioRunId: null,
  portfolioDetail: null,
  selectedFactor: null,
  currentView: "overview",
  chartData: {
    ic: [],
    group: { columns: [], series: [] },
    lsRaw: [],
    ls: [],
    attribution: null,
  },
  ranges: {
    ic: { start: 0, end: 0 },
    ls: { start: 0, end: 0 },
  },
  factorTable: {
    statusFilter: null,
    sortBy: "lifecycle_status",
    sortDir: "desc",
    collapsed: true,
    metricFilters: {
      rolling_annual_return: { min: "", max: "" },
      rolling_vol: { min: "", max: "" },
      rolling_sharpe: { min: "", max: "" },
      rolling_win_rate: { min: "", max: "" },
      rolling_ic_mean: { min: "", max: "" },
      rolling_icir: { min: "", max: "" },
    },
  },
  selectedIcSeries: "ic_22",
};

const STATIC_MODE = Boolean(window.FACTOR_DASHBOARD_STATIC);
const VIEW_META = {
  overview: {
    title: "研究工作台 <span>Factor Research Workspace</span>",
    subtitle: "聚焦候选与活跃因子的回测、表现与 Barra 收益归因",
  },
  barra: {
    title: "Barra 因子 <span>CNE6 Style Factors</span>",
    subtitle: "8 个一级风格因子的成立以来与 60 日研究表现",
  },
  status: {
    title: "任务与数据状态 <span>Task & Data Status</span>",
    subtitle: "聚焦日更任务、最近运行结果与数据新鲜度",
  },
  portfolio: {
    title: "组合回测 <span>Portfolio Backtests</span>",
    subtitle: "查看历史组合回测、参数配置与组合净值表现",
  },
};

// 各面板只接纳最近一次选择的结果；互不相关的面板可以继续并行加载。
let dashboardToken = 0, factorToken = 0, portfolioToken = 0, barraToken = 0;
let lsAnalysisToken = 0;
let lsAnalysisTimer = null;
let toastTimer = null;

const fmt = (value, digits = 3) => (value === null || value === undefined || Number.isNaN(Number(value)) ? "--" : Number(value).toFixed(digits));
const pct = (value, digits = 1) => (value === null || value === undefined || Number.isNaN(Number(value)) ? "--" : `${(Number(value) * 100).toFixed(digits)}%`);
const numericOrNaN = (value) => (value === null || value === undefined || value === "" ? NaN : Number(value));
const displayText = (value) => (value === null || value === undefined || value === "" ? "--" : String(value));
const cssNum = (value) => {
  const n = Number(value);
  if (Number.isNaN(n) || n === 0) return "num";
  return n > 0 ? "num pos" : "num neg";
};
const METRIC_FILTER_CONFIG = [
  { key: "rolling_annual_return", minId: "filterRollingAnnualReturnMin", maxId: "filterRollingAnnualReturnMax", valueScale: 1 },
  { key: "rolling_vol", minId: "filterRollingVolMin", maxId: "filterRollingVolMax", valueScale: 1 },
  { key: "rolling_sharpe", minId: "filterRollingSharpeMin", maxId: "filterRollingSharpeMax", valueScale: 1 },
  { key: "rolling_win_rate", minId: "filterRollingWinRateMin", maxId: "filterRollingWinRateMax", valueScale: 0.01 },
  { key: "rolling_ic_mean", minId: "filterRollingIcMeanMin", maxId: "filterRollingIcMeanMax", valueScale: 1 },
  { key: "rolling_icir", minId: "filterRollingIcirMin", maxId: "filterRollingIcirMax", valueScale: 1 },
];

async function getJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return res.json();
}

function setText(id, text) {
  const node = document.getElementById(id);
  if (node) node.textContent = text ?? "--";
}

function setHtml(id, html) {
  const node = document.getElementById(id);
  if (node) node.innerHTML = html;
}

function dataPath(path) {
  return `./data/${path}`;
}

function factorKey(factorName) {
  return encodeURIComponent(factorName || "");
}

function getSeriesDate(item) {
  return item?.trade_date || item?.date || "";
}

function getDisplayFactorValueDate(item) {
  return item?.latest_factor_value_date || item?.latest_metric_date || "--";
}

function getSelectedFactorMeta() {
  return state.factors.find((item) => item.factor_name === state.selectedFactor)
    || state.barraFactors.find((item) => item.factor_name === state.selectedFactor)
    || null;
}

function selectedUniverse() {
  return getSelectedFactorMeta()?.is_barra_cne6 ? state.barraUniverse : "ALL";
}

function getSelectedPortfolioMeta() {
  return state.portfolioBacktests.find((item) => item.run_id === state.selectedPortfolioRunId) || null;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function stringifyValue(value) {
  if (value === null || value === undefined || value === "") return "--";
  if (typeof value === "number") return Number.isFinite(value) ? String(value) : "--";
  if (typeof value === "boolean") return value ? "是" : "否";
  if (Array.isArray(value) || typeof value === "object") {
    try {
      return JSON.stringify(value, null, 2);
    } catch {
      return String(value);
    }
  }
  return String(value);
}

function renderKvGrid(targetId, items, emptyText) {
  const node = document.getElementById(targetId);
  if (!node) return;
  if (!(items || []).length) {
    node.innerHTML = `<div class="empty-state">${escapeHtml(emptyText)}</div>`;
    return;
  }
  node.innerHTML = items.map((item) => `
    <div class="kv-card ${item.compactList ? "compact-list" : ""}">
      <span>${escapeHtml(toTitleLabel(item.label))}</span>
      <strong>${escapeHtml(stringifyValue(item.value))}</strong>
    </div>
  `).join("");
}

function toTitleLabel(key) {
  return String(key || "")
    .replaceAll("_", " ")
    .replace(/\b([a-z])/g, (m) => m.toUpperCase());
}

function renderReportSummaryChips(targetId, items) {
  const node = document.getElementById(targetId);
  if (!node) return;
  node.innerHTML = (items || [])
    .map((item) => `
      <div class="report-summary-chip">
        <span>${escapeHtml(item.label)}</span>
        <strong class="${item.tone || "num"}">${escapeHtml(item.value)}</strong>
      </div>
    `)
    .join("");
}

function createJobRow(title, status, detail) {
  return `
    <div class="job-item-row">
      <strong>${escapeHtml(title)}</strong>
      <span class="badge ${escapeHtml(status || "skipped")}">${escapeHtml(status || "--")}</span>
      <span class="job-detail">${escapeHtml(detail || "--")}</span>
    </div>
  `;
}

function getDataLayerItems(dataLayer) {
  return [
    ...(dataLayer.daily_update || []).map((item) => ({ ...item, source_label: "daily_update", item_name: item.table_name })),
    ...(dataLayer.financial_events || []).map((item) => ({ ...item, source_label: "financial_events", item_name: item.table_name || item.name })),
    ...(dataLayer.backfill || []).map((item) => ({ ...item, source_label: "backfill", item_name: item.table_name || item.name })),
  ];
}

function setMetricFilterCollapsed(collapsed) {
  state.factorTable.collapsed = collapsed;
  const bar = document.getElementById("metricFilterBar");
  const body = document.getElementById("metricFilterBody");
  const button = document.getElementById("metricFilterToggleBtn");
  if (!bar || !body || !button) return;
  bar.classList.toggle("is-collapsed", collapsed);
  body.hidden = collapsed;
  button.setAttribute("aria-expanded", collapsed ? "false" : "true");
  button.textContent = collapsed ? "筛选" : "收起";
  button.title = collapsed ? "展开指标筛选" : "收起指标筛选";
}

function showToast(message, duration = 1800) {
  const toast = document.getElementById("toast");
  if (!toast) return;
  toast.textContent = message;
  toast.hidden = false;
  if (toastTimer) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    toast.hidden = true;
  }, duration);
}

function updatePageHeader() {
  const meta = VIEW_META[state.currentView] || VIEW_META.overview;
  setHtml("pageTitle", meta.title);
  setText("pageSubtitle", meta.subtitle);
}

function updateToolbarVisibility() {
  const actions = document.querySelector(".top-actions");
  if (!actions) return;
  actions.classList.toggle("is-hidden", state.currentView !== "overview");
}

function switchView(nextView) {
  state.currentView = nextView;
  document.querySelectorAll(".view-section").forEach((section) => {
    const active = section.id === `${nextView}View`;
    section.hidden = !active;
    section.classList.toggle("is-active", active);
  });
  document.querySelectorAll("nav a[data-view]").forEach((link) => {
    link.classList.toggle("active", link.dataset.view === nextView);
  });
  updatePageHeader();
  updateToolbarVisibility();
  window.requestAnimationFrame(() => {
    renderIcChart();
    renderGroupChart();
    renderLongShortChart();
    renderPortfolioChart();
    if (nextView === "barra") renderBarraCharts();
  });
}

function setRangeBackground(chartKey) {
  const bar = document.querySelector(`.range-control[data-chart="${chartKey}"] .dual-range`);
  if (!bar) return;
  const range = state.ranges[chartKey];
  const list = chartKey === "ls" ? state.chartData.lsRaw : state.chartData[chartKey];
  const length = Array.isArray(list) ? list.length : 0;
  if (!length) {
    bar.style.background = "linear-gradient(#d8d5cf, #d8d5cf) center / 100% 2px no-repeat";
    return;
  }
  const startPct = (Math.min(range.start, range.end) / Math.max(1, length - 1)) * 100;
  const endPct = (Math.max(range.start, range.end) / Math.max(1, length - 1)) * 100;
  bar.style.background = `linear-gradient(to right,
    #d8d5cf 0%,
    #d8d5cf ${startPct}%,
    var(--blue) ${startPct}%,
    var(--blue) ${endPct}%,
    #d8d5cf ${endPct}%,
    #d8d5cf 100%) center / 100% 2px no-repeat`;
}

function normalizeRange(chartKey) {
  const list = chartKey === "ls" ? state.chartData.lsRaw : state.chartData[chartKey];
  const max = Math.max(0, (list?.length || 0) - 1);
  const range = state.ranges[chartKey];
  let start = Number.isFinite(range.start) ? Math.floor(range.start) : 0;
  let end = Number.isFinite(range.end) ? Math.floor(range.end) : max;
  start = Math.max(0, Math.min(start, max));
  end = Math.max(0, Math.min(end, max));
  if (start > end) [start, end] = [end, start];
  state.ranges[chartKey] = { start, end };
  return state.ranges[chartKey];
}

function setRangeLabel(chartKey) {
  const label = document.getElementById(`${chartKey}RangeLabel`);
  const list = chartKey === "ls" ? state.chartData.lsRaw : state.chartData[chartKey];
  if (!label) return;
  if (!list?.length) {
    label.textContent = "--";
    return;
  }
  const range = normalizeRange(chartKey);
  label.textContent = `${getSeriesDate(list[range.start])} ~ ${getSeriesDate(list[range.end])}`;
}

function setRangeInputs(chartKey) {
  const list = chartKey === "ls" ? state.chartData.lsRaw : state.chartData[chartKey];
  const max = Math.max(0, (list?.length || 0) - 1);
  const startInput = document.getElementById(`${chartKey}RangeStart`);
  const endInput = document.getElementById(`${chartKey}RangeEnd`);
  if (!startInput || !endInput) return;

  startInput.max = String(max);
  endInput.max = String(max);
  startInput.min = "0";
  endInput.min = "0";

  if (!list?.length) {
    startInput.value = "0";
    endInput.value = "0";
    startInput.disabled = true;
    endInput.disabled = true;
    state.ranges[chartKey] = { start: 0, end: 0 };
    setRangeLabel(chartKey);
    setRangeBackground(chartKey);
    return;
  }

  startInput.disabled = false;
  endInput.disabled = false;
  const current = normalizeRange(chartKey);
  startInput.value = String(current.start);
  endInput.value = String(current.end);
  setRangeLabel(chartKey);
  setRangeBackground(chartKey);
}

function mergeIC(ic1, ic5, ic22) {
  const out = {};
  const readValue = (value) => (value === null || value === undefined || value === "" ? NaN : Number(value));
  [ic1, ic5, ic22].forEach((arr, idx) => {
    const key = idx === 0 ? "ic_1" : idx === 1 ? "ic_5" : "ic_22";
    const cumulativeKey = idx === 0 ? "cum_ic_1" : idx === 1 ? "cum_ic_5" : "cum_ic_22";
    (arr || []).forEach((row) => {
      const d = row.date;
      out[d] = out[d] || {
        trade_date: d,
        ic_1: NaN,
        ic_5: NaN,
        ic_22: NaN,
        cum_ic_1: NaN,
        cum_ic_5: NaN,
        cum_ic_22: NaN,
      };
      out[d][key] = readValue(row.value);
      out[d][cumulativeKey] = readValue(row.cumulative_value);
    });
  });
  return Object.values(out).sort((a, b) => String(a.trade_date).localeCompare(String(b.trade_date)));
}

function setupCanvas(canvas) {
  const box = canvas.parentElement.getBoundingClientRect();
  const ratio = window.devicePixelRatio || 1;
  const width = Math.max(320, Math.floor(box.width));
  const height = Math.max(220, Math.floor(box.height));
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
  canvas.width = Math.floor(width * ratio);
  canvas.height = Math.floor(height * ratio);
  const ctx = canvas.getContext("2d");
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  return { ctx, width, height };
}

function drawLineChart(canvasId, seriesList, options = {}) {
  const canvas = document.getElementById(canvasId);
  const { ctx, width, height } = setupCanvas(canvas);
  const legendItems = (seriesList || []).filter((item) => item?.name);
  const hasLegend = legendItems.length > 0;
  ctx.font = "12px Segoe UI, Arial";
  // 图例按画布宽度自动换行，避免长中文标签在窄卡片内相互覆盖。
  let legendX = 12;
  let legendRow = 0;
  const legendLayout = legendItems.map((series) => {
    const itemWidth = 48 + ctx.measureText(series.name || "").width;
    if (legendX > 12 && legendX + itemWidth > width - 12) {
      legendX = 12;
      legendRow += 1;
    }
    const item = { series, x: legendX, y: 24 + legendRow * 24 };
    legendX += itemWidth + 14;
    return item;
  });
  const padding = { left: 52, right: 20, top: hasLegend ? 32 + (legendRow + 1) * 24 : 30, bottom: 34 };
  const allPoints = seriesList.flatMap((s) => s.points || []).filter((p) => Number.isFinite(p.value));
  if (!allPoints.length) {
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = "#716f69";
    ctx.font = "14px Segoe UI, Arial";
    ctx.textAlign = "center";
    ctx.fillText(options.emptyText || "暂无可展示数据", width / 2, height / 2);
    return;
  }

  const values = allPoints.map((p) => p.value);
  let min = Math.min(...values);
  let max = Math.max(...values);
  if (options.zeroLine) {
    min = Math.min(min, 0);
    max = Math.max(max, 0);
  }
  if (min === max) {
    min -= 1;
    max += 1;
  }
  const span = max - min;
  min -= span * 0.08;
  max += span * 0.08;

  const plotW = width - padding.left - padding.right;
  const plotH = height - padding.top - padding.bottom;
  const xFor = (i, n) => padding.left + (n <= 1 ? 0 : (i / (n - 1)) * plotW);
  const yFor = (v) => padding.top + (1 - (v - min) / (max - min)) * plotH;

  ctx.clearRect(0, 0, width, height);
  ctx.strokeStyle = "#d8d5cf";
  ctx.lineWidth = 1;
  ctx.fillStyle = "#716f69";
  ctx.font = "12px Segoe UI, Arial";
  ctx.textAlign = "right";
  for (let i = 0; i <= 4; i += 1) {
    const y = padding.top + (i / 4) * plotH;
    const value = max - (i / 4) * (max - min);
    ctx.beginPath();
    ctx.moveTo(padding.left, y);
    ctx.lineTo(width - padding.right, y);
    ctx.stroke();
    ctx.fillText(options.percent ? `${(value * 100).toFixed(0)}%` : value.toFixed(2), padding.left - 8, y + 4);
  }

  if (options.highlightRange && allPoints.length > 1) {
    const range = options.highlightRange;
    const refSeries = seriesList.find((item) => item.name === range.seriesName) || seriesList[0];
    const points = refSeries.points || [];
    const startIdx = points.findIndex((point) => point.date === range.startDate);
    const endIdx = points.findIndex((point) => point.date === range.endDate);
    if (startIdx >= 0 && endIdx >= 0 && endIdx >= startIdx) {
      const xStart = xFor(startIdx, points.length);
      const xEnd = xFor(endIdx, points.length);
      ctx.fillStyle = "rgba(229, 83, 83, 0.10)";
      ctx.fillRect(xStart, padding.top, xEnd - xStart, plotH);
    }
  }

  if (options.zeroLine && min < 0 && max > 0) {
    const y = yFor(0);
    ctx.strokeStyle = "#bbb8b1";
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(padding.left, y);
    ctx.lineTo(width - padding.right, y);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  seriesList.forEach((series) => {
    const points = (series.points || []).filter((p) => Number.isFinite(p.value));
    if (!points.length) return;
    ctx.strokeStyle = series.color;
    ctx.lineWidth = series.lineWidth || 2;
    ctx.setLineDash(series.dash ? [6, 5] : []);
    ctx.beginPath();
    points.forEach((p, i) => {
      const x = xFor(i, points.length);
      const y = yFor(p.value);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
    ctx.setLineDash([]);
  });

  if (options.markers) {
    const markerSeries = seriesList.find((item) => item.name === options.markers.seriesName) || seriesList[0];
    const points = markerSeries.points || [];
    options.markers.items.forEach((marker) => {
      const idx = points.findIndex((point) => point.date === marker.date);
      if (idx < 0) return;
      const point = points[idx];
      if (!Number.isFinite(point.value)) return;
      const x = xFor(idx, points.length);
      const y = yFor(point.value);
      ctx.fillStyle = marker.color;
      ctx.beginPath();
      ctx.arc(x, y, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = marker.color;
      ctx.textAlign = "left";
      ctx.fillText(marker.label, Math.min(width - padding.right - 32, x + 6), Math.max(padding.top + 12, y - 8));
    });
  }

  const longestSeries = seriesList.reduce((best, item) => ((item.points || []).length > (best.points || []).length ? item : best), { points: [] });
  const first = longestSeries.points[0]?.date;
  const last = longestSeries.points[longestSeries.points.length - 1]?.date;
  ctx.fillStyle = "#716f69";
  ctx.textAlign = "left";
  ctx.fillText(first || "", padding.left, height - 10);
  ctx.textAlign = "right";
  ctx.fillText(last || "", width - padding.right, height - 10);

  ctx.textAlign = "left";
  legendLayout.forEach(({ series, x, y }) => {
    ctx.strokeStyle = series.color;
    ctx.lineWidth = series.lineWidth || 2;
    ctx.setLineDash(series.dash ? [6, 5] : []);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 22, y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillText(series.name || "", x + 28, y + 5);
  });
}

function drawIcComboChart(canvasId, seriesList, options = {}) {
  const canvas = document.getElementById(canvasId);
  const { ctx, width, height } = setupCanvas(canvas);
  const padding = { left: 56, right: 60, top: 30, bottom: 34 };
  const barPoints = seriesList.flatMap((s) => s.barPoints || []).filter((p) => Number.isFinite(p.value));
  const linePoints = seriesList.flatMap((s) => s.linePoints || []).filter((p) => Number.isFinite(p.value));
  if (!barPoints.length && !linePoints.length) {
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = "#716f69";
    ctx.font = "14px Segoe UI, Arial";
    ctx.textAlign = "center";
    ctx.fillText(options.emptyText || "暂无可展示数据", width / 2, height / 2);
    return;
  }

  const plotW = width - padding.left - padding.right;
  const plotH = height - padding.top - padding.bottom;
  const barValues = barPoints.map((p) => p.value);
  let leftMin = barValues.length ? Math.min(...barValues, 0) : -1;
  let leftMax = barValues.length ? Math.max(...barValues, 0) : 1;
  if (leftMin === leftMax) {
    leftMin -= 1;
    leftMax += 1;
  }
  const leftSpan = leftMax - leftMin;
  leftMin -= leftSpan * 0.08;
  leftMax += leftSpan * 0.08;

  const lineValues = linePoints.map((p) => p.value);
  let rightMin = lineValues.length ? Math.min(...lineValues) : -1;
  let rightMax = lineValues.length ? Math.max(...lineValues) : 1;
  if (rightMin === rightMax) {
    rightMin -= 1;
    rightMax += 1;
  }
  const rightSpan = rightMax - rightMin;
  rightMin -= rightSpan * 0.08;
  rightMax += rightSpan * 0.08;

  const longestSeries = seriesList.reduce((best, item) => {
    const currentLength = Math.max((item.barPoints || []).length, (item.linePoints || []).length);
    const bestLength = Math.max((best.barPoints || []).length, (best.linePoints || []).length);
    return currentLength > bestLength ? item : best;
  }, { barPoints: [], linePoints: [] });
  const refPoints = longestSeries.barPoints?.length ? longestSeries.barPoints : (longestSeries.linePoints || []);
  const xFor = (i, n) => padding.left + (n <= 1 ? plotW / 2 : (i / (n - 1)) * plotW);
  const yLeft = (v) => padding.top + (1 - (v - leftMin) / (leftMax - leftMin)) * plotH;
  const yRight = (v) => padding.top + (1 - (v - rightMin) / (rightMax - rightMin)) * plotH;
  const zeroY = yLeft(0);

  ctx.clearRect(0, 0, width, height);
  ctx.strokeStyle = "#d8d5cf";
  ctx.lineWidth = 1;
  ctx.fillStyle = "#716f69";
  ctx.font = "12px Segoe UI, Arial";
  for (let i = 0; i <= 4; i += 1) {
    const y = padding.top + (i / 4) * plotH;
    const leftValue = leftMax - (i / 4) * (leftMax - leftMin);
    const rightValue = rightMax - (i / 4) * (rightMax - rightMin);
    ctx.beginPath();
    ctx.moveTo(padding.left, y);
    ctx.lineTo(width - padding.right, y);
    ctx.stroke();
    ctx.textAlign = "right";
    ctx.fillText(leftValue.toFixed(2), padding.left - 8, y + 4);
    ctx.textAlign = "left";
    ctx.fillText(rightValue.toFixed(2), width - padding.right + 8, y + 4);
  }

  if (leftMin < 0 && leftMax > 0) {
    ctx.strokeStyle = "#bbb8b1";
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(padding.left, zeroY);
    ctx.lineTo(width - padding.right, zeroY);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  const groupCount = Math.max(1, seriesList.length);
  const step = refPoints.length > 1 ? plotW / (refPoints.length - 1) : plotW;
  const barWidth = Math.max(6, Math.min(22, step / Math.max(2, groupCount + 1)));

  seriesList.forEach((series, seriesIdx) => {
    const bars = (series.barPoints || []).filter((p) => Number.isFinite(p.value));
    ctx.fillStyle = series.barColor || series.color;
    bars.forEach((point, idx) => {
      const baseX = xFor(idx, refPoints.length);
      const offset = (seriesIdx - (groupCount - 1) / 2) * (barWidth + 2);
      const x = baseX + offset - barWidth / 2;
      const y = yLeft(point.value);
      const top = Math.min(y, zeroY);
      const barHeight = Math.max(1, Math.abs(y - zeroY));
      ctx.globalAlpha = 0.82;
      ctx.fillRect(x, top, barWidth, barHeight);
      ctx.globalAlpha = 1;
    });
  });

  seriesList.forEach((series) => {
    const points = (series.linePoints || []).filter((p) => Number.isFinite(p.value));
    if (!points.length) return;
    ctx.strokeStyle = series.lineColor || series.color;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    points.forEach((point, idx) => {
      const x = xFor(idx, refPoints.length);
      const y = yRight(point.value);
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
  });

  const first = refPoints[0]?.date;
  const last = refPoints[refPoints.length - 1]?.date;
  ctx.fillStyle = "#716f69";
  ctx.textAlign = "left";
  ctx.fillText(first || "", padding.left, height - 10);
  ctx.textAlign = "right";
  ctx.fillText(last || "", width - padding.right, height - 10);

  let legendX = padding.left;
  seriesList.forEach((series) => {
    const barColor = series.barColor || series.color;
    const lineColor = series.lineColor || series.color;
    ctx.fillStyle = barColor;
    ctx.globalAlpha = 0.82;
    ctx.fillRect(legendX, 9, 12, 10);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = lineColor;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(legendX + 18, 14);
    ctx.lineTo(legendX + 34, 14);
    ctx.stroke();
    const label = series.legendLabel || `${series.name} / Cum`;
    ctx.fillStyle = "#716f69";
    ctx.textAlign = "left";
    ctx.fillText(label, legendX + 40, 18);
    legendX += 36 + ctx.measureText(label).width + 18;
  });
}

function samplePointsByDensity(points, maxPoints) {
  const safePoints = Array.isArray(points) ? points : [];
  if (safePoints.length <= maxPoints || maxPoints <= 0) return safePoints;
  const step = Math.ceil(safePoints.length / maxPoints);
  const sampled = safePoints.filter((_, idx) => idx % step === 0);
  const last = safePoints[safePoints.length - 1];
  if (sampled[sampled.length - 1] !== last) sampled.push(last);
  return sampled;
}

function getIcSamplingLimit(totalPoints) {
  const chartBox = document.querySelector(".ic-panel .chart-box");
  const width = Math.max(320, Math.floor(chartBox?.getBoundingClientRect().width || 640));
  const maxPoints = Math.max(28, Math.floor(width / 8));
  return Math.min(totalPoints, maxPoints);
}

function computeStaticAnalysis(rawSeries, startIdx, endIdx) {
  const max = Math.max(0, rawSeries.length - 1);
  const safeStart = Math.max(0, Math.min(max, startIdx ?? 0));
  const safeEnd = Math.max(0, Math.min(max, endIdx ?? max));
  const [start, end] = safeStart <= safeEnd ? [safeStart, safeEnd] : [safeEnd, safeStart];
  const window = rawSeries.slice(start, end + 1);
  const normalize = (field) => {
    const first = window.find((item) => Number.isFinite(Number(item[field])));
    const base = first ? Number(first[field]) : NaN;
    return window.map((item) => {
      const value = Number(item[field]);
      return {
        date: item.date,
        value: Number.isFinite(value) && Number.isFinite(base) && base !== 0 ? value / base : null,
      };
    });
  };
  const long = normalize("long_value");
  const short = normalize("short_value");
  const longShort = normalize("long_short_value");
  const lsValues = longShort.filter((item) => Number.isFinite(Number(item.value)));
  let annualReturn = null;
  let annualVolatility = null;
  let maxDrawdown = null;
  let range = null;
  if (lsValues.length) {
    const navs = lsValues.map((item) => Number(item.value));
    if (navs.length > 1) {
      annualReturn = navs[navs.length - 1] ** (252 / (navs.length - 1)) - 1;
      const returns = [];
      for (let idx = 1; idx < navs.length; idx += 1) {
        returns.push(navs[idx] / navs[idx - 1] - 1);
      }
      if (returns.length) {
        const mean = returns.reduce((sum, value) => sum + value, 0) / returns.length;
        const variance = returns.reduce((sum, value) => sum + (value - mean) ** 2, 0) / returns.length;
        annualVolatility = Math.sqrt(variance) * Math.sqrt(252);
      }
    }
    let runningMax = -Infinity;
    let peakIdx = 0;
    let troughIdx = 0;
    let worst = 0;
    navs.forEach((nav, idx) => {
      if (nav > runningMax) {
        runningMax = nav;
        peakIdx = idx;
      }
      const drawdown = nav / runningMax - 1;
      if (drawdown < worst) {
        worst = drawdown;
        troughIdx = idx;
      }
    });
    maxDrawdown = worst;
    let actualPeakIdx = 0;
    let peakValue = -Infinity;
    for (let idx = 0; idx <= troughIdx; idx += 1) {
      if (navs[idx] >= peakValue) {
        peakValue = navs[idx];
        actualPeakIdx = idx;
      }
    }
    let recoveryDate = null;
    for (let idx = troughIdx; idx < navs.length; idx += 1) {
      if (navs[idx] >= peakValue) {
        recoveryDate = lsValues[idx].date;
        break;
      }
    }
    range = {
      peak_date: lsValues[actualPeakIdx]?.date || null,
      trough_date: lsValues[troughIdx]?.date || null,
      recovery_date: recoveryDate,
    };
  }
  return {
    series: window.map((item, idx) => ({
      date: item.date,
      long_value: long[idx]?.value ?? null,
      short_value: short[idx]?.value ?? null,
      long_short_value: longShort[idx]?.value ?? null,
    })),
    stats: {
      annual_return: annualReturn,
      annual_volatility: annualVolatility,
      max_drawdown: maxDrawdown,
      max_drawdown_range: range,
    },
  };
}

function renderSummary() {
  const s = state.summary;
  if (!s) return;
  setText("latestTradeDate", s.market_latest_trade_date || s.latest_trade_date);
  setText("latestFactorDate", s.latest_factor_date);
  setText("activeCount", s.status_counts.active || 0);
  setText("candidateCount", s.status_counts.candidate || 0);
  setText("latestJobStatus", s.latest_job?.status || "--");
  setText("statusMarketTradeDate", s.market_latest_trade_date || s.latest_trade_date);
  setText("statusFactorDate", s.latest_factor_date);
  setText("statusLatestJob", s.latest_job?.status || "--");
  const latestJobStatus = document.getElementById("latestJobStatus");
  const statusLatestJob = document.getElementById("statusLatestJob");
  [latestJobStatus, statusLatestJob].forEach((node) => {
    if (!node) return;
    node.className = s.latest_job?.status || "";
  });
}

function renderFactors() {
  const tbody = document.getElementById("factorTable");
  const query = document.getElementById("searchInput").value.trim().toLowerCase();
  const { statusFilter, sortBy, sortDir, metricFilters } = state.factorTable;
  const filtered = state.factors
    .filter((item) =>
      item.factor_name.toLowerCase().includes(query) ||
      (item.factor_family || "").toLowerCase().includes(query)
    )
    .filter((item) => !statusFilter || statusFilter.has(item.lifecycle_status))
    .filter((item) => passesMetricFilters(item, metricFilters))
    .sort((left, right) => compareFactorRows(left, right, sortBy, sortDir));
  setText("factorCount", `(${filtered.length})`);
  const focusedFactor = tbody.contains(document.activeElement) && document.activeElement.closest("tr")?.dataset.factor;
  tbody.innerHTML = filtered
    .map((item) => `
      <tr data-factor="${item.factor_name}" class="${state.selectedFactor === item.factor_name ? "selected" : ""}">
        <td class="factor-name"><button type="button" class="panel-choice" aria-pressed="${state.selectedFactor === item.factor_name}">${escapeHtml(item.factor_name)}</button></td>
        <td><span class="badge ${item.lifecycle_status}">${item.lifecycle_status}</span></td>
        <td>${item.version || "--"}</td>
        <td class="${cssNum(item.rolling_ic_mean)}">${fmt(item.rolling_ic_mean, 3)}</td>
        <td class="${cssNum(item.rolling_icir)}">${fmt(item.rolling_icir, 2)}</td>
        <td class="${cssNum(item.rolling_annual_return)}">${pct(item.rolling_annual_return)}</td>
        <td class="${cssNum(item.rolling_vol)}">${pct(item.rolling_vol)}</td>
        <td class="${cssNum(item.rolling_sharpe)}">${fmt(item.rolling_sharpe, 2)}</td>
        <td class="${cssNum(item.rolling_win_rate)}">${pct(item.rolling_win_rate)}</td>
        <td title="${item.latest_factor_value_date || item.latest_metric_date || "--"}">${getDisplayFactorValueDate(item)}</td>
      </tr>
    `)
    .join("");

  if (focusedFactor) tbody.querySelector(`[data-factor="${CSS.escape(focusedFactor)}"] button`)?.focus({preventScroll:true});
  tbody.querySelectorAll("tr").forEach((tr) => {
    tr.addEventListener("click", () => selectFactor(tr.dataset.factor).catch(reportPanelError));
  });
}

function getAvailableFactorStatuses() {
  return [...new Set(state.factors.map((item) => item.lifecycle_status).filter(Boolean))]
    .sort((left, right) => statusRank(right) - statusRank(left) || left.localeCompare(right));
}

function renderStatusFilterOptions() {
  const container = document.getElementById("statusFilterOptions");
  const button = document.getElementById("statusFilterButton");
  if (!container || !button) return;
  const statuses = getAvailableFactorStatuses();
  const selected = state.factorTable.statusFilter;
  button.classList.toggle("is-filtered", selected instanceof Set);
  button.setAttribute("aria-label", selected instanceof Set ? `状态筛选已启用，共选择 ${selected.size} 项` : "筛选状态");
  container.innerHTML = statuses.map((status) => `
    <label>
      <input type="checkbox" value="${escapeHtml(status)}" ${!selected || selected.has(status) ? "checked" : ""}>
      <span>${escapeHtml(status)}</span>
    </label>
  `).join("");
}

function setStatusFilterMenuOpen(open) {
  const button = document.getElementById("statusFilterButton");
  const menu = document.getElementById("statusFilterMenu");
  if (!button || !menu) return;
  if (open) renderStatusFilterOptions();
  menu.hidden = !open;
  button.setAttribute("aria-expanded", String(open));
}

function bindStatusTableFilter() {
  const button = document.getElementById("statusFilterButton");
  const menu = document.getElementById("statusFilterMenu");
  const options = document.getElementById("statusFilterOptions");
  if (!button || !menu || !options) return;

  button.addEventListener("click", (event) => {
    event.stopPropagation();
    setStatusFilterMenuOpen(menu.hidden);
  });
  menu.addEventListener("click", (event) => event.stopPropagation());
  document.getElementById("statusFilterSelectAll").addEventListener("click", () => {
    options.querySelectorAll('input[type="checkbox"]').forEach((input) => { input.checked = true; });
  });
  document.getElementById("statusFilterClear").addEventListener("click", () => {
    options.querySelectorAll('input[type="checkbox"]').forEach((input) => { input.checked = false; });
  });
  document.getElementById("statusFilterApply").addEventListener("click", () => {
    const allStatuses = getAvailableFactorStatuses();
    const checkedStatuses = [...options.querySelectorAll('input[type="checkbox"]:checked')].map((input) => input.value);
    // 全选等价于不筛选；空集合明确返回零行，与表格筛选习惯一致。
    state.factorTable.statusFilter = checkedStatuses.length === allStatuses.length ? null : new Set(checkedStatuses);
    renderStatusFilterOptions();
    setStatusFilterMenuOpen(false);
    renderFactors();
  });
  document.addEventListener("click", () => setStatusFilterMenuOpen(false));
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") setStatusFilterMenuOpen(false);
  });
}

function getBarraCardOptions(factorName) {
  return state.barraCardOptions[factorName] || {
    collapsed: false,
    visible: { high_group: true, low_group: true, long_short: true },
  };
}

function barraMetricTable(windowMetrics, visible) {
  const strategies = [
    ["高分组（多头）", "high_group"],
    ["低分组", "low_group"],
    ["多空对冲", "long_short"],
  ];
  const metrics = [
    ["累计收益", "cumulative_return", pct],
    ["年化收益", "annual_return", pct],
    ["年化波动", "annual_volatility", pct],
    ["Sharpe", "sharpe", (value) => fmt(value, 2)],
    ["最大回撤", "max_drawdown", pct],
    ["胜率", "win_rate", pct],
  ];
  const activeStrategies = strategies.filter(([, key]) => visible[key]);
  return `
    <div class="barra-metric-table-wrap">
      <table class="barra-metric-table">
        <thead><tr><th>指标</th>${activeStrategies.map(([label]) => `<th>${label}</th>`).join("")}</tr></thead>
        <tbody>${metrics.map(([label, key, formatter]) => `
          <tr><td class="barra-metric-label">${label}</td>${activeStrategies.map(([, strategy]) => {
            const value = windowMetrics?.[strategy]?.[key];
            return `<td class="${cssNum(value)}">${formatter(value)}</td>`;
          }).join("")}</tr>
        `).join("")}</tbody>
      </table>
    </div>`;
}

function barraResearchTable(research) {
  const windows = [["成立以来", "since_inception"], ["最近 60 日", "last_60"]];
  const rows = [];
  [1, 5, 22].forEach((horizon) => {
    rows.push([`IC_${horizon}`, (item) => fmt(item?.ic?.[String(horizon)]?.mean, 3)]);
    rows.push([`ICIR_${horizon}`, (item) => fmt(item?.ic?.[String(horizon)]?.icir, 2)]);
  });
  rows.push(["平均换手率", (item) => pct(item?.mean_turnover)]);
  rows.push(["横截面覆盖率", (item) => pct(item?.coverage_ratio)]);
  return `
    <table class="barra-research-table">
      <thead><tr><th>研究指标</th>${windows.map(([label]) => `<th>${label}</th>`).join("")}</tr></thead>
      <tbody>${rows.map(([label, formatter]) => `
        <tr><th>${label}</th>${windows.map(([, key]) => `<td>${formatter(research?.[key])}</td>`).join("")}</tr>
      `).join("")}</tbody>
    </table>`;
}

function barraChartSeries(detail, recentOnly = false, visible = {}) {
  const rows = recentOnly ? (detail?.series || []).slice(-61) : (detail?.series || []);
  const definitions = [
    ["高分组（多头）", "long_value", "#243f63"],
    ["低分组", "short_value", "#c78b2a"],
    ["多空对冲（成本后）", "long_short_value", "#8f3d45"],
  ];
  return definitions.filter(([, field]) => visible[field === "long_value" ? "high_group" : field === "short_value" ? "low_group" : "long_short"] !== false).map(([name, field, color]) => {
    const valid = rows.filter((item) => Number.isFinite(Number(item[field])));
    const base = valid.length ? Number(valid[0][field]) : NaN;
    return {
      name,
      color,
      lineWidth: field === "long_short_value" ? 2.5 : 1.8,
      points: valid.map((item) => ({ date: item.date, value: Number.isFinite(base) && base !== 0 ? Number(item[field]) / base : NaN })),
    };
  });
}

function renderBarraCharts() {
  state.barraFactors.forEach((item, index) => {
    const detail = state.barraDetails[item.factor_name] || {};
    const options = getBarraCardOptions(item.factor_name);
    drawLineChart(`barraStyleFull-${index}`, barraChartSeries(detail, false, options.visible), { emptyText: "暂无可选成立以来回测曲线" });
    drawLineChart(`barraStyle60-${index}`, barraChartSeries(detail, true, options.visible), { emptyText: "不足 60 个交易日" });
  });
}

function renderBarraCards() {
  const grid = document.getElementById("barraCardGrid");
  if (!grid) return;
  setText("barraFactorCount", `(${state.barraFactors.length}/8)`);
  grid.innerHTML = state.barraFactors.length
    ? state.barraFactors.map((item, index) => {
      const detail = state.barraDetails[item.factor_name] || {};
      const options = getBarraCardOptions(item.factor_name);
      const visibilityControls = [
        ["high_group", "高分组"],
        ["low_group", "低分组"],
        ["long_short", "多空对冲"],
      ].map(([key, label]) => `<label><input type="checkbox" data-barra-series="${key}" ${options.visible[key] ? "checked" : ""}>${label}</label>`).join("");
      return `
      <article class="barra-style-card ${options.collapsed ? "is-collapsed" : ""}" data-factor="${escapeHtml(item.factor_name)}">
        <header class="barra-style-card-head">
          <div>
            <div class="barra-style-eyebrow">${escapeHtml(item.style_code || "STYLE")} · CNE6 STYLE FACTOR</div>
            <h3>${escapeHtml(item.display_name || item.factor_name)}</h3>
            <p>${escapeHtml(item.eligible_descriptor_count ?? 0)} / ${escapeHtml(item.configured_descriptor_count ?? 0)} 个三级描述子参与当前版本 · 可用项覆盖门槛 ${pct(item.component_coverage_ratio)}</p>
          </div>
          <div class="barra-style-status">
            <span class="badge ${escapeHtml(item.lifecycle_status || "draft")}">${escapeHtml(item.lifecycle_status || "draft")}</span>
            <strong>${escapeHtml(item.latest_backtest_status || "待回测")}</strong>
          </div>
          <button class="barra-card-collapse" type="button" aria-expanded="${!options.collapsed}" data-barra-collapse>${options.collapsed ? "展开研究卡" : "折叠研究卡"}</button>
        </header>
        <div class="barra-card-body" ${options.collapsed ? "hidden" : ""}>
        <div class="barra-series-controls" role="group" aria-label="选择展示曲线">${visibilityControls}</div>
        <div class="barra-style-meta">
          <span>成立日 <strong>${escapeHtml(item.inception_date || "--")}</strong></span>
          <span>因子日 <strong>${escapeHtml(item.latest_factor_value_date || "--")}</strong></span>
          <span>回测日 <strong>${escapeHtml(item.latest_backtest_date || "--")}</strong></span>
          <span>股票池 <strong>${escapeHtml(state.barraUniverse)}</strong></span>
        </div>
        <div class="barra-style-chart-grid">
          <section><h4>成立以来净值</h4><div class="barra-style-chart"><canvas id="barraStyleFull-${index}"></canvas></div></section>
          <section><h4>最近 60 日净值</h4><div class="barra-style-chart"><canvas id="barraStyle60-${index}"></canvas></div></section>
        </div>
        <div class="barra-style-window-grid">
          <section><h4>成立以来回测指标</h4>${barraMetricTable(detail.windows?.since_inception, options.visible)}</section>
          <section><h4>最近 60 日回测指标</h4>${barraMetricTable(detail.windows?.last_60, options.visible)}</section>
        </div>
        <section class="barra-style-research">
          <h4>IC、换手与覆盖</h4>
          ${barraResearchTable(detail.research || {})}
        </section>
        <footer>高分组与低分组为分组毛收益；多空对冲为高分组减低分组并计入单边 0.1% 成本。当前组件：${escapeHtml((item.eligible_descriptors || []).join("、") || "--")}</footer>
        </div>
      </article>`;
    }).join("")
    : '<div class="empty-state">尚未生成 Barra 一级风格因子，请先运行 Barra style update 任务。</div>';
  renderBarraCharts();
  grid.onclick = (event) => {
    const button = event.target.closest("[data-barra-collapse]");
    if (!button) return;
    const card = button.closest(".barra-style-card");
    const factorName = card?.dataset.factor;
    if (!factorName) return;
    const options = getBarraCardOptions(factorName);
    state.barraCardOptions[factorName] = { ...options, collapsed: !options.collapsed };
    renderBarraCards();
  };
  grid.onchange = (event) => {
    const checkbox = event.target.closest("[data-barra-series]");
    if (!checkbox) return;
    const card = checkbox.closest(".barra-style-card");
    const factorName = card?.dataset.factor;
    if (!factorName) return;
    const options = getBarraCardOptions(factorName);
    state.barraCardOptions[factorName] = {
      ...options,
      visible: { ...options.visible, [checkbox.dataset.barraSeries]: checkbox.checked },
    };
    renderBarraCards();
  };
}

function passesMetricFilters(item, metricFilters) {
  return METRIC_FILTER_CONFIG.every((config) => {
    const filter = metricFilters[config.key] || {};
    const hasMin = filter.min !== "" && filter.min !== null && filter.min !== undefined;
    const hasMax = filter.max !== "" && filter.max !== null && filter.max !== undefined;
    if (!hasMin && !hasMax) return true;
    const rawValue = numericOrNaN(item[config.key]);
    if (!Number.isFinite(rawValue)) return false;
    const value = rawValue / config.valueScale;
    if (hasMin && value < Number(filter.min)) return false;
    if (hasMax && value > Number(filter.max)) return false;
    return true;
  });
}

function statusRank(status) {
  if (status === "active") return 3;
  if (status === "candidate") return 2;
  return 0;
}

function compareNullableNumbers(left, right) {
  const l = Number(left);
  const r = Number(right);
  const lValid = Number.isFinite(l);
  const rValid = Number.isFinite(r);
  if (!lValid && !rValid) return 0;
  if (!lValid) return -1;
  if (!rValid) return 1;
  return l - r;
}

function compareFactorRows(left, right, sortBy, sortDir) {
  let result = 0;
  if (sortBy === "lifecycle_status") {
    result = statusRank(left.lifecycle_status) - statusRank(right.lifecycle_status);
  } else if (sortBy === "factor_name") {
    result = String(left.factor_name || "").localeCompare(String(right.factor_name || ""));
  } else if (sortBy === "latest_factor_value_date") {
    result = String(left.latest_factor_value_date || left.latest_metric_date || "").localeCompare(String(right.latest_factor_value_date || right.latest_metric_date || ""));
  } else {
    result = compareNullableNumbers(left[sortBy], right[sortBy]);
  }
  if (result === 0) {
    result = String(left.factor_name || "").localeCompare(String(right.factor_name || ""));
  }
  return sortDir === "asc" ? result : -result;
}

function bindMetricFilterInputs() {
  METRIC_FILTER_CONFIG.forEach((config) => {
    const minInput = document.getElementById(config.minId);
    const maxInput = document.getElementById(config.maxId);
    const sync = () => {
      state.factorTable.metricFilters[config.key] = {
        min: minInput.value.trim(),
        max: maxInput.value.trim(),
      };
      renderFactors();
    };
    minInput.addEventListener("input", sync);
    maxInput.addEventListener("input", sync);
  });

  document.getElementById("clearMetricFiltersBtn").addEventListener("click", () => {
    METRIC_FILTER_CONFIG.forEach((config) => {
      document.getElementById(config.minId).value = "";
      document.getElementById(config.maxId).value = "";
      state.factorTable.metricFilters[config.key] = { min: "", max: "" };
    });
    renderFactors();
  });

  document.getElementById("metricFilterToggleBtn").addEventListener("click", () => {
    setMetricFilterCollapsed(!state.factorTable.collapsed);
  });

  setMetricFilterCollapsed(true);
}

function renderJobs() {
  const payload = state.status || {};
  const scheduler = payload.scheduler || {};
  const dataLayer = payload.data_layer || { summary: {} };
  const factorLayer = payload.factor_layer || { summary: {}, rolling_metrics: {} };
  const backtestLayer = payload.backtest_layer || { summary: {} };
  const dataItems = getDataLayerItems(dataLayer);
  const factorItems = factorLayer.factor_value_update || [];
  const backtestRuns = backtestLayer.runs || [];
  const schedulerBox = document.getElementById("statusScheduler");
  const dataBox = document.getElementById("statusDataLayer");
  const factorBox = document.getElementById("statusFactorLayer");
  const backtestBox = document.getElementById("statusBacktestLayer");
  schedulerBox.className = "job-items scheduler-items";
  dataBox.className = "job-items";
  factorBox.className = "job-items";
  backtestBox.className = "job-items";
  schedulerBox.innerHTML = (scheduler.stages || []).length
    ? (scheduler.stages || []).map((stage) => createJobRow(stage.stage_name, stage.status, stage.trade_date || "--")).join("")
    : "暂无调度记录";
  renderReportSummaryChips("statusDataLayerSummary", [
    { label: "success", value: dataLayer.summary?.success_table_count || 0, tone: "num" },
    { label: "failed", value: dataLayer.summary?.failed_table_count || 0, tone: "num" },
    { label: "rows_written", value: dataLayer.summary?.rows_written || 0, tone: cssNum(dataLayer.summary?.rows_written) },
    { label: "field_values_written", value: dataLayer.summary?.field_values_written || 0, tone: cssNum(dataLayer.summary?.field_values_written) },
    { label: "financial_raw_new_rows", value: dataLayer.summary?.financial_raw_new_rows || 0, tone: cssNum(dataLayer.summary?.financial_raw_new_rows) },
  ]);
  dataBox.innerHTML = dataItems.length
    ? dataItems.slice(0, 8).map((item) => createJobRow(
      `${item.item_name || "--"} · ${item.source_label || "data"}`,
      item.status,
      `${item.rows_written || 0} rows / ${item.field_values_written || 0} fields`,
    )).join("")
    : "暂无数据层报告";
  renderReportSummaryChips("statusFactorLayerSummary", [
    { label: "success", value: factorLayer.summary?.success_factor_count || 0, tone: "num" },
    { label: "failed", value: factorLayer.summary?.failed_factor_count || 0, tone: "num" },
    { label: "skipped", value: factorLayer.summary?.skipped_factor_count || 0, tone: "num" },
    { label: "rows_written", value: factorLayer.summary?.rows_written || 0, tone: cssNum(factorLayer.summary?.rows_written) },
    { label: "field_values_written", value: factorLayer.summary?.field_values_written || 0, tone: cssNum(factorLayer.summary?.field_values_written) },
  ]);
  factorBox.innerHTML = `
    ${factorItems.slice(0, 8).map((item) => createJobRow(
      item.factor_name,
      item.status,
      `${item.phase || "--"} / ${item.rows_written || 0} rows / ${item.field_values_written || 0} fields`,
    )).join("") || "暂无因子层报告"}
    ${factorLayer.rolling_metrics ? createJobRow(
      "rolling_metrics",
      factorLayer.rolling_metrics.status || "skipped",
      `${factorLayer.rolling_metrics.rows_written || 0} rows`,
    ) : ""}
  `;
  renderReportSummaryChips("statusBacktestLayerSummary", [
    { label: "success", value: backtestLayer.summary?.success_count || 0, tone: "num" },
    { label: "failed", value: backtestLayer.summary?.failed_count || 0, tone: "num" },
    { label: "running", value: backtestLayer.summary?.running_count || 0, tone: "num" },
  ]);
  backtestBox.innerHTML = backtestRuns.length
    ? backtestRuns.slice(0, 8).map((item) => createJobRow(
      item.factor_name,
      item.status,
      `${item.start_date || "--"} ~ ${item.end_date || "--"}`,
    )).join("")
    : "暂无回测层报告";
}

function renderIcChart() {
  const range = normalizeRange("ic");
  const points = (state.chartData.ic || []).slice(range.start, range.end + 1);
  const selected = document.querySelector('input[name="icHorizon"]:checked')?.value || state.selectedIcSeries || "ic_22";
  state.selectedIcSeries = selected;
  const series = [];
  const seriesMap = {
    ic_1: { label: "IC_1", barKey: "ic_1", lineKey: "cum_ic_1" },
    ic_5: { label: "IC_5", barKey: "ic_5", lineKey: "cum_ic_5" },
    ic_22: { label: "IC_22", barKey: "ic_22", lineKey: "cum_ic_22" },
  };
  const config = seriesMap[selected];
  if (config) {
    const sampledPoints = samplePointsByDensity(points, getIcSamplingLimit(points.length));
    series.push({
      name: config.label,
      color: "#243f63",
      barColor: "#243f63",
      lineColor: "#e55353",
      legendLabel: `${config.label} Bar / Cumulative IC`,
      barPoints: sampledPoints.map((p) => ({ date: p.trade_date, value: numericOrNaN(p[config.barKey]) })),
      linePoints: sampledPoints.map((p) => ({ date: p.trade_date, value: numericOrNaN(p[config.lineKey]) })),
    });
  }
  drawIcComboChart("icChart", series, { emptyText: "暂无 IC 数据" });
  setRangeLabel("ic");
  setRangeBackground("ic");
}

function renderGroupChart() {
  const payload = state.chartData.group;
  const columns = payload.columns || [];
  const seriesRows = payload.series || [];
  const palette = ["#243f63", "#55705a", "#9a7741", "#985b52", "#67728a", "#577a7e", "#89664b", "#4f6d67", "#5e6681", "#815b68"];
  const series = columns.map((column, idx) => ({
    name: `Q${column}`,
    color: palette[idx % palette.length],
    lineWidth: column === columns[0] || column === columns[columns.length - 1] ? 2.4 : 1.4,
    points: seriesRows.map((row) => ({ date: row.date, value: numericOrNaN(row[column]) })),
  }));
  drawLineChart("groupChart", series, { emptyText: "暂无全区间分组收益数据" });
}

function renderLsMetrics(stats) {
  setText("annualReturnValue", pct(stats?.annual_return));
  setText("annualVolatilityValue", pct(stats?.annual_volatility));
  setText("maxDrawdownValue", pct(stats?.max_drawdown));
}

function renderLongShortChart() {
  const points = state.chartData.ls || [];
  const visible = {
    long_value: document.getElementById("toggleLong").checked,
    short_value: document.getElementById("toggleShort").checked,
    long_short_value: document.getElementById("toggleLongShort").checked,
  };
  const series = [];
  if (visible.long_value) series.push({ name: "Long", color: "#243f63", points: points.map((p) => ({ date: p.date, value: numericOrNaN(p.long_value) })) });
  if (visible.short_value) series.push({ name: "Short", color: "#ef5552", points: points.map((p) => ({ date: p.date, value: numericOrNaN(p.short_value) })) });
  if (visible.long_short_value) series.push({ name: "LongShort", color: "#55705a", lineWidth: 2.6, points: points.map((p) => ({ date: p.date, value: numericOrNaN(p.long_short_value) })) });

  const stats = state.chartData.lsStats || {};
  const range = stats.max_drawdown_range;
  const highlightRange = range?.peak_date && range?.trough_date
    ? { seriesName: "LongShort", startDate: range.peak_date, endDate: range.trough_date }
    : null;
  const markers = range?.peak_date && range?.trough_date
    ? {
        seriesName: "LongShort",
        items: [
          { date: range.peak_date, color: "#e55353", label: "Peak" },
          { date: range.trough_date, color: "#e55353", label: "Trough" },
          ...(range.recovery_date ? [{ date: range.recovery_date, color: "#243f63", label: "Recover" }] : []),
        ],
      }
    : null;

  drawLineChart("lsChart", series, {
    highlightRange,
    markers,
    emptyText: "暂无全区间收益序列数据",
  });
  renderLsMetrics(stats);
  setRangeLabel("ls");
  setRangeBackground("ls");
}

function pickPortfolioParamItems(payload) {
  return Object.entries(payload || {}).map(([key, value]) => ({ label: key, value }));
}

function buildOptimizerParamItems(summary) {
  if (!summary) return [];
  const items = [
    { label: "optimizer_name", value: summary.optimizer_name },
    { label: "start_date", value: summary.start_date },
    { label: "end_date", value: summary.end_date },
    { label: "n_factors", value: summary.n_factors },
    { label: "n_rebalance_dates", value: summary.n_rebalance_dates },
  ];
  const constraints = summary.constraints || {};
  const lines = Object.entries(constraints)
    .filter(([key, value]) => !(key === "extras" && value && typeof value === "object" && !Object.keys(value).length))
    .map(([key, value]) => `${key}: ${stringifyValue(value)}`);
  if (lines.length) {
    items.push({
      label: "constraints",
      value: lines.join("\n"),
      compactList: true,
    });
  }
  return items;
}

function renderPortfolioList() {
  const node = document.getElementById("portfolioRunList");
  if (!node) return;
  const runs = state.portfolioBacktests || [];
  setText("portfolioRunCount", runs.length ? `共 ${runs.length} 条` : "");
  if (!runs.length) {
    node.innerHTML = '<div class="empty-state">暂无组合回测结果</div>';
    return;
  }
  const focusedRun = node.contains(document.activeElement) && document.activeElement.closest("[data-run-id]")?.dataset.runId;
  node.innerHTML = runs.map((item) => `
    <article class="portfolio-run-card ${state.selectedPortfolioRunId === item.run_id ? "selected" : ""}" data-run-id="${escapeHtml(item.run_id)}">
      <div class="panel-head">
        <h3><button type="button" class="panel-choice" aria-pressed="${state.selectedPortfolioRunId === item.run_id}">${escapeHtml(item.run_id)}</button></h3>
        <span class="badge ${escapeHtml(item.status || "skipped")}">${escapeHtml(item.status || "--")}</span>
      </div>
      <p>${escapeHtml(displayText(item.start_date))} ~ ${escapeHtml(displayText(item.end_date))}</p>
      <div class="portfolio-run-meta">
        <span>回测时间: ${escapeHtml(displayText(item.timestamp))}</span>
        <span>基准: ${escapeHtml(displayText(item.benchmark))}</span>
        <span>Optimizer: ${escapeHtml(displayText(item.optimizer_run_id))}</span>
        <span>样本点: ${escapeHtml(displayText(item.portfolio_rows))}</span>
      </div>
    </article>
  `).join("");
  if (focusedRun) node.querySelector(`[data-run-id="${CSS.escape(focusedRun)}"] button`)?.focus({preventScroll:true});
  node.querySelectorAll(".portfolio-run-card").forEach((card) => {
    card.addEventListener("click", () => selectPortfolioRun(card.dataset.runId).catch(reportPanelError));
  });
}

function renderPortfolioMetrics(metrics) {
  const node = document.getElementById("portfolioMetrics");
  if (!node) return;
  const items = [
    { label: "年化收益", value: pct(metrics?.annual_return) },
    { label: "年化波动", value: pct(metrics?.annual_volatility) },
    { label: "最大回撤", value: pct(metrics?.max_drawdown) },
    { label: "基准年化收益", value: pct(metrics?.benchmark_annual_return) },
    { label: "超额年化收益", value: pct(metrics?.excess_annual_return) },
    { label: "回测天数", value: displayText(metrics?.days) },
    { label: "平均换手", value: pct(metrics?.avg_turnover) },
    { label: "累计成本", value: metrics?.total_cost === null || metrics?.total_cost === undefined ? "--" : fmt(metrics.total_cost, 2) },
  ];
  node.innerHTML = items.map((item) => `
    <div class="metric-chip">
      <span>${escapeHtml(item.label)}</span>
      <strong>${escapeHtml(item.value)}</strong>
    </div>
  `).join("");
}

function renderPortfolioChart() {
  const detail = state.portfolioDetail || {};
  const seriesRows = detail.series || [];
  drawLineChart("portfolioChart", [
    {
      name: "Portfolio",
      color: "#243f63",
      lineWidth: 2.6,
      points: seriesRows.map((item) => ({ date: item.date, value: numericOrNaN(item.portfolio_nav) })),
    },
    {
      name: "Benchmark",
      color: "#e79b28",
      lineWidth: 2,
      dash: true,
      points: seriesRows.map((item) => ({ date: item.date, value: numericOrNaN(item.benchmark_nav) })),
    },
  ], { emptyText: "暂无组合回测曲线数据" });
}

function renderPortfolioDetail() {
  const detail = state.portfolioDetail;
  const selected = getSelectedPortfolioMeta();
  setText("portfolioSelectedHint", selected?.run_id || "--");
  if (!detail || !selected) {
    renderKvGrid("portfolioQlibParams", [], "暂无参数");
    renderKvGrid("portfolioOptimizerParams", [], "暂无参数");
    renderPortfolioMetrics({});
    drawLineChart("portfolioChart", [], { emptyText: "暂无组合回测曲线数据" });
    setText("portfolioMissingNotes", "暂无组合回测详情");
    return;
  }

  const qlibItems = pickPortfolioParamItems(detail.qlib_run_summary?.run);
  const optimizerItems = buildOptimizerParamItems(detail.optimizer_run_summary);
  renderKvGrid("portfolioQlibParams", qlibItems, "暂无 QLib 回测参数");
  renderKvGrid("portfolioOptimizerParams", optimizerItems, "未找到关联 optimizer_run 的 run_summary");
  renderPortfolioMetrics(detail.metrics || {});
  renderPortfolioChart();
  const missing = detail.missing || [];
  setText("portfolioMissingNotes", missing.length ? missing.join(" | ") : "");
}

async function fetchSummary() {
  return STATIC_MODE ? getJson(dataPath("summary.json")) : getJson("/api/summary");
}

async function fetchFactors() {
  return STATIC_MODE ? getJson(dataPath("factors.json")) : getJson("/api/factors?alpha_only=true");
}

async function fetchBarraFactors() {
  if (STATIC_MODE) return getJson(dataPath(`barra-style/${state.barraUniverse}/styles.json`));
  const q = new URLSearchParams({ universe: state.barraUniverse });
  return getJson(`/api/barra-styles?${q.toString()}`);
}

async function fetchBarraStyleDetails(styles) {
  const entries = await Promise.all((styles || []).map(async (item) => {
    if (STATIC_MODE) {
      return [item.factor_name, await getJson(dataPath(`barra-style/${state.barraUniverse}/details/${factorKey(item.factor_name)}.json`))];
    }
    const q = new URLSearchParams({ factor: item.factor_name, universe: state.barraUniverse });
    return [item.factor_name, await getJson(`/api/barra-style-detail?${q.toString()}`)];
  }));
  return Object.fromEntries(entries);
}

async function fetchJobs() {
  return STATIC_MODE ? getJson(dataPath("status.json")) : getJson("/api/status");
}

async function fetchPortfolioBacktests() {
  return STATIC_MODE ? getJson(dataPath("portfolio-backtests.json")) : getJson("/api/portfolio-backtests");
}

async function fetchPortfolioBacktestDetail(runId) {
  if (!runId) return null;
  if (STATIC_MODE) return getJson(dataPath(`portfolio-details/${encodeURIComponent(runId)}.json`));
  const q = new URLSearchParams({ run_id: runId });
  return getJson(`/api/portfolio-backtest-detail?${q.toString()}`);
}

async function fetchEvalSeries(factor, horizon) {
  const universe = selectedUniverse();
  if (STATIC_MODE) {
    const prefix = getSelectedFactorMeta()?.is_barra_cne6 ? `barra/${universe}/` : "";
    const payload = await getJson(dataPath(`${prefix}ic/${factorKey(factor)}.json`));
    const seriesKey = horizon === 1 ? "ic_1" : horizon === 5 ? "ic_5" : "ic_22";
    const cumulativeKey = horizon === 1 ? "cum_ic_1" : horizon === 5 ? "cum_ic_5" : "cum_ic_22";
    return (payload.series || []).map((row) => ({
      date: row.trade_date,
      value: row[seriesKey],
      cumulative_value: row[cumulativeKey],
    }));
  }
  const q = new URLSearchParams({
    factor,
    universe,
    horizon: String(horizon),
    eval_type: "rank_ic",
    weighting: "equal_weight",
    transform_type: "industry_size_neutral",
  });
  const payload = await getJson(`/api/eval-series?${q.toString()}`);
  return (payload.series || []).map((row) => ({
    date: row.date,
    value: row.value,
    cumulative_value: row.cumulative_value,
  }));
}

async function fetchBacktestNav(factor) {
  const universe = selectedUniverse();
  if (STATIC_MODE) {
    const prefix = getSelectedFactorMeta()?.is_barra_cne6 ? `barra/${universe}/` : "";
    return getJson(dataPath(`${prefix}long-short/${factorKey(factor)}.json`));
  }
  const factorMeta = getSelectedFactorMeta();
  const q = new URLSearchParams({ factor, version_id: factorMeta?.version_id || "", universe });
  return getJson(`/api/backtest-nav?${q.toString()}`);
}

async function fetchGroupReturns(factor) {
  const universe = selectedUniverse();
  if (STATIC_MODE) {
    const prefix = getSelectedFactorMeta()?.is_barra_cne6 ? `barra/${universe}/` : "";
    return getJson(dataPath(`${prefix}group-returns/${factorKey(factor)}.json`));
  }
  const factorMeta = getSelectedFactorMeta();
  const q = new URLSearchParams({ factor, version_id: factorMeta?.version_id || "", universe });
  return getJson(`/api/group-returns?${q.toString()}`);
}

async function fetchBacktestAnalysis(factor, startIdx, endIdx) {
  if (STATIC_MODE) {
    return computeStaticAnalysis(state.chartData.lsRaw || [], startIdx, endIdx);
  }
  const factorMeta = getSelectedFactorMeta();
  const q = new URLSearchParams({
    factor,
    version_id: factorMeta?.version_id || "",
    start_idx: String(startIdx),
    end_idx: String(endIdx),
    universe: selectedUniverse(),
  });
  return getJson(`/api/backtest-analysis?${q.toString()}`);
}

async function fetchBarraReturnAttribution(factor) {
  const factorMeta = getSelectedFactorMeta();
  if (STATIC_MODE) return getJson(dataPath(`attribution/${factorKey(factor)}.json`));
  const q = new URLSearchParams({ factor, version_id: factorMeta?.version_id || "", universe: selectedUniverse() });
  return getJson(`/api/barra-return-attribution?${q.toString()}`);
}

function attributionTable(rows, fields) {
  if (!(rows || []).length) return '<div class="empty-state">暂无归因明细</div>';
  return `<table><thead><tr>${fields.map((x) => `<th>${escapeHtml(x.label)}</th>`).join("")}</tr></thead><tbody>${rows.map((row) => `<tr>${fields.map((x) => `<td>${escapeHtml(x.format ? x.format(row[x.key]) : displayText(row[x.key]))}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
}

function renderAttribution() {
  const payload = state.chartData.attribution;
  setText("attributionTitle", state.selectedFactor);
  if (!payload?.available) {
    setHtml("attributionSummary", `<div class="empty-state">${escapeHtml(payload?.reason || "该回测尚未生成收益归因")}</div>`);
    drawLineChart("attributionChart", [], { emptyText: "暂无归因曲线" });
    setHtml("attributionStyleTable", ""); setHtml("attributionIndustryTable", ""); setHtml("attributionDownloads", ""); return;
  }
  const s = payload.summary || {};
  const chips = [["可归因天数", s.attributable_days], ["不可归因天数", s.unattributed_days], ["累计风格贡献", pct(s.cumulative_style_contribution)], ["累计行业贡献", pct(s.cumulative_industry_contribution)], ["累计特质收益", pct(s.cumulative_specific_contribution)], ["累计成本", pct(s.cumulative_transaction_cost)], ["平均 R²", fmt(s.mean_r_squared)]].map(([label, value]) => `<div class="metric-chip"><span>${label}</span><strong>${displayText(typeof value === "number" ? value : value)}</strong></div>`).join("");
  setHtml("attributionSummary", chips);
  const accum = {}; const values = { style_contribution: 0, industry_contribution: 0, specific_contribution: 0, net_return: 0 };
  (payload.daily || []).forEach((row) => { Object.keys(values).forEach((key) => { values[key] += Number(row[key]) || 0; }); accum[row.date] = { date: row.date, ...values }; });
  const rows = Object.values(accum);
  drawLineChart("attributionChart", [
    { name: "风格", color: "#457b9d", data: rows.map((x) => ({ date: x.date, value: x.style_contribution })) },
    { name: "行业", color: "#2a9d8f", data: rows.map((x) => ({ date: x.date, value: x.industry_contribution })) },
    { name: "特质", color: "#6a4c93", data: rows.map((x) => ({ date: x.date, value: x.specific_contribution })) },
    { name: "净收益", color: "#1d3557", data: rows.map((x) => ({ date: x.date, value: x.net_return })) },
  ], { emptyText: "暂无可归因日" });
  const style = [...(payload.styles || [])].reduce((map, row) => { const key = row.style_factor; const item = map[key] || { style_name: row.style_name, contribution: 0, exposure: 0, factor_return: 0, n: 0 }; item.contribution += Number(row.contribution) || 0; item.exposure += Number(row.exposure) || 0; item.factor_return += Number(row.factor_return) || 0; item.n += 1; map[key] = item; return map; }, {});
  setHtml("attributionStyleTable", attributionTable(Object.values(style).map((x) => ({ ...x, exposure: x.exposure / x.n, factor_return: x.factor_return / x.n })), [{ key: "style_name", label: "风格" }, { key: "contribution", label: "累计贡献", format: pct }, { key: "exposure", label: "平均暴露", format: fmt }, { key: "factor_return", label: "平均收益", format: pct }]));
  const industries = Object.values([...(payload.industries || [])].reduce((map, row) => { const key = row.industry; map[key] = (map[key] || 0) + (Number(row.contribution) || 0); return map; }, {})).length ? Object.entries((payload.industries || []).reduce((map, row) => { map[row.industry] = (map[row.industry] || 0) + (Number(row.contribution) || 0); return map; }, {})).map(([industry, contribution]) => ({ industry, contribution })).sort((a,b) => Math.abs(b.contribution)-Math.abs(a.contribution)).slice(0,10) : [];
  setHtml("attributionIndustryTable", attributionTable(industries, [{ key: "industry", label: "行业" }, { key: "contribution", label: "累计贡献", format: pct }]));
  setHtml("attributionDownloads", Object.entries(payload.downloads || {}).filter(([,v]) => v).map(([k,v]) => `<a href="${escapeHtml(v)}" target="_blank">下载 ${escapeHtml(k)} CSV</a>`).join(" · "));
}

function chooseDefaultFactor() {
  state.selectedFactor = state.factors[0]?.factor_name || null;
  setText("selectedFactorHint", state.selectedFactor ? `当前: ${state.selectedFactor}` : "");
}

async function updateLongShortAnalysis() {
  if (!state.selectedFactor) return;
  const token = ++lsAnalysisToken;
  const range = normalizeRange("ls");
  const payload = await fetchBacktestAnalysis(state.selectedFactor, range.start, range.end);
  if (token !== lsAnalysisToken) return;
  state.chartData.ls = payload.series || [];
  state.chartData.lsStats = payload.stats || {};
  renderLongShortChart();
}

function queueLongShortAnalysis() {
  if (lsAnalysisTimer) window.clearTimeout(lsAnalysisTimer);
  lsAnalysisTimer = window.setTimeout(() => {
    updateLongShortAnalysis().catch((err) => {
      console.error(err);
      showToast(`收益区间分析失败: ${err.message}`);
    });
  }, 90);
}

// 过期请求的失败与过期数据同样不能覆盖当前选择，当前请求的错误仍交由界面反馈。
async function currentResult(pending, isCurrent) {
  try { return await pending; }
  catch (error) { if (isCurrent()) throw error; }
}

async function loadFactorDependentPanels() {
  const token = ++factorToken;
  ++lsAnalysisToken;
  clearTimeout(lsAnalysisTimer);
  if (!state.selectedFactor) return;
  const panels = await currentResult(Promise.all([
    fetchEvalSeries(state.selectedFactor, 1),
    fetchEvalSeries(state.selectedFactor, 5),
    fetchEvalSeries(state.selectedFactor, 22),
    fetchBacktestNav(state.selectedFactor),
    fetchGroupReturns(state.selectedFactor),
    fetchBarraReturnAttribution(state.selectedFactor),
  ]), () => token === factorToken);
  if (token !== factorToken) return;
  const [ic1, ic5, ic22, backtestNav, groupReturns, attribution] = panels;
  state.chartData.ic = mergeIC(ic1, ic5, ic22);
  state.chartData.group = groupReturns || { columns: [], series: [] };
  state.chartData.lsRaw = backtestNav?.series || [];
  state.chartData.attribution = attribution;
  state.ranges.ic = { start: 0, end: Math.max(0, state.chartData.ic.length - 1) };
  state.ranges.ls = { start: 0, end: Math.max(0, state.chartData.lsRaw.length - 1) };
  setRangeInputs("ic");
  setRangeInputs("ls");
  setText("icChartTitle", state.selectedFactor);
  setText("groupChartTitle", state.selectedFactor);
  setText("lsChartTitle", state.selectedFactor);
  renderIcChart();
  renderGroupChart();
  renderAttribution();
  await updateLongShortAnalysis();
}

async function loadPortfolioPanels() {
  renderPortfolioList();
  if (!state.selectedPortfolioRunId && state.portfolioBacktests.length) {
    state.selectedPortfolioRunId = state.portfolioBacktests[0].run_id;
  }
  if (!state.selectedPortfolioRunId) {
    state.portfolioDetail = null;
    renderPortfolioDetail();
    return;
  }
  await selectPortfolioRun(state.selectedPortfolioRunId);
}

async function selectFactor(factorName) {
  state.selectedFactor = factorName;
  setText("selectedFactorHint", factorName ? `当前: ${factorName}` : "");
  renderFactors();
  await loadFactorDependentPanels();
}

async function selectBarraFactor(factorName) {
  state.selectedFactor = factorName;
  setText("selectedFactorHint", factorName ? `当前: ${factorName} · ${state.barraUniverse}` : "");
  switchView("overview");
  renderFactors();
  await loadFactorDependentPanels();
}

async function selectPortfolioRun(runId) {
  state.selectedPortfolioRunId = runId;
  renderPortfolioList();
  const token = ++portfolioToken;
  const detail = await currentResult(fetchPortfolioBacktestDetail(runId), () => token === portfolioToken);
  if (token !== portfolioToken) return;
  state.portfolioDetail = detail;
  renderPortfolioDetail();
}

async function showLatestJobItems() {
  const latest = state.jobs[0];
  const box = document.getElementById("jobItems");
  if (!latest) {
    box.textContent = "暂无任务记录";
    return;
  }
  if (STATIC_MODE) {
    box.textContent = "静态发布版暂不包含任务明细，请在本地服务版查看。";
    return;
  }
  const items = await getJson(`/api/job-items?run_id=${encodeURIComponent(latest.run_id)}`);
  box.innerHTML = items.length
    ? items.map((item) => `<div class="job-item-row"><strong>${item.factor_name}</strong><span class="badge ${item.status}">${item.status}</span><span>${item.error_type || item.rows_written || ""} ${item.error_message || ""}</span></div>`).join("")
    : "最近任务没有明细记录";
}

async function loadBarraPanel() {
  const token = ++barraToken;
  const factors = await currentResult(fetchBarraFactors(), () => token === barraToken);
  if (token !== barraToken) return;
  const details = await currentResult(fetchBarraStyleDetails(factors), () => token === barraToken);
  if (token !== barraToken) return;
  state.barraFactors = factors;
  state.barraDetails = details;
  renderBarraCards();
}

async function loadDashboard() {
  const token = ++dashboardToken;
  const [summary, factors, , statusPayload, portfolioBacktests] = await Promise.all([
    fetchSummary(),
    fetchFactors(),
    loadBarraPanel(),
    fetchJobs(),
    fetchPortfolioBacktests(),
  ]);
  if (token !== dashboardToken) return;
  state.summary = summary;
  state.factors = factors;
  state.status = statusPayload;
  state.portfolioBacktests = portfolioBacktests || [];
  state.jobs = statusPayload?.scheduler?.recent_stages || [];
  if (!state.selectedFactor) chooseDefaultFactor();
  if (!state.selectedPortfolioRunId) state.selectedPortfolioRunId = state.portfolioBacktests[0]?.run_id || null;
  renderSummary();
  renderFactors();
  renderBarraCards();
  renderJobs();
  await Promise.all([loadFactorDependentPanels(), loadPortfolioPanels()]);
}

function bindNavigation() {
  document.querySelectorAll("nav a[data-view]").forEach((link) => {
    link.addEventListener("click", (event) => {
      const view = link.dataset.view;
      if (view === "building") {
        event.preventDefault();
        showToast("敬请期待");
        return;
      }
      event.preventDefault();
      if (location.hash !== "#" + view) history.pushState(null, "", "#" + view);
      switchView(view);
    });
    if (link.dataset.view === "building") {
      link.addEventListener("mouseenter", () => {
        showToast("敬请期待");
      });
    }
  });
}

function bindRangeHandlers() {
  ["ic", "ls"].forEach((chartKey) => {
    const startInput = document.getElementById(`${chartKey}RangeStart`);
    const endInput = document.getElementById(`${chartKey}RangeEnd`);
    const handle = (kind) => (event) => {
      const list = chartKey === "ls" ? state.chartData.lsRaw : state.chartData[chartKey];
      const max = Math.max(0, (list?.length || 0) - 1);
      const next = Math.max(0, Math.min(max, Math.floor(Number(event.target.value))));
      const current = normalizeRange(chartKey);
      if (kind === "start") current.start = Math.min(next, current.end);
      else current.end = Math.max(next, current.start);
      state.ranges[chartKey] = current;
      startInput.value = String(current.start);
      endInput.value = String(current.end);
      setRangeLabel(chartKey);
      setRangeBackground(chartKey);
      if (chartKey === "ic") {
        renderIcChart();
      } else {
        queueLongShortAnalysis();
      }
    };
    startInput.addEventListener("input", handle("start"));
    endInput.addEventListener("input", handle("end"));
  });
}

function bindEvents() {
  document.getElementById("refreshBtn").addEventListener("click", refreshDashboard);
  document.getElementById("searchInput").addEventListener("input", renderFactors);
  document.getElementById("sortBy").addEventListener("change", (event) => {
    state.factorTable.sortBy = event.target.value;
    renderFactors();
  });
  document.getElementById("sortDirBtn").addEventListener("click", () => {
    state.factorTable.sortDir = state.factorTable.sortDir === "asc" ? "desc" : "asc";
    document.getElementById("sortDirBtn").textContent = state.factorTable.sortDir === "asc" ? "↑" : "↓";
    renderFactors();
  });
  document.getElementById("barraUniverse").addEventListener("change", async (event) => {
    state.barraUniverse = event.target.value;
    try {
      await loadBarraPanel();
    } catch (err) {
      console.error(err);
      showToast(`Barra 股票池切换失败: ${err.message}`);
    }
  });
  ["toggleIc1", "toggleIc5", "toggleIc22"].forEach((id) => document.getElementById(id).addEventListener("change", renderIcChart));
  ["toggleLong", "toggleShort", "toggleLongShort"].forEach((id) => document.getElementById(id).addEventListener("change", renderLongShortChart));
  window.addEventListener("resize", () => {
    renderIcChart();
    renderGroupChart();
    renderLongShortChart();
    if (state.currentView === "barra") renderBarraCharts();
  });
  bindNavigation();
  bindRangeHandlers();
  bindMetricFilterInputs();
  bindStatusTableFilter();
}

function reportPanelError(err) {
  console.error(err);
  setText("dashboardError", `加载失败：${err.message}。请点击刷新重试。`);
}
async function refreshDashboard() {
  setText("dashboardError", "");
  const pending = loadDashboard();
  const token = dashboardToken;
  try { await pending; }
  catch (err) { if (token === dashboardToken) reportPanelError(err); }
}
function restoreView() {
  const view = location.hash.slice(1);
  switchView(Object.hasOwn(VIEW_META, view) ? view : "overview");
}
bindEvents();
window.addEventListener("hashchange", restoreView);
restoreView();
refreshDashboard();
