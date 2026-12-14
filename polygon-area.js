import {intersections,numericalRoots} from './analysis.js';
const cross=(o,a,b)=>(a.x-o.x)*(b.y-o.y)-(a.y-o.y)*(b.x-o.x);
export function convexHull(points){
 const sorted=[...points].sort((a,b)=>a.x-b.x||a.y-b.y);if(sorted.length<=2)return sorted;
 const lower=[],upper=[];for(const p of sorted){while(lower.length>=2&&cross(lower.at(-2),lower.at(-1),p)<=0)lower.pop();lower.push(p);}for(const p of sorted.reverse()){while(upper.length>=2&&cross(upper.at(-2),upper.at(-1),p)<=0)upper.pop();upper.push(p);}lower.pop();upper.pop();return lower.concat(upper);
}
export function polygonArea(points){if(points.length<3)return 0;const o=points[0];let twice=0;for(let i=1;i<points.length-1;i++)twice+=cross(o,points[i],points[i+1]);return Math.abs(twice)/2;}
export function intersectionPolygon(rows,values,options){
 const {xMin,xMax,selected}=options;if(!Number.isFinite(xMin+xMax)||xMin>=xMax)return{defined:false,reason:'교점 탐색 구간을 확인하세요.',points:[]};
 const active=rows.map((row,index)=>({row,index})).filter(({row})=>row.compiled&&row.visible&&!row.domainError),points=[];let approximate=false;
 for(let i=0;i<active.length;i++)for(let j=i+1;j<active.length;j++){
  const a=active[i],b=active[j],result=intersections(a.row,b.row,values,xMin,xMax);
  if(result.coincident)return{defined:false,reason:'겹치는 함수가 있어 교점을 유한한 꼭짓점으로 정할 수 없습니다. 해당 함수를 숨기거나 식을 바꾸세요.',points};
  approximate||=result.method==='수치 근사';
  result.points.forEach((p,k)=>{if(!Number.isFinite(p.x+p.y))return;const tolerance=1e-9*Math.max(1,Math.abs(p.x),Math.abs(p.y));if(points.some(q=>Math.hypot(q.x-p.x,q.y-p.y)<tolerance))return;points.push({...p,id:`${a.index}:${b.index}:${k}`,pair:`f${a.index+1} ∩ f${b.index+1}`});});
 }
 const vertices=selected?points.filter(p=>selected.includes(p.id)):points;
 if(vertices.length<3)return{defined:false,reason:'선택한 서로 다른 교점이 3개 이상 필요합니다.',points};
 const hull=convexHull(vertices),area=polygonArea(hull);if(!Number.isFinite(area))return{defined:false,reason:'유한한 넓이를 계산할 수 없습니다.',points};
 return{defined:true,area,hull,points,approximate,degenerate:hull.length<3||area===0};
}
export function sampleAreaFunction(rows,values,options,key,min,max){
 const samples=[];for(let i=0;i<=160;i++){const x=min+(max-min)*i/160,r=intersectionPolygon(rows,{...values,[key]:x},options);samples.push({x,y:r.defined?r.area:NaN,signature:r.defined?r.hull.map(v=>v.id).sort().join('|'):''});}
 samples.forEach((p,i)=>{if(i&&p.signature!==samples[i-1].signature)p.breakBefore=true;});
 return{id:'polygon-area',color:2,derived:true,visible:true,compiled:{params:[],ast:{op:'num',value:0},evaluate:()=>NaN},samples};
}
export function solveAreaParameter(rows,values,options,key,min,max,target){
 if(!Number.isFinite(target)||target<0||!Number.isFinite(min+max)||min>=max)throw Error('목표 넓이는 0 이상, 탐색 범위는 시작 < 끝인 유한한 수로 입력하세요.');
 const scale=Math.max(1,target),residual=x=>{const r=intersectionPolygon(rows,{...values,[key]:x},options);return r.defined?(r.area-target)/scale:NaN;};
 let flat=false,previous=NaN;for(let i=0;i<=120;i++){const y=residual(min+(max-min)*i/120);if(Math.abs(y)<1e-10&&Math.abs(previous)<1e-10)flat=true;previous=y;}
 if(flat)return{roots:[],continuum:true};
 const roots=numericalRoots(residual,min,max,480).filter(x=>{const r=intersectionPolygon(rows,{...values,[key]:x},options);return r.defined&&Math.abs(residual(x))<1e-7&&(target!==0||r.area===0);});
 return{roots,continuum:false};
}
export function chooseAreaRoot(rows,values,options,key,roots,target){
 const current=values[key],start=intersectionPolygon(rows,values,options);
 const sorted=[...roots].sort((a,b)=>Math.abs(a-current)-Math.abs(b-current));
 if(!start.defined)return sorted[0];
 const tolerance=1e-7*Math.max(1,start.area,target),lo=Math.min(start.area,target)-tolerance,hi=Math.max(start.area,target)+tolerance;
 // Sample continuity to prefer the current area branch; this is not a proof of continuity.
 return sorted.find(root=>Array.from({length:24},(_,i)=>{const r=intersectionPolygon(rows,{...values,[key]:current+(root-current)*(i+1)/24},options);return r.defined&&r.area>=lo&&r.area<=hi;}).every(Boolean))??sorted[0];
}
