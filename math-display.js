export function formatNumber(n){
 if(!Number.isFinite(n))return '정의되지 않음';
 if(Math.abs(n)>=1e21){const [mantissa,exponent]=n.toExponential(3).split('e');return Number(mantissa)+'e'+exponent;}
 return String(Number(n.toFixed(3)));
}
// Native MathML keeps typesetting available offline, using the same AST as the graph.
export const escapeMathText=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const precedence=n=>({'+':10,'-':10,'*':20,'/':20,neg:25,pos:25,'^':30}[n.op]??40);
export const functionSymbol=name=>{const match=/^([A-Za-z]+)(\d+)$/.exec(name);return match?`<msub><mi>${escapeMathText(match[1])}</mi><mn>${match[2]}</mn></msub>`:`<mi>${escapeMathText(name)}</mi>`;};
const fence=s=>`<mrow><mo>(</mo>${s}<mo>)</mo></mrow>`;
function render(n,parent=0){
 let s;
 const a=()=>render(n.a),b=()=>render(n.b);
 switch(n.op){
  case 'num':s=n.symbol==='pi'?'<mi>π</mi>':n.symbol==='e'?'<mi>e</mi>':`<mn>${escapeMathText(n.literal??formatNumber(n.value))}</mn>`;break;
  case 'var':{const index=/^([A-Za-z])_(\d+)$/.exec(n.name);s=index?'<msub><mi>'+escapeMathText(index[1])+'</mi><mn>'+escapeMathText(index[2])+'</mn></msub>':'<mi>'+escapeMathText(n.name)+'</mi>';break;}
  case 'factorial':s=`<mrow>${render(n.a,40)}<mo>!</mo></mrow>`;break;
  case 'neg':case 'pos':s=`<mrow><mo>${n.op==='neg'?'−':'+'}</mo>${render(n.a,25)}</mrow>`;break;
  case 'diff':s=`<mrow><mfrac><mi>d</mi><mrow><mi>d</mi><mi>${escapeMathText(n.variable||'x')}</mi></mrow></mfrac>${fence(a())}</mrow>`;break;
  case 'integral':s=`<mrow><msubsup><mo>∫</mo>${render(n.b)}${render(n.c)}</msubsup>${a()}<mi>d</mi><mi>${escapeMathText(n.variable||'x')}</mi></mrow>`;break;
  case 'reference':s=`<mrow>${functionSymbol(n.name)}<mo>⁡</mo>${fence(a())}</mrow>`;break;
  case 'call':{
   if(n.name==='sqrt')s=`<msqrt>${a()}</msqrt>`;
   else if(n.name==='abs')s=`<mrow><mo>|</mo>${a()}<mo>|</mo></mrow>`;
   else s=`<mrow><mi mathvariant="normal">${escapeMathText(n.name)}</mi><mo>⁡</mo>${fence(a())}</mrow>`;
   break;
  }
  case '/':s=`<mfrac>${a()}${b()}</mfrac>`;break;
  case '^':s=`<msup>${render(n.a,31)}${b()}</msup>`;break;
  case '*':{
   // Adjacent number literals need an explicit product sign (2·3 must not read 23).
   const dot=n.a.op==='num'&&n.b.op==='num'&&!n.a.symbol&&!n.b.symbol;
   s=`<mrow>${render(n.a,20)}<mo>${dot?'·':'⁢'}</mo>${render(n.b,20)}</mrow>`;break;
  }
  default:s=`<mrow>${render(n.a,10)}<mo>${n.op==='-'?'−':'+'}</mo>${render(n.b,n.op==='-'?11:10)}</mrow>`;
 }
 return precedence(n)<parent&&n.op!=='/'?fence(s):s;
}
export function toMathML(ast){return `<math xmlns="http://www.w3.org/1998/Math/MathML" display="block"><mrow><mi>y</mi><mo>=</mo>${render(ast)}</mrow></math>`;}
export function curveAreaMath(left,right,first,second,integrationVariable,name,input){
 const bound=(ast,letter)=>ast?render(ast):`<mi>${escapeMathText(letter)}</mi>`;
 const variable=integrationVariable;
 const v=`<mi>${escapeMathText(variable)}</mi>`;
 const term=name=>`${functionSymbol(name)}<mo>⁡</mo>${fence(v)}`;
 const definition=functionSymbol(name)+(input?fence(render({op:'var',name:input})):'')+'<mo>=</mo>';
 const part=body=>`<math xmlns="http://www.w3.org/1998/Math/MathML" display="block"><mrow>${body}</mrow></math>`;
 const integral=`<munderover><mo>∫</mo>${bound(left,'a')}${bound(right,'b')}</munderover>`;
 return `<span class="curve-area-formula">${part(definition)}<span class="curve-area-integral">${part(integral)}<span class="curve-area-integrand">${part('<mo>|</mo>'+term(first))}${part('<mo>−</mo>'+term(second)+'<mo>|</mo><mspace width="0.18em"/><mi mathvariant="normal">d</mi>'+v)}</span></span></span>`;
}
export function expressionMath(ast,variable='x'){
 const rename=n=>({...n,...(n.op==='var'&&n.name==='x'?{name:variable}:{}),...(n.a?{a:rename(n.a)}:{}),...(n.b?{b:rename(n.b)}:{}),...(n.c?{c:rename(n.c)}:{})});return render(rename(ast));
}

