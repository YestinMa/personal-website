import { BudgetFit } from "./BudgetFit";
const terms = [
  ["risk", "组合风险项", "在正资产暴露和正因子暴露的可行域内，最小化以下目标：g(R(y))"],
  ["assets", "资产预算项", "减去 λa 乘以各资产预算份额与资产暴露对数的乘积之和"],
  ["factors", "因子预算项", "减去 λf 乘以各因子预算份额与因子暴露对数的乘积之和"],
];

export function ModelPlate() {
  return <div className="model-plate">
    <p>资产预算（RB）按资产分配风险；因子预算（FRB）通过资产对因子的暴露，把预算分配给共同风险来源。联合预算（AFRB）在同一目标函数内权衡两层预算，求得一组资产配置权重。</p>
    <figure className="model-equation">
      <h3>联合预算目标函数</h3>
      <div className="objective">{terms.map(([id,title,alt])=><div key={id}><img src={"./model/"+id+".svg"} alt={alt}/><span>{title}</span></div>)}</div>
      <figcaption><i>y</i> 为资产暴露，<i>β</i><sup>T</sup><i>y</i> 为对应的因子暴露，两者各分量均为正。第一项衡量组合风险；后两项分别以资产预算份额 <i>b</i><sub>a,i</sub> 和因子预算份额 <i>b</i><sub>f,j</sub> 加权。λ<sub>a</sub>、λ<sub>f</sub> 决定两层预算的相对重要性。将最优资产暴露归一化，即得持仓权重。</figcaption>
    </figure>
    <p className="model-source">Cetingoz &amp; Guéant，<a href="https://arxiv.org/pdf/2312.11132#page=14">《Asset and Factor Risk Budgeting: A Balanced Approach》</a>，预印本 §5，式 (6)。</p>
    <BudgetFit/>
  </div>;
}
