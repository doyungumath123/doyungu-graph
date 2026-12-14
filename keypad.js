const trig=['sin','cos','tan','csc','sec','cot'];
export function insertion(value,start,end,key,variable='x'){
 const selected=value.slice(start,end);let text=key,offset=key.length,length=0;
 if(key==='clear'){text='';start=0;end=value.length;const equals=value.indexOf('=');if(equals>=0)start=equals+1;offset=0;}
 else if(key==='integral'){text=`integral(${selected||variable},0,${variable})`;offset=9;length=(selected||variable).length;}
 else if(key==='subscript'){text='_('+selected+')';offset=2;length=selected.length;}
 else if(key==='fn:log'){text='log_()('+selected+')';offset=5;length=0;}
 else if(key==='fn:sqrt'||key==='fn:abs'){const fn=key.slice(3);text=fn+'('+selected+')';offset=fn.length+1;length=selected.length;}
 else if(key==='sign'){text=`-(${selected||variable})`;offset=2;length=(selected||variable).length;}
 else if(key==='percent'){text=`(${selected||variable})/100`;offset=1;length=(selected||variable).length;}
 else if(key==='backspace'){if(start===end&&start>0)start--;text='';offset=0;}
 else if(key==='reciprocal'){text=`1/(${selected||variable})`;offset=3;length=(selected||variable).length;}
 else if(key==='fraction'){text=`(${selected||'1'})/(${variable})`;offset=selected?text.length-2:1;length=selected?1:1;}
 else if(key==='square'||key==='cube'||key==='power'){const exponent=key==='square'?'2':key==='cube'?'3':'';text=selected?`(${selected})^(${exponent})`:`^(${exponent})`;offset=key==='power'?text.length-1:text.length;length=0;}
 else if(key==='factorial'){text=selected?`(${selected})!`:'!';offset=text.length;}
 else if(key==='parentheses'){text=`(${selected||variable})`;offset=1;length=(selected||variable).length;}
 else if(key==='rootFraction'){text=`sqrt(${selected||'1/2'})`;offset=5;length=selected?selected.length:1;}
 else if(key.startsWith('base:')){text=`${key.slice(5)}^(${selected||variable})`;offset=text.indexOf('(')+1;length=(selected||variable).length;}
 else if(key.startsWith('fn:')){text=`${key.slice(3)}(${selected||variable})`;offset=text.indexOf('(')+1;length=(selected||variable).length;}
 return{value:value.slice(0,start)+text+value.slice(end),start:start+offset,end:start+offset+length};
}
export function createKeypad(input,{compact=false,domainInput=null}={}){
 const panel=document.createElement('div');panel.className='math-keypad calculator-keypad';panel.setAttribute('role','group');panel.setAttribute('aria-label','수식 키패드');let inverse=false,degrees=false,hyper=false;
 const grid=document.createElement('div');grid.className='keypad-grid calculator-grid';panel.append(grid);
 const insert=key=>{const start=input.selectionStart??input.value.length,end=input.selectionEnd??start,result=insertion(input.value,start,end,key,input.dataset.independent||'x');input.value=result.value;input.focus();input.setSelectionRange(result.start,result.end);input.dispatchEvent(new Event('input',{bubbles:true}));};
 const button=(label,key,title)=>{const b=document.createElement('button');b.type='button';b.textContent=label;b.setAttribute('aria-label',title||label);b.addEventListener('pointerdown',e=>e.preventDefault());b.onclick=()=>insert(key);return b;};
 const inv=button('⇆','','역삼각함수 전환'),angle=button('Rad','','각도 단위 전환');inv.setAttribute('aria-pressed','false');angle.setAttribute('aria-pressed','false');
 const trigButtons=['sin','cos','tan'].map(name=>{const b=button(name,'fn:'+name,name+' 함수');b.onclick=()=>{const fn=(inverse?'a':'')+name+(hyper?'h':'');if(!degrees||hyper){insert('fn:'+fn);return;}const start=input.selectionStart??input.value.length,end=input.selectionEnd??start,selected=input.value.slice(start,end)||input.dataset.independent||'x',text=inverse?`(${fn}(${selected}))*180/pi`:`${fn}((${selected})*pi/180)`;input.value=input.value.slice(0,start)+text+input.value.slice(end);input.focus();const offset=inverse?text.indexOf('(')+fn.length+2:text.indexOf('(')+2;input.setSelectionRange(start+offset,start+offset+selected.length);input.dispatchEvent(new Event('input',{bubbles:true}));};return b;});
 function renderTrig(){trigButtons.forEach((b,i)=>{b.textContent=['sin','cos','tan'][i]+(hyper?'h':'')+(inverse?'⁻¹':'');});inv.setAttribute('aria-pressed',String(inverse));}
 inv.onclick=()=>{inverse=!inverse;renderTrig();};angle.onclick=()=>{degrees=!degrees;angle.textContent=degrees?'Deg':'Rad';angle.setAttribute('aria-pressed',String(degrees));};
 const entries=[inv,angle,button('√','fn:sqrt','제곱근'),button('|x|','fn:abs','절댓값'),...trigButtons,button('π','pi','원주율'),button('ln','fn:ln','자연로그'),button('log','fn:log','로그 (밑과 진수를 따로 입력)'),button('1/x','reciprocal','역수'),button('e','e','자연상수'),button('eˣ','base:e','자연상수의 거듭제곱'),button('x²','square','제곱'),button('^','power','거듭제곱'),button('+/-','sign','부호 변경'),button('d/dx','fn:diff','미분'),button('∫','integral','정적분'),button('x','x'),button('t','t')];
 const done=button('=','','수식 적용');done.className='key-equals';
 const commit=()=>input.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));
 if(compact)done.setAttribute('aria-label','등호 입력');done.onclick=compact?()=>insert('='):commit;
 if(compact){entries[15]=entries[19];entries[19]=done;panel.classList.add('compact-keypad');}
 entries.forEach(b=>grid.append(b));

 if(!compact)for(const[label,key,title]of [['C','clear','수식 지우기'],['⌫','backspace','한 글자 지우기'],['%','percent','퍼센트'],['÷','/','나누기'],['7','7'],['8','8'],['9','9'],['×','*','곱하기'],['4','4'],['5','5'],['6','6'],['−','-','빼기'],['1','1'],['2','2'],['3','3'],['+','+','더하기'],['( )','parentheses','괄호'],['0','0'],['.','.','소수점']]){const b=button(label,key,title);if(['clear','backspace'].includes(key))b.classList.add('key-danger');if(['+','-','*','/'].includes(key))b.classList.add('key-operator');grid.append(b);}
 if(!compact)grid.append(done);
 grid.append(button('_','subscript','아래첨자'));
 const advanced=document.createElement('details'),summary=document.createElement('summary');summary.textContent='변수 · 추가 기호';advanced.append(summary);const extras=document.createElement('div');extras.className='keypad-grid';advanced.append(extras);
 for(const[label,key,title]of [['a','a'],['b','b'],['c','c'],['k','k'],['θ','θ'],['φ','φ'],['□/□','fraction','분수'],['x³','cube','세제곱'],['x!','factorial','팩토리얼'],['√2','sqrt(2)','루트 2'],['√3','sqrt(3)','루트 3'],['√(□/□)','rootFraction','유리수의 제곱근'],['2ˣ','base:2'],['10ˣ','base:10'],['←','left','커서 왼쪽'],['→','right','커서 오른쪽']]){const b=button(label,key,title);if(key==='left'||key==='right')b.onclick=()=>{const position=key==='left'?Math.max(0,(input.selectionStart??0)-1):Math.min(input.value.length,(input.selectionEnd??0)+1);input.focus();input.setSelectionRange(position,position);};extras.append(b);}
 const hyp=button('쌍곡선','','쌍곡선함수 전환');hyp.onclick=()=>{hyper=!hyper;hyp.setAttribute('aria-pressed',String(hyper));renderTrig();};extras.append(hyp);
 for(const name of ['csc','sec','cot'])extras.append(button(name,'fn:'+name,name+' 함수'));panel.append(advanced);
 if(domainInput){
  const actions=document.createElement('div');actions.className='formula-actions';
  const domainKey=(label,title)=>{const b=button(label,'',title);b.onclick=()=>{const at=domainInput.selectionStart??domainInput.value.length;domainInput.setRangeText(label,at,domainInput.selectionEnd??at,'end');domainInput.focus();domainInput.dispatchEvent(new Event('input',{bubbles:true}));};return b;};
  extras.append(domainKey('≤','정의역에 작거나 같음 넣기'),domainKey('∞','정의역에 무한대 넣기'));
  domainInput.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();commit();}});
  const fold=button('접기','','수식 적용하고 접기');fold.className='key-fold';fold.onclick=commit;actions.append(domainInput,fold);panel.append(actions);
 }
 return panel;
}

