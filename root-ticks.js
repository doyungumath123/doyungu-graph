const gcd=(a,b)=>b?gcd(b,a%b):a;
export const shouldShowRadicals=step=>Number.isFinite(step)&&step>0&&step<=1;
export function radicalCandidates(lo,hi,custom=[]){
 const result=[],seen=new Set(),max=Math.min(400,Math.ceil(Math.max(Math.abs(lo),Math.abs(hi))**2));
 const add=(p,q=1)=>{if(p<1||q<1)return;const divisor=gcd(p,q);p/=divisor;q/=divisor;const value=Math.sqrt(p/q);if(Number.isInteger(value))return;for(const sign of [1,-1]){const v=sign*value,key=sign+':'+p+'/'+q;if(v<lo||v>hi||seen.has(key))continue;seen.add(key);result.push({value:v,p,q,negative:sign<0,label:(sign<0?'−':'')+'√'+(q===1?p:`(${p}/${q})`)});}};
 // The familiar educational anchors have priority when the axis is crowded.
 for(const [p,q] of custom)if(q===1)add(p,q);
 add(2);add(3);add(5);add(6);
 for(let p=2;p<=max;p++)add(p);
 return result;
}
export function radicalMath(tick){return `<math xmlns="http://www.w3.org/1998/Math/MathML"><mrow>${tick.negative?'<mo>−</mo>':''}<msqrt>${tick.q===1?`<mn>${tick.p}</mn>`:`<mfrac><mn>${tick.p}</mn><mn>${tick.q}</mn></mfrac>`}</msqrt></mrow></math>`;}


