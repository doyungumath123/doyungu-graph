import {valueAt,polynomial} from './engine.js';
export function slopeAt(row,x,p){
 const h=1e-4*Math.max(1,Math.abs(x)),f=t=>valueAt(row,t,p),y=f(x),l=f(x-h),lh=f(x-h/2),r=f(x+h),rh=f(x+h/2);
 if(![y,l,lh,r,rh].every(Number.isFinite))throw Error('접점은 두 함수의 정의역 내부이며, 주변에서 값이 유한해야 합니다.');
 const left=2*(y-lh)/(h/2)-(y-l)/h,right=2*(rh-y)/(h/2)-(r-y)/h;
 if(Math.abs(left-right)>1e-5*Math.max(1,Math.abs(left),Math.abs(right)))throw Error('이 점은 미분 불가능하거나 기울기 계산이 불안정합니다. 접점 위치를 바꿔 주세요.');
 return(left+right)/2;
}
// Local parameter solve at a FIXED x: equal values and equal first derivatives.
export function fitTangency(moving,reference,values,ranges,keys,x){
 if(!Number.isFinite(x))throw Error('접점 x좌표를 유한한 수로 입력하세요.');
 keys=[...new Set(keys)].filter(Boolean);
 if(!keys.length||keys.length>2)throw Error('바꿀 매개변수를 1개 또는 2개 선택하세요.');
 if(keys.some(k=>!moving.compiled.params.includes(k)))throw Error('접하게 할 곡선의 매개변수를 선택하세요.');
 if(keys.some(k=>reference.compiled.params.includes(k)))throw Error('기준 곡선에서도 쓰이는 매개변수는 바꿀 수 없습니다. 서로 다른 문자를 사용하세요.');
 const target=valueAt(reference,x,values),slope=slopeAt(reference,x,values),ys=Math.max(1,Math.abs(target)),ss=Math.max(1,Math.abs(slope));
 if(!Number.isFinite(target))throw Error('기준 곡선이 이 점에서 정의되지 않습니다.');
 const residual=p=>[(valueAt(moving,x,p)-target)/ys,(slopeAt(moving,x,p)-slope)/ss];
 const norm=r=>Math.hypot(...r);let p={...values},r=residual(p);
 for(let iteration=0;iteration<40;iteration++){
  if(norm(r)<1e-8){const rounded={...p};keys.forEach(k=>rounded[k]=Number(p[k].toPrecision(9)));const rr=residual(rounded);if(norm(rr)<1e-8){p=rounded;r=rr;}return{values:p,point:{x,y:target},slope,valueError:r[0]*ys,slopeError:r[1]*ss};}
  const jac=keys.map(key=>{const h=1e-4*Math.max(1,Math.abs(p[key])),plus=residual({...p,[key]:p[key]+h}),minus=residual({...p,[key]:p[key]-h});return plus.map((v,i)=>(v-minus[i])/(2*h));});
  let delta;
  if(keys.length===1){const[a,b]=jac[0],den=a*a+b*b;if(den<1e-18)break;delta=[-(a*r[0]+b*r[1])/den];}
  else{const[a,c]=jac[0],[b,d]=jac[1],det=a*d-b*c;if(Math.abs(det)<1e-12)break;delta=[(-d*r[0]+b*r[1])/det,(c*r[0]-a*r[1])/det];}
  let accepted=false;
  for(let scale=1;scale>=1/128;scale/=2){const next={...p};keys.forEach((key,i)=>next[key]=Math.max(ranges[key].min,Math.min(ranges[key].max,p[key]+scale*delta[i])));try{const nr=residual(next);if(Number.isFinite(norm(nr))&&norm(nr)<norm(r)){p=next;r=nr;accepted=true;break;}}catch{}}
  if(!accepted)break;
 }
 throw Error('현재 매개변수와 범위에서는 접하는 값을 찾지 못했습니다. 다른 매개변수 2개를 선택하거나 범위를 넓혀 주세요.');
}


export const contactCurve = row => !!(row?.visible && row.compiled && !row.domainError && !row.samples && (!row.derived || row.analyticContact));
export const sameContactAxis = (a,b) => (a.independent || 'x') === (b.independent || 'x');

