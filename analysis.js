import {polynomial,valueAt} from './engine.js';
export function quadraticRoots(coeff,constantError=0){
 const c=coeff[0]||0,b=coeff[1]||0,a=coeff[2]||0;
 if(a===0)return b===0?{roots:[],coincident:c===0}:{roots:[-c/b]};
 const square=b*b,product=4*a*c,raw=square-product,d=Math.abs(raw)<=16*Number.EPSILON*Math.max(Math.abs(square),Math.abs(product))+Math.abs(4*a)*constantError?0:raw;
 if(d<0)return{roots:[]};if(d===0)return{roots:[-b/(2*a)],tangent:true};
 const q=-.5*(b+(b>=0?1:-1)*Math.sqrt(d));return{roots:[q/a,c/q].sort((a,b)=>a-b)};
}
function minimize(f,a,b){const r=(Math.sqrt(5)-1)/2;let c=b-r*(b-a),d=a+r*(b-a);for(let i=0;i<75;i++){if(f(c)<f(d)){b=d;d=c;c=b-r*(b-a);}else{a=c;c=d;d=a+r*(b-a);}}return(a+b)/2;}
// ponytail: finite scanning can miss closely spaced/high-frequency roots; symbolic isolation is the upgrade.
export function numericalRoots(f,lo,hi,n=1800){
 const found=[],step=(hi-lo)/n;
 const add=x=>{const residual=Math.abs(f(x));if(Number.isFinite(residual)&&residual<1e-9&&!found.some(v=>Math.abs(v-x)<1e-6*Math.max(1,Math.abs(x))))found.push(x);};
 let a=lo,fa=f(a);if(fa===0)add(a);
 for(let i=1;i<=n;i++){const b=lo+i*step,fb=f(b);if(fb===0)add(b);if(Number.isFinite(fa)&&Number.isFinite(fb)&&fa*fb<0){let l=a,r=b,fl=fa;for(let j=0;j<65;j++){const m=(l+r)/2,fm=f(m);if(!Number.isFinite(fm))break;if(fl*fm<=0)r=m;else{l=m;fl=fm;}}add((l+r)/2);}
  if(i<n&&Number.isFinite(fb)&&Math.abs(fb)<Math.abs(fa)&&Math.abs(fb)<Math.abs(f(b+step))){const x=minimize(t=>Math.abs(f(t)),a,b+step);add(x);}
  a=b;fa=fb;
 }return found.sort((a,b)=>a-b);
}
export function intersections(a,b,p,lo,hi,samples=1800){
 lo=Math.max(lo,a.min,b.min);hi=Math.min(hi,a.max,b.max);if(lo>hi)return{points:[],method:'정의역이 겹치지 않음'};
 const pa=polynomial(a.compiled.ast,p),pb=polynomial(b.compiled.ast,p),f=x=>valueAt(a,x,p)-valueAt(b,x,p);
 let roots,method='수치 근사',coincident=false;
 if(pa&&pb&&Math.max(pa.length,pb.length)<=3){const c=Array.from({length:Math.max(pa.length,pb.length)},(_,i)=>(pa[i]||0)-(pb[i]||0));const constantError=8*Number.EPSILON*(Math.abs(pa[0]||0)+Math.abs(pb[0]||0));const result=quadraticRoots(c,constantError);roots=result.roots;coincident=!!result.coincident;method='2차 이하 다항식 계산';}else roots=numericalRoots(f,lo,hi,samples);
 return{points:roots.filter(x=>x>=lo&&x<=hi).map(x=>({x,y:valueAt(a,x,p),residual:Math.abs(f(x))})),coincident,method};
}
export function extrema(row,p,lo,hi){
 lo=Math.max(lo,row.min);hi=Math.min(hi,row.max);if(lo>=hi)return{points:[],method:'분석 구간을 확인하세요'};
 const c=polynomial(row.compiled.ast,p),f=x=>valueAt(row,x,p),points=[];
 if(c&&c.length<=3){if(c[2]){const x=-c[1]/(2*c[2]);if(x>lo&&x<hi)points.push({x,y:f(x),kind:c[2]>0?'극소':'극대'});}const candidates=[{x:lo,y:f(lo)},{x:hi,y:f(hi)},...points];return{points,minimum:candidates.reduce((a,b)=>a.y<b.y?a:b),maximum:candidates.reduce((a,b)=>a.y>b.y?a:b),method:'닫힌 구간의 다항식 계산'};}
 const n=1600,h=(hi-lo)/n;
 for(let i=1;i<n;i++){const x=lo+i*h,a=f(x-h),b=f(x),c=f(x+h);if(![a,b,c].every(Number.isFinite))continue;const sign=b<a&&b<c?1:b>a&&b>c?-1:0;if(!sign)continue;const t=minimize(z=>sign*f(z),x-h,x+h),v=f(t),delta=h*.5;if(Number.isFinite(v)&&sign*v<sign*f(t-delta)&&sign*v<sign*f(t+delta)&&!points.some(q=>Math.abs(q.x-t)<h))points.push({x:t,y:v,kind:sign>0?'극소 후보':'극대 후보'});if(points.length>=60)break;}
 return{points,method:'수치 근사 (극값 후보)',note:'일반 수식의 최댓값·최솟값은 연속성과 정의역 검증이 필요하여 확정하지 않습니다.'};
}
