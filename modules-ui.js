import {areaOutline} from './curve-area.js';
import {oneSidedTangentEquation} from './derivative.js';
import {namedMath} from './function-lab.js';
import {Plot,fmt} from './plot.js';
import {tangentCriteria} from './point-tangent.js';
import {curveAreaMath,functionSymbol,mathFunctionPicker} from './math-display.js';
import {moduleTypes,isSideDerivative,createExplorationModule,evaluateModule,sampleModule,solveDistanceParameter} from './exploration-modules.js';
import {createDetachButton,restoreDetachedPanel,findControl} from './panels.js';
const node=(tag,attributes={},text)=>{const element=document.createElement(tag);for(const[key,value]of Object.entries(attributes))element.setAttribute(key,value);if(text!==undefined)element.textContent=text;return element;};
export class ModulesUI{
 constructor({getState,getModuleRows,changed,checkpoint,notify,openCurveTangency,pickX}){
  Object.assign(this,{getState,getModuleRows,changed,checkpoint,notify,pickX});this.entries=new Map();this.sequence=0;
  this.menu=node('dialog',{class:'exploration-menu','aria-label':'특수함수 선택'});
  const head=node('header'),close=node('button',{'aria-label':'모듈 메뉴 닫기'},'×');close.onclick=()=>this.menu.close();head.append(node('h2',{},'특수함수 선택'),close);this.menu.append(head);
  const choices=node('div',{class:'exploration-choices'});for(const[type,label]of moduleTypes){const button=node('button',{class:'exploration-choice'},label);button.onclick=()=>{this.add(type);this.menu.close();};choices.append(button);if(type==='tangent'){const pair=node('button',{class:'exploration-choice'},'접하는 두 곡선');pair.onclick=()=>{this.menu.close();openCurveTangency();};choices.append(pair);}}this.menu.append(choices);findControl('main>aside').append(this.menu);
  findControl('#addModule').onclick=()=>this.menu.showModal();
 }
 add(type){
  const state=this.getState();if(state.modules.length>=8){this.notify('탐구 모듈은 최대 8개까지 추가할 수 있습니다.');return;}
  this.checkpoint();let id;do{id='module-'+(++this.sequence);}while(state.modules.some(m=>m.id===id));
  const m=createExplorationModule(type,[...state.rows,...this.getModuleRows()],state.modules,id);
  if(type==='custom'){
   const maximum=state.modules.find(m=>m.type==='maximum'),minimum=state.modules.find(m=>m.type==='minimum');
   if(maximum&&minimum)m.expression=`${maximum.name}(t)-${minimum.name}(t)`;
  }
  state.modules.push(m);this.activeId=m.id;this.changed();this.entries.get(m.id)?.panel.scrollIntoView({block:'nearest',behavior:'smooth'});
 }
 create(m){
  const panel=node('section',{class:'module-instance',id:'panel-'+m.id,'aria-label':m.name+' 탐구 모듈'}),head=node('div',{class:'module-heading'}),title=node('strong'),remove=node('button',{'aria-label':m.name+' 모듈 삭제'},'×');
  const show=node('input',{type:'checkbox','aria-label':m.name+' 모듈 표시'});show.checked=m.visible!==false;
  const toggle=()=>{this.checkpoint();m.visible=show.checked;this.changed();};show.onchange=toggle;
  remove.onclick=()=>{this.checkpoint();restoreDetachedPanel(m.id);this.getState().modules=this.getState().modules.filter(item=>item.id!==m.id);this.changed();};
  const resultPane=node('section',{class:'module-result','aria-label':m.name+' 결과 그래프'}),resultHead=node('div',{class:'module-result-heading'}),resultTitle=node('strong');resultHead.append(resultTitle,createDetachButton(resultPane,m.name+' 결과 그래프',m.id,this.notify));resultPane.append(resultHead);head.append(show,title,remove);panel.append(head);
  const settings=node('div',{class:'module-settings'});
  const fields=new Map(),form=node('div',{class:'module-form'});settings.append(form);panel.append(settings);
  const field=(key,label,type='text')=>{
   const wrapper=node('label',{},label),input=node(type==='select'?'select':'input',{'aria-label':m.id+' '+label});if(type!=='select')input.type=type;if(type==='number')input.step='any';
   input.addEventListener('focus',this.checkpoint);input.addEventListener(type==='select'?'change':'input',()=>{
    const old=m[key];m[key]=type==='number'?(input.value===''?NaN:+input.value):input.value;
    if(key==='parameter'&&m.type!=='curve-area'&&/^[a-zA-Zθφ]$/.test(m.parameter)){for(const endpoint of ['left','right'])if(m[endpoint])m[endpoint]=m[endpoint].replace(new RegExp('\\b'+old+'\\b','g'),m.parameter);}
    if(key==='sourceA'||key==='xMin'||key==='xMax')m.contactBranch=null;entry.fitPending=true;this.changed();
   });wrapper.append(input);form.append(wrapper);fields.set(key,{input,wrapper});return input;
  };
  const area=m.type==='curve-area';
  const dist=m.type==='distance';
  field('name',area?'참조용 이름':dist?'이름':'결과 함수 이름');field('parameter',dist?'길이 매개변수':'매개변수');field('sourceA',dist?'고정점이 있는 함수 (없으면 좌표 입력)':'대상 함수','select');field('sourceB',dist?'동점이 움직이는 함수 (비우면 같은 함수)':'두 번째 함수','select');field('expression','정의식');
  if(dist){const mode=field('mode','방식','select');mode.append(node('option',{value:'linked'},'두 점 고정 · 그래프와 거리 연동'),node('option',{value:'move'},'고정점에서 길이만큼 (음수=왼쪽)'));form.prepend(fields.get('mode').wrapper);field('fixedX','고정점 x','number');field('fixedY','고정점 y','number');field('pointX2','두 번째 점 x','number');}
  const left=field('left',area?'시작값 a':'구간 왼쪽 식'),right=field('right',area?'끝값 b':'구간 오른쪽 식');
  if(area){
   left.setAttribute('aria-label','시작값 a');right.setAttribute('aria-label','끝값 b');
   left.placeholder='예: 0 또는 x';right.placeholder='예: 2 또는 x';
   const bounds=node('div',{class:'module-area-bounds'});bounds.append(fields.get('left').wrapper,fields.get('right').wrapper);form.append(bounds);
  }
  field('xMin',dist?'동점 탐색 시작 x':'교점 탐색 시작','number');field('xMax',dist?'동점 탐색 끝 x':'교점 탐색 끝','number');field('tMin','표시 구간 시작','number');field('tMax','표시 구간 끝','number');
  const display=field('display','그래프 위치','select');display.append(node('option',{value:'separate'},'별도 좌표평면'),node('option',{value:'overlay'},'원래 그래프에 겹치기'));
  const criteria=m.type==='tangent'?tangentCriteria(m.id+'-contact-axis',axis=>{
   this.checkpoint();if(axis==='y'&&!Number.isFinite(m.contactY))m.contactY=entry.lastResult?.y??0;
   m.contactAxis=axis;m.contactBranch=null;this.changed(true);
  },(branch,n)=>{this.checkpoint();m.contactBranch=branch;m.contactBranchCount=n;this.changed(true);}):null;
  if(criteria)form.append(criteria.field);
  const advanced=node('details',{class:'module-advanced'});advanced.append(node('summary',{},'세부 설정'));const advancedForm=node('div',{class:'module-form'});for(const key of ['name','parameter','xMin','xMax','tMin','tMax','display'])advancedForm.append(fields.get(key).wrapper);advanced.append(advancedForm);settings.append(advanced);
  const status=node('p',{class:'module-status','aria-live':'polite'});if(area||dist||m.type==='tangent'||isSideDerivative(m.type))panel.append(status);else resultPane.append(status);const equation=node('div',{class:'module-equation'});if(m.type==='tangent'||isSideDerivative(m.type))panel.append(equation);
  // 연동 모드 — 그래프에서 두 점 찍기, 목표 거리로 그래프(매개변수) 맞추기.
  let linkedBox=null;
  if(dist){
   linkedBox=node('div',{class:'module-distance-linked'});
   const pick=node('button',{type:'button'},'그래프에서 두 점 찍기');
   const targetLabel=node('label',{},'목표 거리'),target=node('input',{type:'number',step:'any',min:'0','aria-label':m.id+' 목표 거리'});targetLabel.append(target);
   const paramLabel=node('label',{},'바꿀 매개변수'),param=node('select',{'aria-label':m.id+' 바꿀 매개변수'});paramLabel.append(param);
   const solve=node('button',{type:'button',class:'primary'},'이 거리로 그래프 맞추기'),message=node('p',{class:'module-status','aria-live':'polite'});
   linkedBox.append(pick,targetLabel,paramLabel,solve,message);panel.append(linkedBox);
   const snap=x=>Math.round(x*100)/100;
   pick.onclick=()=>{
    if(!this.pickX)return;const em=entry.m;
    this.notify('그래프에서 첫 번째 점 P의 x 위치를 클릭하세요.');
    this.pickX(x=>{this.checkpoint();em.fixedX=snap(x);this.changed();this.notify('이제 두 번째 점 Q의 x 위치를 클릭하세요.');
     this.pickX(x2=>{this.checkpoint();em.pointX2=snap(x2);this.changed();});});
   };
   const run=()=>{
    const state=this.getState(),key=param.value,goal=target.value===''?NaN:+target.value;
    if(!key){message.textContent='바꿀 매개변수가 없습니다. 함수에 a 같은 문자를 넣어 보세요.';return;}
    if(!Number.isFinite(goal)||goal<0){message.textContent='목표 거리를 0 이상의 수로 입력하세요.';return;}
    const row=this.getModuleRows().find(r=>r.id===entry.m.id),range=state.ranges?.[key];
    const root=solveDistanceParameter(row,state.values,key,goal,range);
    if(root===null){message.textContent='그 거리가 되는 값이 범위 안에 없습니다.';return;}
    this.checkpoint();state.values[key]=root;message.textContent=`${key} = ${fmt(root)}로 맞췄습니다.`;this.changed(true);
   };
   solve.onclick=run;target.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();run();}});
   Object.assign(linkedBox,{paramSelect:param,linkedMessage:message});
  }
  const toolbar=node('div',{class:'module-plot-toolbar'}),range=node('span',{id:m.id+'-range'}),zoomIn=node('button',{'aria-label':m.id+' 그래프 확대'},'+'),zoomOut=node('button',{'aria-label':m.id+' 그래프 축소'},'−'),fit=node('button',{},'범위 맞춤');toolbar.append(range,zoomIn,zoomOut,fit);resultPane.append(toolbar);
  const plotBox=node('div',{class:'module-plot'}),svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.id=m.id+'-graph';svg.setAttribute('aria-label',m.name+' 결과 그래프');plotBox.append(svg);resultPane.append(plotBox);
  const entry={m,panel,resultPane,resultTitle,head,title,show,fields,criteria,status,equation,plotBox,toolbar,linkedBox,series:null,point:null,fitPending:true,cache:''};
  entry.plot=new Plot(svg,()=>({...this.getState(),rows:[...(entry.m.type==='tangent'&&entry.source?[{...entry.source,derived:true}]:[]),...(entry.series?[entry.series]:[])],labPoints:entry.point?[entry.point]:[],tangentHandle:entry.m.type==='tangent'?this.tangentHandle(entry.m.id):null}),(changes,start)=>{if(start)this.checkpoint();if(changes){Object.assign(this.getState().values,changes);this.changed(true);}},this.notify,{windowLabel:'#'+m.id+'-range'});entry.plot.show=m.type==='tangent';
  entry.plot.onViewport=range=>{const signature=JSON.stringify([entry.cache,range]);if(entry.viewportCache===signature)return;entry.viewportCache=signature;const row=this.getModuleRows().find(row=>row.id===m.id);entry.series=row?.compiled?sampleModule(row,this.getState().values,240,range):null;};
  zoomIn.onclick=()=>entry.plot.zoom(1.25);zoomOut.onclick=()=>entry.plot.zoom(.8);fit.onclick=()=>{entry.fitPending=true;this.drawEntry(entry);};
  panel.addEventListener('focusin',()=>{if(this.activeId!==m.id){this.activeId=m.id;this.changed(true);}});this.entries.set(m.id,entry);return entry;
 }
 update(){
  const state=this.getState(),rows=this.getModuleRows(),all=[...state.rows,...rows],ids=new Set(state.modules.map(m=>m.id));
  for(const[id,entry]of this.entries)if(!ids.has(id)){restoreDetachedPanel(id);entry.plot.dispose();entry.panel.remove();entry.resultPane.remove();this.entries.delete(id);}
  if(!state.modules.some(m=>m.id===this.activeId))this.activeId=state.modules[0]?.id;const list=findControl('#moduleList');list.replaceChildren();
  for(const m of state.modules){
   let entry=this.entries.get(m.id);if(entry&&entry.m!==m){restoreDetachedPanel(m.id);entry.plot.dispose();entry.panel.remove();entry.resultPane.remove();this.entries.delete(m.id);entry=null;}entry=entry||this.create(m);entry.m=m;const row=rows.find(row=>row.id===m.id),label=moduleTypes.find(([type])=>type===m.type)?.[1]||'탐구 모듈';
   const areaVariable=row?.compiled?.areaVariable,parameter=areaVariable||m.parameter;
   if(m.type==='curve-area'){
    const sources=[m.sourceA,m.sourceB].map(id=>all.find(r=>r.id===id));
    const bounds=row?.areaPreview?.bounds||[],input=row?.areaPreview?.input;
    const used=new Set([...(row?.areaPreview?.variables||[]),...sources.flatMap(r=>r?.compiled?.params||[]),input]);
    const variable=[...'tuvsξτ'].find(k=>!used.has(k))||'ζ';
    entry.title.innerHTML=curveAreaMath(bounds[0],bounds[1],...sources.map((r,i)=>r?.alias||r?.name||'f'+(i+1)),variable,m.name,input);
   }else if(m.type==='distance'&&m.mode==='linked')entry.title.innerHTML=`<math xmlns="http://www.w3.org/1998/Math/MathML"><mrow>${functionSymbol(m.name)}</mrow></math>`;
   else entry.title.innerHTML=`<math xmlns="http://www.w3.org/1998/Math/MathML"><mrow>${functionSymbol(m.name)}<mo>(</mo><mi>${m.type==='tangent'?'x':/^[a-zA-Zθφ]$/.test(m.parameter)?m.parameter:'t'}</mi><mo>)</mo></mrow></math>`;
   entry.panel.setAttribute('aria-label',m.name+' 탐구 모듈');entry.show.checked=m.visible!==false;
   entry.resultTitle.textContent=label;entry.panel.hidden=this.activeId!==m.id;entry.resultPane.hidden=isSideDerivative(m.type)||m.type==='distance'||this.activeId!==m.id||m.display==='overlay'||m.visible===false;
   for(const[key,{input,wrapper}]of entry.fields){
    wrapper.hidden=(isSideDerivative(m.type)&&['parameter','tMin','tMax','display'].includes(key))||(key==='sourceA'&&m.type==='custom')||(key==='sourceB'&&!['count','curve-area','distance'].includes(m.type))||(m.type==='distance'&&['tMin','tMax','display'].includes(key))||(key==='fixedY'&&!!m.sourceA)||(key==='pointX2'&&m.mode!=='linked')||(m.type==='distance'&&m.mode==='linked'&&['parameter','xMin','xMax'].includes(key))||(key==='expression'&&m.type!=='custom')||(['left','right'].includes(key)&&!['maximum','minimum','curve-area'].includes(m.type))||(['xMin','xMax'].includes(key)&&m.type!=='count'&&m.type!=='distance'&&!(m.type==='tangent'&&m.contactAxis==='y'));
    if(m.type==='distance'&&key!=='mode'){const linked=m.mode==='linked',text={sourceA:linked?'첫 번째 점 P가 있는 함수':'고정점이 있는 함수 (없으면 좌표 입력)',sourceB:linked?'두 번째 점 Q가 있는 함수 (비우면 같은 함수)':'동점이 움직이는 함수 (비우면 같은 함수)',fixedX:linked?'첫 번째 점 x':'고정점 x',fixedY:linked?'첫 번째 점 y':'고정점 y'}[key];if(text&&wrapper.firstChild?.nodeType===3)wrapper.firstChild.textContent=text;}
    if(key==='parameter'&&m.type==='curve-area')wrapper.hidden=(row?.areaPreview?.variables?.length||0)<2||row?.areaPreview?.input==='x';
    const source=key==='sourceA'||key==='sourceB';
    if(source)mathFunctionPicker(input,[['',null],...all.filter(r=>r.id!==m.id).map(r=>[r.id,r])]);
    if(input.ownerDocument.activeElement!==input)input.value=Number.isNaN(m[key])?'':m[key]??'';
    if(source)mathFunctionPicker(input);
   }
   const value=isSideDerivative(m.type)?(state.sideDerivativeX??0):(state.values[parameter]??0);
   const result=evaluateModule(row,value,state.values);entry.lastResult=result;entry.criteria?.update(m.contactAxis,result);entry.panel.classList.toggle('module-active',this.activeId===m.id);entry.source=row?.compiled?.source;entry.areaSources=row?.compiled?.areaSources;entry.point=result.defined&&Number.isFinite(result.value)?{x:m.type==='tangent'?result.x:value,y:result.value,...(m.type==='count'?{currentParameter:m.parameter}:{})}:null;
   entry.status.textContent=row?.compiled?`${m.name}(${fmt(value)}) = ${result.value===Infinity?'∞':result.defined?fmt(result.value):result.reason||'정의되지 않음'}`:row?.error||'모듈 설정을 확인하세요.';
   if(isSideDerivative(m.type)){
    const side=m.type==='left-derivative',equation=oneSidedTangentEquation(result);
    entry.status.textContent=(side?'좌미분계수':'우미분계수')+' · x = '+fmt(value)+' · '+(result.defined?((result.approximate?'≈ ':'= ')+fmt(result.value)):result.reason);
    entry.equation.textContent=equation?(side?'좌접선 ':'우접선 ')+equation:'';entry.equation.hidden=!equation;
   }
   if(m.type==='curve-area'){const input=row?.areaPreview?.input;entry.status.textContent=result.defined?`${input?input+' = '+fmt(value)+' · ':''}${result.reversed?`적분값 ≈ ${fmt(result.value)} · 넓이 ≈ ${fmt(result.area)}`:`넓이 ≈ ${fmt(result.value)}`}`:result.reason;}
   if(m.type==='distance'&&entry.linkedBox){
    const box=entry.linkedBox,linked=m.mode==='linked';box.hidden=!linked;
    if(linked){const keys=row?.compiled?.params||[],select=box.paramSelect,keep=select.value;if(select.dataset.keys!==keys.join(',')){select.replaceChildren(...keys.map(k=>node('option',{value:k},k)));select.dataset.keys=keys.join(',');select.value=keys.includes(keep)?keep:keys[0]||'';}}
   }
   if(m.type==='distance'&&m.mode==='linked'){const P=result.fixed;entry.status.textContent=result.defined?`P(${fmt(P.x)}, ${fmt(P.y)}) · Q(${fmt(result.x)}, ${fmt(result.y)}) · PQ = ${fmt(result.distance)}`:result.reason||row?.error||'모듈 설정을 확인하세요.';}
   else if(m.type==='distance'){const P=result.fixed;entry.status.textContent=(P?`고정점 P(${fmt(P.x)}, ${fmt(P.y)}) · `:'')+(result.defined?`동점 Q(${fmt(result.x)}, ${fmt(result.y)}) · PQ = ${fmt(result.distance)} (${m.parameter} = ${fmt(value)}${value<0?', 왼쪽':value>0?', 오른쪽':''})`:result.reason||row?.error||'모듈 설정을 확인하세요.');}
   if(m.type==='tangent'){entry.status.textContent=result.defined?`접점 (${fmt(result.x)}, ${fmt(result.y)}) · 기울기 ${fmt(result.slope)}`:result.reason||row?.error||'이 점에서 접선을 구할 수 없습니다.';entry.equation.innerHTML=result.defined?namedMath(result.line.compiled.ast,m.name,'x'):'';}
   entry.status.classList.toggle('error',!row?.compiled||!result.defined);
   const cache=JSON.stringify([state.rows.map(row=>[row.id,row.name,row.text,row.min,row.max,row.independent]),state.modules,Object.fromEntries(Object.entries(state.values).filter(([key])=>m.type==='tangent'||key!==(m.type==='curve-area'?row?.areaPreview?.input:parameter)))]);
   if(entry.cache!==cache){entry.series=row?.compiled?sampleModule(row,state.values):null;entry.cache=cache;}
   entry.plot.xName=m.type==='tangent'?'x':parameter;entry.plotBox.hidden=m.display==='overlay'||m.visible===false;entry.toolbar.hidden=entry.plotBox.hidden;
   const parent=findControl('#moduleDock');if(entry.resultPane.ownerDocument===document&&entry.resultPane.parentElement!==document.querySelector('#moduleWorkspace'))document.querySelector('#moduleWorkspace').append(entry.resultPane);
   if(entry.panel.parentElement!==parent)parent.append(entry.panel);
   const button=node('button',{class:'module-link','aria-pressed':String(this.activeId===m.id)},m.type==='curve-area'?label:`${label} · ${m.name}`);button.onclick=()=>{this.activeId=m.id;entry.fitPending=true;this.changed(true);};list.append(button);
  }
  document.querySelector('#workspace').classList.toggle('with-modules',state.modules.some(m=>m.id===this.activeId&&m.visible!==false&&m.display!=='overlay'));
 }
 drawEntry(entry){
  if(entry.plotBox.hidden||entry.resultPane.hidden)return;
  if(entry.fitPending){const box=entry.plotBox.getBoundingClientRect(),values=(entry.series?.samples||[]).map(p=>p.y).filter(Number.isFinite);if(box.width&&box.height){const lo=values.length?Math.min(...values):0,hi=values.length?Math.max(...values):2;entry.plot.view={cx:(entry.m.tMin+entry.m.tMax)/2,cy:(lo+hi)/2,scale:Math.max(8,Math.min(100,box.width/(1.15*(entry.m.tMax-entry.m.tMin)))),scaleY:Math.max(.01,box.height/(1.3*Math.max(2,hi-lo)))};entry.fitPending=false;}}
  entry.plot.draw();
 }
 draw(){for(const entry of this.entries.values())this.drawEntry(entry);}
 sourceRows(rows){
  const entry=this.entries.get(this.activeId),m=entry?.m,values=this.getState().values;if(m?.type!=='count')return rows;
  return rows.map(row=>{if(![m.sourceA,m.sourceB].includes(row.id)||row.independent!==m.parameter||!row.compiled)return row;const t=values[m.parameter],y=t>=row.min&&t<=row.max?row.compiled.evaluate(t,values):NaN;return{...row,derived:true,min:-Infinity,max:Infinity,compiled:{ast:{op:'num',value:y},params:[],evaluate:()=>y}};});
 }
 sourceAnnotations(){
  const entries=[...this.entries.values()],entry=entries.find(e=>e.m.id===this.activeId&&e.m.visible!==false)||entries.find(e=>e.m.visible!==false);
  if(!entry?.lastResult?.defined)return{points:[],band:null};
  const r=entry.lastResult,m=entry.m;if(m.type==='count')return{points:r.points||[],band:null};if(m.type==='tangent')return{points:[{x:r.x,y:r.y}],band:null};
  if(m.type==='curve-area'&&entry.areaSources)return{points:[],band:null,curveArea:areaOutline(...entry.areaSources,r,this.getState().values)};
  if(['maximum','minimum'].includes(m.type))return{points:Number.isFinite(r.x+r.value)?[{x:r.x,y:r.value}]:[],band:Number.isFinite(r.left+r.right)&&r.left<=r.right?[r.left,r.right]:null};
  return{points:[],band:null};
 }
 derivativeTangents(){const lines=[];for(const e of this.entries.values()){if(!isSideDerivative(e.m.type)||e.m.visible===false)continue;const r=e.lastResult,equation=oneSidedTangentEquation(r);if(equation)lines.push({...r,equation,side:e.m.type==='left-derivative'?'left':'right'});}return lines;}
 derivativePoints(){const points=[];for(const e of this.entries.values()){const r=e.lastResult;if(!isSideDerivative(e.m.type)||e.m.visible===false||!Number.isFinite(r?.x)||!Number.isFinite(r?.y))continue;if(!points.some(p=>p.x===r.x&&p.y===r.y))points.push({x:r.x,y:r.y,sideDerivative:true});}return points;}
 // 점과 점 사이 거리 — 원래 그래프에 P, Q와 선분 PQ.
 distanceSegments(){const out=[];for(const e of this.entries.values()){const r=e.lastResult;if(e.m.type!=='distance'||e.m.visible===false||!r?.fixed)continue;out.push({a:r.fixed,b:r.defined?{x:r.x,y:r.y}:null,label:r.defined?'PQ = '+fmt(r.distance):''});}return out;}
 tangentHandle(id=this.activeId){const entry=this.entries.get(id),m=entry?.m,r=entry?.lastResult;if(m?.type!=='tangent'||m.contactAxis==='y'||m.visible===false||!r?.defined)return null;return{id:'contact-'+m.id,row:entry.source,x:r.x,y:r.y,kind:'tangent-contact',key:m.parameter,label:'접점 위치'};}
 updateOverlayRange(range){for(const entry of this.entries.values()){if(entry.m.display!=='overlay'||entry.m.visible===false)continue;const signature=JSON.stringify([entry.cache,range]);if(entry.overlayCache===signature)continue;entry.overlayCache=signature;const row=this.getModuleRows().find(row=>row.id===entry.m.id);entry.series=row?.compiled?sampleModule(row,this.getState().values,240,range):null;}}
 overlays(){return[...this.entries.values()].filter(entry=>entry.m.visible!==false&&entry.m.display==='overlay'&&entry.series).map(entry=>entry.series);}
}
