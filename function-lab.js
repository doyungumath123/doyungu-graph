import {valueAt,polynomial} from './engine.js';
import {quadraticRoots,numericalRoots,intersections} from './analysis.js';
import {toMathML,functionSymbol,escapeMathText} from './math-display.js';
export function namedMath(ast,name,variable='x'){
 const rename=n=>({...n,...(n.op==='var'&&n.name==='x'?{name:variable}:{}),...(n.a?{a:rename(n.a)}:{}),...(n.b?{b:rename(n.b)}:{}),...(n.c?{c:rename(n.c)}:{})});
 const symbol=functionSymbol(name);
 return toMathML(rename(ast)).replace('<mi>y</mi>',`<mrow>${symbol}<mo>(</mo><mi>${escapeMathText(variable)}</mi><mo>)</mo></mrow>`);
}
export function composition(f,g){
 const replace=node=>node.op==='var'&&node.name==='x'?g.compiled.ast:{...node,...(node.a?{a:replace(node.a)}:{}),...(node.b?{b:replace(node.b)}:{}),...(node.c?{c:replace(node.c)}:{})};
 return{id:'composition',derived:true,analyticContact:true,independent:g.independent,color:2,visible:true,min:g.min,max:g.max,compiled:{ast:replace(f.compiled.ast),params:[...new Set([...f.compiled.params,...g.compiled.params])].sort(),evaluate:(x,p)=>{const inner=valueAt(g,x,p);return Number.isFinite(inner)?valueAt(f,inner,p):NaN;}}};
}
export function sampleLevelFunction(f,g,p,options){
 const {tMin,tMax,xMin,xMax,kind}=options,n=200,samples=[];let branches=0,approximate=false;
 for(let i=0;i<=n;i++){const t=tMin+(tMax-tMin)*i/n,r=options.parameter?parameterIntersections(f,g,t,p,xMin,xMax,options.parameter):levelIntersections(f,g,t,p,xMin,xMax);samples.push({t,...r});branches=Math.max(branches,r.roots.length);approximate||=r.approximate;}
 const series=[];
 for(let j=0;j<(kind==='x'?Math.min(branches,12):1);j++){
  const points=samples.map((r,i)=>{const valid=r.defined&&!r.coincident&&(kind==='count'||r.roots.length>j);return{x:r.t,y:valid?(kind==='count'?r.roots.length:kind==='y'?r.level:r.roots[j]):NaN,breakBefore:i>0&&(r.roots.length!==samples[i-1].roots.length||r.coincident||samples[i-1].coincident)};});
  series.push({id:'level-'+j,color:(j+2)%4,derived:true,visible:true,min:tMin,max:tMax,compiled:{params:[],ast:{op:'num',value:0},evaluate:()=>NaN},samples:points});
 }
 return{series,approximate,branches,samples};
}
export function explicitLevelExpressions(f,g,p){
 const c=polynomial(f.compiled.ast,p);if(!c||c.length>3)return[];
 const num=value=>({op:'num',value}),op=(op,a,b)=>({op,a,b}),a=c[2]||0,b=c[1]||0,d=c[0]||0;
 const target=d===0?g.compiled.ast:op('-',g.compiled.ast,num(d));
 if(a===0)return b===0?[]:[b===1?target:op('/',target,num(b))];
 if(b===0){const root={op:'call',name:'sqrt',a:a===1?target:op('/',target,num(a))};return[{op:'neg',a:root},root];}
 const discriminant=op('+',num(b*b),op('*',num(4*a),target)),root={op:'call',name:'sqrt',a:discriminant};
 const expressions=[op('/',op('-',num(-b),root),num(2*a)),op('/',op('+',num(-b),root),num(2*a))];return a>0?expressions:expressions.reverse();
}
// Intersect f(x) with the horizontal level g(t), on a finite, explicit x interval.
export function levelIntersections(f,g,t,p,lo,hi){
 lo=Math.max(lo,f.min);hi=Math.min(hi,f.max);const level=valueAt(g,t,p);
 if(!Number.isFinite(level))return{roots:[],level,defined:false};
 if(lo>hi)return{roots:[],level,defined:true,coincident:false,approximate:false};
 if(lo===hi)return{roots:valueAt(f,lo,p)===level?[lo]:[],level,defined:true,coincident:false,approximate:false};
 const coeff=polynomial(f.compiled.ast,p);let roots,coincident=false,approximate=true;
 if(coeff&&coeff.length<=3){const c=[...coeff];c[0]-=level;const result=quadraticRoots(c);roots=result.roots;coincident=!!result.coincident;approximate=false;}
 else roots=numericalRoots(x=>valueAt(f,x,p)-level,lo,hi,700);
 return{roots:roots.filter(x=>x>=lo&&x<=hi&&Number.isFinite(valueAt(f,x,p))),level,defined:true,coincident,approximate};
}

export function parameterIntersections(f,g,t,p,lo,hi,key){
 const values={...p,[key]:t};
 const freeze=row=>{if(row.independent!==key)return row;const y=valueAt(row,t,values);return{...row,min:-Infinity,max:Infinity,compiled:{params:[],ast:{op:'num',value:y},evaluate:()=>y}};};
 if([f,g].some(row=>row.independent===key&&!Number.isFinite(valueAt(row,t,values))))return{roots:[],points:[],defined:false,coincident:false,reason:'입력 변수가 정의역을 벗어납니다.'};
 f=freeze(f);g=freeze(g);lo=Math.max(lo,f.min,g.min);hi=Math.min(hi,f.max,g.max);
 if(lo>hi)return{roots:[],points:[],defined:true,coincident:false,approximate:false};
 if(lo===hi){const y=valueAt(f,lo,values),z=valueAt(g,lo,values),points=Number.isFinite(y)&&y===z?[{x:lo,y}]:[];return{roots:points.map(p=>p.x),points,defined:true,coincident:false,approximate:false};}
 const r=intersections(f,g,values,lo,hi),points=r.points.filter(p=>Number.isFinite(p.x+p.y));
 return{roots:points.map(p=>p.x),points,defined:true,coincident:!!r.coincident,approximate:r.method==='수치 근사'};
}
