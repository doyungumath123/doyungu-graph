import {polynomial,valueAt} from './engine.js';
import {numericalRoots,quadraticRoots} from './analysis.js';
import {continuousRange} from './window-maximum.js';
import {numericalIntegral} from './calculus.js';

function verify(row,p,lo,hi,depth=5){
 try{return continuousRange(row.compiled.ast,p,lo,hi).every(Number.isFinite);}
 catch{const m=lo+(hi-lo)/2;return depth>0&&m>lo&&m<hi&&verify(row,p,lo,m,depth-1)&&verify(row,p,m,hi,depth-1);}
}

export function areaBetween(a,b,window,t,p){
 const start=window.left.evaluate(t,p),end=window.right.evaluate(t,p);
 if(!Number.isFinite(start)||!Number.isFinite(end)||!Number.isFinite(end-start))return{defined:false,reason:'유한한 구간을 입력하세요.'};
 const reversed=end<start,left=Math.min(start,end),right=Math.max(start,end);
 if(left<Math.max(a.min,b.min)||right>Math.min(a.max,b.max))return{defined:false,reason:'두 곡선이 구간 전체에서 정의되어야 합니다.'};
 const difference=x=>valueAt(a,x,p)-valueAt(b,x,p);
 const gap=x=>Math.abs(difference(x));
 if(left===right)return Number.isFinite(gap(left))?{defined:true,value:0,left,right}:{defined:false,reason:'이 위치에서 두 곡선이 모두 정의되어야 합니다.'};
 if(!verify(a,p,left,right)||!verify(b,p,left,right))return{defined:false,reason:'이 구간의 연속성을 확인할 수 없습니다. 끊기는 지점을 피해서 구간을 나눠 주세요.'};
 const pa=polynomial(a.compiled.ast,p),pb=polynomial(b.compiled.ast,p);
 const quadratic=pa&&pb&&Math.max(pa.length,pb.length)<=3;
 const sum=(roots,integrate)=>{
  const cuts=[left,...roots.filter(x=>x>left&&x<right),right];let value=0;
  for(let i=1;i<cuts.length;i++){value+=integrate(cuts[i-1],cuts[i]);if(!Number.isFinite(value))break;}
  return value;
 };
 const numeric=(lo,hi)=>{
  const width=hi-lo,integrand=u=>u===0||u===1?0:gap(lo+width*u*u*(3-2*u))*width*6*u*(1-u);
  const panels=count=>{let area=0;for(let i=1;i<=count;i++){area+=numericalIntegral(integrand,(i-1)/count,i/count);if(!Number.isFinite(area))break;}return area;};
  const first=panels(11),next=panels(13);
  return Number.isFinite(first)&&Number.isFinite(next)&&Math.abs(first-next)<=4e-6*Math.max(1,Math.abs(next))?next:NaN;
 };
 let value;
 if(quadratic){
  const [c,b,a]=Array.from({length:3},(_,i)=>(pa[i]??0)-(pb[i]??0));
  const {roots}=quadraticRoots([c,b,a]);
  const q=x=>(a*x+b)*x+c;
  // The difference keeps one sign between roots; Simpson is exact for a quadratic.
  value=sum(roots,(lo,hi)=>Math.abs((q(lo)+4*q(lo+(hi-lo)/2)+q(hi))/6*(hi-lo)));
 }else{
  value=numeric(left,right);
  if(!Number.isFinite(value)){
   const roots=numericalRoots(difference,left,right,192).filter(x=>{
    const h=Math.min((right-left)*1e-5,(x-left)/2,(right-x)/2);
    return h>0&&Math.sign(difference(x-h))*Math.sign(difference(x+h))<0;
   });
   if(roots.length)value=sum(roots,numeric);
  }
 }
 if(!Number.isFinite(value))return{defined:false,reason:'이 구간의 넓이를 안정적으로 계산할 수 없습니다. 구간을 줄여 주세요.'};
 const area=Math.max(0,value);
 return{defined:true,value:reversed&&area!==0?-area:area,area,reversed,left,right};
}

export function areaOutline(a,b,result,p){
 if(!result.defined||result.left===result.right)return[];
 const upper=[],lower=[];
 for(let i=0;i<=160;i++){
  const x=i===160?result.right:result.left+(result.right-result.left)*i/160,y1=valueAt(a,x,p),y2=valueAt(b,x,p);
  if(!Number.isFinite(y1)||!Number.isFinite(y2))return[];
  upper.push({x,y:Math.max(y1,y2)});lower.push({x,y:Math.min(y1,y2)});
 }
 return upper.concat(lower.reverse());
}
