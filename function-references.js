import {compile} from './engine.js';
import {readRowDomain} from './formula-domain.js';
import {compileModule,validModuleName} from './exploration-modules.js';
// A restored row is data, not an editor object. Recompile formulas separately.
export function variableName(raw, fallback='x') {
 return typeof raw==='string' && /^[A-Za-zθφ]$/.test(raw) && raw!=='e' ? raw : fallback;
}
export function parameterName(raw, fallback='t') {
 return typeof raw==='string' && /^[A-Za-z]_\d{1,8}$/.test(raw) ? raw : variableName(raw,fallback);
}
export function restoredFields(r) {
 const name=typeof r.name==='string' && (validModuleName(r.name)||/^f\d{1,8}$/.test(r.name)) ? r.name : undefined;
 return {
  name, independent:variableName(r.independent),
  visible:r.visible!==false, probe:Number.isFinite(r.probe)?r.probe:1,
  dragParam:parameterName(r.dragParam,''),
  min:Number.isFinite(r.min)?r.min:-Infinity, max:Number.isFinite(r.max)?r.max:Infinity,
  domainInput:typeof r.domainInput==='string'?r.domainInput:undefined
 };
}
// Base functions and attached modules share one dependency graph.
export function compileWorkspace(rows,modules=[]){
 let next=Math.max(0,...rows.map(row=>Number(row.name?.slice(1))||0));
 for(const row of rows)if(!row.name)row.name='f'+(++next);
 const names=new Map(),duplicates=new Set(),visiting=new Set(),done=new Set();
 const moduleRows=modules.map(module=>({id:module.id,name:module.name,independent:module.type==='tangent'?'x':module.parameter,module,min:-Infinity,max:Infinity,visible:module.visible,color:module.color}));
 const all=[...rows,...moduleRows],byId=new Map(all.map(row=>[row.id,row]));
 function register(name,row){if(names.has(name)&&names.get(name)!==row)duplicates.add(name);else names.set(name,row);}
 for(const row of rows){
  const declaration=row.text.match(/^\s*([A-Za-z][A-Za-z0-9_]*)\s*\(\s*([A-Za-zθφ])\s*\)\s*=/);
  row.alias=declaration&&declaration[1]!==row.name?declaration[1]:null;
  if(declaration)row.independent=declaration[2];
  register(row.name,row);if(row.alias)register(row.alias,row);
 }
 for(const row of moduleRows)register(row.name,row);
 function resolve(name){const dependency=names.get(name);if(!dependency)throw Error(`${name} 함수가 정의되지 않았습니다.`);if(duplicates.has(name))throw Error(`${name} 함수 이름이 중복됩니다.`);return visit(dependency);}
 resolve.has=name=>names.has(name);
 function visit(row){
  if(visiting.has(row))throw Error('함수와 모듈이 서로를 순환 참조하고 있습니다.');
  if(done.has(row)){if(!row.compiled)throw Error(row.error);return row;}
  visiting.add(row);row.compiled=null;row.error='';if(!row.module)readRowDomain(row);else row.domainError=false;
  try{
   if(duplicates.has(row.name)||duplicates.has(row.alias))throw Error(`${row.alias||row.name} 함수 이름이 중복됩니다.`);
   if(row.domainError)throw Error(row.domainMessage);
   if(row.module){row.compiled=compileModule(row,resolve,id=>byId.get(id));if(row.compiled.areaVariable)row.independent=row.compiled.areaVariable;}
   else{
    const declaration=row.text.match(/^\s*(f\d+)\s*\(\s*[A-Za-zθφ]\s*\)\s*=/);
    if(row.alias&&!validModuleName(row.alias)&&!/^f\d+$/.test(row.alias))throw Error('사용할 수 없는 함수 이름입니다.');
    row.compiled=compile(row.text,row.independent||'x',resolve);
   }
  }catch(error){row.error=error.message;throw error;}
  finally{visiting.delete(row);done.add(row);}
  return row;
 }
 for(const row of all)try{visit(row);}catch{}
 return{rows,moduleRows};
}
export const compileRows=rows=>compileWorkspace(rows).rows;
