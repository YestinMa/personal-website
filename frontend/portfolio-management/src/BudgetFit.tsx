import panels from "./budget-fit.json";

// 六个面板共用刻度，保留负贡献；1 倍始终对应实际贡献份额与目标预算相等。
const x = (i: number) => 32 + i * 38;
const y = (v: number) => 142 - (v + .5) * 19;
function Panel({panel}: {panel: typeof panels[number]}) {
  const {model, layer, years} = panel;
  const title = model + " · " + (layer === "a" ? "资产风险贡献" : "因子风险贡献");
  const points = (column:number) => years.map((r,i) => x(i) + "," + y(r[column]));
  const [low, mid, high] = [points(0),points(1),points(2)];
  return <div className="fit-panel"><h4>{title}</h4>
    <svg viewBox="0 0 400 170" role="img" aria-label={title+"，2016 至 2025 年各年度实际风险贡献与目标预算的比值"}>
      {[0,1,3,6].map(v=><g key={v}><text x="22" y={y(v)+4} textAnchor="end" fill="#696b6c" fontSize="11">{v}×</text>
        <line x1={x(0)} x2={x(9)} y1={y(v)} y2={y(v)} stroke="#dedbd5"/></g>)}
      <polygon points={[...high,...low.reverse()].join(" ")} fill="#d4dedf"/>
      <line x1={x(0)} x2={x(9)} y1={y(1)} y2={y(1)} stroke="#b4533c" strokeWidth="1.6" strokeDasharray="4 3"/>
      <polyline points={mid.join(" ")} fill="none" stroke="#12253f" strokeWidth="1.8"/>
      {years.map((r,i)=><circle key={i} cx={x(i)} cy={y(r[1])} r="2.1" fill="#12253f"><title>{2016+i}：中位数 {r[1]} 倍，10%–90% 分位区间 {r[0]}–{r[2]} 倍</title></circle>)}
      {[0,3,6,9].map(i=><text key={i} x={x(i)} y="160" textAnchor="middle" fill="#696b6c" fontSize="11">{2016+i}</text>)}
    </svg>
  </div>;
}

export function BudgetFit() {
  return <figure id="budget-fit">
    <h3>风险贡献与目标预算</h3>
    <div className="fit-legend"><span><i className="band"/>10%–90% 分位区间</span><span><i className="median"/>中位数</span><span><i className="target"/>目标预算（1 倍）</span></div>
    <div className="fit-grid">{panels.map(p=><Panel key={p.model+p.layer} panel={p}/>)}</div>
    <figcaption>风险贡献取自项目另一组滚动估计的预期损失（ES）回测，覆盖 2016—2025 年的 505 个周度观察点。每周先将各项风险贡献换算为所属层面的份额，再除以该项的目标预算；按年汇总各周、各项的比值。色带越窄、越靠近 1 倍，各项贡献就越贴近各自的预算。RB 的资产贡献最贴近目标，FRB 的因子贡献最贴近目标；AFRB 在两层之间折中。</figcaption>
  </figure>;
}