// Keep the native select as the stable value/change interface. Its replacement can
// show the exact same structural math as the formula cards, even on older WebViews.
const mathPickers=new WeakMap();
export function mathFunctionPicker(select,choices){
 let ui=mathPickers.get(select);
 const doc=select.ownerDocument;
 if(!ui){
  const root=doc.createElement('div'),toggle=doc.createElement('button'),items=doc.createElement('div');
  root.className='math-function-picker';toggle.type='button';toggle.className='math-function-trigger';toggle.setAttribute('aria-expanded','false');
  items.className='math-function-options';items.hidden=true;
  const label=select.getAttribute('aria-label')||Array.from(select.labels||[]).map(n=>n.textContent.trim()).filter(Boolean).join(' ')||'함수 선택';
  toggle.setAttribute('aria-label',label);
  const close=(focus=false)=>{items.hidden=true;toggle.setAttribute('aria-expanded','false');if(focus)toggle.focus();};
  const open=()=>{if(toggle.disabled)return;items.hidden=false;toggle.setAttribute('aria-expanded','true');};
  toggle.onclick=()=>items.hidden?open():close();
  root.onfocusout=e=>{if(!root.contains(e.relatedTarget))close();};
  root.onkeydown=e=>{
   if(e.key==='Escape'&&!items.hidden){e.preventDefault();close(true);return;}
   if(!['ArrowDown','ArrowUp','Home','End'].includes(e.key))return;
   const buttons=[...items.children];if(!buttons.length)return;
   e.preventDefault();
   if(items.hidden)open();
   const i=buttons.indexOf(e.target);
   const target=e.key==='Home'?0:e.key==='End'?buttons.length-1:i<0?Math.max(0,select.selectedIndex):Math.max(0,Math.min(buttons.length-1,i+(e.key==='ArrowDown'?1:-1)));
   buttons[target]?.focus();
  };
  root.append(toggle,items);select.after(root);select.hidden=true;select.tabIndex=-1;
  // Labels pointing at the value backing control should open the visible picker.
  for(const element of select.labels||[])if(element.htmlFor===select.id&&select.id)element.addEventListener('click',e=>{e.preventDefault();toggle.focus();toggle.click();});
  ui={root,toggle,items,close,label};mathPickers.set(select,ui);
 }
 if(choices){
  const signatures=choices.map(([value,r])=>{
   const n=r?.alias||r?.name||'',v=/^[A-Za-z가-힣]$/.test(r?.independent)?r.independent:'x';
   const stem=functionSymbol(n)+fence('<mi>'+escapeMathText(v)+'</mi>');
   const exp=r?.compiled?.ast&&r.compiled.ast.op!=='opaque'?'<mo>=</mo>'+expressionMath(r.compiled.ast,v):'';
   return [String(value),r?'<math xmlns="http://www.w3.org/1998/Math/MathML"><mrow>'+stem+exp+'</mrow></math>':'함수 선택',r?n+'('+v+')'+(r.text?' = '+r.text.replace(/^\s*(?:y|[A-Za-z]\w*\([^)]*\))\s*=\s*/,''):''):'함수 선택'];
  });
  const signature=JSON.stringify(signatures);
  if(ui.signature!==signature){
   const old=select.value;
   ui.rows=signatures;
   select.replaceChildren(...signatures.map(([value,,label])=>{const n=doc.createElement('option');n.value=value;n.textContent=label;return n;}));
   if(signatures.some(r=>r[0]===old))select.value=old;
   ui.items.replaceChildren(...signatures.map(([value,markup])=>{
    const button=doc.createElement('button');button.type='button';button.innerHTML=markup;
    button.onclick=()=>{
     ui.close(true);
     if(select.value===value)return;
     select.dispatchEvent(new Event('focus'));select.value=value;mathFunctionPicker(select);
     select.dispatchEvent(new Event('change',{bubbles:true}));select.dispatchEvent(new Event('input',{bubbles:true}));
    };
    return button;
   }));
   ui.signature=signature;
  }
 }
 const selected=ui.rows?.find(r=>r[0]===select.value);
 const markup=selected?.[1]||'함수 선택';
 if(ui.toggle.innerHTML!==markup)ui.toggle.innerHTML=markup;
 ui.toggle.setAttribute('aria-label',ui.label+(selected?.[0]?' · '+selected[2]:''));
 ui.toggle.disabled=!ui.rows?.length||select.disabled;
 [...ui.items.children].forEach((b,i)=>b.setAttribute('aria-pressed',String(ui.rows[i][0]===select.value)));
 return ui.root;
}
