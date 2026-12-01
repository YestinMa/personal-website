import "../../../js/site-navigation.js";
import {useEffect,useRef,useState} from "react";
import {createRoot} from "react-dom/client";
import * as ec from "echarts/core";
import {LineChart} from "echarts/charts";
import {GridComponent,MarkAreaComponent,MarkLineComponent,TooltipComponent} from "echarts/components";
import {SVGRenderer} from "echarts/renderers";
import "../../fcn-research/src/styles.css";
import "./style.css";
ec.use([LineChart,GridComponent,MarkAreaComponent,MarkLineComponent,TooltipComponent,SVGRenderer]);
type Point=[string,number];

function Curve({points}:{points:Point[]}){
  const el=useRef<HTMLDivElement>(null);
  const start=points[0],end=points[points.length-1];
  const splits=document.getElementById("root")!.dataset.splits!.split(",");
  const labels=splits.length===2?["训练集","测试集Ⅰ","测试集Ⅱ"]:["训练集","测试集"];
  useEffect(()=>{
    const node=el.current!;
    const chart=ec.init(node,undefined,{renderer:"svg"});
    const draw=()=>{
      chart.resize();
      const compact=node.clientWidth<540;
      chart.setOption({
        animation:false,useUTC:true,grid:{left:44,right:60,top:36,bottom:40},
        textStyle:{fontFamily:"Arial, sans-serif",color:"#696b6c"},
        tooltip:{trigger:"axis",confine:true,renderMode:"richText",formatter:(p:Array<{data:Point}>)=>p[0].data[0]+"\n回测净值   "+p[0].data[1].toFixed(4)},
        xAxis:{type:"time",min:"dataMin",max:"dataMax",splitNumber:compact?3:7,axisLabel:{hideOverlap:true,formatter:"{yyyy}-{MM}"},axisLine:{lineStyle:{color:"#cfcdc6"}}},
        yAxis:{type:"value",scale:true,splitNumber:5,axisLabel:{formatter:(n:number)=>n.toFixed(2)},splitLine:{lineStyle:{color:"#dcd9d2",type:"dashed"}}},
        series:[{type:"line",name:"SOTA 模型",data:points,showSymbol:false,
          // 样本边界使用研究协议日期，不吸附到月末净值点，也不截断曲线。
          markArea:{silent:true,label:{position:"top",color:"#535b60",fontSize:compact?11:13},
            data:labels.map((name,i)=>[{name,xAxis:[start[0],...splits][i],itemStyle:{color:["rgba(36,65,92,.045)","rgba(183,134,65,.09)","rgba(142,72,58,.08)"][i]}},{xAxis:[...splits,end[0]][i]}])},
          markLine:{silent:true,symbol:"none",label:{show:false},lineStyle:{type:"dashed",color:"#9b8577",width:1},data:splits.map(xAxis=>({xAxis}))},
          lineStyle:{color:"#12253f",width:2.3},itemStyle:{color:"#12253f"},
          endLabel:{show:true,color:"#12253f",formatter:end[1].toFixed(3),fontSize:13}}]
      },true);
    };
    draw();const obs=new ResizeObserver(draw);obs.observe(node);return()=>{obs.disconnect();chart.dispose();};
  },[points,end]);
  return <div className="curve-frame"><div className="curve-heading"><span>累计净值</span><span>{start[0]} — {end[0]}</span></div><div className="curve" ref={el} role="img" aria-label={`SOTA 模型回测净值，${start[0]} 起点为 1，${splits.map((d,i)=>d+" 起为"+labels[i+1]).join("，")}，${end[0]} 期末为 ${end[1]}`}/></div>;
}

function App(){
  const [data,setData]=useState<Point[]|null>(null),[error,setError]=useState(false),[attempt,retry]=useState(0);
  useEffect(()=>{
    const c=new AbortController();setError(false);
    fetch("./data/nav.json",{signal:c.signal}).then(r=>{if(!r.ok)throw Error();return r.json();}).then(setData).catch(()=>{if(!c.signal.aborted)setError(true);});
    return()=>c.abort();
  },[attempt]);
  if(error)return <div className="manifest-error" role="alert">净值数据加载失败。 <button onClick={()=>retry(i=>i+1)}>重试</button></div>;
  return data?<Curve points={data}/>:<p role="status">正在加载净值…</p>;
}
createRoot(document.getElementById("root")!).render(<App/>);
