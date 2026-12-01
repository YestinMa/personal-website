import { useEffect, useRef } from "react";
import * as echarts from "echarts/core";
import { LineChart, BarChart } from "echarts/charts";
import { LegendComponent, GridComponent, MarkAreaComponent, MarkLineComponent, TooltipComponent } from "echarts/components";
import { SVGRenderer } from "echarts/renderers";

echarts.use([SVGRenderer, LineChart, BarChart, LegendComponent, GridComponent, MarkAreaComponent, MarkLineComponent, TooltipComponent]);

export interface Row { name: string; [key: string]: string | number; }
const ink = "#12253f", muted = "#696b6c", rule = "#dcdad4";
const codes = ["RB","FRB","AFRB"];
export const modelName: Record<string,string> = {RB:"资产预算（基准）", FRB:"因子预算", AFRB:"联合预算"};
const colors: Record<string,string> = {RB:ink, FRB:"#b4533c", AFRB:"#5f7c72"};
type Metric = "nav" | "dd" | "tail" | "down" | "up";
const split = "2023-01-01";

function options(rows:Row[],metric:Metric,narrow:boolean):echarts.EChartsCoreOption {
  if(metric==="nav"){
    const start=rows[0].name, end=rows[rows.length-1].name;
    return {
      useUTC:true,grid:{left:narrow?38:58,right:narrow?16:30,top:76,bottom:38},
      legend:{data:codes.map(c=>modelName[c]),left:"center",top:12,itemWidth:narrow?17:25,
        itemGap:narrow?10:24,textStyle:{color:ink,fontSize:narrow?12:14}},
      tooltip:{trigger:"axis",confine:true,renderMode:"richText",formatter:(items:{dataIndex:number;seriesName:string}[])=>{
        const row=rows[items[0].dataIndex];
        return [row.name,...codes.filter(c=>items.some(p=>p.seriesName===modelName[c])).map(c=>modelName[c]+"   "+Number(row[c]).toFixed(3))].join("\n");
      }},
      xAxis:{type:"time",min:start,max:end,splitNumber:narrow?4:9,axisLabel:{color:muted,formatter:"{yyyy}",hideOverlap:true},axisLine:{lineStyle:{color:rule}}},
      yAxis:{type:"value",scale:true,splitNumber:5,axisLabel:{color:muted,formatter:(v:number)=>v.toFixed(1)},splitLine:{lineStyle:{color:rule,type:"dashed"}}},
      series:[
        // 切换模型时保留训练集、测试集的分界。
        {type:"line",data:[],silent:true,tooltip:{show:false},
          markArea:{silent:true,label:{position:"top",color:muted,fontSize:narrow?12:14},
            data:[[{name:"训练集",xAxis:start,itemStyle:{color:"rgba(18,37,63,.035)"}},{xAxis:split}],
                  [{name:"测试集",xAxis:split,itemStyle:{color:"rgba(180,83,60,.075)"}},{xAxis:end}]]},
          markLine:{silent:true,symbol:"none",label:{show:false},lineStyle:{type:"dashed",width:1,color:"#97796d"},data:[{xAxis:split}]}},
        ...codes.map(c=>({name:modelName[c],type:"line",showSymbol:false,symbol:"none",data:rows.map(r=>[r.name,r[c]]),
          itemStyle:{color:colors[c]},lineStyle:{width:2,type:c==="RB"?"dashed":"solid"}}))]
    };
  }
  const regime=metric==="up" || metric==="down";
  return {
    grid:{left:75,right:48,top:24,bottom:35},
    xAxis:{type:"value",min:0,...(regime?{max:100,interval:25}:{}),splitNumber:4,
      splitLine:{lineStyle:{color:rule,type:"dashed"}},axisLabel:{color:muted,formatter:"{value}%",hideOverlap:true}},
    yAxis:{type:"category",inverse:true,data:rows.map(r=>r.name),axisLine:{show:false},axisTick:{show:false},
      axisLabel:{color:ink,formatter:(c:string)=>c==="RB"?"RB（基准）":c}},
    series:[{type:"bar",barWidth:narrow?12:15,data:rows.map(r=>({value:r[metric],itemStyle:{color:colors[r.name]}})),
      label:{show:true,position:"right",color:ink,formatter:"{c}%"}}]
  };
}

export function Plot({ rows, metric, label }: { rows: Row[]; metric: Metric; label: string }) {
  const node = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = node.current!;
    const chart = echarts.init(element, undefined, {renderer:"svg"});
    // 宽度改变时调整图例和坐标刻度；涨跌月切换始终使用同一百分比轴。
    const paint = () => {
      chart.resize();
      chart.setOption({ ...options(rows, metric, element.clientWidth < 520), animation: false, textStyle: {fontFamily:"Arial, sans-serif",color:muted} }, true);
    };
    paint();
    const observer = new ResizeObserver(paint);
    observer.observe(element);
    return () => { observer.disconnect(); chart.dispose(); };
  }, [rows, metric]);
  const values = metric==="nav"
    ? "期末：" + codes.map(c=>modelName[c]+"净值 "+Number(rows.at(-1)![c]).toFixed(3)).join("；")
    : rows.map(r=>modelName[r.name]+"："+r[metric]+"%").join("；");
  return <div role="img" ref={node} aria-label={label+"。"+values} className={metric==="nav"?"risk-map":"risk-bars"}/>;
}
