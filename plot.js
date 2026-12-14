import {formatNumber} from './math-display.js';
import {valueAt,solveDrag,polynomial} from './engine.js';
import {radicalCandidates,radicalMath,shouldShowRadicals} from './root-ticks.js';
import {findControl} from './panels.js';
import {dragContact,slopeAt,contactCurve,sameContactAxis} from './tangency.js';
import {intersections,quadraticRoots} from './analysis.js';
const NS='http://www.w3.org/2000/svg';
function el(tag,attrs={},text){const n=document.createElementNS(NS,tag);for(const[k,v]of Object.entries(attrs))n.setAttribute(k,v);if(text!==undefined)n.textContent=text;return n;}
export const fmt=formatNumber;
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
export function magneticParameter(raw,min=-Infinity,max=Infinity){
 if(!Number.isFinite(raw))return raw;
 const integer=Math.round(raw);
 return integer>=min&&integer<=max&&raw>=integer-.1&&raw<=integer+.1?(integer||0):raw;
}
export function bindParameterRange(slider,edit,checkpoint,contactSnap){
 let dragging=false,step=slider.step,previous;
 const release=()=>{dragging=false;};
 slider.addEventListener('pointerdown',()=>{checkpoint();dragging=true;previous=+slider.value;step=slider.step==='any'?step:slider.step;slider.step='any';});
 for(const type of ['pointerup','pointercancel','lostpointercapture','blur'])slider.addEventListener(type,release);
 slider.addEventListener('keydown',e=>{if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Home','End','PageUp','PageDown'].includes(e.key)){release();slider.step=step;checkpoint();}});
 slider.oninput=()=>{const raw=+slider.value;const latched=dragging?contactSnap?.(raw,previous,(+slider.max-+slider.min)/Math.max(1,slider.getBoundingClientRect().width)):null;previous=raw;edit(dragging?(latched??magneticParameter(raw,+slider.min,+slider.max)):raw);};
}

const minScale=2,maxScale=800;
function rationalBreaks(ast,values,out=[]){
 if(!ast)return out;
 if(ast.op==='/'){const coeff=polynomial(ast.b,values);if(coeff&&coeff.length<=3)out.push(...quadraticRoots(coeff).roots.filter(Number.isFinite));}
 for(const child of [ast.a,ast.b,ast.c])if(child)rationalBreaks(child,values,out);
 return out;
}
const magneticKey=h=>h.kind==='vertex'?'c':h.kind==='width'?'a':h.key;
export class Plot{
 constructor(svg,getState,change,announce,ui={}){this.svg=svg;this.getState=getState;this.change=change;this.announce=announce;this.ui={windowLabel:'#windowLabel',...ui};this.view={cx:0,cy:0,scale:52};this.handles=[];this.points=[];this.drag=null;this.show=true;this.releasedContact=null;this.contacts=new Map();this.pinch=null;
  this.resizeObserver=new ResizeObserver(()=>this.draw());this.resizeObserver.observe(svg.parentElement);
  svg.addEventListener('contextmenu',e=>e.preventDefault());svg.addEventListener('pointerdown',e=>this.down(e));svg.addEventListener('pointermove',e=>this.move(e));for(const event of ['pointerup','pointercancel','lostpointercapture'])svg.addEventListener(event,e=>this.end(e));
  svg.addEventListener('wheel',e=>{e.preventDefault();this.zoom(e.deltaY<0?1.15:1/1.15,this.position(e));},{passive:false});
  svg.addEventListener('keydown',e=>this.key(e));
 }
 dispose(){this.resizeObserver.disconnect();}
 position(e){const r=this.svg.getBoundingClientRect();return{x:e.clientX-r.left,y:e.clientY-r.top};}
 world(q){return{x:(q.x-this.w/2)/this.view.scale+this.view.cx,y:(this.h/2-q.y)/(this.view.scaleY||this.view.scale)+this.view.cy};}
 screen(x,y){return{x:(x-this.view.cx)*this.view.scale+this.w/2,y:this.h/2-(y-this.view.cy)*(this.view.scaleY||this.view.scale)};}
 zoom(factor,anchor={x:this.w/2,y:this.h/2}){const before=this.world(anchor);this.view.scale=clamp(this.view.scale*factor,minScale,maxScale);if(this.view.scaleY)this.view.scaleY=Math.max(.01,Math.min(800,this.view.scaleY*factor));const after=this.world(anchor);this.view.cx+=before.x-after.x;this.view.cy+=before.y-after.y;this.draw();}
 home(){this.view={cx:0,cy:0,scale:52};this.draw();}
 drawRadicals(origin,lo,hi,step){
  if(!shouldShowRadicals(step))return;
  const group=el('g',{class:'radical-ticks'});this.svg.append(group);
  for(const axis of ['x','y']){
   if(axis==='x'&&(origin.y<30||origin.y>this.h-100)||axis==='y'&&(origin.x<100||origin.x>this.w-30))continue;
   const lanes=[[],[],[]],candidates=radicalCandidates(lo[axis],hi[axis],this.customRadicals||[]);let count=0;
   for(const tick of candidates){
    const q=this.screen(axis==='x'?tick.value:0,axis==='y'?tick.value:0),coordinate=axis==='x'?q.x:q.y,extent=axis==='x'?40:32;
    const lane=lanes.findIndex(list=>list.every(v=>Math.abs(v-coordinate)>extent+8));if(lane<0||coordinate<35||coordinate>(axis==='x'?this.w:this.h)-40)continue;
    lanes[lane].push(coordinate);
    const x=axis==='x'?q.x-20:tick.value>0?origin.x+14+lane*42:origin.x-48-lane*42,y=axis==='x'?(tick.value<0?origin.y-42-lane*31:origin.y+24+lane*31):q.y-19;
    const mark=el('g',{'data-root-label':`${axis} = ${tick.label} ≈ ${fmt(tick.value)}`,role:'img','aria-label':`${axis} = ${tick.label}`});
    mark.append(el('title',{},`${axis} = ${tick.label} ≈ ${fmt(tick.value)}`));
    mark.append(el('line',{x1:q.x-(axis==='y'?5:0),x2:q.x+(axis==='y'?5:0),y1:q.y-(axis==='x'?5:0),y2:q.y+(axis==='x'?5:0),class:'radical-mark'}));
    mark.append(el('line',{x1:q.x,y1:q.y,x2:axis==='x'?q.x:(tick.value>0?x:x+39),y2:axis==='x'?(tick.value<0?y+35:y):y+19,class:'radical-leader'}));
    const box=el('foreignObject',{x,y,width:40,height:38}),content=document.createElementNS('http://www.w3.org/1999/xhtml','div');content.className='radical-label';content.innerHTML=radicalMath(tick);box.append(content);mark.append(box);group.append(mark);
    if(++count>=4)break;
   }
  }
 }
 draw(){
  const r=this.svg.getBoundingClientRect();this.w=r.width;this.h=r.height;if(!this.w||!this.h)return;this.onViewport?.({min:this.world({x:0,y:0}).x,max:this.world({x:this.w,y:0}).x});const svg=this.svg;svg.replaceChildren();svg.setAttribute('viewBox',`0 0 ${this.w} ${this.h}`);
  const clipId=svg.id+'-clip',defs=el('defs'),clip=el('clipPath',{id:clipId});clip.append(el('rect',{width:this.w,height:this.h}));defs.append(clip);svg.append(defs);
  const grid=el('g',{class:'grid'}),labels=el('g',{class:'axis-labels'}),axes=el('g',{class:'axes'});svg.append(grid,axes,labels);
  const lo=this.world({x:0,y:this.h}),hi=this.world({x:this.w,y:0}),raw=70/this.view.scale,power=10**Math.floor(Math.log10(raw)),step=[1,2,5,10].find(v=>v*power>=raw)*power,origin=this.screen(0,0);
  for(let i=0,x=Math.ceil(lo.x/step)*step;x<hi.x&&i<160;i++,x+=step){const q=this.screen(x,0);grid.append(el('line',{x1:q.x,x2:q.x,y1:0,y2:this.h}));if(Math.abs(x)>step/100)labels.append(el('text',{x:q.x+4,y:Math.max(18,Math.min(this.h-8,origin.y+18))},fmt(x)));}
  const rawY=70/(this.view.scaleY||this.view.scale),powerY=10**Math.floor(Math.log10(rawY)),stepY=[1,2,5,10].find(v=>v*powerY>=rawY)*powerY;for(let i=0,y=Math.ceil(lo.y/stepY)*stepY;y<hi.y&&i<160;i++,y+=stepY){const q=this.screen(0,y);grid.append(el('line',{x1:0,x2:this.w,y1:q.y,y2:q.y}));if(Math.abs(y)>stepY/100)labels.append(el('text',{x:Math.max(8,Math.min(this.w-50,origin.x+8)),y:q.y-5},fmt(y)));}
  axes.append(el('line',{x1:origin.x,x2:origin.x,y1:0,y2:this.h}),el('line',{x1:0,x2:this.w,y1:origin.y,y2:origin.y}));labels.append(el('text',{x:this.w-20,y:Math.max(18,Math.min(this.h-8,origin.y-9))},this.xName||'x'),el('text',{x:Math.max(8,Math.min(this.w-20,origin.x+9)),y:18},'y'));
  const group=el('g',{'clip-path':`url(#${clipId})`});svg.append(group);const state=this.getState();this.handles=[];this.hitPaths=new Map();
  if(this.windowBand){const left=Math.max(0,this.screen(this.windowBand[0],0).x),right=Math.min(this.w,this.screen(this.windowBand[1],0).x);if(right>left)group.append(el('rect',{x:left,y:0,width:right-left,height:this.h,class:'window-band'}));}
  if(state.curveArea?.length>=3)group.append(el('polygon',{points:state.curveArea.map(p=>{const q=this.screen(p.x,p.y);return q.x+','+q.y;}).join(' '),class:'area-polygon',role:'img','aria-label':'두 곡선 사이의 넓이'}));
  if(this.areaPolygon?.length>=3)group.append(el('polygon',{points:this.areaPolygon.map(p=>{const q=this.screen(p.x,p.y);return`${q.x},${q.y}`;}).join(' '),class:'area-polygon'}));
  const jumpMarkers=[],jumpLabels=[];state.rows.forEach(row=>{
   if(row.visible===false)return;
   const segments=[],add=(a,b)=>segments.push({a,b});this.hitPaths.set(row.id,{row,segments});
   if(row.samples){for(const jump of row.jumps||[]){const a=this.screen(jump.x,jump.left),b=this.screen(jump.x,jump.right);if(!Number.isFinite(a.x+a.y+b.y))continue;const marker=el('g',{'aria-label':`불연속점 ${this.xName||'x'}=${fmt(jump.x)}`,role:'img'});marker.append(el('line',{x1:a.x,x2:a.x,y1:a.y,y2:b.y,class:`jump-guide color-${row.color}`,'stroke-dasharray':'5 5'}));for(const q of [a,b])marker.append(el('circle',{cx:q.x,cy:q.y,r:4,class:`jump-open color-${row.color}`}));if(Number.isFinite(jump.actual)){const q=this.screen(jump.x,jump.actual);marker.append(el('circle',{cx:q.x,cy:q.y,r:4,class:`jump-value color-${row.color}`}));}jumpMarkers.push(marker);group.append(marker);this.drawJumpLabel(marker,a,b,jump,jumpLabels);}let path='',previous=null;for(const p of row.samples){const q=this.screen(p.x,p.y);if(!Number.isFinite(p.y)||Math.abs(q.y)>this.h*8){previous=null;continue;}const join=previous&&!p.breakBefore&&Math.abs(q.y-previous.y)<this.h*.8;path+=`${join?'L':'M'}${q.x.toFixed(2)},${q.y.toFixed(2)}`;if(join)add(previous,q);previous=q;}group.append(el('path',{d:path,class:`curve color-${row.color}`,fill:'none'}));row.samples.forEach((p,i)=>{const before=row.samples[i-1],after=row.samples[i+1];if(Number.isFinite(p.y)&&(!before||!Number.isFinite(before.y)||p.breakBefore)&&(!after||!Number.isFinite(after.y)||after.breakBefore)){const q=this.screen(p.x,p.y);add(q,q);group.append(el('circle',{cx:q.x,cy:q.y,r:3,class:`lab-sample-point color-${row.color}`}));}});return;}
   if(!row.compiled||!row.visible||row.domainError)return;let d='',prev=null;const n=Math.min(3000,Math.ceil(this.w*2)), breaks=rationalBreaks(row.compiled.ast,state.values);
   const lim=this.h*8,edge=(good,bad)=>{let a=good,b=bad;for(let t=0;t<52;t++){const m=(a+b)/2;if(Number.isFinite(valueAt(row,m,state.values)))a=m;else b=m;}const pts=[];for(let k=1;k<=60;k++){const ex=a+(good-a)*2**-k;if(ex===good)continue;const ey=valueAt(row,ex,state.values);if(!Number.isFinite(ey))break;const eq=this.screen(ex,ey);if(Math.abs(eq.y)>lim)break;pts.push({x:ex,q:eq});if(eq.y<-this.h*.1||eq.y>this.h*1.1)break;if(Math.abs(ex-a)<1e-12)break;}return pts;};let bad=null;
   for(let i=0;i<=n;i++){const x=lo.x+(hi.x-lo.x)*i/n,y=valueAt(row,x,state.values),q=this.screen(x,y);if(!Number.isFinite(y)){if(prev&&!breaks.some(b=>b>=prev.x&&b<=x))for(const p of edge(prev.x,x)){add(prev.q,p.q);d+=`L${p.q.x.toFixed(2)},${p.q.y.toFixed(2)}`;prev=p;}prev=null;bad=x;continue;}if(Math.abs(q.y)>lim){prev=null;bad=null;continue;}if(!prev&&bad!==null&&!breaks.some(b=>b>=bad&&b<=x)){const pts=edge(x,bad).reverse();pts.forEach((p,j)=>{if(j)add(pts[j-1].q,p.q);d+=`${j?'L':'M'}${p.q.x.toFixed(2)},${p.q.y.toFixed(2)}`;});if(pts.length){add(pts.at(-1).q,q);d+=`L${q.x.toFixed(2)},${q.y.toFixed(2)}`;prev={x,q};bad=null;continue;}}bad=null;let connect=false;if(prev){const mid=valueAt(row,(x+prev.x)/2,state.values),my=this.screen(0,mid).y;connect=!breaks.some(b=>b>=prev.x&&b<=x)&&Number.isFinite(mid)&&Math.abs(q.y-prev.q.y)<this.h*.8&&Math.abs(my-(q.y+prev.q.y)/2)<3;}if(connect)add(prev.q,q);d+=`${connect?'L':'M'}${q.x.toFixed(2)},${q.y.toFixed(2)}`;prev={x,q};}
   group.append(el('path',{d,class:`curve color-${row.color}${this.translating===row.id?' curve-translating':''}`,fill:'none','stroke-dasharray':row.dashed?'8 5':'none','data-function':row.id}));
   if(!this.show||row.derived)return;
   const simple=row.text.replace(/\s/g,'').replace(/^y=/,'')==='a(x-b)^2+c';
   if(simple){const{a,b,c}=state.values;if(b>=row.min&&b<=row.max)this.handles.push({id:row.id+'v',row,x:b,y:c,kind:'vertex',label:a===0?'기준점 (a=0): b, c 조절':'꼭짓점: b, c 조절'});const x=b+1;if(x>=row.min&&x<=row.max)this.handles.push({id:row.id+'a',row,x,y:a+c,kind:'width',label:'벌어짐: a 조절'});}
   else if(row.compiled.params.length){const key=row.dragParam||row.compiled.params[0];const x=Number.isFinite(row.probe)?row.probe:1,y=valueAt(row,x,state.values);if(Number.isFinite(y))this.handles.push({id:row.id+'g',row,x,y,kind:'general',key,label:`${key} 조절점, x=${fmt(x)}`});}
  });
  this.drawSidedTangents(group,state.sidedTangents);
  this.drawDistanceSegments(group,state.distanceSegments);
  group.append(...jumpMarkers);(state.labPoints||this.points).forEach(p=>{const q=this.screen(p.x,p.y);if(!Number.isFinite(q.x+q.y))return;if(p.currentParameter){this.drawParameterMarker(group,p,q);}else if(p.sideDerivative){const point=el('circle',{cx:q.x,cy:q.y,r:6,class:'sided-derivative-point',role:'img','aria-label':'미분 기준점 ('+fmt(p.x)+', '+fmt(p.y)+')'});group.append(point);}else group.append(el('circle',{cx:q.x,cy:q.y,r:4,class:'analysis-point'}));});
  const magnetic=this.dragContactPoint||this.visibleReleasedContact(state);
  for(const mark of [this.contactPoint,magnetic])if(mark){const q=this.screen(mark.x,mark.y);if(Number.isFinite(q.x+q.y))group.append(el('circle',{cx:q.x,cy:q.y,r:mark===magnetic?9:7,class:'contact-point',...(mark===magnetic?{'data-magnetic-contact':'','aria-label':'접점에 맞춤',role:'img'}:{})}));}
  if(this.show&&state.tangentHandle)this.handles.push(state.tangentHandle);for(const h of this.handles){const q=this.screen(h.x,h.y);if(q.x<0||q.x>this.w||q.y<0||q.y>this.h)continue;const g=el('g',{class:`handle color-${h.row.color}`,'data-handle':h.id,tabindex:0,role:'button','aria-label':`${h.label}, 좌표 (${fmt(h.x)}, ${fmt(h.y)}). 방향키로 조절`});g.append(el('circle',{cx:q.x,cy:q.y,r:18,class:'hit-target'}),el('circle',{cx:q.x,cy:q.y,r:6}),el('text',{x:q.x+12,y:q.y-12},h.kind==='vertex'?`(${fmt(h.x)}, ${fmt(h.y)})`:h.kind==='width'?'a':h.key));group.append(g);}
  this.drawRadicals(origin,lo,hi,step);
  this.drawCoordinateMarker(group);
  // 그래프 위 필기: 좌표평면(세계 좌표)에 붙어 있어 이동·확대해도 그래프와 같이 움직인다.
  const ink=el('g',{class:'graph-ink','pointer-events':'none'});svg.append(ink);this.inkLayer=ink;
  for(const st of this.ink||[])ink.append(this.inkPath(st));
  const rangeLabel=findControl(this.ui.windowLabel);if(rangeLabel)rangeLabel.textContent=`${this.xName||'x'} ${fmt(lo.x)} ~ ${fmt(hi.x)}`;
 }
 inkPath(st){const d=(st.p||[]).map((pt,i)=>{const q=this.screen(pt[0],pt[1]);return (i?'L':'M')+q.x.toFixed(1)+','+q.y.toFixed(1);}).join('');return el('path',{d,fill:'none',stroke:st.c||'#d62828','stroke-width':st.w||3,'stroke-linecap':'round','stroke-linejoin':'round',opacity:st.h?0.35:1});}
 inkErase(q){const before=(this.ink||[]).length;this.ink=(this.ink||[]).filter(st=>!st.p.some(pt=>{const s=this.screen(pt[0],pt[1]);return Math.hypot(s.x-q.x,s.y-q.y)<14;}));if(this.ink.length!==before)this.draw();}
 pinchPoints(){const [a,b]=this.contacts.values();return {distance:Math.hypot(b.x-a.x,b.y-a.y),mid:{x:(a.x+b.x)/2,y:(a.y+b.y)/2}};}
 drawDistanceSegments(group,items=[]){
  for(const s of items){const p=this.screen(s.a.x,s.a.y);if(!Number.isFinite(p.x+p.y))continue;const q=s.b?this.screen(s.b.x,s.b.y):null;
   if(q&&Number.isFinite(q.x+q.y)){group.append(el('line',{x1:p.x,y1:p.y,x2:q.x,y2:q.y,class:'distance-segment'}),el('circle',{cx:q.x,cy:q.y,r:6,class:'distance-moving'}),el('text',{x:q.x+10,y:q.y-10,class:'distance-label'},'Q'));if(s.label)group.append(el('text',{x:(p.x+q.x)/2+8,y:(p.y+q.y)/2-8,class:'distance-label'},s.label));}
   group.append(el('circle',{cx:p.x,cy:p.y,r:6,class:'distance-fixed'}),el('text',{x:p.x-18,y:p.y-10,class:'distance-label','text-anchor':'end'},'P'));}
 }
 drawSidedTangents(group,items=[]){
  if(!items.length)return;
  const stamps=[];
  for(const item of items){
   const origin=this.screen(item.x,item.y);
   const factor=Math.max(1,Math.abs(item.value)),rawX=this.view.scale/factor,rawY=-(item.value/factor)*(this.view.scaleY||this.view.scale);
   const mag=Math.hypot(rawX,rawY);if(!Number.isFinite(origin.x)||!Number.isFinite(origin.y)||!Number.isFinite(mag)||mag===0)continue;
   const dx=rawX/mag,dy=rawY/mag;
   let lo=-Infinity,hi=Infinity;
   for(const [a,d,b] of [[origin.x,dx,this.w],[origin.y,dy,this.h]]){
    if(Math.abs(d)<1e-12){if(a<0||a>b){lo=1;hi=0;}continue;}
    const p=-a/d,q=(b-a)/d;
    lo=Math.max(lo,Math.min(p,q));hi=Math.min(hi,Math.max(p,q));
   }
   if(!Number.isFinite(lo)||!Number.isFinite(hi)||lo>=hi)continue;
   const side=item.side,point=t=>[origin.x+t*dx,origin.y+t*dy],p0=point(lo),p1=point(hi),label=(side==='left'?'좌접선 ':'우접선 ')+item.equation;
   const layer=el('g',{'class':'side-tangent side-tangent-'+side,'data-side-tangent':side,'aria-label':label,role:'img'});
   layer.append(el('line',{class:'side-tangent-line',x1:p0[0],y1:p0[1],x2:p1[0],y2:p1[1]}));group.append(layer);
   const text=el('text',{class:'side-tangent-equation'},label);layer.append(text);
   const width=Math.max(20,text.getComputedTextLength()),height=16;
   if(width>this.w-12){layer.removeChild(text);continue;}
   const preferred=side==='left'?-1:1,choices=[];
   const base=clamp(0,lo,hi),span=Math.min(86,(hi-lo)*.27);
   for(const t of [base+preferred*span,base-preferred*span,lo+(hi-lo)*.26,lo+(hi-lo)*.72,lo+(hi-lo)*.5]){
    const [x,y]=point(clamp(t,lo,hi));
    for(const offset of [preferred*14,-preferred*14,preferred*31,-preferred*31,preferred*49]){
     choices.push({x:clamp(x-width/2,6,this.w-width-6),y:clamp(y+offset,19,this.h-5),width,height});
    }
   }
   const clashes=(a,b)=>a.x<b.x+b.width+4&&a.x+a.width+4>b.x&&a.y-a.height<b.y+4&&a.y+4>b.y-b.height;
   const marker={x:origin.x-12,y:origin.y+9,width:24,height:20};
   const chosen=choices.find(c=>!clashes(c,marker)&&!stamps.some(p=>clashes(c,p)))||choices.find(c=>!stamps.some(p=>clashes(c,p)))||choices[0];
   if(chosen){stamps.push(chosen);text.setAttribute('x',chosen.x);text.setAttribute('y',chosen.y);}
  }
 }
 drawJumpLabel(group,a,b,jump,labels){
  if(a.x<0||a.x>this.w||Math.min(a.y,b.y)>this.h||Math.max(a.y,b.y)<0)return;
  const label=(this.xName||'x')+' = '+fmt(jump.x),text=el('text',{class:'jump-label',y:0},label);group.append(text);
  const width=text.getComputedTextLength(),x=clamp(a.x+8+width<=this.w-5?a.x+8:a.x-width-8,5,Math.max(5,this.w-width-5));
  const base=clamp((a.y+b.y)/2,17,this.h-6),choices=[0,-17,17,-34,34].map(d=>clamp(base+d,17,this.h-6));
  const y=choices.find(y=>!labels.some(l=>Math.abs(l.y-y)<16&&l.x<x+width+4&&x<l.x+l.w+4))??base;
  text.setAttribute('x',x);text.setAttribute('y',y);labels.push({x,y,w:width});
 }
 drawParameterMarker(group,p,q){
  if(q.x<0||q.x>this.w||q.y<0||q.y>this.h)return;
  const label=p.currentParameter+' = '+fmt(p.x)+' · '+fmt(p.y),mark=el('g',{'data-current-parameter':p.currentParameter,role:'img','aria-label':label});
  mark.append(el('circle',{cx:q.x,cy:q.y,r:8,class:'current-parameter-dot'}));
  const text=el('text',{class:'coordinate-marker-label',y:q.y<25?q.y+23:q.y-14},label);mark.append(text);group.append(mark);
  const w=text.getComputedTextLength();text.setAttribute('x',clamp(q.x+11+w<=this.w-5?q.x+11:q.x-w-11,5,Math.max(5,this.w-w-5)));
 }
 curveHit(q,reach,locked){
  const state=this.getState(),w=this.world(q),r=reach/this.view.scale,entries=[...this.hitPaths.values()].filter(e=>e.segments.length);
  const distance=p=>Math.hypot(p.x-q.x,p.y-q.y),hits=[];
  const push=(row,x,y,special=false)=>{const p=this.screen(x,y),d=distance(p);if(Number.isFinite(d)&&d<=reach&&p.x>=0&&p.x<=this.w&&p.y>=0&&p.y<=this.h)hits.push({row:row.id,x,y,d,special});};
  const near=(entry,p)=>entry.segments.some(({a,b})=>p.x>=a.x-1&&p.x<=b.x+1&&p.y>=Math.min(a.y,b.y)-2&&p.y<=Math.max(a.y,b.y)+2);
  for(const entry of entries){const {row,segments}=entry;if(locked&&locked.row!==row.id)continue;
   for(const {a,b} of segments){if(q.x+reach<a.x||q.x-reach>b.x||q.y+reach<Math.min(a.y,b.y)||q.y-reach>Math.max(a.y,b.y))continue;
    const dx=b.x-a.x,dy=b.y-a.y,ratio=dx||dy?clamp(((q.x-a.x)*dx+(q.y-a.y)*dy)/(dx*dx+dy*dy),0,1):0;
    const world=this.world({x:a.x+ratio*dx,y:a.y+ratio*dy});
    if(locked&&row.samples&&(row.jumps||[]).some(j=>j.x>Math.min(locked.x,world.x)&&j.x<Math.max(locked.x,world.x)))continue;
    if(locked){const lx=this.screen(locked.x,0).x,tx=this.screen(world.x,0).x;let reached=Math.min(lx,tx);for(const s of segments){if(s.b.x+1e-7<reached)continue;if(s.a.x>reached+1e-7)break;reached=Math.max(reached,s.b.x);if(reached+1e-7>=Math.max(lx,tx))break;}if(reached+1e-7<Math.max(lx,tx))continue;}
    let y=row.samples?world.y:valueAt(row,world.x,state.values);
    if(row.samples&&row.hitEvaluate){y=row.hitEvaluate(world.x,state.values);if(!Number.isFinite(y)||Math.abs(this.screen(world.x,y).y-(a.y+ratio*dy))>2)continue;}
    push(row,world.x,y);
   }
   if(row.samples||!hits.some(h=>h.row===row.id))continue;
   const zero={min:-Infinity,max:Infinity,compiled:{ast:{op:'num',value:0},evaluate:()=>0}};
   const checked=(x,y)=>{const p=this.screen(x,y);if(near(entry,p))push(row,x,y,true);};
   checked(0,valueAt(row,0,state.values));
   // Restrict the solve to continuous stroke intervals near the gesture.
   const pieces=[];for(const s of segments){if(s.b.x<q.x-reach||s.a.x>q.x+reach)continue;const tail=pieces.at(-1);if(tail&&tail.b===s.a)tail.b=s.b;else pieces.push({...s});}
   for(const piece of pieces){const lo=Math.max(w.x-r,this.world(piece.a).x),hi=Math.min(w.x+r,this.world(piece.b).x);if(lo>=hi)continue;
    for(const other of [null,...entries]){if(other&&(other===entry||other.row.samples||!other.row.compiled))continue;
     const found=intersections(row,other?.row||zero,state.values,lo,hi,48);
     for(const p of found.points.slice(0,20)){if(p.residual<=1e-8&&(!other||near(other,this.screen(p.x,p.y))))checked(p.x,p.y);}
    }
   }
  }
  return hits.sort((a,b)=>Number(b.special)-Number(a.special)||a.d-b.d)[0]||null;
 }
 drawCoordinateMarker(group){
  if(!this.coordinateMarker)return;
  const mark=this.coordinateMarker,entry=this.hitPaths.get(mark.row);
  if(!entry?.segments.length){this.coordinateMarker=null;return;}
  const row=entry.row,x=mark.x,y=row.samples?(row.hitEvaluate?row.hitEvaluate(x,this.getState().values):mark.y):valueAt(row,x,this.getState().values),q=this.screen(x,y);
  if(!Number.isFinite(y)){this.coordinateMarker=null;return;}
  mark.y=y;
  if(q.x<0||q.x>this.w||q.y<0||q.y>this.h)return;
  const label='('+fmt(x)+', '+fmt(y)+')';
  const point=el('g',{class:'coordinate-marker','data-coordinate-marker':'',role:'img','aria-label':label});
  point.append(el('circle',{class:'coordinate-marker-hit',cx:q.x,cy:q.y,r:18}),el('circle',{class:'coordinate-marker-dot',cx:q.x,cy:q.y,r:5}));
  const text=el('text',{class:'coordinate-marker-label',x:0,y:q.y<24?q.y+20:q.y-11},label);
  point.append(text);group.append(point);
  const width=text.getComputedTextLength(),right=q.x+11,left=q.x-11-width;
  text.setAttribute('x',Math.max(5,Math.min(this.w-width-5,right+width<=this.w-5?right:left)));
 }
 down(e){if(e.pointerType==='touch'){
   if(this.contacts.size>=2)return;
   this.contacts.set(e.pointerId,this.position(e));
   if(this.contacts.size===2){
    this.svg.setPointerCapture(e.pointerId);
    const {distance,mid}=this.pinchPoints();
    this.pinch={distance:Math.max(1,distance),focus:this.world(mid),view:{...this.view}};
    clearTimeout(this.holdTimer);if(this.drag?.translate){this.onTranslate(this.drag.translate.row,this.drag.translate.h,this.drag.translate.k,'end');this.translating=null;}
    if(this.drawing){this.drawing.el?.remove();this.drawing=null;}
    if(!this.drag)this.change(null,true);
    this.drag=null;this.dragContactPoint=null;this.releasedContact=null;return;
   }
  }else if(e.button!==undefined&&e.button!==0)return;
  if(this.inkMode){const q=this.position(e),w=this.world(q);this.svg.setPointerCapture(e.pointerId);
   if(this.inkMode==='erase'){this.inkErase(q);this.drawing={id:e.pointerId,erase:true};return;}
   this.drawing={id:e.pointerId,last:q,st:{c:this.inkColor||'#d62828',w:this.inkWidth||3,p:[[+w.x.toFixed(3),+w.y.toFixed(3)]]}};
   this.drawing.el=this.inkPath(this.drawing.st);this.inkLayer?.append(this.drawing.el);return;}
  if(this.onPickX){const callback=this.onPickX;this.onPickX=null;callback(this.world(this.position(e)).x);return;}const id=e.target.closest('[data-handle]')?.dataset.handle,h=this.handles.find(v=>v.id===id);this.svg.setPointerCapture(e.pointerId);const q=this.position(e);if(!h&&e.target.closest('[data-coordinate-marker]')){
   this.drag={id:e.pointerId,marker:true,offset:{x:this.coordinateMarker.x-this.world(q).x,y:this.coordinateMarker.y-this.world(q).y}};return;
  }
  const at=this.world(q);
  this.drag=h?{h,id:e.pointerId,snap:{touch:e.pointerType==='touch',rawKey:this.getState().values[magneticKey(h)]},offset:{x:h.x-at.x,y:h.y-at.y}}:{id:e.pointerId,start:q,view:{...this.view},panning:false};
  if(h){this.releasedContact=null;this.change(null,true);}
  else{const d=this.drag;clearTimeout(this.holdTimer);this.holdTimer=setTimeout(()=>{if(this.drag!==d||d.panning||this.pinch||!this.onTranslate)return;const hit=this.curveHit(q,e.pointerType==='touch'?22:12);if(!hit)return;d.translate={row:hit.row,start:this.world(q),h:0,k:0};this.translating=hit.row;try{navigator.vibrate?.(30);}catch{}this.onTranslate(hit.row,0,0,'start');this.draw();},1000);}
 }
 move(e){const q=this.position(e);
  if(this.drawing&&this.drawing.id===e.pointerId){if(this.drawing.erase){this.inkErase(q);return;}if(Math.hypot(q.x-this.drawing.last.x,q.y-this.drawing.last.y)<1.5)return;this.drawing.last=q;const w=this.world(q);this.drawing.st.p.push([+w.x.toFixed(3),+w.y.toFixed(3)]);if(this.drawing.st.p.length<=1500)this.drawing.el.setAttribute('d',this.inkPath(this.drawing.st).getAttribute('d'));return;}
  if(this.contacts.has(e.pointerId))this.contacts.set(e.pointerId,q);
  if(this.pinch){
   if(!this.contacts.has(e.pointerId)||this.contacts.size!==2)return;
   const {distance,mid}=this.pinchPoints(),{distance:initial,focus,view}=this.pinch,factor=distance/initial;
   const scale=clamp(view.scale*factor,minScale,maxScale),scaleY=view.scaleY?clamp(view.scaleY*factor,.01,800):undefined;
   this.view={...view,scale,...(scaleY?{scaleY}:{}),cx:focus.x-(mid.x-this.w/2)/scale,cy:focus.y+(mid.y-this.h/2)/(scaleY||scale)};
   this.draw();return;
  }
  if(!this.drag||this.drag.id!==e.pointerId)return;
  const p=this.world(q),d=this.drag;
  if(d.translate){const t=d.translate,raw=14/this.view.scale,pw=10**Math.floor(Math.log10(raw)),unit=[1,2,5,10].find(v=>v*pw>=raw)*pw,ry=14/(this.view.scaleY||this.view.scale),py=10**Math.floor(Math.log10(ry)),uy=[1,2,5,10].find(v=>v*py>=ry)*py;const h=+(Math.round((p.x-t.start.x)/unit)*unit).toFixed(10),k=+(Math.round((p.y-t.start.y)/uy)*uy).toFixed(10);if(h!==t.h||k!==t.k){t.h=h;t.k=k;this.onTranslate(t.row,h,k,'move');}return;}
  if(d.h)this.adjust(d.h,{x:p.x+d.offset.x,y:p.y+d.offset.y},d.snap);
  else if(d.marker){const target=this.screen(p.x+d.offset.x,p.y+d.offset.y);const hit=this.curveHit(target,18,this.coordinateMarker);if(hit){this.coordinateMarker=hit;this.draw();}}
  else{
   const dx=q.x-d.start.x,dy=q.y-d.start.y;
   if(!d.panning){if(Math.hypot(dx,dy)<(e.pointerType==='touch'?10:6))return;clearTimeout(this.holdTimer);d.panning=true;this.change(null,true);}
   this.view.cx=d.view.cx-dx/this.view.scale;this.view.cy=d.view.cy+dy/(this.view.scaleY||this.view.scale);this.draw();
  }
 }
 end(e){if(this.drawing&&this.drawing.id===e.pointerId){const d=this.drawing;this.drawing=null;if(!d.erase&&d.st.p.length>=1){if(d.st.p.length===1)d.st.p.push([...d.st.p[0]]);(this.ink||=[]).push(d.st);if(this.ink.length>300)this.ink.shift();}this.onInk?.();this.draw();return;}
  this.contacts.delete(e.pointerId);if(this.pinch){
   if(this.contacts.size!==0)return;
   this.pinch=null;this.change(null,false,true);return;
  }
  if(this.drag?.id===e.pointerId){
   const d=this.drag;this.drag=null;clearTimeout(this.holdTimer);
   if(d.translate){this.translating=null;this.onTranslate(d.translate.row,d.translate.h,d.translate.k,'end');return;}
   if(d.h&&e.type==='pointerup'&&d.snap.contact&&this.dragContactPoint){
    this.releasedContact={moving:d.h.row.id,reference:d.snap.contact.row.id,x:this.dragContactPoint.x};
   }
   this.dragContactPoint=null;
   if(d.h||d.panning){this.change(null,false,true);return;}
   if(!d.marker&&e.type==='pointerup'){
    const q=this.position(e);if(Math.hypot(q.x-d.start.x,q.y-d.start.y)>=6)return;
    this.coordinateMarker=this.curveHit(q,e.pointerType==='touch'?14:9);this.draw();
   }
  }
 }
 adjust(h,target,snap){const s=this.getState(),changes={};const clamp=(key,v)=>Math.max(s.ranges[key].min,Math.min(s.ranges[key].max,v));if(h.kind==='tangent-contact')changes[h.key]=clamp(h.key,target.x);else if(h.kind==='vertex'){changes.b=clamp('b',target.x);changes.c=clamp('c',target.y);}else if(h.kind==='width')changes.a=clamp('a',target.y-s.values.c);else{const range=s.ranges[h.key],v=solveDrag(h.row.compiled.evaluate,snap?.[h.key]===undefined?s.values:{...s.values,[h.key]:snap[h.key]},h.key,h.x,target.y,range.min,range.max);if(v===null){this.announce('이 점에서는 매개변수의 변화가 감지되지 않습니다. 조절점의 x 위치를 바꾸거나 슬라이더를 사용하세요.');return;}changes[h.key]=v;}
   if(snap){
    for(const [key,value] of Object.entries(changes))snap[key]=value;
    const latched=h.kind!=='tangent-contact'&&this.snapToContact(h,s,changes,snap);
    if(!latched)for(const key of Object.keys(changes))changes[key]=magneticParameter(changes[key],s.ranges[key].min,s.ranges[key].max);
   }
   this.change(changes);}
 visibleReleasedContact(state){
  const mark=this.releasedContact;
  if(!mark)return null;
  const a=state.rows.find(r=>r.id===mark.moving&&r.visible&&r.compiled),b=state.rows.find(r=>r.id===mark.reference&&r.visible&&r.compiled);
  if(a&&b){
   const y=valueAt(b,mark.x,state.values);
   try{if(Math.abs(valueAt(a,mark.x,state.values)-y)<1e-7&&Math.abs(slopeAt(a,mark.x,state.values)-slopeAt(b,mark.x,state.values))<2e-5)return {x:mark.x,y};}catch{}
  }
  this.releasedContact=null;
  return null;
 }
 snapToContact(h,state,changes,gesture){
  const key=magneticKey(h),range=state.ranges[key];
  if(!range||!h.row.visible||h.row.derived||!Number.isFinite(changes[key]))return false;
  const raw={...state.values,...changes};
  const lo=this.world({x:0,y:0}).x,hi=this.world({x:this.w,y:0}).x;
  const position=p=>h.kind==='vertex'?p.c:h.kind==='width'?p.a+p.c:valueAt(h.row,h.x,p);
  const scale=this.view.scaleY||this.view.scale;
  const offset=k=>(position({...raw,[key]:k})-position(raw))*scale;
  const distance=k=>Math.abs(offset(k));
  const before=gesture.rawKey;
  gesture.rawKey=raw[key];
  const reach=gesture.touch?14:8,release=gesture.touch?23:14;
  const crossed=k=>{
   if(!Number.isFinite(before)||distance(before)>(gesture.touch?76:48))return false;
   return offset(k)*((position({...raw,[key]:k})-position({...raw,[key]:before}))*scale)<0;
  };
  const visible=mark=>{const q=this.screen(mark.x,mark.y);return q.x>=0&&q.x<=this.w&&q.y>=0&&q.y<=this.h;};
  const candidates=state.rows.filter(row=>row!==h.row&&contactCurve(row)&&sameContactAxis(row,h.row));
  const previous=gesture.contact;
  if(previous&&candidates.includes(previous.row)&&distance(previous.value)<=release&&visible(previous.point)){
   const p={...raw,[key]:previous.value}, {x}=previous.point,y=valueAt(previous.row,x,p);
   try{if(Math.abs(valueAt(h.row,x,p)-y)<1e-7&&Math.abs(slopeAt(h.row,x,p)-slopeAt(previous.row,x,p))<2e-5){
    changes[key]=previous.value;this.dragContactPoint={x,y};return true;
   }}catch{}
  }
  gesture.contact=null;this.dragContactPoint=null;
  let best,d=Infinity;
  for(const row of candidates){const c=dragContact(h.row,row,raw,key,range,lo,hi);if(!c||!visible(c.point))continue;const next=distance(c.value);if((next<=reach||crossed(c.value))&&next<d){best={...c,row};d=next;}}
  if(!best)return false;
  gesture.contact=best;changes[key]=best.value;this.dragContactPoint=best.point;return true;
 }

 key(e){const id=e.target.closest('[data-handle]')?.dataset.handle,h=this.handles.find(v=>v.id===id);if(!h||!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key))return;e.preventDefault();this.change(null,true);const p={x:h.x,y:h.y},delta=e.shiftKey?.5:.1;if(e.key==='ArrowUp')p.y+=delta;if(e.key==='ArrowDown')p.y-=delta;if(e.key==='ArrowLeft')p.x-=delta;if(e.key==='ArrowRight')p.x+=delta;this.adjust(h,p);this.change(null,false,true);this.svg.querySelector(`[data-handle="${id}"]`)?.focus();}
}





