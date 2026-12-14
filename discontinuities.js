// Only mark finite jumps that persist as the interval shrinks; poles remain gaps.
export function markDiscontinuities(samples,evaluate,{discrete=false}={}){
 const jumps=[];
 for(let i=1;i<samples.length;i++){
  const a=samples[i-1],b=samples[i];if(!Number.isFinite(a.y+b.y)||a.y===b.y)continue;
  const initial=Math.abs(b.y-a.y);let lo=a.x,hi=b.x,left=a.y,right=b.y,valid=true;
  if(!discrete){const mid=evaluate((lo+hi)/2);if(!Number.isFinite(mid)||Math.abs(mid-(left+right)/2)<initial*.15)continue;}
  for(let k=0;k<30;k++){
   const x=(lo+hi)/2,y=evaluate(x);if(!Number.isFinite(y)){valid=false;break;}
   if(Math.abs(y-left)<=Math.abs(y-right)){lo=x;left=y;}else{hi=x;right=y;}
  }
  if(!valid||Math.abs(right-left)<Math.max(1e-6,initial*.6))continue;
  const x=(lo+hi)/2;
  jumps.push({x,left,right,actual:evaluate(x),span:b.x-a.x});b.breakBefore=true;
 }
 const merged=[];
 for(const jump of jumps){const last=merged.at(-1);if(last&&Math.abs(last.x-jump.x)<jump.span*.001){
   const between=samples.find(p=>p.x>=last.x-jump.span*.001&&p.x<=jump.x+jump.span*.001);
   last.right=jump.right;if(between){last.x=between.x;last.actual=between.y;}
  }else merged.push({...jump});}
 // Extend each branch to its one-sided endpoint without joining across the jump.
 const points=[];let j=0;
 for(const sample of samples){while(j<merged.length&&merged[j].x<=sample.x){const jump=merged[j++];points.push({x:jump.x,y:jump.left},{x:jump.x,y:jump.right,breakBefore:true});}if(!merged.some(jump=>Math.abs(jump.x-sample.x)<jump.span*.001))points.push(sample);}
 return{samples:points,jumps:merged};
}
