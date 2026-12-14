// 그래프 평행이동: 식의 계수·상수를 직접 바꿔 (h,k)만큼 옮긴다. x→x−h, y→y−k.
const fnNames='asinh|acosh|atanh|acsch|asech|acoth|asin|acos|atan|acsc|asec|acot|sinh|cosh|tanh|csch|sech|coth|sqrt|sin|cos|tan|csc|sec|cot|abs|exp|log|ln|pi|diff|integral';
const tokenPattern=new RegExp('^\\s+|^(?:\\d+\\.?\\d*|\\.\\d+)|^\\\\[A-Za-z]+|^[A-Za-z][A-Za-z0-9_]*(?=\\s*\\()|^[A-Za-z]_\\d{1,8}(?!\\d)|^(?:'+fnNames+')|^[\\s\\S]');
function tokenize(text){const out=[];let pos=0;while(pos<text.length){const m=text.slice(pos).match(tokenPattern);out.push(m[0]);pos+=m[0].length;}return out;}
const isNum=t=>/^(?:\d+\.?\d*|\.\d+)$/.test(t),open=t=>t==='('||t==='{',close=t=>t===')'||t==='}',blank=t=>/^\s+$/.test(t);
export function formatNumber(v){if(Math.abs(v)<1e-9)return '0';const r=Math.round(v);if(Math.abs(v-r)<1e-9)return String(r);for(let d=2;d<=12;d++){const n=Math.round(v*d);if(Math.abs(v*d-n)<1e-9)return `${n}/${d}`;}return String(+v.toFixed(3));}
const signed=v=>(v<0?'-':'+')+formatNumber(Math.abs(v));
// 공백을 뺀 토큰 위치 목록
function solid(tokens){return tokens.map((t,i)=>[t,i]).filter(([t])=>!blank(t));}
// 상수 읽기: num 또는 num/num (solid 인덱스 j부터). [값, 길이]
function readConst(s,j){if(!s[j]||!isNum(s[j][0]))return null;if(s[j+1]?.[0]==='/'&&s[j+2]&&isNum(s[j+2][0])&&!['^','('].includes(s[j+3]?.[0]))return [+s[j][0]/+s[j+2][0],3];if(['^','/'].includes(s[j+1]?.[0]))return null;return [+s[j][0],1];}
// 한 변수 v를 v−h로 바꾼다. 괄호 안이 (계수)v±상수 꼴이면 상수만 고친다.
function shiftVar(text,v,h){if(!h)return text;const tokens=tokenize(text);const s=solid(tokens);const out=tokens.slice();const done=new Set();
 for(let j=0;j<s.length;j++){const [t,i]=s[j];if(t!==v||done.has(i))continue;
  // 그룹 경계: 바로 앞이 여는 괄호(또는 맨 앞) — [−]? [num [*]]? v [±const]? 다음이 닫는 괄호(또는 맨 끝)
  let k=j-1,coef=1,coefStart=j;if(s[k]?.[0]==='*'&&s[k-1]&&isNum(s[k-1][0])){coef=+s[k-1][0];coefStart=k-1;k-=2;}else if(s[k]&&isNum(s[k][0])&&s[k-1]?.[0]!=='/'&&s[k-1]?.[0]!=='^'){coef=+s[k][0];coefStart=k;k-=1;}
  if(s[k]?.[0]==='-'&&(k===0||open(s[k-1][0]))){coef=-coef;coefStart=k;k-=1;}
  const leftOk=k<0||open(s[k][0]);
  let m=j+1,c=0,end=j;if((s[m]?.[0]==='+'||s[m]?.[0]==='-')){const r=readConst(s,m+1);if(r){c=(s[m][0]==='-'?-1:1)*r[0];end=m+r[1];}}
  const rightOk=end+1>=s.length||close(s[end+1][0]);
  if(leftOk&&rightOk&&s[end+1]?.[0]!=='^'){const nc=c-coef*h;const head=tokens.slice(s[coefStart][1],i).join('');
   for(let q=coefStart;q<=end;q++)out[s[q][1]]='';out[s[coefStart][1]]=head+v+(Math.abs(nc)<1e-9?'':signed(nc));continue;}
  out[i]=`(${v}${signed(-h)})`;}
 return out.join('').replace(new RegExp('(^|[^A-Za-z0-9_\\\\])\\(\\s*'+v+'\\s*\\)','g'),'$1'+v);}
// 맨 바깥의 마지막 상수항에 k를 더한다(없으면 덧붙임).
function shiftConst(rhs,k){if(!k)return rhs;const tokens=tokenize(rhs),s=solid(tokens);let depth=0;const top=[];for(const e of s){if(open(e[0]))depth++;else if(close(e[0]))depth--;else if(depth===0)top.push(e);if(open(e[0])||close(e[0]))if(depth===0||depth===1&&open(e[0]))top.push(e);}
 const n=s.length;let val=null,from=null;
 const tryAt=(j,len,v)=>{if(j+len!==n)return false;const before=s[j-1]?.[0];if(j===0){val=v;from=j;return true;}if((before==='+'||before==='-')){const bb=s[j-2]?.[0];if(j-1===0||(bb&&!['^','*','/','('].includes(bb)&&!open(bb))){val=(before==='-'?-1:1)*v;from=j-1;return true;}}return false;};
 if(n>=3&&isNum(s[n-1][0])&&s[n-2][0]==='/'&&isNum(s[n-3][0]))tryAt(n-3,3,+s[n-3][0]/+s[n-1][0]);
 if(from===null&&n>=1&&isNum(s[n-1][0])&&!['/','^','*'].includes(s[n-2]?.[0]))tryAt(n-1,1,+s[n-1][0]);
 if(from!==null){const nv=val+k;const keep=tokens.slice(0,s[from][1]).join('');if(from===0)return formatNumber(nv);return keep.replace(/\s+$/,'')+(Math.abs(nv)<1e-9?'':signed(nv));}
 return rhs.replace(/\s+$/,'')+signed(k);}
// 식 전체를 (h,k)만큼 평행이동한 새 식. 지원하지 않으면 null.
export function translateText(text,h,k,v='x'){
 const m=text.match(/^\s*((?:y|[A-Za-z][A-Za-z0-9_]*\(\s*[A-Za-zθφ]\s*\))\s*=)([\s\S]*)$/);
 if(m){let rhs=shiftVar(m[2].trim(),v,h);rhs=shiftConst(rhs,k);return m[1]+rhs;}
 if(text.includes('=')){const [l,r]=text.split('=');if(r===undefined||text.split('=').length!==2)return null;const f=s=>shiftVar(shiftVar(s,v,h),'y',k);return f(l)+'='+f(r);}
 let rhs=shiftVar(text.trim(),v,h);return shiftConst(rhs,k);}
