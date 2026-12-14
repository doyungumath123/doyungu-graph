// Restricted source string remains the graph parser's only authority.
export function createStructuralEditor(input){
 const shell=document.createElement('div'),surface=document.createElement('div');
 shell.className='structural-formula';surface.className='formula-surface';surface.setAttribute('aria-hidden','true');
 input.autocomplete='off';input.autocapitalize='none';input.spellcheck=false;input.setAttribute('enterkeyhint','done');
 const span=(name,text='')=>{const n=document.createElement('span');n.className=name;n.textContent=text;return n;};
 let scopes=[],caretPlaced=false,down=null;
 function render(){
  const raw=input.value,start=input.selectionStart??0,end=input.selectionEnd??start,active=input.ownerDocument.activeElement===input;
  scopes=[];caretPlaced=false;surface.replaceChildren();
  const cursor=(node,at)=>{if(active&&start===end&&at===start&&!caretPlaced){node.append(span('formula-caret'));caretPlaced=true;}};
  const ch=(node,i)=>{cursor(node,i);const n=span('formula-char',raw[i]);n.dataset.from=i;n.dataset.to=i+1;if(active&&i>=start&&i<end)n.classList.add('formula-selected');node.append(n);};
  function matching(open,limit){let depth=1;for(let k=open+1;k<limit;k++){if(raw[k]==='(')depth++;if(raw[k]===')'&&--depth===0)return k;}return -1;}
  function write(node,left,right,depth=0){
   let logArgAt=-1; // log_(밑) 바로 뒤의 (진수)도 따로 입력 칸으로 보인다
   for(let i=left;i<right;){
    let kind='',prefix=0,stop=-1,inner=0,after=0;
    if(depth<25&&i===logArgAt&&raw[i]==='('){kind='logarg';prefix=1;stop=matching(i,right);inner=i+1;after=stop+1;}
    else if(depth<25){
     const token=['sqrt(','abs(','^(','_('].find(v=>raw.startsWith(v,i));
     if(token){kind={'sqrt(':'root','abs(':'abs','^(':'power','_(':'index'}[token];prefix=token.length;stop=matching(i+prefix-1,right);inner=i+prefix;after=stop+1;}
     else if(raw[i]==='_'&&/^[0-9]/.test(raw.slice(i+1,i+2))){const digits=/^\d+/.exec(raw.slice(i+1,right))[0];kind='index';inner=i+1;stop=inner+digits.length;after=stop;}
     else if(raw[i]==='^'&&/^[0-9]/.test(raw.slice(i+1,i+2))){const digits=/^\d+(?:\.\d+)?/.exec(raw.slice(i+1,right))[0];kind='power';inner=i+1;stop=inner+digits.length;after=stop;}
    }
    if(!kind||stop<inner||after<=i){ch(node,i++);continue;}
    cursor(node,i);
    const box=span('formula-token formula-'+kind),slot=span('formula-slot'),isEmpty=inner===stop;
    slot.dataset.slotStart=inner;slot.dataset.slotEnd=stop;box.dataset.slotStart=inner;box.dataset.slotEnd=stop;
    scopes.push({from:i,start:inner,end:stop,after,kind,grouped:prefix>0});
    if(kind==='root')box.append(span('formula-root-sign','√'));if(kind==='abs')box.append(span('formula-abs-edge','|'));if(kind==='logarg')box.append(span('formula-paren','('));
    if(kind==='index'&&prefix&&raw.slice(Math.max(0,i-3),i)==='log')logArgAt=after;
    write(slot,inner,stop,depth+1);
    if(isEmpty){slot.classList.add('formula-slot-empty');const blank=span('formula-slot-placeholder');slot.append(blank);}
    box.append(slot);if(kind==='abs')box.append(span('formula-abs-edge','|'));if(kind==='logarg')box.append(span('formula-paren',')'));node.append(box);
    i=after;
   }
   cursor(node,right);
  }
  write(surface,0,raw.length);
  const tail=span('formula-tail');tail.dataset.at=raw.length;surface.append(tail);
 }
 function set(value,start,end=start){input.value=value;input.focus({preventScroll:true});input.setSelectionRange(start,end);input.dispatchEvent(new Event('input',{bubbles:true}));}
 function transform(key){
  const at=input.selectionStart??input.value.length,end=input.selectionEnd??at;
  const prefix={'^':'^(','_':'_(','√':'sqrt(','|':'abs('}[key];
  if(!prefix)return false;
  const selected=input.value.slice(at,end),text=prefix+selected+')';
  set(input.value.slice(0,at)+text+input.value.slice(end),at+prefix.length,at+prefix.length+selected.length);
  return true;
 }
 function offset(target,x){
  const char=target.closest('.formula-char');if(char){const r=char.getBoundingClientRect();return Number(x<r.left+r.width/2?char.dataset.from:char.dataset.to);}
  const slot=target.closest('[data-slot-start]');if(slot){const r=slot.getBoundingClientRect();return Number(x<r.left+r.width/2?slot.dataset.slotStart:slot.dataset.slotEnd);}
  const tail=target.closest('[data-at]');if(tail)return Number(tail.dataset.at);
  const first=surface.firstElementChild;if(first&&x<first.getBoundingClientRect().left)return 0;
  return input.value.length;
 }
 surface.addEventListener('pointerdown',e=>{
  if(e.button!==0)return;e.preventDefault();
  const at=offset(e.target,e.clientX),base=e.shiftKey?(input.selectionStart??at):at;
  input.focus({preventScroll:true});input.setSelectionRange(Math.min(base,at),Math.max(base,at));render();
  if(e.pointerType==='mouse'){down={id:e.pointerId,base};surface.setPointerCapture(e.pointerId);}
 });
 surface.addEventListener('pointermove',e=>{if(down?.id!==e.pointerId)return;const target=surface.ownerDocument.elementFromPoint(e.clientX,e.clientY);if(!target||!surface.contains(target))return;const at=offset(target,e.clientX);input.setSelectionRange(Math.min(down.base,at),Math.max(down.base,at));render();});
 for(const type of ['pointerup','pointercancel','lostpointercapture'])surface.addEventListener(type,()=>{down=null;});
 const position=()=>input.selectionStart??0;
 const scopeAt=at=>[...scopes].reverse().find(s=>at>=s.start&&at<=s.end);
 input.addEventListener('keydown',e=>{
  if(e.isComposing||e.ctrlKey||e.metaKey||e.altKey)return;
  const at=position(),emptySelection=at===input.selectionEnd,scope=scopeAt(at);
  if((e.key==='^'||e.key==='_'||e.key==='√'||e.key==='|')&&transform(e.key)){e.preventDefault();return;}
  if(emptySelection&&scope?.grouped&&at===scope.end&&['ArrowRight',')'].includes(e.key)&&!e.shiftKey){e.preventDefault();input.setSelectionRange(scope.after,scope.after);render();return;}
  if(emptySelection&&scope?.grouped&&at===scope.start&&e.key==='ArrowLeft'&&!e.shiftKey){e.preventDefault();input.setSelectionRange(scope.from,scope.from);render();return;}
  if(e.key==='Backspace'&&emptySelection&&scope?.grouped&&scope.start===scope.end){e.preventDefault();set(input.value.slice(0,scope.from)+input.value.slice(scope.after),scope.from);}
 });
 input.addEventListener('beforeinput',e=>{
  if(e.isComposing||e.inputType!=='insertText')return;
  if(['^','_','√','|'].includes(e.data)&&transform(e.data))e.preventDefault();
 });
 for(const type of ['focus','blur','input','select','keyup','compositionend'])input.addEventListener(type,render);
 shell.append(surface,input);render();return shell;
}
