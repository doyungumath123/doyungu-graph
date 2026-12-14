// A trailing domain constraint is distinct from legacy braces used for grouping.
export function splitFormulaDomain(source,variable='x'){
 const m=/\{([^{}]*)\}\s*$/.exec(source);
 if(!m||!/[≤<>]/.test(m[1])){
  if(/[≤<>]/.test(source))throw Error('정의역을 식 끝에 {−2 ≤ '+variable+' ≤ 3} 형태로 입력하세요.');
  return{expression:source,min:-Infinity,max:Infinity,suffix:''};
 }
 const body=m[1].trim().replaceAll('−','-').replaceAll('<=','≤');
 if(/[<>]/.test(body))throw Error('정의역 경계는 ≤만 지원합니다.');
 const parts=body.split('≤').map(t=>t.trim()),at=parts.indexOf(variable);
 const num=t=>{if(t==='∞'||t==='+∞')return Infinity;if(t==='-∞')return -Infinity;if(/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(t)&&Number.isFinite(+t))return +t;throw Error('정의역 경계에 수 또는 ∞를 입력하세요.');};
 let min=-Infinity,max=Infinity;
 if(parts.length===3&&at===1){min=num(parts[0]);max=num(parts[2]);}
 else if(parts.length===2&&at===0)max=num(parts[1]);
 else if(parts.length===2&&at===1)min=num(parts[0]);
 else throw Error('정의역을 '+variable+' 변수와 ≤로 입력하세요.');
 if(min>max||min===Infinity||max===-Infinity)throw Error('정의역의 시작은 끝보다 작거나 같아야 합니다.');
 return{expression:source.slice(0,m.index).trimEnd(),min,max,suffix:m[0].trim()};
}
export function legacyDomain(min,max,variable='x'){
 if(min==null)min=-Infinity;if(max==null)max=Infinity;
 if(!Number.isFinite(min)&&!Number.isFinite(max))return '';
 const lo=Number.isFinite(min)?min:'−∞',hi=Number.isFinite(max)?max:'∞';
 return lo+' ≤ '+variable+' ≤ '+hi;
}
export function readRowDomain(row){
 try{
  const variable=row.independent||'x';
  if(row.domainInput==null)row.domainInput=legacyDomain(row.min,row.max,variable);
  const input=String(row.domainInput).trim(),p=input?splitFormulaDomain('{'+input+'}',variable):{min:-Infinity,max:Infinity,suffix:''};
  if(input&&!p.suffix)throw Error('정의역은 −2 ≤ '+variable+' ≤ 3 형식으로 입력하세요.');
  row.min=p.min;row.max=p.max;row.domainSuffix=input?'{'+input+'}':'';row.domainError=false;row.domainMessage='';
 }catch(e){row.min=row.max=NaN;row.domainSuffix='';row.domainError=true;row.domainMessage=e.message;}
}
