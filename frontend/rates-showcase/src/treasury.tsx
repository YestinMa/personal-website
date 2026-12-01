import "./main";
import {useEffect,useRef,useState} from "react";
import {createRoot} from "react-dom/client";
import * as ec from "echarts/core";
import {BarChart} from "echarts/charts";
import {LegendComponent} from "echarts/components";

ec.use([BarChart,LegendComponent]);
type Sample=[string,...number[]];
type Charts={attribution:Sample[];positions:Sample[]};
const drivers=["Delta","Gamma","Theta","隐含波动率","成本","其他"];
const colors=["#12253f","#b4533c","#5f7c72","#ac8237","#786184","#467d98"];

function ResearchChart({rows,kind,range}:{rows:Sample[];kind:keyof Charts;range:[string,string]}){
  const ref=useRef<HTMLDivElement>(null);
  const attr=kind==="attribution",unit=attr?"累计损益贡献（占初始资金，%）":"月均跨式持仓（组）";
  const [start,end]=range;
  useEffect(()=>{
    const node=ref.current!, chart=ec.init(node,undefined,{renderer:"svg"});
    const split=document.getElementById("root")!.dataset.splits!;
    const draw=()=>{
      const small=node.clientWidth<540;
      chart.resize();
      chart.setOption({animation:false,useUTC:true,textStyle:{fontFamily:"Arial, sans-serif",color:"#696b6c"},
        grid:{left:small?42:55,right:small?23:32,top:attr?(small?94:68):40,bottom:38},
        legend:attr?{data:drivers,top:6,left:"center",itemWidth:16,itemGap:small?9:18,textStyle:{fontSize:small?12:13}}:undefined,
        xAxis:{type:"time",min:start,max:end,splitNumber:small?3:7,axisLabel:{formatter:"{yyyy}-{MM}",hideOverlap:true},axisLine:{onZero:false,lineStyle:{color:"#cfcdc6"}}},
        yAxis:{type:"value",splitNumber:5,axisLabel:{formatter:attr?"{value}%":"{value}"},splitLine:{lineStyle:{color:"#dcd9d2",type:"dashed"}}},
        tooltip:{trigger:"axis",confine:true,renderMode:"richText",
          formatter:(items:{dataIndex:number;seriesName:string;value:[string,number]}[])=>{
            if(!items.length)return "";
            const date=items[0].value[0];
            return [attr?date:date.slice(0,7),...items.map(p=>(p.seriesName==="其他"?"其他（利率及剩余损益）":p.seriesName)+"   "+p.value[1].toFixed(attr?2:1)+(attr?"%":" 组"))].join("\n");
          }},
        series:[
          // 区间底色独立于可开关的归因曲线，两幅图使用净值图的同一分界。
          {type:"line",data:[],silent:true,tooltip:{show:false},
            markArea:{silent:true,label:{position:"top",color:"#596168",fontSize:small?11:13},
              data:[[{name:"训练集",xAxis:start,itemStyle:{color:"rgba(36,65,92,.045)"}},{xAxis:split}],
                    [{name:"测试集",xAxis:split,itemStyle:{color:"rgba(183,134,65,.09)"}},{xAxis:end}]]},
            markLine:{silent:true,symbol:"none",label:{show:false},lineStyle:{type:"dashed",color:"#9b8577"},data:[{xAxis:split}]}},
          ...(attr?drivers:["跨式持仓"]).map((name,i)=>({name,type:attr?"line":"bar",showSymbol:false,symbol:"none",
            data:rows.map(r=>[r[0],r[i+1]]),lineStyle:{width:2},barMaxWidth:17,itemStyle:{color:attr?colors[i]:"#5f7c72"}}))]
      },true);
    };
    draw();const observer=new ResizeObserver(draw);observer.observe(node);
    return()=>{observer.disconnect();chart.dispose();};
  },[rows,attr,start,end]);
  const last=rows[rows.length-1];
  return <div className="curve-frame"><div className="curve-heading"><span>{unit}</span><span>{start} — {end}</span></div>
    <div className="curve" ref={ref} role="img" aria-label={unit+"。"+last[0]+"："+(attr?drivers.map((s,i)=>s+" "+last[i+1]+"%").join("；"):last[1]+" 组")}/></div>;
}

function Results(){
  const [data,setData]=useState<Charts|null>(null),[error,setError]=useState(false),[attempt,retry]=useState(0);
  useEffect(()=>{
    const ctrl=new AbortController();setError(false);
    fetch("./data/research-charts.json",{signal:ctrl.signal}).then(r=>{if(!r.ok)throw Error();return r.json();})
      .then(setData).catch(()=>{if(!ctrl.signal.aborted)setError(true);});
    return()=>ctrl.abort();
  },[attempt]);
  if(error)return <p role="alert">图表数据加载失败。 <button onClick={()=>retry(i=>i+1)}>重试</button></p>;
  if(!data)return <p role="status">正在加载图表…</p>;
  const range:[string,string]=[data.attribution[0][0],data.attribution[data.attribution.length-1][0]];
  return <>{(["attribution","positions"] as const).map((k,i)=><section key={k} className="chart-section" id={k}>
    <h2 className="result-title"><span>{i?"03":"02"}</span>{i?"期权持仓":"累计损益归因"}</h2>
    <figure><ResearchChart kind={k} rows={data[k]} range={range}/></figure>
  </section>)}</>;
}

createRoot(document.getElementById("research-results")!).render(<Results/>);
