import {formatNumber} from './math-display.js';
import {polynomial,valueAt} from './engine.js';
import {slopeAt} from './tangency.js';
export function derivativeAt(row,x,values){
 if(!Number.isFinite(valueAt(row,x,values))||x<=row.min||x>=row.max)return NaN;
 const coefficients=polynomial(row.compiled.ast,values);
 if(coefficients)return coefficients.slice(1).reduceRight((sum,v,i)=>sum*x+v*(i+1),0);
 // Reuse the two-sided slope check: reject cusps, poles and unstable differences.
 try{return slopeAt(row,x,values);}catch{return NaN;}
}
export function derivativeRow(row){
 return{id:'derivative-'+row.id,name:row.name+"′",min:row.min,max:row.max,color:row.color,visible:row.visible,derived:true,analyticContact:true,independent:row.independent,dashed:true,domainError:row.domainError,
  compiled:{ast:{op:'num',value:0},params:row.compiled.params,evaluate:(x,p)=>derivativeAt(row,x,p)}};
}

// A finite difference may use only admissible points on the chosen side.
export function oneSidedDerivativeAt(row,x,values,side){
 let yAt;
 const missing=reason=>({defined:false,reason,x,y:yAt});
 if(side!==-1&&side!==1)return missing('왼쪽 또는 오른쪽 방향을 선택하세요.');
 if(!row?.compiled||row.domainError||!Number.isFinite(x))return missing('함수, 정의역, 평가할 x좌표를 확인하세요.');
 const f0=yAt=valueAt(row,x,values);
 if(!Number.isFinite(f0))return missing('이 x좌표에서 함숫값이 정의되지 않습니다.');
 const room=side<0?x-row.min:row.max-x;
 if(!(room>0))return missing('선택한 방향에 정의역이 없어 미분계수가 없습니다.');
 const scale=Math.max(1,Math.abs(x)),initial=Math.min(scale/128,room/2);
 if(!(initial>0))return missing('선택한 방향의 간격을 수치로 구분할 수 없습니다.');
 const at=step=>{
  const z=x+side*step,delta=z-x;
  if(Math.sign(delta)!==side)return null;
  const y=valueAt(row,z,values);
  if(!Number.isFinite(y))return null;
  const q=(y-f0)/delta;
  if(!Number.isFinite(q))return null;
  return{q,noise:8*Number.EPSILON*Math.max(Math.abs(y),Math.abs(f0))/Math.abs(delta)};
 };
 const coefficients=polynomial(row.compiled.ast,values);
 if(coefficients?.every(Number.isFinite)&&at(initial/4)&&at(initial/8)){
  const value=coefficients.slice(1).reduceRight((sum,v,i)=>sum*x+v*(i+1),0);
  return Number.isFinite(value)?{defined:true,value,x,y:f0,approximate:false}:missing('유한한 미분계수를 계산할 수 없습니다.');
 }
 let count=0,stable=[],best=null;
 for(let i=0;i<28;i++){
  const h=initial/2**i,a=at(h),b=at(h*.71);
  if(!a||!b){stable=[];continue;}
  count++;
  const target=(a.q+b.q)/2,tolerance=2e-6*Math.max(1,Math.abs(target));
  if(!Number.isFinite(target)||Math.max(a.noise,b.noise)>tolerance/2){stable=[];continue;}
  if(Math.abs(a.q-b.q)>tolerance){stable=[];best=null;continue;}
  stable.push(target);if(stable.length>5)stable.shift();
  if(stable.length===5&&Math.max(...stable)-Math.min(...stable)<=tolerance)best=target;
 }
 if(best!==null)return{defined:true,value:best,x,y:f0,approximate:true};
 return missing(count<3?'선택한 방향에서 충분한 함숫값을 확인할 수 없습니다.':'유한한 미분계수의 수렴을 수치로 확인할 수 없습니다.');
}

// Use unrounded coordinates to draw; only the displayed equation is rounded.
export function oneSidedTangentEquation(result){
 if(!result?.defined||![result.x,result.y,result.value].every(Number.isFinite))return '';
 const {x:a,y,value:m}=result,b=y-m*a,read=n=>formatNumber(n).replace('-','−');
 const approx=(...v)=>result.approximate||v.some(n=>Number(formatNumber(n))!==n);
 if(!Number.isFinite(b)){
  const offset=a===0?'x':'(x '+(a>0?'− ':'+ ')+read(Math.abs(a))+')';
  return 'y '+(approx(a,y,m)?'≈':'=')+' '+read(y)+(m<0?' − ':' + ')+read(Math.abs(m))+offset;
 }
 const mm=Number(formatNumber(m)),bb=Number(formatNumber(b));
 let body=mm===0?'':(mm<0?'−':'')+(Math.abs(mm)===1?'':read(Math.abs(mm)))+'x';
 if(bb!==0)body+=body?(bb<0?' − ':' + ')+read(Math.abs(bb)):read(bb);
 return 'y '+(approx(m,b)?'≈':'=')+' '+(body||'0');
}
