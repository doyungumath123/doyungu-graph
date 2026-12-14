// Panels keep the same live DOM and application state when detached.
const detached=new Map();
const popupPrefix='doyungu-'+Math.random().toString(36).slice(2);
export const panelDocuments=()=>{for(const p of [...detached.values()])if(p.window.closed)p.restore?.();return[document,...[...detached.values()].map(p=>p.document)];};
export const findControl=selector=>{for(const doc of panelDocuments()){const node=doc.querySelector(selector);if(node)return node;}return null;};
export function restoreDetachedPanel(key){const entry=detached.get(key);if(entry){entry.restore();entry.window.close();}}
export function createDetachButton(panel,title,key,notify,companions=[]){
 const button=document.createElement('button');button.type='button';button.className='detach-button';button.textContent='새 창';button.setAttribute('aria-label',title+' 창 분리');
  button.onclick=()=>{
   if(detached.has(key)){detached.get(key).window.focus();return;}
   const popup=window.open('', popupPrefix+'-'+key,'popup=yes,width=440,height=780,resizable=yes,scrollbars=yes');
   if(!popup){notify('별도 창을 열지 못했습니다. 브라우저의 팝업 허용 여부를 확인해 주세요.');return;}
   const doc=popup.document;doc.title='도윤구 그래프 | '+title;
   const style=doc.createElement('link');style.rel='stylesheet';style.href=new URL('./style.css',location.href).href;doc.head.append(style);
   const icon=doc.createElement('link');icon.rel='icon';icon.href='data:,';doc.head.append(icon);
   doc.documentElement.lang='ko';doc.body.className='detached-window';
   const bar=doc.createElement('div');bar.className='detached-toolbar';const caption=doc.createElement('strong');caption.textContent=title;const dock=doc.createElement('button');dock.textContent='다시 합치기';bar.append(caption,dock);
   const main=doc.createElement('main');doc.body.append(bar,main);
   const placeholder=document.createElement('section');placeholder.className='detached-placeholder';const label=document.createElement('p');label.textContent=title+' 창이 분리되어 있습니다.';const focus=document.createElement('button');focus.textContent='창 보기';const back=document.createElement('button');back.textContent='다시 합치기';placeholder.append(label,focus,back);panel.replaceWith(placeholder);
   const entry={window:popup,document:doc,panel,placeholder};detached.set(key,entry);
   if(panel.matches('aside'))main.append(panel);
   else{const aside=doc.createElement('aside');aside.append(panel);main.append(aside);}
   const markers=companions.map(node=>{const marker=document.createComment('detached control position');node.before(marker);panel.append(node);return [marker,node];});
   button.hidden=true;
   let restoring=false,watcher;
   const restore=()=>{if(restoring)return;restoring=true;clearInterval(watcher);button.hidden=false;for(const [marker,node] of markers)marker.replaceWith(node);if(placeholder.isConnected)placeholder.replaceWith(panel);detached.delete(key);notify('');};
   entry.restore=restore;
   watcher=setInterval(()=>{if(popup.closed)restore();},350);
   const close=()=>{restore();popup.close();};dock.onclick=close;back.onclick=close;focus.onclick=()=>popup.focus();
   popup.addEventListener('beforeunload',restore,{once:true});popup.addEventListener('pagehide',restore,{once:true});popup.focus();notify('');
  };
 return button;
}
export function attachPanelButtons(notify){
 const sidebar=document.querySelector('main>aside'),parameters=document.querySelector('#sourcePane>.parameters');
 sidebar.querySelector('.equations>.section-head').append(createDetachButton(sidebar,'그래프 작업 도구','workspace-controls',notify,[parameters]));
 window.addEventListener('beforeunload',()=>{for(const entry of [...detached.values()])entry.window.close();});
}

