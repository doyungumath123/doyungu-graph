import {numericalDerivative,numericalIntegral} from './calculus.js';
// Restricted expression grammar: no eval, property access, assignment, or arbitrary calls.
const functions={sin:Math.sin,cos:Math.cos,tan:Math.tan,asin:Math.asin,acos:Math.acos,atan:Math.atan,sqrt:Math.sqrt,abs:Math.abs,ln:Math.log,log:Math.log10,exp:Math.exp};
Object.assign(functions,{csc:x=>1/Math.sin(x),sec:x=>1/Math.cos(x),cot:x=>1/Math.tan(x),acsc:x=>Math.asin(1/x),asec:x=>Math.acos(1/x),acot:x=>Math.atan2(1,x),sinh:Math.sinh,cosh:Math.cosh,tanh:Math.tanh,csch:x=>1/Math.sinh(x),sech:x=>1/Math.cosh(x),coth:x=>1/Math.tanh(x),asinh:Math.asinh,acosh:Math.acosh,atanh:Math.atanh,acsch:x=>Math.asinh(1/x),asech:x=>x>0?Math.acosh(1/x):NaN,acoth:x=>Math.atanh(1/x)});
const constants={pi:Math.PI,e:Math.E};
// 로그의 밑: log_(밑)(진수) → ln(진수)/ln(밑). 밑을 비우면 상용로그(10). log_2(x)처럼 숫자 밑도 받는다.
function rewriteLogs(text){
 text=text.replace(/log_(\d+(?:\.\d+)?)(?=\s*\()/g,'log_($1)');
 const close=(s,open)=>{let d=0;for(let k=open;k<s.length;k++){if(s[k]==='(')d++;else if(s[k]===')'&&--d===0)return k;}return -1;};
 let out='',i=0,guard=0;
 while(i<text.length){
  const at=text.indexOf('log_(',i);if(at<0||++guard>60){out+=text.slice(i);break;}
  const baseEnd=close(text,at+4);if(baseEnd<0)throw Error('로그의 밑 괄호를 닫아 주세요.');
  let j=baseEnd+1;while(text[j]===' ')j++;
  if(text[j]!=='(')throw Error('log_(밑)(진수)처럼 진수를 괄호 안에 써 주세요.');
  const argEnd=close(text,j);if(argEnd<0)throw Error('로그의 진수 괄호를 닫아 주세요.');
  const base=rewriteLogs(text.slice(at+5,baseEnd)).trim(),arg=rewriteLogs(text.slice(j+1,argEnd)).trim();
  if(!arg)throw Error('로그의 진수를 입력해 주세요.');
  out+=text.slice(i,at)+(base?'(ln('+arg+')/ln('+base+'))':'log('+arg+')');i=argEnd+1;
 }
 return out;
}
export function compile(source,independent='x',resolveReference){
 if(source.length>500)throw Error('수식은 500자 이내로 입력해 주세요.');
 const text0=source.trim().replace(/^(?:y|[A-Za-z][A-Za-z0-9_]*\(\s*[A-Za-zθφ]\s*\))\s*=/i,'').replaceAll('\\sqrt','sqrt').replaceAll('√','sqrt').replaceAll('루트','sqrt').replaceAll('{','(').replaceAll('}',')');
 const text=rewriteLogs(text0).replace(/([A-Za-z])_\(\s*(\d{1,8})\s*\)/g,'$1_$2').replaceAll('π','pi').replaceAll('×','*').replaceAll('÷','/').replaceAll('−','-').replaceAll('²','^2').replaceAll('³','^3');
 const names=Object.keys(functions).concat(Object.keys(constants),['diff','integral']).sort((a,b)=>b.length-a.length).join('|');
 const tokenPattern=new RegExp('^\\s+|^(?:\\d+\\.?\\d*|\\.\\d+)(?:[eE][+-]?\\d+)?|^[A-Za-z][A-Za-z0-9_]*(?=\\s*\\()|^[A-Za-z]_\\d{1,8}(?!\\d)|^(?:'+names+')|^[a-zA-Zθφ]|^[+\\-*/^()!,]' );
 const tokens=[];let pos=0;
 while(pos<text.length){const rest=text.slice(pos);const m=rest.match(tokenPattern);if(!m)throw Error(`사용할 수 없는 문자: ${rest[0]}`);pos+=m[0].length;if(!/^\s/.test(m[0]))tokens.push(m[0]);}
 if(!tokens.length)throw Error('y= 뒤에 수식을 입력해 주세요.');
 let at=0;const params=new Set();
 const isStart=t=>t!==undefined&&(/^[a-zA-Zθφ\d.]/.test(t)||t==='(');
 function expr(min=0,depth=0){
  if(depth>80)throw Error('수식의 괄호가 너무 깊습니다.');
  let t=tokens[at++],left;
  if(t==='+'||t==='-')left={op:t==='-'?'neg':'pos',a:expr(25,depth+1)};
  else if(t==='('){left=expr(0,depth+1);if(tokens[at++]!==')')throw Error('닫는 괄호 )가 필요합니다.');}
  else if(t==='diff'||t==='integral'){
   if(tokens[at++]!=='(')throw Error(`${t} 뒤에 괄호를 써 주세요.`);
   const a=expr(0,depth+1);let b,c;
   if(t==='integral'){if(tokens[at++]!==',')throw Error('integral(식, 시작, 끝)으로 입력하세요.');b=expr(0,depth+1);if(tokens[at++]!==',')throw Error('적분 구간의 끝을 입력하세요.');c=expr(0,depth+1);}
   if(tokens[at++]!==')')throw Error('닫는 괄호 )가 필요합니다.');
   left={op:t,a,...(b?{b,c}:{}),variable:independent};
  }
  else if(Object.hasOwn(functions,t)){if(t==='sqrt'&&tokens[at]!=='('){left={op:'call',name:t,a:expr(31,depth+1)};}else{if(tokens[at++]!=='(')throw Error(`${t}(x)처럼 괄호를 써 주세요.`);left={op:'call',name:t,a:expr(0,depth+1)};if(tokens[at++]!==')')throw Error('닫는 괄호 )가 필요합니다.');}}
  else if(t&&tokens[at]==='('&&!Object.hasOwn(constants,t)&&(/^(?:f\d+|[A-Z][A-Za-z0-9_]*|[hm]\d*|[A-Za-z][A-Za-z0-9_]+)$/.test(t)||resolveReference?.has?.(t))){
   if(tokens[at++]!=='(')throw Error(`${t}(x)처럼 입력하세요.`);
   const argument=expr(0,depth+1);if(tokens[at++]!==')')throw Error('닫는 괄호 )가 필요합니다.');
   if(!resolveReference)throw Error(`${t} 함수가 정의되지 않았습니다.`);
   const row=resolveReference(t);if(!row?.compiled)throw Error(`${t} 함수의 식을 확인하세요.`);
   for(const key of row.compiled.params)params.add(key);
   left={op:'reference',name:t,a:argument,row};
  }
  else if(Object.hasOwn(constants,t))left={op:'num',value:constants[t],symbol:t};
  else if(t&&/^\d|^\./.test(t))left={op:'num',value:Number(t),literal:t};
  else if(t&&/^(?:[a-zA-Zθφ]|[A-Za-z]_\d{1,8})$/.test(t)){if(t==='y'&&independent!=='y')throw Error('오른쪽 식은 독립변수와 매개변수로 써 주세요.');if(independent!=='x'&&t==='x')throw Error(`입력 변수가 ${independent}입니다. x 대신 ${independent}로 입력하세요.`);if(t!==independent)params.add(t);left={op:'var',name:t===independent?'x':t};}
  else throw Error('숫자, x, 매개변수 또는 괄호가 필요합니다.');
  while(at<tokens.length){if(tokens[at]==='!'){at++;left={op:'factorial',a:left};continue;}const next=tokens[at],implicit=isStart(next);const op=implicit?'*':next;const prec={'+':10,'-':10,'*':20,'/':20,'^':30}[op];if(prec===undefined||prec<min)break;if(!implicit)at++;const right=expr(op==='^'?prec:prec+1,depth+1);left={op,a:left,b:right};}
  return left;
 }
 const ast=expr();if(at!==tokens.length)throw Error('괄호 또는 연산자 위치를 확인해 주세요.');
 let evaluationBudget=0;
 function evaluate(n,x,p){if(--evaluationBudget<0)return NaN;switch(n.op){case'num':return n.value;case'var':return n.name==='x'?x:p[n.name];case'neg':return-evaluate(n.a,x,p);case'pos':return evaluate(n.a,x,p);case'factorial':{const v=evaluate(n.a,x,p);if(!Number.isInteger(v)||v<0||v>170)return NaN;let r=1;for(let i=2;i<=v;i++)r*=i;return r;}case'diff':return numericalDerivative(z=>evaluate(n.a,z,p),x);case'integral':return numericalIntegral(z=>evaluate(n.a,z,p),evaluate(n.b,x,p),evaluate(n.c,x,p));case'reference':return valueAt(n.row,evaluate(n.a,x,p),p);case'call':return functions[n.name](evaluate(n.a,x,p));default:{const a=evaluate(n.a,x,p),b=evaluate(n.b,x,p);switch(n.op){case'+':return a+b;case'-':return a-b;case'*':return a*b;case'/':return a/b;case'^':return a**b;}}}}
 return {ast,params:[...params].sort(),evaluate:(x,p={})=>{evaluationBudget=50000;const v=evaluate(ast,x,p);return Number.isFinite(v)?v:NaN;}};
}
export function polynomial(n,p){
 if(['reference','diff','integral'].includes(n.op))return null;
 if(n.op==='num')return[n.value];
 if(n.op==='var')return n.name==='x'?[0,1]:[p[n.name]];
 const a=n.a&&polynomial(n.a,p),b=n.b&&polynomial(n.b,p);
 if(!a||a.some(v=>!Number.isFinite(v)))return null;
 if(n.op==='neg'||n.op==='pos')return a.map(v=>v*(n.op==='neg'?-1:1));
 if(n.op==='call'||!b)return null;
 if(n.op==='+'||n.op==='-')return Array.from({length:Math.max(a.length,b.length)},(_,i)=>(a[i]||0)+(n.op==='+'?1:-1)*(b[i]||0));
 const mul=(a,b)=>{const c=Array(a.length+b.length-1).fill(0);a.forEach((v,i)=>b.forEach((w,j)=>c[i+j]+=v*w));return c;};
 if(n.op==='*')return a.length+b.length>14?null:mul(a,b);
 if(n.op==='/')return b.length===1&&b[0]!==0?a.map(v=>v/b[0]):null;
 if(n.op==='^'&&b.length===1&&Number.isInteger(b[0])&&b[0]>=0&&b[0]<=8){let c=[1];for(let i=0;i<b[0];i++){c=mul(c,a);if(c.length>13)return null;}return c;}
 return null;
}
export const valueAt=(row,x,p)=>x>=row.min&&x<=row.max?row.compiled.evaluate(x,p):NaN;
export function solveDrag(fn,p,key,x,target,min,max){
 let v=p[key];for(let i=0;i<12;i++){const h=1e-4*Math.max(1,Math.abs(v)),base=fn(x,{...p,[key]:v}),d=(fn(x,{...p,[key]:v+h})-fn(x,{...p,[key]:v-h}))/(2*h);if(!Number.isFinite(d)||Math.abs(d)<1e-8)return null;const next=Math.max(min,Math.min(max,v+Math.max(-1,Math.min(1,(target-base)/d))));if(Math.abs(next-v)<1e-8)break;v=next;}
 return Number.isFinite(v)&&Math.abs(fn(x,{...p,[key]:v})-target)<1e-5?v:null;
}

