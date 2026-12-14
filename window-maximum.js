import {compile,valueAt,polynomial} from './engine.js';
const product=(a,b)=>{const v=[a[0]*b[0],a[0]*b[1],a[1]*b[0],a[1]*b[1]];return[Math.min(...v),Math.max(...v)];};
const crosses=(a,offset,period)=>Math.ceil((a[0]-offset)/period-1e-12)<=Math.floor((a[1]-offset)/period+1e-12);
// Conservative interval checks establish continuity; uncertainty is reported, never assumed away.
export function continuousRange(n,p,lo,hi){
 const fail=()=>{throw Error('구간 전체의 정의역·연속성을 확인할 수 없습니다.');};
 if(!n||n.op==='opaque')fail();
 if(n.op==='num')return[n.value,n.value];
 if(n.op==='var'){const v=n.name==='x'?[lo,hi]:[p[n.name],p[n.name]];if(!v.every(Number.isFinite))fail();return v;}
 if(n.op==='reference'){const range=continuousRange(n.a,p,lo,hi);if(range[0]<n.row.min||range[1]>n.row.max)fail();return continuousRange(n.row.compiled.ast,p,...range);}
 const a=continuousRange(n.a,p,lo,hi),b=n.b&&continuousRange(n.b,p,lo,hi);
 if(n.op==='pos')return a;if(n.op==='neg')return[-a[1],-a[0]];
 if(n.op==='+')return[a[0]+b[0],a[1]+b[1]];if(n.op==='-')return[a[0]-b[1],a[1]-b[0]];
 if(n.op==='*')return product(a,b);
 if(n.op==='/'){if(a.every(v=>v===0)&&!(b[0]<=0&&b[1]>=0))return[0,0];if(b[0]<=0&&b[1]>=0)fail();return product(a,[1/b[1],1/b[0]]);}
 if(n.op==='^'){
  if(b[0]!==b[1]){if(a[0]<=0)fail();const range=product([Math.log(a[0]),Math.log(a[1])],b);return range.map(Math.exp);}
  const e=b[0];if(e===0)return[1,1];if(e<0&&a[0]<=0&&a[1]>=0)fail();if(!Number.isInteger(e)&&a[0]<0)fail();
  const ends=[a[0]**e,a[1]**e];if(Number.isInteger(e)&&e>0&&e%2===0&&a[0]<=0&&a[1]>=0)ends.push(0);return[Math.min(...ends),Math.max(...ends)];
 }
 if(n.op==='factorial'){if(a[0]!==a[1]||!Number.isInteger(a[0])||a[0]<0||a[0]>170)fail();let v=1;for(let i=2;i<=a[0];i++)v*=i;return[v,v];}
 if(n.op!=='call')fail();
 switch(n.name){
  case 'abs':return[a[0]<=0&&a[1]>=0?0:Math.min(Math.abs(a[0]),Math.abs(a[1])),Math.max(Math.abs(a[0]),Math.abs(a[1]))];
  case 'sqrt':if(a[0]<0)fail();return a.map(Math.sqrt);
  case 'ln':case 'log':if(a[0]<=0)fail();return a.map(n.name==='ln'?Math.log:Math.log10);
  case 'exp':return a.map(Math.exp);
  case 'sin':case 'cos':return[-1,1];
  case 'tan':if(crosses(a,Math.PI/2,Math.PI))fail();return a.map(Math.tan);
  case 'sec':if(crosses(a,Math.PI/2,Math.PI))fail();return[-Infinity,Infinity];
  case 'csc':case 'cot':if(crosses(a,0,Math.PI))fail();return[-Infinity,Infinity];
  case 'asin':case 'acos':if(a[0]<-1||a[1]>1)fail();return n.name==='asin'?a.map(Math.asin):[Math.acos(a[1]),Math.acos(a[0])];
  case 'atan':return a.map(Math.atan);
  case 'sinh':return a.map(Math.sinh);
  case 'cosh':return[a[0]<=0&&a[1]>=0?1:Math.min(Math.cosh(a[0]),Math.cosh(a[1])),Math.max(Math.cosh(a[0]),Math.cosh(a[1]))];
  case 'tanh':return a.map(Math.tanh);
  case 'asinh':return a.map(Math.asinh);
  case 'acosh':if(a[0]<1)fail();return a.map(Math.acosh);
  case 'atanh':if(a[0]<=-1||a[1]>=1)fail();return a.map(Math.atanh);
  default:fail();
 }
}
const evaluatePolynomial=(c,x)=>c.reduceRight((sum,v)=>sum*x+v,0);
function polynomialRoots(c,lo,hi){
 while(c.length>1&&c.at(-1)===0)c=c.slice(0,-1);
 if(c.length<=1)return[];if(c.length===2){const x=-c[0]/c[1];return x>=lo&&x<=hi?[x]:[];}
 const critical=polynomialRoots(c.slice(1).map((v,i)=>v*(i+1)),lo,hi),cuts=[lo,...critical,hi],roots=[];
 const add=x=>{if(!roots.some(v=>Math.abs(v-x)<1e-9*Math.max(1,Math.abs(x))))roots.push(x);};
 for(const x of cuts){const scale=Math.max(1,...c.map((v,i)=>Math.abs(v)*Math.abs(x)**i));if(Math.abs(evaluatePolynomial(c,x))<1e-11*scale)add(x);}
 for(let i=1;i<cuts.length;i++){let a=cuts[i-1],b=cuts[i],fa=evaluatePolynomial(c,a),fb=evaluatePolynomial(c,b);if(fa*fb>=0)continue;for(let j=0;j<70;j++){const m=(a+b)/2,fm=evaluatePolynomial(c,m);if(fa*fm<=0)b=m;else{a=m;fa=fm;}}add((a+b)/2);}
 return roots.sort((a,b)=>a-b);
}
function maximizeLocal(f,a,b){const r=(Math.sqrt(5)-1)/2;let c=b-r*(b-a),d=a+r*(b-a);for(let i=0;i<55;i++){if(f(c)>f(d)){b=d;d=c;c=b-r*(b-a);}else{a=c;c=d;d=a+r*(b-a);}}return(a+b)/2;}
export function maximumOnInterval(row,p,left,right,kind='maximum'){
 if(!Number.isFinite(left)||!Number.isFinite(right)||left>right)return{defined:false,reason:'구간의 양 끝은 유한해야 하며, 왼쪽 끝 ≤ 오른쪽 끝이어야 합니다.'};
 if(left<row.min||right>row.max)return{defined:false,reason:'설정한 구간 전체가 f의 정의역 안에 있지 않습니다.'};
 const direction=kind==='minimum'?-1:1,f=x=>valueAt(row,x,p);
 if(left===right){const y=f(left);return Number.isFinite(y)?{defined:true,value:y,x:left,left,right,method:'한 점으로 이루어진 구간'}:{defined:false,reason:'이 점에서 f가 정의되지 않습니다.'};}
 const coeff=polynomial(row.compiled.ast,p);let candidates=[left,right],method;
 if(coeff){candidates.push(...polynomialRoots(coeff.slice(1).map((v,i)=>v*(i+1)),left,right));method='다항식의 끝점·정지점 비교';}
 else{
  try{continuousRange(row.compiled.ast,p,left,right);}catch(e){return{defined:false,reason:e.message};}
  method='연속성 확인 후 수치 근사';const n=100,h=(right-left)/n;
  for(let i=1;i<n;i++){const x=left+i*h,a=f(x-h),b=f(x),c=f(x+h);candidates.push(x);if(direction*b>=direction*a&&direction*b>=direction*c&&(b!==a||b!==c))candidates.push(maximizeLocal(z=>direction*f(z),x-h,x+h));}
 }
 let best=null;for(const x of candidates){const y=f(x);if(!Number.isFinite(y))return{defined:false,reason:'구간 안에서 유한한 함수값을 계산할 수 없습니다.'};if(!best||direction*y>direction*best.value)best={defined:true,value:y,x,left,right,method};}
 return best;
}
export function compileWindow(left,right){return{left:compile(left,'t'),right:compile(right,'t')};}
export function evaluateWindow(row,window,t,p,kind='maximum'){const left=window.left.evaluate(t,p),right=window.right.evaluate(t,p);return{...maximumOnInterval(row,p,left,right,kind),left,right};}
export function sampleWindowMaximum(row,window,p,tMin,tMax,kind='maximum'){
 const points=[];for(let i=0;i<=200;i++){const t=tMin+(tMax-tMin)*i/200,r=evaluateWindow(row,window,t,p,kind);points.push({x:t,y:r.defined?r.value:NaN});}
 return{id:'window-maximum',color:2,derived:true,visible:true,compiled:{params:[],ast:{op:'num',value:0},evaluate:()=>NaN},samples:points};
}
