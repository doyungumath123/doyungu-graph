import {contactAt,tangentCriteria} from './point-tangent.js';
import {translateText,formatNumber as shiftNumber} from './translate.js';
import {substitutionRow} from './function-input.js';
import {explorationModes} from './exploration-modes.js';
import {derivativeRow} from './derivative.js';
import {compileWorkspace,restoredFields,parameterName,variableName} from './function-references.js';
import {createExplorationModule,validModuleName,isSideDerivative} from './exploration-modules.js';
import {ModulesUI} from './modules-ui.js';
import {compile,valueAt} from './engine.js';
import {intersections,extrema} from './analysis.js';
import {Plot,fmt,bindParameterRange} from './plot.js';
import {sliderContact} from './tangency.js';
import {escapeMathText,toMathML,expressionMath,functionSymbol,mathFunctionPicker} from './math-display.js';
import {createKeypad} from './keypad.js';
import {createStructuralEditor} from './structural-editor.js';
import {readRowDomain,legacyDomain,splitFormulaDomain} from './formula-domain.js';
import {fitTangency} from './tangency.js';
import {findControl,panelDocuments,attachPanelButtons} from './panels.js';
import {composition,namedMath,parameterIntersections,sampleLevelFunction,explicitLevelExpressions} from './function-lab.js';
import {compileWindow,evaluateWindow,sampleWindowMaximum} from './window-maximum.js';
import {intersectionPolygon,sampleAreaFunction,solveAreaParameter,chooseAreaRoot} from './polygon-area.js';
const $=findControl;
const examples=Object.fromEntries(explorationModes.map(mode=>[mode.key,mode.rows]));
for(const mode of explorationModes)$('#examples').append(domOption(mode));
function domOption(mode){const option=document.createElement('option');option.value=mode.key;option.textContent=mode.label;return option;}
let state={rows:[],values:{},ranges:{},modules:[]},history=[],sequence=0,analysisTimer;
const rowViews=new Map();
let moduleRows=[],modulesUI=null;
let labCurves=[],labCacheKey='',labCurrent=null,windowFunctions=null;
let graphLayoutMode='',fitRequested=false,wasDual=false,mainBeforeDual=null;
const defaults={a:1,b:0,c:0,k:1,t:0};
const notify=text=>$('#status').textContent=text;
const dom=(tag,attrs={},text)=>{const n=document.createElement(tag);for(const[k,v]of Object.entries(attrs)){if(k==='class')n.className=v;else n.setAttribute(k,v);}if(text!==undefined)n.textContent=text;return n;};
const snapshot=()=>JSON.stringify({ink:plot.ink||[],rows:state.rows.map(({id,text,domainInput,min,max,visible,color,dragParam,probe,independent,name})=>({id,name,text,domainInput,min:Number.isFinite(min)?min:null,max:Number.isFinite(max)?max:null,visible,color,dragParam,probe,independent})),values:state.values,ranges:state.ranges,modules:state.modules,sideDerivativeX:state.sideDerivativeX,mode:state.mode,lab:state.lab,labSettings:state.labSettings});
function checkpoint(){const s=snapshot();if(history.at(-1)!==s)history.push(s);if(history.length>40)history.shift();$('#undo').disabled=!history.length;}
function parseRow(row){row.compiled=null;row.error='';readRowDomain(row);if(row.domainError){row.error=row.domainMessage;return;}try{row.compiled=compile(row.text,row.independent||'x');}catch(e){row.error=e.message;}}
function makeRow(text,color=sequence%4){const r={id:'f'+(++sequence),text,min:-Infinity,max:Infinity,visible:true,color,probe:1};parseRow(r);return r;}
function extract(){
 const attached=[...(state.modules||[])];
 if(state.lab==='composition'&&state.rows.length>=2)attached.push({...createExplorationModule('custom',state.rows,attached,'legacy-composition'),name:'h',expression:`${state.rows[0].name||'f1'}(${state.rows[1].name||'f2'}(t))`,visible:false});
 moduleRows=compileWorkspace(state.rows,attached).moduleRows;for(const update of rowViews.values())update();const keys=new Set([...state.rows,...moduleRows].flatMap(r=>r.compiled?.params||[]));
 for(const row of moduleRows){const m=row.module;if(m.type==='curve-area'){if(row.areaPreview?.input)keys.add(row.areaPreview.input);}else if(!isSideDerivative(m.type)&&!(m.type==='distance'&&m.mode==='linked')&&/^[a-zA-Zθφ]$/.test(m.parameter)&&!["x","y","e"].includes(m.parameter))keys.add(m.parameter);}
 if(isWindowMode()){try{const window=compileWindow($('#windowLeft').value,$('#windowRight').value);for(const key of [...window.left.params,...window.right.params])keys.add(key);}catch{}}if(state.mode==='tangent')keys.add('t');for(const key of keys){if(!Object.hasOwn(state.values,key))state.values[key]=defaults[key]??1;if(!state.ranges[key])state.ranges[key]={min:-20,max:20,step:.01};}for(const key of Object.keys(state.values))if([...state.rows,...moduleRows].every(row=>row.compiled)&&!keys.has(key)){delete state.values[key];delete state.ranges[key];}}
const plot=new Plot($('#graph'),()=>getPlotState(isDualMode()?'source':undefined),(changes,start,end)=>{if(start)checkpoint();if(changes){Object.assign(state.values,changes);syncValues();redrawPlots();scheduleAnalysis();}if(end)analyze();},notify);
plot.onViewport=range=>modulesUI?.updateOverlayRange(range);
// 그래프 위 필기: 펜(색 3가지)·지우개·전체 지우기. 실험 저장 시 필기도 이 브라우저에 저장된다.
{const bar=document.querySelector('#sourcePane .plot-toolbar');if(bar){
 const box=document.createElement('div');box.className='ink-tools';box.setAttribute('role','toolbar');box.setAttribute('aria-label','그래프 위 필기');
 const mk=(label,title,fn,extra='')=>{const b=document.createElement('button');b.type='button';b.className='ink-btn '+extra;b.innerHTML=label;b.title=title;b.setAttribute('aria-label',title);b.onclick=fn;box.append(b);return b;};
 const pen=mk('✏️ 그리기','그래프 위에 그리기',()=>setMode(plot.inkMode==='pen'?false:'pen'));
 const NAMES={'#d62828':'빨강','#f77f00':'주황','#f2c400':'노랑','#2a9d4b':'초록','#17664d':'진초록','#0ea5b7':'청록','#1d4ed8':'파랑','#6d28d9':'보라','#db2777':'분홍','#8b5a2b':'갈색','#6b7280':'회색','#111111':'검정'};
 const colors=Object.keys(NAMES).map(c=>{const b=mk('',NAMES[c]+' 펜',()=>{plot.inkColor=c;setMode('pen');},'ink-swatch');b.style.background=c;b.dataset.color=c;return b;});
 // 목록에 없는 색: 직접 고르기
 const custom=document.createElement('input');custom.type='color';custom.value='#ff00aa';custom.className='ink-custom';custom.title='다른 색 고르기';custom.setAttribute('aria-label','다른 색 고르기');custom.oninput=()=>{plot.inkColor=custom.value;setMode('pen');};box.append(custom);
 const eraser=mk('지우개','필기 지우개(선을 문질러 지우기)',()=>setMode(plot.inkMode==='erase'?false:'erase'));
 mk('전체 지우기','필기 모두 지우기',()=>{if(!(plot.ink||[]).length)return;plot.ink=[];plot.draw();inkChanged();});
 plot.inkColor='#d62828';
 function setMode(m){plot.inkMode=m;pen.setAttribute('aria-pressed',String(m==='pen'));eraser.setAttribute('aria-pressed',String(m==='erase'));for(const b of colors)b.classList.toggle('on',m==='pen'&&plot.inkColor===b.dataset.color);custom.classList.toggle('on',m==='pen'&&!colors.some(b=>b.dataset.color===plot.inkColor));document.body.classList.toggle('inking',!!m);}
 setMode(false);bar.append(box);
}}
function inkChanged(){}
plot.onInk=()=>inkChanged();
let translateBase=null;
plot.onTranslate=(id,h,k,phase)=>{const row=state.rows.find(r=>r.id===id);if(!row)return;
 if(phase==='start'){checkpoint();translateBase={id,text:row.text};notify('그래프를 끌어서 옮기세요. 손을 떼면 계수·상수가 바뀝니다.');return;}
 if(!translateBase||translateBase.id!==id)return;let next=translateText(translateBase.text,h,k,row.independent||'x');
 const apply=text=>{const input=document.getElementById(id);if(input){input.value=text;input.dispatchEvent(new Event('input',{bubbles:true}));}else{row.text=text;parseRow(row);refresh();}};
 if(next===null){if(phase==='end'){translateBase=null;notify('이 식은 끌어서 옮길 수 없습니다.');}return;}
 apply(next);if(phase==='end'){if(row.error){apply(translateBase.text);notify('이동한 식을 만들 수 없어 원래대로 되돌렸습니다.');}else notify(h||k?`x축 방향으로 ${shiftNumber(h)}, y축 방향으로 ${shiftNumber(k)}만큼 평행이동했습니다.`:'');translateBase=null;}};
