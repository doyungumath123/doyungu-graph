export function numericalDerivative(f,x){
 const h=1e-4*Math.max(1,Math.abs(x)),y=f(x),l=f(x-h),lh=f(x-h/2),r=f(x+h),rh=f(x+h/2);
 if(![y,l,lh,r,rh].every(Number.isFinite))return NaN;
 const left=2*(y-lh)/(h/2)-(y-l)/h,right=2*(rh-y)/(h/2)-(r-y)/h;
 return Math.abs(left-right)<=1e-5*Math.max(1,Math.abs(left),Math.abs(right))?(left+right)/2:NaN;
}
// Finite proper integrals only: adaptive Simpson refinement with a strict work cap.
export function numericalIntegral(f,lo,hi){
 if(!Number.isFinite(lo+hi))return NaN;if(lo===hi)return 0;if(lo>hi)return-numericalIntegral(f,hi,lo);
 let budget=4096;const at=x=>--budget<0?NaN:f(x),mid=(lo+hi)/2,a=at(lo),b=at(mid),c=at(hi);
 const simpson=(l,r,a,b,c)=>(r-l)*(a+4*b+c)/6;
 function refine(l,r,a,b,c,whole,tolerance,depth){
  if(![a,b,c].every(Number.isFinite))return NaN;
  const m=(l+r)/2,d=at((l+m)/2),e=at((m+r)/2),left=simpson(l,m,a,d,b),right=simpson(m,r,b,e,c),error=left+right-whole;
  if(!Number.isFinite(error))return NaN;
  if(Math.abs(error)<=15*tolerance)return left+right+error/15;
  if(depth<=0)return NaN;
  return refine(l,m,a,d,b,left,tolerance/2,depth-1)+refine(m,r,b,e,c,right,tolerance/2,depth-1);
 }
 return refine(lo,hi,a,b,c,simpson(lo,hi,a,b,c),1e-7,16);
}