// Near a point the user is dragging, solve equal height and equal slope by
// varying one dragged parameter and the unknown contact x. Bounded numerical
// search; crossings, coincident curves and non-smooth domain edges never latch.
export function dragContact(moving,reference,values,key,range,lo,hi){
 if(!contactCurve(moving)||!contactCurve(reference)||!sameContactAxis(moving,reference)||!moving.compiled.params.includes(key)||moving===reference)return null;
 lo=Math.max(lo,moving.min,reference.min);hi=Math.min(hi,moving.max,reference.max);
 if(!Number.isFinite(lo+hi)||hi<=lo)return null;
 const exact=(!moving.derived&&!reference.derived&&(moving.independent||'x')==='x')?quadraticTranslationContact(moving,reference,values,key,range,lo,hi):null;
 if(exact)return exact;
 const gap=(x,k)=>{const p={...values,[key]:k};return valueAt(moving,x,p)-valueAt(reference,x,p);};
 const dx=x=>1e-4*Math.max(1,Math.abs(x));
 const derivative=(x,k)=>{const h=dx(x);return (gap(x+h,k)-gap(x-h,k))/(2*h);};
 const seed=[];let last;
 for(let i=0;i<=20;i++){
  const x=lo+(hi-lo)*i/20,d=derivative(x,values[key]),g=gap(x,values[key]);
  if(Number.isFinite(g+d)&&last&&Number.isFinite(last.d)&&last.d*d<=0&&(last.d!==0||d!==0)){
   const from=last.x,to=x,slope=Math.abs(last.d)+Math.abs(d),at=slope>0?from+(to-from)*Math.abs(last.d)/slope:x;
   seed.push({x:at,dist:Math.abs(gap(at,values[key]))});
  }
  last={x,d};
 }
 for(const start of seed.sort((a,b)=>a.dist-b.dist).slice(0,3)){
  let x=start.x,k=values[key];
  for(let i=0;i<10;i++){
   if(!(x>lo&&x<hi&&k>=range.min&&k<=range.max))break;
   const g=gap(x,k),d=derivative(x,k),h=dx(x),j=1e-4*Math.max(1,Math.abs(k));
   if(!Number.isFinite(g+d))break;
   if(Math.abs(g)<1e-7&&Math.abs(d)<1e-6){
    const p={...values,[key]:k},y=valueAt(reference,x,p),z=valueAt(moving,x,p);
    try{
     if(Math.abs(y-z)>1e-7||Math.abs(slopeAt(moving,x,p)-slopeAt(reference,x,p))>2e-5)break;
     // Reject coincident/parallel lines: they supply no isolated contact.
     if(Math.max(Math.abs(gap(x-4*h,k)-g),Math.abs(gap(x+4*h,k)-g))<1e-10)break;
     return {key,value:k,point:{x,y}};
    }catch{break;}
   }
   const c=(derivative(x+h,k)-derivative(x-h,k))/(2*h),b=(gap(x,k+j)-gap(x,k-j))/(2*j),e=(derivative(x,k+j)-derivative(x,k-j))/(2*j),det=d*e-b*c;
   if(!Number.isFinite(det)||Math.abs(det)<1e-12)break;
   x+=(-e*g+b*d)/det;k+= (c*g-d*d)/det;
  }
 }
 return null;
}

function quadraticTranslationContact(a,b,values,key,range,lo,hi){
 const coefficients=k=>{const p={...values,[key]:k},A=polynomial(a.compiled.ast,p),B=polynomial(b.compiled.ast,p);return A&&B&&A.length<=3&&B.length<=3?[0,1,2].map(i=>(A[i]||0)-(B[i]||0)):null;};
 const base=coefficients(0),plus=coefficients(1),minus=coefficients(-1);
 if(!base||!plus||!minus||!base[2]||plus[2]!==base[2]||minus[2]!==base[2]||plus[1]!==base[1]||minus[1]!==base[1])return null;
 const rate=(plus[0]-minus[0])/2;if(!Number.isFinite(rate)||!rate)return null;
 const x=-base[1]/(2*base[2]),k=-(base[0]+base[1]*x/2)/rate;
 if(!(x>lo&&x<hi&&k>=range.min&&k<=range.max))return null;
 const p={...values,[key]:k},c=coefficients(k),y=valueAt(b,x,p),z=valueAt(a,x,p);
 if(!c||!Number.isFinite(y+z)||Math.abs(y-z)>1e-9*Math.max(1,Math.abs(y),Math.abs(z))||Math.abs(c[1]+2*c[2]*x)>1e-9)return null;
 return{key,value:k,point:{x,y}};
}
export function sliderContact(rows,values,key,range,raw,previous,units,plot,sourceWindow){
 if(!Number.isFinite(raw+units)||!plot?.w||!plot.h)return null;
 const lo=sourceWindow?.min??plot.world({x:0,y:0}).x,hi=sourceWindow?.max??plot.world({x:plot.w,y:0}).x;
 const active=rows.filter(contactCurve),p={...values,[key]:raw};let best=null;
 for(const a of active.filter(r=>r.compiled.params.includes(key)))for(const b of active){
  if(a===b||!sameContactAxis(a,b))continue;
  const c=dragContact(a,b,p,key,range,lo,hi);if(!c)continue;const q=plot.screen(c.point.x,c.point.y),dist=Math.abs(c.value-raw);
  if(!sourceWindow&&(q.x<0||q.x>plot.w||q.y<0||q.y>plot.h))continue;
  const crossed=Number.isFinite(previous)&&Math.abs(raw-previous)<=units*40&&(previous-c.value)*(raw-c.value)<=0;
  if((dist<=units*6||crossed)&&(!best||dist<best.dist))best={...c,dist,a,b};
 }
 if(best&&!sourceWindow)plot.releasedContact={moving:best.a.id,reference:best.b.id,x:best.point.x};
 return best?.value??null;
}