const resultPlot=new Plot($('#derivedGraph'),()=>getPlotState('result'),()=>{},notify,{windowLabel:'#derivedWindowLabel'});resultPlot.xName='t';
function isWindowMode(){return ['maximum','minimum'].includes(state.lab);}
function windowTitle(){return state.lab==='minimum'?'최솟값':'최댓값';}
function isDualMode(){return['level','maximum','minimum'].includes(state.lab);}
function syncGraphLayout(){
 const dual=isDualMode();$('#workspace').classList.toggle('dual-graphs',dual);$('#derivedPane').hidden=!dual;
 $('#derivedPlotTitle').textContent=state.lab==='level'?'교점 개수 함수 h(t)':`구간 내 ${windowTitle()} 함수 h(t)`;
 $('#levelSourceView').parentElement.hidden=dual;
 if(dual&&!wasDual)mainBeforeDual={...plot.view};if(!dual&&wasDual&&mainBeforeDual)plot.view={...mainBeforeDual};
 if(dual&&graphLayoutMode!==state.lab)fitRequested=true;graphLayoutMode=state.lab;wasDual=dual;
}
function fitResultView(){
 const s=state.labSettings||labSettings(),box=$('#derivedPlot').getBoundingClientRect(),values=labCurves.flatMap(r=>(r.samples||[]).map(p=>p.y)).filter(Number.isFinite);if(!box.width||!box.height)return;
 const lo=values.length?Math.min(...values):0,hi=values.length?Math.max(...values):2,span=Math.max(2,hi-lo),width=Math.max(1,s.tMax-s.tMin);
 resultPlot.view={cx:(s.tMin+s.tMax)/2,cy:(lo+hi)/2,scale:Math.max(.01,Math.min(160,box.width/(width*1.15),box.height/(span*1.3)))};
}
function redrawPlots(){updatePointTangent();modulesUI?.update();if(state.lab==='level')updateLab();renderParams();if(followDerivativeOnEdit){followDerivativeOnEdit=false;const point=modulesUI?.derivativePoints()[0];if(point&&plot.w&&plot.h&&Math.abs(point.x)<1e12&&Math.abs(point.y)<1e12){const hit=plot.screen(point.x,point.y);if(hit.x<20||hit.x>plot.w-20)plot.view.cx=point.x;if(hit.y<20||hit.y>plot.h-20)plot.view.cy=point.y;}}if(isDualMode()&&fitRequested){const width=$('#plot').getBoundingClientRect().width;plot.view={cx:0,cy:0,scale:Math.max(8,Math.min(52,width/14))};fitResultView();fitRequested=false;}const band=modulesUI?.sourceAnnotations().band;if(band)plot.windowBand=band;plot.draw();if(isDualMode())resultPlot.draw();modulesUI?.draw();}
function restore(data){plot.ink=Array.isArray(data.ink)?data.ink.filter(st=>st&&Array.isArray(st.p)&&st.p.length&&st.p.length<=1500&&st.p.every(pt=>Array.isArray(pt)&&pt.length===2&&pt.every(Number.isFinite))).slice(0,300).map(st=>({c:/^#[0-9a-fA-F]{3,8}$/.test(st.c||'')?st.c:'#d62828',w:Math.max(1,Math.min(12,Number(st.w)||3)),p:st.p,...(st.h?{h:1}:{})})):[];if(data.lab==='level')for(const r of data.rows){r.independent='x';r.text=r.text.replace(/^g\(\s*t\s*\)\s*=/,'g(x)=');}
 const ids=new Set();
 const rows=data.rows.map((r,i)=>{
  const color=Number.isInteger(r.color)&&r.color>=0&&r.color<8?r.color:i%4;
  const row={...makeRow(typeof r.text==='string'?r.text:'',color),...restoredFields(r)};
  if(typeof r.id==='string' && /^f[1-9]\d{0,7}$/.test(r.id) && !ids.has(r.id)) {
   row.id=r.id;
   sequence=Math.max(sequence,Number(r.id.slice(1)));
  }
  ids.add(row.id);
  row.domainInput??=legacyDomain(row.min,row.max,row.independent);
  parseRow(row);
  return row;
 });
 state={rows,values:data.values||{},ranges:data.ranges||{},sideDerivativeX:Number.isFinite(data.sideDerivativeX)?data.sideDerivativeX:0,mode:data.mode||data.lab||'graph',lab:data.lab||'',modules:Array.isArray(data.modules)?data.modules.slice(0,8).map((module,i)=>({...module,parameter:variableName(module.parameter,'t'),id:/^module-[a-zA-Z0-9-]+$/.test(module.id)?module.id:'module-restored-'+i})):[],labSettings:{...data.labSettings,parameter:parameterName(data.labSettings?.parameter),areaKey:parameterName(data.labSettings?.areaKey,'')}};if(!Array.isArray(data.modules))seedModulePreset(state.lab,state.labSettings);applyLabSettings();extract();renderRows();renderParams();refresh();}
function loadExample(key,initial=false){
 if(!initial)checkpoint();const mode=explorationModes.find(mode=>mode.key===key)||explorationModes[0];
 state={mode:mode.key,rows:mode.rows.map((text,i)=>{const row=makeRow(text,i);if(mode.independent){row.independent=mode.independent;parseRow(row);}return row;}),values:{},ranges:{},modules:[],lab:mode.lab,labSettings:{view:key==='area'?'source':'result',kind:'count'}};
 seedModulePreset(key);applyLabSettings();extract();if(key==='composition')state.values.b=1;renderRows();renderParams();refresh();notify('');
}
function seedModulePreset(key,settings={}){
 const type={level:'count',maximum:'maximum',minimum:'minimum',parameter:'custom'}[key];if(!type)return;
 // Presets now create the same attachable modules used by any other workspace.
 state.lab='';compileWorkspace(state.rows);
 const m=createExplorationModule(type,state.rows,[],'module-preset');
 Object.assign(m,{parameter:settings.parameter||'t',tMin:settings.tMin??-5,tMax:settings.tMax??5,xMin:settings.xMin??-20,xMax:settings.xMax??20,left:settings.left||'t',right:settings.right||'t+2'});
 if(type==='custom')m.expression=`${state.rows[0]?.name||'f1'}(t)`;
 state.modules=[m];if(Number.isFinite(settings.t))state.values[m.parameter]=settings.t;
}
function rowError(row,container){container.textContent=row.domainError?row.domainMessage:row.error;}
const GRAPH_COLORS=8,COLOR_NAMES=['빨강','주황','노랑','초록','파랑','남색','보라','검정'];
function renderRows(){rowViews.clear();const host=$('#rows');host.replaceChildren();state.rows.forEach((row,index)=>{
 const item=dom('div',{class:`equation color-${row.color}`}),top=dom('div',{class:'equation-top'}),toggle=dom('input',{type:'checkbox','aria-label':`함수 ${index+1} 표시`});toggle.checked=row.visible;
 const label=dom('label',{for:row.id},['composition','level','maximum','minimum'].includes(state.lab)&&index<2?(index===0?'f(x)':row.independent==='t'?'g(t)':'g(x)'):`f${index+1}(x)`),remove=dom('button',{'aria-label':`함수 ${index+1} 삭제`,class:'remove'},'×'),input=dom('input',{id:row.id,class:'formula',type:'text',value:row.text,spellcheck:'false','aria-label':`함수 ${index+1} 수식`,placeholder:'y=sin(kx)'}),error=dom('p',{class:'error',id:row.id+'error'});input.dataset.independent=row.independent||'x';input.setAttribute('aria-describedby',error.id);
 const named=false;
 label.innerHTML=`<math xmlns="http://www.w3.org/1998/Math/MathML"><mrow>${functionSymbol(named?(index===0?'f':'g'):(row.alias||row.name))}<mo>(</mo><mi>${escapeMathText(variableName(row.independent))}</mi><mo>)</mo></mrow></math>`;
 const display=dom('button',{class:'math-expression','aria-label':`함수 ${index+1} 수식 편집: ${row.text}`}),editor=dom('details',{class:'formula-editor'}),summary=dom('summary',{},'수식 편집 · 키패드');const domainInput=dom('input',{type:'text',class:'formula-range-input','aria-label':'정의역 (비우면 모든 실수)',placeholder:'정의역 · 비우면 제한 없음',spellcheck:'false',value:row.domainInput||''});domainInput.setAttribute('aria-describedby',error.id);editor.append(summary,createStructuralEditor(input),createKeypad(input,{domainInput,compact:true}));editor.open=!!row.error;
 let identityEdited=false;function typeset(){input.dataset.independent=row.independent||'x';if(!identityEdited){if(nameField.ownerDocument.activeElement!==nameField)nameField.value=row.alias||row.name;variable.value=row.independent||'x';}label.innerHTML=`<math xmlns="http://www.w3.org/1998/Math/MathML"><mrow>${functionSymbol(named?(index===0?'f':'g'):(row.alias||row.name))}<mo>(</mo><mi>${escapeMathText(variableName(row.independent))}</mi><mo>)</mo></mrow></math>`;display.replaceChildren();display.setAttribute('aria-label',`함수 ${index+1} 수식 편집: ${row.text}`);if(row.compiled){display.innerHTML=namedMath(row.compiled.ast,row.alias||row.name,row.independent||'x');if(row.domainSuffix)display.append(dom('span',{class:'formula-domain-caption'},row.domainSuffix));}else display.textContent='수식을 완성해 주세요';}
 const identity=dom('div',{class:'function-identity'}),nameField=dom('input',{type:'text',value:row.alias||row.name,'aria-label':`함수 ${index+1} 이름`,maxlength:'16'}),variable=dom('input',{type:'text','aria-label':`함수 ${index+1} 입력 변수`,placeholder:'u, m, x^2',spellcheck:'false'});variable.value=row.independent||'x';identity.append(dom('span',{},'함수'),nameField,dom('span',{},'('),variable,dom('span',{},')'));editor.prepend(identity);
 function changeIdentity(){const name=nameField.value.trim();if(!validModuleName(name)&&!/^f\d+$/.test(name)){nameField.setCustomValidity('f2, g, h 등의 함수 이름을 입력하세요.');nameField.reportValidity();return;}nameField.setCustomValidity('');checkpoint();const before=row.independent||'x',after=variable.value.trim();if(!/^[A-Za-zθφ]$/.test(after)){try{const composed=substitutionRow(state.rows,row,after);if(state.rows.length>=8)throw Error('수식은 최대 8개까지 추가할 수 있습니다.');const added=makeRow(composed.text);added.independent=composed.independent;state.rows.push(added);extract();renderRows();renderParams();refresh();notify(`${name}(${after}) 그래프를 추가했습니다.`);}catch(error){variable.setCustomValidity(error.message);variable.reportValidity();}return;}if(after==='e'){variable.setCustomValidity('e는 자연상수입니다. 다른 문자를 입력하세요.');variable.reportValidity();return;}variable.setCustomValidity('');let rhs=row.text.replace(/^\s*(?:y|[A-Za-z]\w*\(\s*[A-Za-zθφ]\s*\))\s*=\s*/,'');if(before!==after)rhs=rhs.replace(/[A-Za-z]_(?:\d+|\(\d+\))|[A-Za-z_][A-Za-z0-9_]*(?=\s*\()|[A-Za-zθφ]/g,token=>token===before?after:token);if(before!==after&&row.domainInput)row.domainInput=row.domainInput.split(/(≤|<=)/).map(t=>t.trim()===before?(' '+after+' '):t).join('');row.independent=after;row.text=`${name}(${after})=${rhs}`;extract();renderRows();renderParams();refresh();}
 for(const field of [nameField,variable])field.addEventListener('input',()=>{identityEdited=true;});editor.addEventListener('toggle',()=>{if(editor.isConnected&&!editor.open&&identityEdited){changeIdentity();if(editor.isConnected)editor.open=true;}});
 const applyIdentity=dom('button',{type:'button'},'적용');identity.append(applyIdentity);applyIdentity.onclick=changeIdentity;for(const field of [nameField,variable])field.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();changeIdentity();}};
 display.onclick=()=>{editor.open=true;input.focus();};input.addEventListener('keydown',e=>{if(e.key==='Enter'&&!row.error&&!row.domainError){e.preventDefault();editor.open=false;display.focus();}if(e.key==='Escape'){editor.open=false;display.focus();}});typeset();
 const colorWrap=dom('div',{class:'color-pick-wrap'}),colorButton=dom('button',{type:'button',class:'color-pick','aria-label':`함수 ${index+1} 그래프 색 바꾸기`,'aria-haspopup':'true','aria-expanded':'false',title:'그래프 색'}),colorMenu=dom('div',{class:'color-menu',role:'group','aria-label':`함수 ${index+1} 그래프 색`});colorMenu.hidden=true;colorButton.append(dom('span',{class:'color-dot'}));function closeColor(){colorMenu.hidden=true;colorButton.setAttribute('aria-expanded','false');document.removeEventListener('pointerdown',outsideColor,true);}function outsideColor(e){if(!colorWrap.contains(e.target))closeColor();}for(let c=0;c<GRAPH_COLORS;c++){const sw=dom('button',{type:'button',class:`color-swatch color-${c}`,'aria-label':`${COLOR_NAMES[c]}`,'aria-pressed':String(row.color===c)});sw.onclick=()=>{if(row.color!==c){checkpoint();row.color=c;item.className=`equation color-${c}`;for(const s of colorMenu.children)s.setAttribute('aria-pressed',String(s===sw));refresh();}closeColor();colorButton.focus();};colorMenu.append(sw);}colorButton.onclick=()=>{if(colorMenu.hidden){colorMenu.hidden=false;colorButton.setAttribute('aria-expanded','true');document.addEventListener('pointerdown',outsideColor,true);}else closeColor();};colorWrap.addEventListener('keydown',e=>{if(e.key==='Escape'&&!colorMenu.hidden){e.stopPropagation();closeColor();colorButton.focus();}});colorWrap.append(colorButton,colorMenu);remove.disabled=['composition','level','maximum','minimum'].includes(state.lab);top.append(toggle,label,colorWrap,remove);item.append(top,display,editor);const drag=dom('div',{class:'drag-config'}),select=dom('select',{'aria-label':`함수 ${index+1} 드래그 매개변수`}),probe=dom('input',{type:'number',step:'any',value:row.probe,'aria-label':`함수 ${index+1} 조절점 x 위치`});
 function configure(){select.replaceChildren();for(const p of row.compiled?.params||[])select.append(dom('option',{value:p},p));if(row.dragParam&&row.compiled?.params.includes(row.dragParam))select.value=row.dragParam;row.dragParam=select.value;drag.hidden=row.independent==='t'||!row.compiled?.params.length||row.text.replace(/\s/g,'').replace(/^y=/,'')==='a(x-b)^2+c';}
 rowViews.set(row.id,()=>{typeset();configure();rowError(row,error);input.setAttribute('aria-invalid',!!row.error);});
 drag.append(dom('span',{},'점으로 조절'),select,dom('span',{},'x ='),probe);configure();item.append(drag,error);rowError(row,error);
 domainInput.addEventListener('focus',checkpoint);domainInput.addEventListener('input',()=>{row.domainInput=domainInput.value;input.dispatchEvent(new Event('input',{bubbles:true}));});
 input.addEventListener('focus',checkpoint);input.addEventListener('input',()=>{row.text=input.value;parseRow(row);typeset();input.setAttribute('aria-invalid',!!row.error&&!row.domainError);domainInput.setAttribute('aria-invalid',!!row.domainError);rowError(row,error);extract();configure();renderParams();refresh();});
 toggle.addEventListener('change',()=>{checkpoint();row.visible=toggle.checked;refresh();});remove.onclick=()=>{checkpoint();state.rows=state.rows.filter(r=>r!==row);extract();renderRows();renderParams();refresh();};select.onchange=()=>{row.dragParam=select.value;redrawPlots();};probe.oninput=()=>{if(probe.value!==''&&Number.isFinite(+probe.value)){row.probe=+probe.value;redrawPlots();}};host.append(item);
 });if(!state.rows.length)host.append(dom('p',{class:'hint'},'아직 수식이 없습니다. 수식을 추가해 탐구를 시작하세요.'));
 $('#add').disabled=(['composition','level','maximum','minimum'].includes(state.lab))||state.rows.length>=8;
}
function applyLabSettings(){
 const currentMode=explorationModes.find(mode=>mode.key===(state.mode||state.lab))||explorationModes[0];$('#openExplorationMenu').textContent=currentMode.label+' · 메뉴';document.querySelectorAll('[data-exploration]').forEach(button=>button.setAttribute('aria-current',String(button.dataset.exploration===currentMode.key)));
 $('#examples').value=explorationModes.some(mode=>mode.key===(state.mode||state.lab))?(state.mode||state.lab):'graph';
 const s=state.labSettings||{};s.kind='count';for(const[id,key,fallback]of [['#levelKind','kind','count'],['#levelXMin','xMin',-20],['#levelXMax','xMax',20],['#levelTMin','tMin',-5],['#levelTMax','tMax',5],['#levelTValue','t',1],['#windowLeft','left','t'],['#windowRight','right','t+2'],['#areaXMin','areaXMin',-20],['#areaXMax','areaXMax',20],['#areaMin','areaMin',-20],['#areaMax','areaMax',20],['#areaTarget','areaTarget',4]])$(id).value=s[key]??fallback;
 $('#levelT').min=$('#levelTMin').value;$('#levelT').max=$('#levelTMax').value;$('#levelT').value=$('#levelTValue').value;labCacheKey='';labCurves=[];labCurrent=null;if(plot.onPickX===twoCurvePick)plot.onPickX=null;plot.contactPoint=null;$('.two-curve-card').hidden=true;
}
function labSettings(){return{parameter:parameterName($('#levelParameter').value||state.labSettings?.parameter),kind:'count',xMin:+$('#levelXMin').value,xMax:+$('#levelXMax').value,tMin:+$('#levelTMin').value,tMax:+$('#levelTMax').value,t:+$('#levelTValue').value,left:$('#windowLeft').value,right:$('#windowRight').value,areaXMin:+$('#areaXMin').value,areaXMax:+$('#areaXMax').value,areaMin:+$('#areaMin').value,areaMax:+$('#areaMax').value,areaTarget:+$('#areaTarget').value,areaKey:$('#areaParam').value||state.labSettings?.areaKey||'',selectedVertices:state.labSettings?.selectedVertices??null,view:state.labSettings?.view||'result'};}
function getPlotState(viewOverride){const base=getBasePlotState(viewOverride);return viewOverride==='result'?base:{...base,curveArea:modulesUI?.sourceAnnotations().curveArea,sidedTangents:modulesUI?.derivativeTangents()||[],distanceSegments:modulesUI?.distanceSegments()||[],tangentHandle:modulesUI?.tangentHandle()||base.tangentHandle,rows:[...(modulesUI?.sourceRows(base.rows)||base.rows),...(modulesUI?.overlays()||[])],labPoints:[...(base.labPoints||[]),...(modulesUI?.sourceAnnotations().points||[]),...(modulesUI?.derivativePoints()||[])]};}
function getBasePlotState(viewOverride){
 if(state.mode==='tangent'){const source=state.rows[state.labSettings.tangentSource||0],r=tangentPresetResult||{defined:false};return{...state,rows:r.defined?[...state.rows,r.line]:state.rows,labPoints:r.defined?[{x:r.x,y:r.y}]:[],tangentHandle:r.defined&&state.labSettings.contactAxis!=='y'?{id:'tangent-contact',row:source,x:r.x,y:r.y,kind:'tangent-contact',key:'t',label:'접점 위치'}:null};}
 if(state.lab==='derivative')return{...state,rows:[...state.rows,...labCurves]};
 if(state.lab==='composition')return{...state,rows:[...state.rows,...labCurves]};
 if(state.lab==='area'){const s=state.labSettings||{},r=labCurrent;if(s.view==='source')return{...state,labPoints:r?.points||[]};return{...state,rows:labCurves,labPoints:r?.defined&&s.areaKey?[{x:state.values[s.areaKey],y:r.area}]:[]};}
 if(isWindowMode()){
  const s=state.labSettings||{},r=labCurrent;
  if((viewOverride||s.view)==='source'){const points=[];if(r?.defined){points.push({x:r.x,y:r.value});for(const x of [r.left,r.right]){const y=valueAt(state.rows[0],x,state.values);if(Number.isFinite(y))points.push({x,y});}}return{...state,labPoints:points};}
  return{...state,rows:labCurves,labPoints:r?.defined?[{x:s.t,y:r.value}]:[]};
 }
 if(state.lab==='level'){
  if((viewOverride||state.labSettings?.view)==='source'){
   return{...state,labPoints:labCurrent?.points||[]};
  }
  const kind=state.labSettings?.kind,t=state.labSettings?.t,points=[];
  if(labCurrent?.defined&&!labCurrent.coincident){if(kind==='x')labCurrent.roots.forEach(y=>points.push({x:t,y}));else if(kind==='count')points.push({x:t,y:labCurrent.roots.length,currentParameter:state.labSettings.parameter||'t'});else if(kind==='y'&&labCurrent.roots.length)points.push({x:t,y:labCurrent.level});}
  return{...state,rows:labCurves,labPoints:points};
 }
 return state;
}
function updateLab(){
 syncGraphLayout();
 if(state.lab!=='area')$('#areaValue').removeAttribute('data-value');
 const timeLab=['level','maximum','minimum'].includes(state.lab),derivedLab=['level','maximum','minimum','area'].includes(state.lab);$('.analysis-controls').hidden=derivedLab;$('.analysis-head>div').hidden=derivedLab;$('.analysis').hidden=derivedLab;
 $('#pickTangentPoint').disabled=$('#sourcePane').hidden;
 $('#functionLab').hidden=!state.lab;$('#compositionOptions').hidden=state.lab!=='composition';$('#levelOptions').hidden=!timeLab;$('#maximumOptions').hidden=!isWindowMode();$('#areaOptions').hidden=state.lab!=='area';$('#levelMeaning').hidden=state.lab!=='level';$('#levelSearch').hidden=state.lab!=='level';
 $('#levelSourceView').textContent=isWindowMode()?'구간과 f(x) 보기':'원래 교점 보기';$('#levelResultView').textContent=isWindowMode()?`${windowTitle()} h(t) 보기`:'h(t) 그래프 보기';
 plot.xName=state.rows.length&&state.rows.every(row=>(row.independent||'x')===(state.rows[0].independent||'x'))?(state.rows[0].independent||'x'):'x';plot.windowBand=null;plot.areaPolygon=null;
 if(!state.lab){labCurves=[];return;}
 if(state.lab==='derivative'){
  labCurves=state.rows.filter(row=>row.compiled&&row.visible&&!row.domainError).map(derivativeRow);
  $('#labTitle').textContent='함수와 도함수의 그래프';$('#labStatus').textContent='실선: 함수 · 점선: 도함수';
  $('#labFormula').innerHTML=labCurves.map(row=>`<math xmlns="http://www.w3.org/1998/Math/MathML" display="block"><mrow><msup><msub><mi>f</mi><mn>${escapeMathText(row.name.slice(1,-1))}</mn></msub><mo>′</mo></msup><mo>(</mo><mi>x</mi><mo>)</mo></mrow></math>`).join('');return;
 }
 if(state.lab==='parameter'){labCurves=[];$('#functionLab').hidden=true;return;}
 const formula=$('#labFormula'),status=$('#labStatus'),[f,g]=state.rows;$('#labTitle').textContent=state.lab==='composition'?'h(x) = f(g(x))':isWindowMode()?`구간 내 ${windowTitle()} 함수 h(t)`:'교점 개수 함수 h(t)';
 if(state.lab==='area'){updateArea();return;}
 if(isWindowMode()){resultPlot.xName='t';$('#levelRangeLabel').textContent='t 표시 구간';$('#levelCurrentLabel').textContent='현재 t';updateMaximum();return;}
 if(!f?.compiled||!g?.compiled||f.domainError||g.domainError){labCurves=[];formula.replaceChildren();status.textContent='f와 g의 식과 정의역을 확인하세요.';return;}
 if(state.lab==='composition'){
  const h=composition(f,g);labCurves=[h];formula.innerHTML=namedMath(h.compiled.ast,'h');status.textContent='';return;
 }
 const s=labSettings(),keys=[...new Set([...f.compiled.params,...g.compiled.params])].sort(),select=$('#levelParameter');
 select.replaceChildren();for(const key of keys)select.append(dom('option',{value:key},key));
 s.parameter=keys.includes(s.parameter)?s.parameter:keys.includes('t')?'t':keys[0]||'';select.value=s.parameter;state.labSettings=s;
 const variable=s.parameter||'t';resultPlot.xName=variable;$('#derivedPlotTitle').textContent=`교점 개수 함수 h(${variable})`;$('#labTitle').textContent=`교점 개수 함수 h(${variable})`;$('#levelRangeLabel').textContent=`${variable} 표시 구간`;$('#levelCurrentLabel').textContent=`현재 ${variable}`;
 if(!s.parameter){labCurves=[];labCurrent=null;formula.replaceChildren();status.textContent='수식에 매개변수를 넣으세요.';return;}
 s.t=state.values[s.parameter];if($('#levelTValue').ownerDocument.activeElement!==$('#levelTValue'))$('#levelTValue').value=s.t;
 if(['#levelXMin','#levelXMax','#levelTMin','#levelTMax','#levelTValue'].some(id=>$(id).value==='')||![s.xMin,s.xMax,s.tMin,s.tMax,s.t].every(Number.isFinite)||s.xMin>=s.xMax||s.tMin>=s.tMax||s.xMax-s.xMin>1e4||s.tMax-s.tMin>1e4){labCurves=[];status.textContent='유한한 구간을 입력하세요. 시작 < 끝, 길이 10000 이하입니다.';return;}
 $('#levelT').min=s.tMin;$('#levelT').max=s.tMax;$('#levelT').value=s.t;
 labCurrent=parameterIntersections(f,g,s.t,state.values,s.xMin,s.xMax,s.parameter);
 formula.replaceChildren();
 if(!s.kind){labCurves=[];status.textContent='h(t)가 교점의 x좌표, 개수, y좌표 중 무엇인지 먼저 선택하세요.';return;}
 const key=JSON.stringify([f.text,f.min,f.max,g.text,g.min,g.max,Object.fromEntries(Object.entries(state.values).filter(([key])=>key!==s.parameter)),s.parameter,s.kind,s.xMin,s.xMax,s.tMin,s.tMax]);
 let result;if(labCacheKey!==key){result=sampleLevelFunction(f,g,state.values,s);labCurves=result.series;labCacheKey=key;}
 formula.innerHTML=`<math xmlns="http://www.w3.org/1998/Math/MathML" display="block"><mrow><mi>h</mi><mo>(</mo><mi>${escapeMathText(variable)}</mi><mo>)</mo><mo>=</mo><mtext>교점 개수</mtext></mrow></math>`;
 const r=labCurrent;status.textContent=`${variable}=${fmt(s.t)}, `+(!r.defined?'정의되지 않음':r.coincident?`h(${variable})=∞`:`h(${variable})=${r.roots.length}`);

}
function updateMaximum(){
 const f=state.rows[0],s=labSettings(),status=$('#labStatus'),formula=$('#labFormula');state.labSettings=s;labCurrent=null;
 try{
  if(!f?.compiled||f.domainError)throw Error('f의 식과 정의역을 확인하세요.');
  if(f.compiled.params.includes('t'))throw Error('t는 움직이는 구간의 독립변수입니다. f의 매개변수에는 다른 문자를 사용하세요.');
  if(['#levelTMin','#levelTMax','#levelTValue'].some(id=>$(id).value==='')||![s.tMin,s.tMax,s.t].every(Number.isFinite)||s.tMin>=s.tMax||s.tMax-s.tMin>1e4)throw Error('t 구간은 시작 < 끝, 길이 10000 이하의 유한한 구간으로 입력하세요.');
  windowFunctions=compileWindow(s.left,s.right);$('#levelT').min=s.tMin;$('#levelT').max=s.tMax;$('#levelT').value=s.t;
  const key=JSON.stringify([state.lab,f.text,f.min,f.max,s.left,s.right,s.tMin,s.tMax,state.values]);
  if(labCacheKey!==key){labCurves=[sampleWindowMaximum(f,windowFunctions,state.values,s.tMin,s.tMax,state.lab)];labCacheKey=key;}
  labCurrent=evaluateWindow(f,windowFunctions,s.t,state.values,state.lab);
  formula.innerHTML=`<math xmlns="http://www.w3.org/1998/Math/MathML" display="block"><mrow><mi>h</mi><mo>(</mo><mi>t</mi><mo>)</mo><mo>=</mo><munder><mo>${state.lab==='minimum'?'min':'max'}</mo><mrow>${expressionMath(windowFunctions.left.ast,'t')}<mo>≤</mo><mi>x</mi><mo>≤</mo>${expressionMath(windowFunctions.right.ast,'t')}</mrow></munder><mi>f</mi><mo>(</mo><mi>x</mi><mo>)</mo></mrow></math>`;
  const r=labCurrent;status.textContent=`t=${fmt(s.t)}, [${fmt(r.left)}, ${fmt(r.right)}], `+(r.defined?`h(t)≈${fmt(r.value)}, x≈${fmt(r.x)}`:r.reason);
  if(Number.isFinite(r.left+r.right)&&r.left<=r.right)plot.windowBand=[r.left,r.right];
 }catch(e){labCurves=[];windowFunctions=null;formula.replaceChildren();status.textContent=e.message;}
}
function areaOptions(){const s=state.labSettings||{};return{xMin:s.areaXMin,xMax:s.areaXMax,selected:s.selectedVertices};}
function updateArea(){
 const s=labSettings(),status=$('#labStatus'),formula=$('#labFormula'),keys=[...new Set(state.rows.filter(r=>r.visible).flatMap(r=>r.compiled?.params||[]))].sort(),select=$('#areaParam');
 select.replaceChildren();for(const k of keys)select.append(dom('option',{value:k},k));select.value=keys.includes(s.areaKey)?s.areaKey:keys[0]||'';s.areaKey=select.value;state.labSettings=s;
 $('#labTitle').textContent='교점 도형 넓이 (볼록다각형)';plot.xName=s.view==='source'?'x':s.areaKey||'매개변수';labCurrent=null;
 try{
  if(['#areaXMin','#areaXMax','#areaMin','#areaMax'].some(id=>$(id).value==='')||![s.areaXMin,s.areaXMax,s.areaMin,s.areaMax].every(Number.isFinite)||s.areaXMin>=s.areaXMax||s.areaMin>=s.areaMax||s.areaXMax-s.areaXMin>1e4||s.areaMax-s.areaMin>1e4)throw Error('교점과 미지수의 탐색 구간은 시작 < 끝, 길이 10000 이하로 입력하세요.');
  const key=s.areaKey,r=intersectionPolygon(state.rows,state.values,areaOptions());labCurrent=r;
  $('#areaValue').disabled=!key;$('#solveArea').disabled=!key;$('#areaResultView').disabled=!key;
  if(key){const field=$('#areaValue');field.dataset.value=key;field.min=state.ranges[key].min;field.max=state.ranges[key].max;if(field.ownerDocument.activeElement!==field)field.value=fmt(state.values[key]);}
  const cache=JSON.stringify(['area',state.rows.map(r=>[r.text,r.min,r.max,r.visible]),Object.fromEntries(Object.entries(state.values).filter(([k])=>k!==key)),s.areaKey,s.areaXMin,s.areaXMax,s.areaMin,s.areaMax,s.selectedVertices]);
  if(cache!==labCacheKey){labCurves=key?[sampleAreaFunction(state.rows,state.values,areaOptions(),key,s.areaMin,s.areaMax)]:[];labCacheKey=cache;$('#areaSolutions').replaceChildren();}
  formula.innerHTML=r.defined?`<math xmlns="http://www.w3.org/1998/Math/MathML" display="block"><mrow><mi>A</mi>${key?`<mo>(</mo><mi>${escapeMathText(key)}</mi><mo>)</mo>`:''}<mo>≈</mo><mn>${fmt(r.area)}</mn></mrow></math>`:'';
  status.textContent=r.defined?`${key?key+'='+fmt(state.values[key])+', ':''}넓이≈${fmt(r.area)}, 꼭짓점 ${r.hull.length}개`:r.reason;
  if(s.view==='source'&&r.defined)plot.areaPolygon=r.hull;
  const vertices=$('#areaVertices');vertices.replaceChildren();for(const point of r.points.slice(0,80)){
   const label=dom('label',{class:'area-vertex'}),check=dom('input',{type:'checkbox','aria-label':`꼭짓점 ${point.pair} (${fmt(point.x)}, ${fmt(point.y)})`});check.checked=!s.selectedVertices||s.selectedVertices.includes(point.id);label.append(check,dom('span',{},`${point.pair}: (${fmt(point.x)}, ${fmt(point.y)})`));vertices.append(label);
   check.onchange=()=>{checkpoint();const ids=new Set(state.labSettings.selectedVertices||r.points.map(p=>p.id));if(check.checked)ids.add(point.id);else ids.delete(point.id);state.labSettings.selectedVertices=[...ids];labCacheKey='';updateLab();redrawPlots();scheduleAnalysis();};
  }
  if(r.points.length>80)vertices.append(dom('p',{class:'hint'},'교점 목록은 처음 80개만 표시합니다. 탐색 구간을 좁혀 주세요.'));
 }catch(e){labCurves=[];formula.replaceChildren();status.textContent=e.message;}
}
let stripSignature='',stripCards=new Map(),followDerivativeOnEdit=false;
function stripSpecs(){
 const specs=[],byKey=new Map(),base=new Set(state.rows.flatMap(row=>row.compiled?.params||[])),lab=state.labSettings||{};
 const tag=(key,label)=>{if(key){if(!byKey.has(key))byKey.set(key,[]);byKey.get(key).push(label);}};
 const axisY=state.mode==='tangent'&&lab.contactAxis==='y';
 if(state.mode==='tangent'&&!axisY)tag('t','접점 x');
 if(state.lab==='area')tag(lab.areaKey,'넓이');
 if(state.lab==='level')tag(lab.parameter,'교점 개수');
 if(isWindowMode())tag('t',state.lab==='maximum'?'최댓값':'최솟값');
 for(const m of state.modules){
  if(m.type==='curve-area')tag(moduleRows.find(row=>row.id===m.id)?.areaPreview?.input,'넓이 구간');
  else if(!isSideDerivative(m.type)&&(m.type!=='tangent'||m.contactAxis!=='y')&&!(m.type==='distance'&&m.mode==='linked'))tag(m.parameter,m.type==='tangent'?(m.name||'L')+' · 접점 x':m.type==='distance'?(m.name||'PQ')+' · 길이 (음수=왼쪽)':m.name||'특수함수');
 }
 const omitted=new Set(state.modules.filter(m=>m.type==='tangent'&&m.contactAxis==='y').map(m=>m.parameter));
 if(axisY)omitted.add('t');
 const setGeneric=(key,value)=>{
  if(!Number.isFinite(value))return;
  state.values[key]=value;
  if((isWindowMode()&&key==='t')||(state.lab==='level'&&key===state.labSettings.parameter)){
   $('#levelTValue').value=value;$('#levelT').value=value;
  }
 };
 for(const key of Object.keys(state.values).sort()){
  if(omitted.has(key)&&!base.has(key)&&!byKey.has(key))continue;
  const context=[...new Set(byKey.get(key)||[])],range=state.ranges[key]||{min:-20,max:20,step:.01};
  specs.push({id:key,key,label:key,context:context.join(' · '),range,value:state.values[key],set:v=>setGeneric(key,v)});
 }
 const aux=(id,title,context,range,s)=>specs.push({id,label:title,context,range,value:s.contactY,set:v=>{s.contactY=v;}});
 if(axisY)aux('preset-y','y','접점',state.ranges.t||{min:-20,max:20,step:.01},lab);
 for(const m of state.modules)if(m.type==='tangent'&&m.contactAxis==='y'&&m.visible!==false)aux(m.id+'-y','y',(m.name||'L')+' · 접점',state.ranges[m.parameter]||{min:-20,max:20,step:.01},m);
 if(state.modules.some(m=>isSideDerivative(m.type)&&m.visible!==false))specs.unshift({id:'one-sided-x',label:'기준점 x',context:'미분',range:{min:-20,max:20,step:.01},unbounded:true,value:state.sideDerivativeX??0,set:v=>{if(Number.isFinite(v)){state.sideDerivativeX=v;followDerivativeOnEdit=true;}}});
 return specs;
}
function snapGraphSlider(key,range,raw,previous,units){
 if(!key)return null;
 // Use the editable source curves in result-only views, and real analytic overlays when shown.
 const resultOnly=state.lab==='area'&&state.labSettings?.view!=='source';
 const sourceWindow=resultOnly?{min:state.labSettings.areaXMin,max:state.labSettings.areaXMax}:undefined;
 if(sourceWindow&&(!Number.isFinite(sourceWindow.min+sourceWindow.max)||sourceWindow.min>=sourceWindow.max))return null;
 const drawn=getPlotState(isDualMode()?'source':undefined).rows;
 const rows=[...new Map([...drawn,...state.rows].map(row=>[row.id,row])).values()];
 return sliderContact(rows,state.values,key,range,raw,previous,units,plot,sourceWindow);
}
function renderParams(){
 const host=$('#params'),specs=stripSpecs(),signature=JSON.stringify(specs.map(s=>[s.id,s.label,s.context,s.range]));
 if(signature!==stripSignature||host.childElementCount!==specs.length){
  stripSignature=signature;stripCards=new Map();host.replaceChildren();
  for(const s of specs){
   const block=dom('div',{class:'parameter','data-variable-control':s.id}),head=dom('div',{class:'param-head'}),label=dom('label',{for:'slider-'+s.id},s.label);
   if(s.context)label.append(dom('small',{class:'parameter-context'},s.context));
   const num=dom('input',{type:'number',step:'any',min:s.range.min,max:s.range.max,'aria-label':s.context?s.label+' · '+s.context+' 값':s.label+' 값'});
   const slider=dom('input',{type:'range',id:'slider-'+s.id,min:s.range.min,max:s.range.max,step:s.range.step||.01});if(s.key){num.dataset.value=s.key;slider.dataset.slider=s.key;}
   head.append(label,num);block.append(head,slider);host.append(block);
   if(s.unbounded){num.removeAttribute('min');num.removeAttribute('max');}const card={num,slider,s};stripCards.set(s.id,card);
   const edit=(v,field)=>{
    const spec=card.s;
    if(v!=null&&(!Number.isFinite(v)||(!spec.unbounded&&(v<spec.range.min||v>spec.range.max)))){
     field.setAttribute('aria-invalid','true');notify(spec.label+'은 '+spec.range.min+' 이상 '+spec.range.max+' 이하로 입력해 주세요.');return;
    }
    if(v==null&&spec.key)return;
    field.removeAttribute('aria-invalid');spec.set(v);syncValues();updateLab();redrawPlots();scheduleAnalysis();
   };
   bindParameterRange(slider,v=>edit(v,slider),checkpoint,(raw,previous,units)=>snapGraphSlider(card.s.key,card.s.range,raw,previous,units));num.addEventListener('focus',()=>{checkpoint();if(Number.isFinite(card.s.value))num.value=String(card.s.value);});num.addEventListener('blur',()=>{if(num.getAttribute('aria-invalid')!=='true')num.value=Number.isFinite(card.s.value)?fmt(card.s.value):'';});
   num.oninput=()=>edit(num.value===''?null:+num.value,num);
  }
 }
 for(const s of specs){
  const card=stripCards.get(s.id);if(!card)continue;card.s=s;
  if(card.num.ownerDocument.activeElement!==card.num)card.num.value=Number.isFinite(s.value)?fmt(s.value):'';
  if(Number.isFinite(s.value)){if(s.unbounded){card.slider.min=Math.min(s.range.min,s.value);card.slider.max=Math.max(s.range.max,s.value);}card.slider.value=s.value;}
 }
}
function syncValues(){for(const doc of panelDocuments()){doc.querySelectorAll('[data-value]').forEach(n=>{const value=state.values[n.dataset.value];if(Number.isFinite(value)&&doc.activeElement!==n)n.value=fmt(value);});doc.querySelectorAll('[data-slider]').forEach(n=>{if(Number.isFinite(state.values[n.dataset.slider]))n.value=state.values[n.dataset.slider];});}}
function refresh(){extract();updateLab();syncTangency();const rows=state.rows.filter(r=>r.compiled&&r.visible&&!r.domainError).map(r=>[r.id,r]);for(const [id,index] of [['#fnA',0],['#fnB',1]]){const select=$(id),old=select.value;mathFunctionPicker(select,rows);select.selectedIndex=rows.some(r=>r[0]===old)?rows.findIndex(r=>r[0]===old):Math.min(index,rows.length-1);mathFunctionPicker(select);}redrawPlots();scheduleAnalysis();}
function scheduleAnalysis(){clearTimeout(analysisTimer);analysisTimer=setTimeout(analyze,100);}
function syncTangency(){
 const ref=$('#tangentReference'),moving=$('#tangentMoving'),previousRef=ref.value,previousMoving=moving.value;
 const rows=state.rows.filter(r=>r.compiled&&r.visible&&!r.domainError);
 for(const select of [ref,moving])mathFunctionPicker(select,rows.map(r=>[r.id,r]));
 ref.value=rows.some(r=>r.id===previousRef)?previousRef:rows.at(-1)?.id||'';
 moving.value=rows.some(r=>r.id===previousMoving)?previousMoving:rows[0]?.id||'';
 mathFunctionPicker(ref);mathFunctionPicker(moving);
 syncTangentParameters();
}
function syncTangentParameters(){
 const moving=state.rows.find(r=>r.id===$('#tangentMoving').value),ref=state.rows.find(r=>r.id===$('#tangentReference').value),params=(moving?.compiled?.params||[]).filter(k=>!ref?.compiled?.params.includes(k));
 for(const id of ['#tangentParam1','#tangentParam2']){$(id).replaceChildren(dom('option',{value:''},'선택 안 함'));for(const key of params)$(id).append(dom('option',{value:key},key));}
 $('#tangentParam1').value=params.at(-2)||params[0]||'';$('#tangentParam2').value=params.length>1?params.at(-1):'';
 $('#applyTangency').disabled=!moving||!ref||moving===ref||!params.length;$('#pickTangentPoint').disabled=$('#sourcePane').hidden;
}
function openCurveTangency(){const pane=$('.two-curve-card');pane.hidden=false;syncTangency();pane.scrollIntoView({block:'nearest'});}
let twoCurvePick=null;
$('#closeCurveTangency').onclick=()=>{if(plot.onPickX===twoCurvePick)plot.onPickX=null;plot.contactPoint=null;$('.two-curve-card').hidden=true;redrawPlots();};
$('#tangentX').oninput=()=>{delete $('#tangentX').dataset.exact;};
$('#tangentX').onfocus=()=>{const field=$('#tangentX');if(field.dataset.exact!==undefined)field.value=field.dataset.exact;};
$('#tangentX').onblur=()=>{const field=$('#tangentX');if(field.dataset.exact!==undefined)field.value=fmt(+field.dataset.exact);};
$('#tangentReference').onchange=syncTangentParameters;$('#tangentMoving').onchange=syncTangentParameters;
$('#pickTangentPoint').onclick=()=>{notify('그래프에서 원하는 접점의 x 위치를 클릭하세요. 기준 곡선 위의 점으로 잡습니다.');plot.onPickX=twoCurvePick=x=>{const row=state.rows.find(r=>r.id===$('#tangentReference').value),y=row&&valueAt(row,x,state.values);if(!Number.isFinite(y)){notify('이 위치에서 기준 곡선이 정의되지 않습니다.');return;}$('#tangentX').dataset.exact=String(x);$('#tangentX').value=fmt(x);plot.contactPoint={x,y};redrawPlots();$('#tangentResult').textContent=`선택한 기준점 ≈ (${fmt(x)}, ${fmt(y)}). 바꿀 매개변수를 고르고 접하게 맞추기를 누르세요.`;};};
$('#applyTangency').onclick=()=>{
 const message=$('#tangentResult');try{
  if($('#tangentX').value==='')throw Error('접점 x좌표를 입력하세요.');
  const moving=state.rows.find(r=>r.id===$('#tangentMoving').value),ref=state.rows.find(r=>r.id===$('#tangentReference').value),keys=[$('#tangentParam1').value,$('#tangentParam2').value];
  const result=fitTangency(moving,ref,state.values,state.ranges,keys,+($('#tangentX').dataset.exact??$('#tangentX').value));checkpoint();Object.assign(state.values,result.values);syncValues();plot.contactPoint=result.point;redrawPlots();analyze();
  message.textContent=`접점 ≈ (${fmt(result.point.x)}, ${fmt(result.point.y)}), 공통 기울기 ≈ ${fmt(result.slope)}. ${keys.filter(Boolean).map(k=>k+' = '+fmt(state.values[k])).join(', ')}`;message.className='hint';notify('매개변수를 바꿔 접하도록 맞췄습니다. 되돌리기로 복원할 수 있습니다.');
 }catch(e){message.textContent=e.message;message.className='error';}
};
function analyze(){clearTimeout(analysisTimer);updateLab();const host=$('#results');host.replaceChildren();plot.points=[];if(['level','maximum','minimum','area'].includes(state.lab)){host.append(dom('p',{},$('#labStatus').textContent));redrawPlots();return;}const lo=+$('#from').value,hi=+$('#to').value,a=state.rows.find(r=>r.id===$('#fnA').value),b=state.rows.find(r=>r.id===$('#fnB').value),mode=$('#analysisMode').value;mathFunctionPicker($('#fnB')).hidden=mode!=='intersection';if(!a){host.append(dom('p',{},'분석할 수식을 추가하고 표시해 주세요.'));redrawPlots();return;}if($('#from').value===''||$('#to').value===''||!Number.isFinite(lo+hi)||lo>=hi||hi-lo>1e5){host.append(dom('p',{class:'error'},'유한한 분석 구간을 입력하세요. 시작 < 끝, 구간 길이 ≤ 100000.'));redrawPlots();return;}
 if(mode==='intersection'){
  if(!b||a===b){host.append(dom('p',{},'서로 다른 두 함수를 선택해 주세요.'));redrawPlots();return;}const result=intersections(a,b,state.values,lo,hi);host.append(dom('p',{class:'result-title'},result.coincident?'두 함수가 겹칩니다. 공통 정의역의 모든 점이 교점입니다.':`${result.method==='수치 근사'?'찾은 교점 후보':'교점'} ${result.points.length}개`));host.append(dom('p',{class:'hint'},result.method));for(const p of result.points.slice(0,50))host.append(dom('span',{class:'coordinate'},`(${fmt(p.x)}, ${fmt(p.y)})`));if(result.points.length>50)host.append(dom('p',{},'좌표는 처음 50개만 표시합니다.'));plot.points=result.points;
 }else{const result=extrema(a,state.values,lo,hi);host.append(dom('p',{class:'hint'},result.method));for(const p of result.points)host.append(dom('span',{class:'coordinate'},`${p.kind} (${fmt(p.x)}, ${fmt(p.y)})`));if(!result.points.length)host.append(dom('p',{},'이 구간 내부에서 극값을 찾지 못했습니다.'));if(result.minimum)host.append(dom('p',{},`최솟값 ${fmt(result.minimum.y)} (x=${fmt(result.minimum.x)}), 최댓값 ${fmt(result.maximum.y)} (x=${fmt(result.maximum.x)})`));if(result.note)host.append(dom('p',{class:'hint'},result.note));plot.points=result.points;}
 redrawPlots();
}
$('#add').onclick=()=>{checkpoint();const added=makeRow(state.lab==='parameter'?'h(t)=sin(k*t)':'y=sin(kx)');if(state.lab==='parameter')added.independent='t';state.rows.push(added);extract();renderRows();renderParams();refresh();};$('#examples').onchange=e=>loadExample(e.target.value);
for(const id of ['#levelKind','#levelXMin','#levelXMax','#levelTMin','#levelTMax','#levelTValue']){
 $(id).addEventListener('focus',checkpoint);$(id).addEventListener('input',()=>{if(state.lab==='level'&&id==='#levelTValue'&&$('#levelTValue').value!==''){const key=state.labSettings.parameter;if(key){state.values[key]=+$('#levelTValue').value;syncValues();}}state.labSettings={...labSettings()};if(id==='#levelKind'&&state.labSettings.kind)state.labSettings.view='result';if(id==='#levelTMin'||id==='#levelTMax')fitRequested=true;labCacheKey='';updateLab();redrawPlots();scheduleAnalysis();});
}
bindParameterRange($('#levelT'),value=>{$('#levelT').value=value;$('#levelTValue').value=value;if(state.lab==='level'&&state.labSettings.parameter){state.values[state.labSettings.parameter]=value;syncValues();}state.labSettings={...labSettings()};updateLab();redrawPlots();scheduleAnalysis();},checkpoint,(raw,previous,units)=>state.lab==='level'&&state.labSettings.parameter?snapGraphSlider(state.labSettings.parameter,{min:+$('#levelT').min,max:+$('#levelT').max},raw,previous,units):null);
$('#levelParameter').onchange=()=>{checkpoint();state.labSettings={...labSettings()};labCacheKey='';fitRequested=true;updateLab();redrawPlots();};
$('#levelSourceView').onclick=()=>{state.labSettings={...labSettings(),view:'source'};updateLab();redrawPlots();};
$('#levelResultView').onclick=()=>{state.labSettings={...labSettings(),view:'result'};updateLab();redrawPlots();};
for(const id of ['#windowLeft','#windowRight']){$(id).addEventListener('focus',checkpoint);$(id).addEventListener('input',()=>{state.labSettings={...labSettings()};labCacheKey='';extract();renderParams();refresh();});}
function setWindowExample(right){checkpoint();const hadA=Object.hasOwn(state.values,'a');$('#windowLeft').value='t';$('#windowRight').value=right;state.labSettings={...labSettings()};labCacheKey='';extract();if(right==='t+a'&&!hadA)state.values.a=2;renderParams();refresh();}
$('#windowTwo').onclick=()=>setWindowExample('t+2');$('#windowA').onclick=()=>setWindowExample('t+a');
for(const id of ['#areaXMin','#areaXMax','#areaMin','#areaMax','#areaParam']){$(id).addEventListener('focus',checkpoint);$(id).addEventListener('input',()=>{state.labSettings={...labSettings()};labCacheKey='';updateLab();redrawPlots();scheduleAnalysis();});}
let areaSolveTimer;
$('#areaTarget').addEventListener('focus',checkpoint);
$('#areaTarget').oninput=()=>{state.labSettings={...labSettings()};$('#areaSolutions').replaceChildren();clearTimeout(areaSolveTimer);areaSolveTimer=setTimeout(()=>solveAreaLive(),220);};
$('#areaValue').addEventListener('focus',checkpoint);$('#areaValue').oninput=()=>{const key=state.labSettings?.areaKey,field=$('#areaValue'),value=+field.value;if(!key||field.value==='')return;if(!Number.isFinite(value)||value<state.ranges[key].min||value>state.ranges[key].max){notify('미지수 값은 현재 슬라이더 범위 안으로 입력하세요.');return;}state.values[key]=value;syncValues();updateLab();redrawPlots();scheduleAnalysis();};
$('#areaSourceView').onclick=()=>{state.labSettings={...labSettings(),view:'source'};updateLab();redrawPlots();};$('#areaResultView').onclick=()=>{state.labSettings={...labSettings(),view:'result'};updateLab();redrawPlots();};
$('#areaSelectAll').onclick=()=>{checkpoint();state.labSettings.selectedVertices=null;labCacheKey='';updateLab();redrawPlots();scheduleAnalysis();};
function applyAreaRoot(key,value){
 state.values[key]=value;state.ranges[key].min=Math.min(state.ranges[key].min,value);state.ranges[key].max=Math.max(state.ranges[key].max,value);
 renderParams();syncValues();updateLab();redrawPlots();scheduleAnalysis();
}
function solveAreaLive(){
 if(state.lab!=='area')return;
 const s=labSettings(),host=$('#areaSolutions');state.labSettings=s;host.replaceChildren();if(!s.areaKey)return;
 if($('#areaTarget').value===''){host.append(dom('p',{class:'error'},'목표 넓이를 입력하세요.'));return;}
 try{
  const options=areaOptions(),result=solveAreaParameter(state.rows,state.values,options,s.areaKey,s.areaMin,s.areaMax,s.areaTarget);
  if(result.continuum){host.append(dom('p',{class:'hint'},'넓이가 일정한 구간입니다. 탐색 구간을 좁혀 주세요.'));return;}
  const value=chooseAreaRoot(state.rows,state.values,options,s.areaKey,result.roots,s.areaTarget);
  if(value!==undefined)applyAreaRoot(s.areaKey,value);
  host.append(dom('p',{class:'hint'},`해 ${result.roots.length}개 (근사)`));
  for(const root of result.roots.slice(0,20)){const button=dom('button',{},`${s.areaKey} ≈ ${fmt(root)} 적용`);button.onclick=()=>{checkpoint();applyAreaRoot(s.areaKey,root);};host.append(button);}
  if(!result.roots.length)host.append(dom('p',{class:'hint'},'탐색 구간에서 해를 찾지 못했습니다.'));
 }catch(e){host.replaceChildren(dom('p',{class:'error'},e.message));}
}
$('#solveArea').onclick=()=>{clearTimeout(areaSolveTimer);checkpoint();solveAreaLive();};
if($('#resetParams'))$('#resetParams').onclick=()=>{checkpoint();for(const k of Object.keys(state.values))state.values[k]=Math.max(state.ranges[k].min,Math.min(state.ranges[k].max,defaults[k]??1));if(isWindowMode())$('#levelTValue').value=state.values.t;state.sideDerivativeX=0;const lab=state.labSettings;if(state.mode==='tangent'&&lab.contactAxis==='y'){lab.contactY=0;lab.contactBranch=null;}for(const m of state.modules)if(m.type==='tangent'&&m.contactAxis==='y'){m.contactY=0;m.contactBranch=null;}syncValues();refresh();};
$('#undo').onclick=()=>{const previous=history.pop();if(previous)restore(JSON.parse(previous));$('#undo').disabled=!history.length;};$('#save').onclick=()=>{try{localStorage.setItem('doyungu-graph.workspace.v1',snapshot());notify('이 브라우저에 실험을 저장했습니다. 다음에 열면 복원됩니다.');}catch{notify('브라우저 저장 공간을 사용할 수 없습니다.');}};
$('#help').onclick=()=>{$('#helpPanel').open=!$('#helpPanel').open;$('#help').setAttribute('aria-expanded',$('#helpPanel').open);if($('#helpPanel').open)$('#helpPanel').scrollIntoView({block:'nearest'});};
let tangentPresetResult;
const presetCriteria=tangentCriteria('point-contact-criterion',axis=>{
 checkpoint();plot.onPickX=null;const settings=state.labSettings;
 if(axis==='y'&&!Number.isFinite(settings.contactY))settings.contactY=tangentPresetResult?.y??0;
 settings.contactAxis=axis;settings.contactBranch=null;redrawPlots();
},(branch,n)=>{checkpoint();state.labSettings.contactBranch=branch;state.labSettings.contactBranchCount=n;redrawPlots();});
$('#pointTangentCriteria').append(presetCriteria.field);
function updatePointTangent(){
 const panel=$('#pointTangentPanel');panel.hidden=state.mode!=='tangent';if(panel.hidden)return;
 const select=$('#pointTangentSource');mathFunctionPicker(select,state.rows.map((r,i)=>[i,r]));select.value=state.labSettings.tangentSource||0;mathFunctionPicker(select);
 const settings=state.labSettings,isY=settings.contactAxis==='y',range=state.ranges.t||{min:-20,max:20};
 $('#pointTangentPick').hidden=isY;
 const r=tangentPresetResult=contactAt(state.rows[+select.value],state.values.t,state.values,settings,range.min,range.max);
 presetCriteria.update(settings.contactAxis,r);
 $('#pointTangentReadout').textContent=r.defined?`접점 (${fmt(r.x)}, ${fmt(r.y)}) · 기울기 ${fmt(r.slope)}`:r.reason;
 $('#pointTangentEquation').innerHTML=r.defined?toMathML(r.line.compiled.ast):'';
}
$('#pointTangentSource').onchange=()=>{checkpoint();state.labSettings.tangentSource=+$('#pointTangentSource').value;state.labSettings.contactBranch=null;redrawPlots();};
$('#pointTangentPick').onclick=()=>{plot.onPickX=x=>{checkpoint();state.values.t=x;state.ranges.t.min=Math.min(state.ranges.t.min,x);state.ranges.t.max=Math.max(state.ranges.t.max,x);renderParams();syncValues();redrawPlots();};notify('그래프에서 접점의 가로 위치를 선택하세요.');};
$('#derivedZoomIn').onclick=()=>resultPlot.zoom(1.25);$('#derivedZoomOut').onclick=()=>resultPlot.zoom(.8);$('#derivedHome').onclick=()=>{fitResultView();resultPlot.draw();};
for(const id of ['#from','#to','#analysisMode','#fnA','#fnB'])$(id).addEventListener('input',scheduleAnalysis);
{document.querySelector('.equations h2').textContent='함수 추가';document.getElementById('add').textContent='+ 함수';document.querySelector('.modules-panel h2').textContent='특수 함수 추가';document.getElementById('addModule').textContent='+ 특수 함수';
 // '+ 특수함수' 버튼을 함수 추가 옆으로. 탐구 모듈 머리글과 그래프 유형 버튼은 숨김.
 {const add=document.getElementById('add'),mod=document.getElementById('addModule');if(add&&mod&&!document.getElementById('addSpecial')){const b=document.createElement('button');b.id='addSpecial';b.type='button';b.className='primary';b.textContent='+ 특수함수';b.onclick=()=>mod.click();const wrap=document.createElement('div');wrap.className='add-btns';add.replaceWith(wrap);wrap.append(add,b);const mh=mod.closest('.section-head');if(mh)mh.hidden=true;}}}
const explorationMenu=$('#explorationMenu');
for(const[index,mode]of explorationModes.entries()){
 const button=dom('button',{class:'exploration-choice','data-exploration':mode.key});button.append(dom('span',{},String(index+1).padStart(2,'0')),document.createTextNode(mode.label));
 button.onclick=()=>{loadExample(mode.key);explorationMenu.close();};$('#explorationChoices').append(button);
}
const openMenu=event=>{const owner=event.currentTarget.ownerDocument;if(explorationMenu.ownerDocument!==owner){if(explorationMenu.open)explorationMenu.close();owner.body.append(explorationMenu);}explorationMenu.showModal();};$('#openExplorationMenu').onclick=openMenu;$('#headerExplorationMenu').onclick=openMenu;$('#closeExplorationMenu').onclick=()=>explorationMenu.close();
modulesUI=new ModulesUI({getState:()=>state,getModuleRows:()=>moduleRows,checkpoint,notify,openCurveTangency,pickX:fn=>{plot.onPickX=fn;},changed:parametersOnly=>{if(!parametersOnly){extract();renderParams();}syncValues();updateLab();redrawPlots();scheduleAnalysis();}});
try{const saved=JSON.parse(localStorage.getItem('doyungu-graph.workspace.v1'));if(saved&&Array.isArray(saved.rows)&&saved.rows.length<=8){for(const range of Object.values(saved.ranges||{})){range.min=Math.min(-20,range.min);range.max=Math.max(20,range.max);}restore(saved);}else loadExample('graph',true);}catch{loadExample('graph',true);}






attachPanelButtons(notify);
