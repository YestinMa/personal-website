import "../../../js/site-navigation.js";
import { createRoot } from "react-dom/client";
import { useEffect, useState } from "react";
import { ModelPlate } from "./ModelPlate";
import { Plot, modelName, type Row } from "./plots";
import "../../fcn-research/src/styles.css";
import "./styles.css";

type Dataset = Record<"nav" | "risk-return" | "loss" | "market-direction",Row[]>;
async function get<T>(file:string, signal:AbortSignal):Promise<T>{
  const response=await fetch("./data/"+file,{signal});
  if(!response.ok) throw new Error("数据读取失败");
  return response.json();
}
async function load(signal:AbortSignal):Promise<Dataset>{
  const manifest=await get<{charts:{id:keyof Dataset;file:string}[]}>("manifest.json",signal);
  return Object.fromEntries(await Promise.all(manifest.charts.map(async c=>[c.id,await get<Row[]>(c.file,signal)]))) as Dataset;
}

function Heading({number,children}:{number:string;children:string}) {
  return <h2 className="result-title"><span>{number}</span>{children}</h2>;
}
function App() {
  const [data,setData]=useState<Dataset|null>(null),[error,setError]=useState(false),[attempt,retry]=useState(0);
  const [market,setMarket]=useState<"down"|"up">("down");
  useEffect(()=>{
    const controller=new AbortController();
    setError(false);
    load(controller.signal).then(setData).catch(()=>{if(!controller.signal.aborted)setError(true);});
    return ()=>controller.abort();
  },[attempt]);
  useEffect(()=>{
    // 净值图在数据就绪后才挂载，补上从作品直达链接进入时的定位。
    if(data && location.hash==="#net-value") document.getElementById("net-value")?.scrollIntoView();
  },[data]);
  return <main className="project-main">
    <a className="project-back" href="../work.html">← Selected Work</a>
    <header className="project-hero">
      <p className="project-kicker">Asset Allocation / Portfolio Research</p>
      <h1>Risk Budgeting</h1>
      <p>多资产配置的一个基本目标，是利用股票、债券和商品对经济环境的不同反应，分散单一市场波动带来的风险。以股票和债券各占一半的组合为例，两类资产投入的资金相同，但当股票价格的波动幅度明显高于债券时，组合净值的起伏往往更多地来自股票。风险也可能跨越资产类别：股票和部分工业商品都对经济增长预期敏感，同时持有两者，仍可能使组合的风险集中于同一来源。风险预算将这些风险来源显式纳入配置过程：先设定各项资产或各类因子应承担的风险份额，再据此求解资产权重。预算设在资产层面、因子层面，还是同时兼顾两者，对应三种不同的组合构建方式。</p>
      <p>本文以八项股票、债券和商品指数为样本，用 2016—2022 年的数据分别估计三种模型的目标权重，再于 2023—2025 年按月调回这些权重。以资产风险预算（RB）为基准，因子预算和联合预算组合在测试期的年化收益均高于基准，波动也更大。</p>
    </header>
    {error ? <div className="manifest-error" role="alert">图表数据加载失败。 <button onClick={()=>retry(i=>i+1)}>重试</button></div> : !data && <p role="status">正在加载研究结果…</p>}
    {data && <>
      <section className="chart-section" id="net-value"><Heading number="01">组合净值</Heading>
        <figure><div className="chart-frame"><Plot rows={data.nav} metric="nav" label="2016—2025 年组合净值，2023 年起为测试集"/></div>
          <figcaption>初始资金为 1。训练集按拟合权重回放，测试集承接原持仓。单边交易成本为成交额的 0.10%。 <a href="./data/risk-budgeting-nav.png">查看日度原图</a></figcaption>
        </figure>
      </section>
      <section className="chart-section"><Heading number="02">风险预算模型</Heading>
        <ModelPlate/>
      </section>
      <section className="chart-section"><Heading number="03">测试期风险与收益</Heading>
        <table className="performance"><thead><tr><th scope="col">组合</th><th scope="col">年化收益</th><th scope="col">较 RB<span>（百分点）</span></th><th scope="col">年化波动</th></tr></thead>
          <tbody>{data["risk-return"].map(r=><tr key={r.name}><th scope="row">{modelName[r.name]}</th>
            <td>{Number(r.gain).toFixed(2)}%</td><td>{r.name==="RB"?"—":Number(r.excess).toFixed(2)}</td><td>{Number(r.vol).toFixed(2)}%</td></tr>)}</tbody>
        </table>
      </section>
      <section className="chart-section"><Heading number="04">回撤与尾部损失</Heading>
        <div className="figure-grid paired">
          <figure><h3>最大回撤</h3><div className="chart-frame"><Plot rows={data.loss} metric="dd" label="测试期日净值的最大回撤幅度"/></div>
            <figcaption>测试期内，因子预算组合的最大回撤为 4.13%，资产预算基准为 3.17%。</figcaption></figure>
          <figure><h3>尾部月份的平均损失</h3><div className="chart-frame"><Plot rows={data.loss} metric="tail" label="测试期最差六个月的平均损失幅度"/></div>
            <figcaption>在测试期的 36 个月中，各取每个组合收益最低的 6 个月。因子预算组合在这些月份的平均损失最小，为 0.82%。</figcaption></figure>
        </div>
      </section>
      <section className="chart-section"><Heading number="05">涨跌月表现</Heading>
        <figure><div className="chart-frame">
          <div className="regime-switch" role="group" aria-label="按测试期 RB 涨跌筛选月份">
            <span>RB 基准</span>{(["down","up"] as const).map(k=><button key={k} type="button" aria-pressed={market===k} onClick={()=>setMarket(k)}>{k==="down"?"下跌月":"上涨月"} · {data["market-direction"][0][k+"Months"]}</button>)}
          </div>
          <Plot rows={data["market-direction"]} metric={market} label="测试期月收益高于 RB 基准的月份占比"/>
        </div><figcaption aria-live="polite">{market==="down"?"RB 下跌的 8 个月中，因子预算与联合预算各有 6 个月跑赢基准。":"RB 上涨的 28 个月中，因子预算有 20 个月跑赢基准，联合预算有 21 个月跑赢基准。"}</figcaption></figure>
      </section>
      <details className="sample-note"><summary>样本与指标口径</summary><p>净值图取每周最后一个交易日。测试期指标以 2022 年最后一个交易日的收盘净值为基数，算至 2025 年末，期末不清仓。收益按各指数的点位变化计算，未作汇率换算。年化收益按实际天数复利折算；年化波动为日收益样本标准差乘以 √252。最大回撤使用日度净值，月收益使用相邻月末净值。</p></details>
    </>}
  </main>;
}

createRoot(document.getElementById("root")!).render(<App/>);
