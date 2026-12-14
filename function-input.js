import {compile} from './engine.js';
export function substitutionRow(rows,source,argument){
 if(!argument.trim())throw Error('문자 또는 대입할 식을 입력하세요.');
 const resolve=name=>{const row=rows.find(row=>row.name===name||row.alias===name);if(!row?.compiled)throw Error(`${name} 함수가 정의되지 않았습니다.`);return row;};resolve.has=name=>rows.some(row=>row.name===name||row.alias===name);
 const parsed=compile(argument,'x',resolve),variables=[];
 const walk=n=>{if(n.op==='var'&&!variables.includes(n.name))variables.push(n.name);for(const key of ['a','b','c'])if(n[key])walk(n[key]);};walk(parsed.ast);
 const independent=variables.includes('x')?'x':variables[0]||'x';
 return{text:`y=${source.alias||source.name}(${argument})`,independent};
}
