import {formatNumber} from './math-display.js';
import {valueAt} from './engine.js';
import {derivativeAt} from './derivative.js';
import {levelIntersections} from './function-lab.js';
export function pointTangent(row,x,values){
 if(!row?.compiled||row.domainError)return{defined:false,reason:'함수의 식과 정의역을 확인하세요.'};
 const y=valueAt(row,x,values),slope=derivativeAt(row,x,values);if(!Number.isFinite(y+slope))return{defined:false,reason:'이 점에서는 유한한 기울기의 접선을 구할 수 없습니다.'};
 const intercept=y-slope*x;
 return{defined:true,x,y,slope,intercept,line:{id:'point-tangent-line',color:1,visible:true,derived:true,min:-Infinity,max:Infinity,compiled:{params:[],ast:{op:intercept<0?'-':'+',a:{op:'*',a:{op:'num',value:slope},b:{op:'var',name:'x'}},b:{op:'num',value:Math.abs(intercept)}},evaluate:x=>slope*x+intercept}}};
}

export function contactAt(row,x,values,settings,lo=-20,hi=20){
 if(settings.contactAxis!=='y')return pointTangent(row,x,values);
 if(!row?.compiled||row.domainError)return{defined:false,reason:'함수의 식과 정의역을 확인하세요.'};
 if(!Number.isFinite(lo)||!Number.isFinite(hi)||lo>=hi||hi-lo>10000)return{defined:false,reason:'x 탐색 범위는 시작 < 끝, 길이 10000 이하여야 합니다.'};
 const y=settings.contactY;
 if(!Number.isFinite(y))return{defined:false,reason:'접점의 y좌표를 입력하세요.'};
 const level={min:-Infinity,max:Infinity,compiled:{evaluate:()=>y}};
 const result=levelIntersections(row,level,0,values,lo,hi);
 const common={approximate:result.approximate,lo,hi};
 if(result.coincident)return{...common,defined:false,reason:'이 범위에서는 y가 같은 점이 무한히 많습니다. x좌표 기준을 선택하세요.'};
 if(result.roots.length>32)return{...common,defined:false,reason:'이 범위에서 후보가 너무 많거나 연속으로 이어집니다. x좌표 기준을 선택하거나 범위를 좁히세요.'};
 const roots=result.roots;
 if(!roots.length)return{...common,roots,defined:false,reason:result.approximate?'이 범위에서 수치 탐색으로 접점 후보를 찾지 못했습니다.':'이 범위에 해당 y좌표를 지나는 점이 없습니다.'};
 const chosen=roots.length===1?0:settings.contactBranchCount===roots.length?settings.contactBranch:-1;
 if(!Number.isInteger(chosen)||chosen<0||chosen>=roots.length)return{...common,roots,defined:false,reason:'같은 y좌표를 지나는 점이 여러 개입니다. 접점의 x좌표를 선택하세요.'};
 return{...common,roots,chosen,...pointTangent(row,roots[chosen],values)};
}
export function tangentCriteria(name,chooseAxis,chooseBranch){
 const make=(tag,text)=>{const el=document.createElement(tag);if(text)el.textContent=text;return el;};
 const field=make('fieldset');field.className='tangent-criteria';
 field.append(make('legend','접점 기준'));
 const radios={};
 for(const axis of ['x','y']){
  const label=make('label'),radio=make('input');radio.type='radio';radio.name=name;radio.value=axis;
  radio.onchange=()=>{if(radio.checked)chooseAxis(axis);};label.append(radio,document.createTextNode(axis+'좌표'));field.append(label);radios[axis]=radio;
 }
 const select=make('select');select.setAttribute('aria-label','접점 x좌표 후보');
 select.onchange=()=>{if(select.value!=='')chooseBranch(+select.value,+select.dataset.count);};
 const scope=make('span');scope.className='tangent-scope';field.append(select,scope);
 const fmt=formatNumber;
 return{field,update(axis,r){
  radios[axis==='y'?'y':'x'].checked=true;
  const roots=axis==='y'?r.roots||[]:[],signature=JSON.stringify(roots);
  select.hidden=roots.length<2;select.dataset.count=roots.length;
  if(select.dataset.roots!==signature){
   select.dataset.roots=signature;
   const empty=make('option','접점 선택');empty.value='';select.replaceChildren(empty);
   roots.forEach((x,i)=>{const choice=make('option','x = '+fmt(x));choice.value=i;select.append(choice);});
  }
  select.value=r.chosen??'';
  scope.hidden=axis!=='y'||!Number.isFinite(r.lo)||!Number.isFinite(r.hi);
  scope.textContent=scope.hidden?'':'x 탐색 범위: '+fmt(r.lo)+' ~ '+fmt(r.hi)+(r.approximate?' · 수치 근사':'');
 }};
}
