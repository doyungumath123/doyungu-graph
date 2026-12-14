import {oneSidedDerivativeAt} from './derivative.js';
import {contactAt} from './point-tangent.js';
import {markDiscontinuities} from './discontinuities.js';
import {compile,valueAt} from './engine.js';
import {parameterIntersections} from './function-lab.js';
import {evaluateWindow} from './window-maximum.js';
import {areaBetween} from './curve-area.js';

export const moduleTypes=[['tangent','접하는 점과 접선'],['left-derivative','좌미분계수와 좌접선'],['right-derivative','우미분계수와 우접선'],['count','교점 개수 함수'],['curve-area','곡선사이의 넓이 함수'],['maximum','구간 내 최댓값 함수'],['minimum','구간 내 최솟값 함수'],['distance','점과 점 사이 거리'],['custom','기타 매개변수 함수']];
export const isSideDerivative=type=>type==='left-derivative'||type==='right-derivative';
const reserved=new Set(['x','y','t','e','pi','sin','cos','tan','asin','acos','atan','sinh','cosh','tanh','sqrt','abs','ln','log','exp','diff','integral','sec','csc','cot','asinh','acosh','atanh','acsc','asec','acot','sech','csch','coth','asech','acsch','acoth','constructor','prototype']);
export const validModuleName=name=>/^[A-Za-z][A-Za-z0-9_]{0,15}$/.test(name)&&!reserved.has(name)&&!/^f\d+$/.test(name);
export function createExplorationModule(type,rows,modules=[],id){
 const used=new Set([...rows.flatMap(row=>[row.name,row.text?.match(/^\s*([A-Za-z]\w*)\s*\(/)?.[1]]),...modules.map(m=>m.name)]),base={tangent:'L','left-derivative':'Dleft','right-derivative':'Dright',count:'h','curve-area':'A',maximum:'M',minimum:'m',distance:'PQ',custom:'R'}[type]||'R';
 let name=base;for(let n=2;used.has(name);n++)name=base+n;
 return{id:id||'module-'+Date.now().toString(36),type,name,sourceA:rows[0]?.id||'',sourceB:type==='distance'?'':rows[1]?.id||'',parameter:type==='distance'?'d':'t',fixedX:0,fixedY:0,...(type==='distance'?{mode:'linked',pointX2:2}:{}),left:type==='curve-area'?'0':'t',right:type==='curve-area'?'2':'t+2',xMin:-20,xMax:20,tMin:-5,tMax:5,expression:'a*t^2+b*t+c',visible:true,display:type==='tangent'||type==='distance'||isSideDerivative(type)?'overlay':'separate',color:(modules.length+2)%4};
}
export function compileModule(node,resolve,sourceById){
 const m=node.module;let key=m.parameter;
 const bounds=variable=>({left:compile(m.left,variable,resolve),right:compile(m.right,variable,resolve)});
 let window=null,areaInput=null;
 if(m.type==='curve-area'){
  const parsed={};let error;
  for(const edge of ['left','right'])try{parsed[edge]=compile(m[edge],'x',resolve);}catch(e){error||=e;}
  const preview=[parsed.left,parsed.right];
  const variables=[...new Set(preview.flatMap(bound=>bound?.params||[]))];
  node.areaPreview={bounds:preview.map(bound=>bound?.ast),variables};
  const usesX=n=>n&&(n.op==='var'&&n.name==='x'||(n.op!=='integral'&&usesX(n.a))||usesX(n.b)||usesX(n.c));
  areaInput=preview.some(bound=>usesX(bound?.ast))?'x':variables.includes(key)?key:variables[0]||null;
  node.areaPreview.input=areaInput;
  if(error)throw error;
  key=areaInput||key;
  window=parsed;
 }
 if(!validModuleName(m.name))throw Error('함수 이름은 M, m, h, R 등의 영문 이름으로 입력하세요.');
 if(!moduleTypes.some(([type])=>type===m.type))throw Error('탐구 모듈 종류를 확인하세요.');
 if(!/^[a-wyzA-WYθφ]$/.test(m.parameter)||['e','y'].includes(m.parameter))throw Error('매개변수는 x, y, e를 제외한 한 글자로 입력하세요.');
 if(!Number.isFinite(m.tMin+m.tMax)||m.tMin>=m.tMax||m.tMax-m.tMin>1e4)throw Error('표시 구간은 시작 < 끝, 길이 10000 이하로 입력하세요.');
 const source=id=>{const row=sourceById(id);if(!row)throw Error('대상 함수를 선택하세요.');return resolve(row.name);};
 // 점과 점 사이 거리 — 고정점 P(함수 위 x좌표 또는 좌표 직접 입력), 동점 Q는 선택한 함수 위.
 // 매개변수(길이) d: |PQ|=|d|, d>0이면 P보다 오른쪽(x가 큰 쪽), d<0이면 왼쪽에서 P에 가장 가까운 점.
 // 연동 모드(기본) — 그래프 위 두 점 P(x=fixedX), Q(x=pointX2)의 x좌표는 고정,
 // 매개변수(슬라이더)로 그래프가 바뀌면 P, Q가 그래프를 따라 움직이고 PQ가 바뀐다. 거리 → 그래프는 solveDistanceParameter.
 if(m.type==='distance'&&m.mode==='linked'){
  const a=m.sourceA?source(m.sourceA):null,b=m.sourceB?source(m.sourceB):a;
  if(!b)throw Error('두 점이 놓일 함수를 선택하세요.');
  if(!Number.isFinite(m.fixedX)||!Number.isFinite(m.pointX2)||(!a&&!Number.isFinite(m.fixedY)))throw Error('두 점의 x좌표를 입력하세요.');
  const at=(t,p)=>linkedDistance(a,b,m,p);
  return{ast:{op:'opaque'},params:[...new Set([...(a?.compiled.params||[]),...b.compiled.params])].sort(),at,evaluate:(t,p)=>{const r=at(t,p);return r.defined?r.value:NaN;}};
 }
 if(m.type==='distance'){
  const a=m.sourceA?source(m.sourceA):null,b=m.sourceB?source(m.sourceB):a;
  if(!b)throw Error('동점이 움직일 함수를 선택하세요.');
  if(!Number.isFinite(m.fixedX)||(!a&&!Number.isFinite(m.fixedY)))throw Error('고정점 좌표를 입력하세요.');
  if(!Number.isFinite(m.xMin+m.xMax)||m.xMin>=m.xMax||m.xMax-m.xMin>1e4)throw Error('동점 탐색 구간을 확인하세요.');
  const at=(d,p)=>pointAtDistance(a,b,m,d,{...p,[key]:d});
  return{ast:{op:'opaque'},params:[...new Set([...(a?.compiled.params||[]),...b.compiled.params,key])].sort(),at,evaluate:(t,p)=>{const r=at(t,p);return r.defined?r.value:NaN;}};
 }
 if(m.type==='custom'){const expression=compile(m.expression,key,resolve);return{...expression,params:expression.params.filter(p=>p!==key),evaluate:(t,p)=>expression.evaluate(t,{...p,[key]:t})};}
 const a=source(m.sourceA),b=['count','curve-area'].includes(m.type)?source(m.sourceB):null;
 if(isSideDerivative(m.type)){const side=m.type==='left-derivative'?-1:1;const at=(x,p)=>oneSidedDerivativeAt(a,x,p,side);return{ast:{op:'opaque'},source:a,params:[...a.compiled.params],at,evaluate:(x,p)=>{const r=at(x,p);return r.defined?r.value:NaN;}};}
 if(m.type==='tangent'){
  let cacheKey,cacheValue;
  const contact=(t,p)=>{
   const k=JSON.stringify([t,m.contactAxis,m.contactY,m.contactBranch,m.contactBranchCount,m.xMin,m.xMax,a.compiled.params.map(key=>p[key])]);
   if(cacheKey===k)return cacheValue;
   const result=contactAt(a,t,p,m,m.xMin,m.xMax);
   cacheKey=k;return cacheValue={...result,value:result.y};
  };
  return{ast:{op:'opaque'},source:a,params:[...new Set([...a.compiled.params,key])].sort(),at:contact,evaluate:(x,p)=>{const r=contact(p[key],p);return r.defined?r.slope*x+r.intercept:NaN;}};
 }
 if(b&&a===b&&m.type!=='curve-area')throw Error('서로 다른 두 함수를 선택하세요.');
 if(m.type==='count'&&(!Number.isFinite(m.xMin+m.xMax)||m.xMin>=m.xMax||m.xMax-m.xMin>1e4))throw Error('교점 탐색 구간을 확인하세요.');
 if(m.type!=='count'&&!window)window=bounds(key);
 const params=[...new Set([...(a.compiled.params||[]),...(b?.compiled.params||[]),...(window?.left.params||[]),...(window?.right.params||[])])].filter(p=>p!==(m.type==='curve-area'?areaInput:key)).sort();
 const at=(t,p)=>{
  const values=m.type==='curve-area'&&!areaInput?p:{...p,[key]:t};
  if(m.type==='count'){
   const result=parameterIntersections(a,b,t,values,m.xMin,m.xMax,key);
   return{...result,value:result.coincident?Infinity:result.roots.length};
  }
  return m.type==='curve-area'?areaBetween(a,b,window,values.x,values):evaluateWindow(a,window,t,values,m.type);
 };
 return{ast:{op:'opaque'},params,at,...(m.type==='curve-area'?{areaVariable:key,areaInput,areaSources:[a,b]}:{}),evaluate:(t,p)=>{const result=at(t,p);return result.defined?result.value:NaN;}};
}
export function evaluateModule(row,t,values){
 if(!row?.compiled)return{defined:false,reason:row?.error||'모듈 설정을 확인하세요.'};
 if(row.compiled.at)return row.compiled.at(t,values);
 const value=valueAt(row,t,values);return{defined:Number.isFinite(value),value,reason:Number.isFinite(value)?'':'이 값에서 정의되지 않습니다.'};
}
export function sampleModule(row,values,steps=160,range){
 const m=row.module;if(isSideDerivative(m.type)||m.type==='distance')return null;const samples=[],from=range?.min??m.tMin,to=range?.max??m.tMax;
 if(m.type==='tangent'){for(let i=0;i<=steps;i++){const x=from+(to-from)*i/steps;samples.push({x,y:row.compiled.evaluate(x,values)});}return{id:row.id,color:m.color,visible:m.visible,derived:true,compiled:row.compiled,samples};}
 for(let i=0;i<=steps;i++){const x=from+(to-from)*i/steps,result=evaluateModule(row,x,values);samples.push({x,y:result.defined&&Number.isFinite(result.value)?result.value:NaN});}
 const marked=markDiscontinuities(samples,t=>{const r=evaluateModule(row,t,values);return r.defined?r.value:NaN;},{discrete:m.type==='count'});
 return{id:row.id,color:m.color,visible:m.visible,derived:true,compiled:row.compiled,hitEvaluate:(x,p)=>row.compiled.evaluate(x,p),...marked};
}
export function pointAtDistance(a,b,m,d,p){
 const px=m.fixedX,py=a?valueAt(a,px,p):m.fixedY;
 if(!Number.isFinite(px+py))return{defined:false,reason:'고정점이 함수 위에 정의되지 않습니다.'};
 const fixed={x:px,y:py},r=Math.abs(d),dir=d<0?-1:1;
 if(!Number.isFinite(r))return{defined:false,reason:'길이를 확인하세요.',fixed};
 const gap=x=>{const y=valueAt(b,x,p);return Number.isFinite(y)?Math.hypot(x-px,y-py)-r:NaN;};
 if(r===0){const y=valueAt(b,px,p);return Number.isFinite(y)&&Math.abs(y-py)<1e-9?{defined:true,value:px,x:px,y,fixed,distance:0}:{defined:false,reason:'고정점이 동점이 움직이는 함수 위에 없어 길이 0인 점이 없습니다.',fixed};}
 const end=dir>0?m.xMax:m.xMin;if(dir>0?end<=px:end>=px)return{defined:false,reason:(dir>0?'오른쪽':'왼쪽')+' 탐색 구간이 없습니다.',fixed};
 const steps=4000,h=(end-px)/steps;let x0=px,g0=gap(px);
 for(let i=1;i<=steps;i++){const x1=px+h*i,g1=gap(x1);
  if(Number.isFinite(g0)&&Number.isFinite(g1)&&(g0===0||g0*g1<0||g1===0)){
   let lo=x0,hi=x1,glo=g0;if(g1===0)lo=hi=x1;else if(g0===0)hi=lo;
   for(let k=0;k<80&&hi!==lo;k++){const mid=(lo+hi)/2,gm=gap(mid);if(!Number.isFinite(gm))break;if(glo*gm<=0)hi=mid;else{lo=mid;glo=gm;}}
   const x=(lo+hi)/2,y=valueAt(b,x,p);if(Number.isFinite(y)&&(x-px)*dir>0)return{defined:true,value:x,x,y,fixed,distance:r};
  }
  x0=x1;g0=g1;
 }
 return{defined:false,reason:`고정점에서 ${d<0?'왼쪽':'오른쪽'}으로 거리 ${r}인 점이 탐색 구간 안에 없습니다.`,fixed};
}
// 연동 모드 — P(fixedX, f_A(fixedX)), Q(pointX2, f_B(pointX2)), 값은 PQ.
export function linkedDistance(a,b,m,p){
 const x1=m.fixedX,y1=a?valueAt(a,x1,p):m.fixedY,x2=m.pointX2,y2=valueAt(b,x2,p);
 if(!Number.isFinite(x1+y1))return{defined:false,reason:'첫 번째 점 P가 함수 위에 정의되지 않습니다.'};
 const fixed={x:x1,y:y1};
 if(!Number.isFinite(x2+y2))return{defined:false,reason:'두 번째 점 Q가 함수 위에 정의되지 않습니다.',fixed};
 const distance=Math.hypot(x2-x1,y2-y1);return{defined:true,value:distance,x:x2,y:y2,fixed,distance};
}
// 목표 거리가 되도록 매개변수 key 값을 [min,max]에서 찾는다: 400등분 후 부호 변화 구간을 이분법, 현재 값에 가장 가까운 근.
export function solveDistanceParameter(row,values,key,target,range){
 if(!row?.compiled?.at||!Number.isFinite(target))return null;
 const cur=Number.isFinite(values[key])?values[key]:0,min=Number.isFinite(range?.min)?range.min:cur-20,max=Number.isFinite(range?.max)?range.max:cur+20;
 if(!(max>min))return null;
 const g=v=>{const r=row.compiled.at(0,{...values,[key]:v});return r.defined&&Number.isFinite(r.distance)?r.distance-target:NaN;};
 const roots=[],n=400,h=(max-min)/n;let v0=min,g0=g(min);if(g0===0)roots.push(min);
 for(let i=1;i<=n;i++){const v1=i===n?max:min+h*i,g1=g(v1);
  if(g1===0)roots.push(v1);
  else if(Number.isFinite(g0)&&Number.isFinite(g1)&&g0*g1<0){let lo=v0,hi=v1,glo=g0;for(let k=0;k<100;k++){const mid=(lo+hi)/2,gm=g(mid);if(!Number.isFinite(gm))break;if(glo*gm<=0)hi=mid;else{lo=mid;glo=gm;}}roots.push((lo+hi)/2);}
  v0=v1;g0=g1;
 }
 if(!roots.length)return null;
 return roots.reduce((best,r)=>Math.abs(r-cur)<Math.abs(best-cur)?r:best);
}
