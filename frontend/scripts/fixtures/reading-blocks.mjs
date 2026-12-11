// 各块沿用 Notion 字段；已下载图片使用同步阶段补齐的站内路径。
const run = (text, annotations={}) => ({type:"text", plain_text:text, annotations});
const block = (type, text, children=[]) => ({type,[type]:{rich_text:[run(text)]},children});
export const readingBlocks = [
  block("heading_1","计算示例"),
  {type:"paragraph",paragraph:{rich_text:[run("变量 "),{type:"equation",equation:{expression:"x_i"}},run(" 的取值。")]}},
  block("heading_2","求和"),
  block("numbered_list_item","第一步",[
    block("bulleted_list_item","取样"),
    block("paragraph","保留观测值。"),
    {type:"equation",equation:{expression:"\\begin{aligned}a&=1\\\\b&=2\\end{aligned}"}},
    {type:"image",image:{caption:[run("过程示意")]},previewSrc:"../content/assets/notes/随机过程/image-01.png",previewWidth:160},
    {type:"code",code:{language:"python",rich_text:[run("result = "+ "sample + ".repeat(32)+"0")]}},
  ]),
  block("numbered_list_item","第二步"),
  ...[true,false].map(checked=>({type:"to_do",to_do:{rich_text:[run("复核样本")],checked}})),
  block("heading_3","补充说明"),
  {type:"callout",callout:{icon:{type:"emoji",emoji:"📌"},rich_text:[run("取值范围")]},children:[block("paragraph","限定于闭区间。")]},
  block("quote","引文"),block("divider",""),
  {type:"toggle",toggle:{rich_text:[run("展开推导")],color:"blue"},children:[block("paragraph","代入上式。")]},
  {type:"column_list",column_list:{},children:[1,2].map(n=>({type:"column",column:{width_ratio:n/3},children:[block("paragraph","第 "+n+" 列")]}))},
  {type:"paragraph",paragraph:{rich_text:[{...run("来源",{bold:true,italic:true,underline:true,strikethrough:true,color:"green_background"}),href:"https://example.org/"},run(" x ",{code:true,color:"blue"})]}},
  {type:"table",table:{has_column_header:true,has_row_header:true},children:[0,1].map(i=>({type:"table_row",table_row:{cells:Array.from({length:14},(_,j)=>[run(i===0?"样本列 "+j:String(j))])}}))},
  {type:"equation",equation:{expression:"x="+Array(65).fill("x_i").join("+")}},
  {type:"paragraph",paragraph:{rich_text:[{type:"equation",equation:{expression:"\\underbrace{"+Array(80).fill("x").join("")+"}_{n}"}}]}},
];
