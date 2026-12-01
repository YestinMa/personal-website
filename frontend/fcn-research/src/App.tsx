import { useEffect, useState } from "react";
import { ChartCard } from "./ChartCard";
import { fetchManifest } from "./dataClient";
import type { Manifest } from "./types";
import "./styles.css";

// 作品页按定价、风险、对冲表现和策略比较选图，完整研究数据仍由清单提供。
const groups = [
  { title: "单期估值与利率敏感度", charts: ["single-valuation"] },
  { title: "发行人的 Greeks 风险曲面", charts: ["greeks-delta", "greeks-gamma", "greeks-vega", "greeks-theta"] },
  { title: "170 期滚动组合：对冲损益与归因", charts: ["rolling-portfolio-pnl", "rolling-attribution"] },
  { title: "五种对冲策略的净损益比较", charts: ["strategy-comparison"] },
];

export default function App() {
  const [manifest, setManifest] = useState<Manifest | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setError(null);
    fetchManifest(controller.signal).then(setManifest).catch((reason: Error) => {
      if (reason.name !== "AbortError") setError(reason.message);
    });
    return () => controller.abort();
  }, [retry]);

  return (
    <div className="project-page">
      <main className="project-main">
        <a className="project-back" href="../work.html">← Selected Work</a>
        <header className="project-hero">
          <p className="project-kicker">Financial Engineering / Interactive Research</p>
          <h1>FCN Pricing &amp; Hedging</h1>
          <p>固定票息票据（Fixed Coupon Note，FCN）将约定票息与特定市场条件下的本金偿付安排相结合。对于设有敲入、敲出条款的利率挂钩票据，即使到期收益率相同，存续期间是否曾触及障碍，也可能改变票据的现金流。因此，发行人既要估计票据在不同利率路径下的价值，也要衡量对冲头寸应如何随市场变化而调整。</p>
          <p>本文以 2023 年单期票据为例，比较蒙特卡洛模拟（MC）与快速傅里叶变换（FFT）得到的估值及利率敏感度，并通过四组 Greeks 曲面考察发行人风险敞口如何随当前收益率和已存续交易日变化。在此基础上，将分析扩展至 170 期滚动发行组合，对照每日对冲与未对冲的累计损益，分解损益来源，最后比较不同调仓规则下的累计净损益。</p>
        </header>

        {error ? <div className="manifest-error"><p>{error}</p><button type="button" onClick={() => setRetry((value) => value + 1)}>重新加载全部图表</button></div> : null}
        {!manifest && !error ? <div className="manifest-loading">正在加载研究结果…</div> : null}
        {manifest && groups.map((group, index) => (
          <section className="chart-section" key={group.title}>
            <h2 className="result-title"><span>{String(index + 1).padStart(2, "0")}</span>{group.title}</h2>
            <div className={group.charts.length > 1 ? "figure-grid paired" : "figure-grid"}>
              {group.charts.map((id) => {
                const chart = manifest.charts.find((entry) => entry.chart_id === id);
                return chart && <ChartCard key={id} chart={chart} index={index} grouped={group.charts.length > 1} />;
              })}
            </div>
          </section>
        ))}
      </main>

      <footer className="site-footer" id="contact">
        <p>© 2026 YUYAO MA</p>
        <div><a href="mailto:yestinma@outlook.com">Email</a><a href="../work.html">Work</a><a href="../notes-blogs.html">Notes</a></div>
      </footer>
    </div>
  );
}
