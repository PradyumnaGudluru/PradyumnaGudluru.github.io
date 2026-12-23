/* Workbench shared helpers: code viewer, narration feed, runner with "follow the code" playback */
(function(){
const WB=window.WB={};
WB.$=id=>document.getElementById(id);
/* Theme colors never change at runtime, so read each one once. */
const cssCache={};
WB.css=n=>cssCache[n]||(cssCache[n]=getComputedStyle(document.documentElement).getPropertyValue(n).trim());
/* Canvas sizing: sizes come from a ResizeObserver, so drawing never forces a page layout. */
const cvs=new Map();
function track(cv){
  let m=cvs.get(cv);if(m)return m;
  m={h:+cv.getAttribute('height'),w:0,vis:true,key:null};cvs.set(cv,m);
  cv.style.height=m.h+'px';m.w=cv.clientWidth;
  if(window.ResizeObserver)new ResizeObserver(()=>{const w=cv.clientWidth;if(w!==m.w){m.w=w;m.key=null;WB.touch();}}).observe(cv);
  else window.addEventListener('resize',()=>{m.w=cv.clientWidth;m.key=null;WB.touch();});
  if(window.IntersectionObserver)new IntersectionObserver(es=>{m.vis=es[es.length-1].isIntersecting;if(m.vis){m.key=null;WB.touch();}},{rootMargin:'120px'}).observe(cv);
  return m;
}
WB.fit=function(cv){const m=track(cv),d=Math.min(2,window.devicePixelRatio||1),w=Math.round(m.w*d),h=Math.round(m.h*d);if(cv.width!==w||cv.height!==h){cv.width=w;cv.height=h;}const x=cv.getContext('2d');x.setTransform(d,0,0,d,0,0);return [x,m.w,m.h];};
/* Draw a canvas only when it is on screen and what it shows (key) has changed. */
WB.paint=function(id,key,draw){
  const m=track(WB.$(id));if(!m.vis||!m.w||m.key===key)return;
  m.key=key;
  try{draw();}catch(e){WB.fail(id,e);}
};
WB.repaint=function(){cvs.forEach(m=>{m.key=null;});WB.touch();};
/* Report a drawing or logic error once, and keep the simulator running. */
const failed={};
WB.fail=function(where,e){if(!failed[where]){failed[where]=1;console.error('Workbench: '+where,e);}};
/* Rounded rectangle, also on browsers without ctx.roundRect. */
WB.roundRect=function(x,l,t,w,h,r){if(x.roundRect){x.roundRect(l,t,w,h,r);return;}x.moveTo(l+r,t);x.arcTo(l+w,t,l+w,t+h,r);x.arcTo(l+w,t+h,l,t+h,r);x.arcTo(l,t+h,l,t,r);x.arcTo(l,t,l+w,t,r);x.closePath();};
/* Page writes that are skipped when the value has not changed. */
const last=new Map();
function changed(k,v){if(last.get(k)===v)return false;last.set(k,v);return true;}
WB.text=(id,v)=>{v=String(v);if(changed('t'+id,v))WB.$(id).textContent=v;};
WB.html=(id,v)=>{if(changed('h'+id,v))WB.$(id).innerHTML=v;};
WB.attr=(id,n,v)=>{v=String(v);if(changed('a'+n+'/'+id,v))WB.$(id).setAttribute(n,v);};
WB.style=(id,n,v)=>{v=String(v);if(changed('s'+n+'/'+id,v))WB.$(id).style[n]=v;};
WB.cls=(id,n,on)=>{if(changed('c'+n+'/'+id,!!on))WB.$(id).classList.toggle(n,!!on);};
/* Views that collect changes and write them to the page once per frame. */
const views=[];
let hotUntil=0;
WB.touch=()=>{hotUntil=performance.now()+1000;};
WB.esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
/* Code viewer: spec={title,file,lines:[[key,text,comment],...]} */
WB.Code=function(el,spec){
  const me=this;me.el=el;me.keys={};
  let h='<div class="ch"><div>'+WB.esc(spec.title)+'<span class="f">'+WB.esc(spec.file||'')+'</span></div><span class="st">waiting</span></div><ol>';
  spec.lines.forEach((l,i)=>{h+='<li data-k="'+l[0]+'"><span class="no">'+(i+1)+'</span><span><span class="t">'+WB.esc(l[1])+'</span>'+(l[2]?'<span class="cm">// '+WB.esc(l[2])+'</span>':'')+'</span></li>';});
  el.classList.add('code');el.innerHTML=h+'</ol>';
  el.querySelectorAll('li').forEach(li=>me.keys[li.dataset.k]=li);
  const st=el.querySelector('.st'),lis=Object.keys(me.keys);
  let seen=new Set(),now=null,txt='waiting',cls='',dirty=false;const shown={};
  me.begin=function(){seen.clear();now=null;dirty=true;};
  me.mark=function(k){if(now)seen.add(now);if(me.keys[k]){seen.delete(k);now=k;}dirty=true;};
  me.status=function(t,c){txt=t;cls=c||'';dirty=true;};
  me.running=()=>txt==='running';
  me.idle=function(){if(now){seen.add(now);now=null;}me.status('waiting','');};
  me.flush=function(){if(!dirty)return;dirty=false;
    lis.forEach(k=>{const c=k===now?'now':seen.has(k)?'seen':'';if((shown[k]||'')!==c){shown[k]=c;me.keys[k].className=c;}});
    if(st.textContent!==txt)st.textContent=txt;const sc='st'+(cls?' '+cls:'');if(st.className!==sc)st.className=sc;};
  views.push(me);
};
/* Narration feed, newest first */
WB.Feed=function(el,max){
  const me=this;let buf=[],at=0;max=max||40;
  me.say=function(kind,html,stamp){buf.push([kind,html,stamp]);if(buf.length>max)buf.shift();};
  me.clear=function(){buf=[];el.innerHTML='';};
  me.flush=function(now,live){if(!buf.length||(live&&now-at<250))return;at=now;
    const f=document.createDocumentFragment();
    for(let i=buf.length-1;i>=0;i--){const b=buf[i],d=document.createElement('div');d.className='it k-'+b[0];d.innerHTML=(b[2]?'<small>'+b[2]+'</small>':'')+b[1];f.appendChild(d);}
    buf=[];el.prepend(f);while(el.children.length>max)el.lastChild.remove();};
  views.push(me);
};
/* Console log, newest last. Keeps your place if you scroll up. */
WB.Log=function(el,max){
  const me=this;let buf=[],at=0;max=max||200;
  me.line=function(cls,text){buf.push([cls,text]);if(buf.length>max)buf.shift();};
  me.clear=function(){buf=[];el.textContent='';};
  me.flush=function(now,live){if(!buf.length||(live&&now-at<250))return;at=now;
    const stick=el.scrollHeight-el.scrollTop-el.clientHeight<30,f=document.createDocumentFragment();
    buf.forEach(b=>{const d=document.createElement('div');d.className=b[0];d.textContent=b[1];f.appendChild(d);});
    buf=[];el.appendChild(f);while(el.childNodes.length>max)el.removeChild(el.firstChild);if(stick)el.scrollTop=el.scrollHeight;};
  views.push(me);
};
/* Plays one queued item. how: 'full' (highlight + narrate), 'skim' (highlight only) or 'quiet' (no narration). */
WB.player=function(o){return function(it,how){
  const cv=o.codes[it.task];
  if(it.begin){cv.begin();cv.status('running','run');}
  cv.mark(it.key);
  if(it.fn)it.fn();
  if(o.also)o.also(it,how);
  if(how==='full'&&it.say)o.feed.say(it.kind||it.task,it.say,o.stamp(it.t));
  if(it.end)cv.idle();
};};
/* Runner. o={reset,step,time,onItem,render,speed,lineMs,codes,canStep}. Items: {t, fn?, skim?, ...}.
   Follow mode holds the clock on each line. Items marked skim are routine repeats: they run at clock speed. */
WB.Runner=function(o){
  const R=this;R.now=0;R.paused=false;R.speed=o.speed||1;R.follow=true;R.lineMs=o.lineMs||250;R.Q=[];R.wait=0;
  /* keep Q sorted by time; equal times stay in the order they were added */
  R.push=it=>{const Q=R.Q;let i=Q.length;while(i>0&&Q[i-1].t>it.t)i--;if(i===Q.length)Q.push(it);else Q.splice(i,0,it);};
  R.reset=()=>{R.now=0;R.Q.length=0;R.wait=0;o.reset();WB.touch();};
  function take(how){const it=R.Q.shift();R.now=Math.max(R.now,it.t);o.onItem(it,how);}
  /* Finish the pass in progress at once, keeping every state change. */
  R.settle=()=>{while(R.Q.length)take('quiet');R.wait=0;if(o.codes)Object.values(o.codes).forEach(c=>c.idle());WB.touch();};
  /* An input changed: in follow mode, stop narrating old data and react to the new value. */
  R.interrupt=()=>{WB.touch();if(R.follow&&!R.paused)R.settle();};
  R.advance=function(dt){
    const tb=performance.now(),room=()=>performance.now()-tb<8,Q=R.Q;
    if(R.follow){
      if(R.wait>0){R.wait-=dt;if(R.wait>0)return;R.wait=0;}
      const target=R.now+dt*R.speed;
      for(;;){
        if(Q.length&&!Q[0].skim){take('full');R.wait=R.lineMs;return;}
        if(Q.length&&Q[0].t<=target&&Q[0].t<=Math.max(R.now,o.time()+1)){take('skim');continue;}
        if(o.time()+1>target||!room())break;
        o.step();
      }
      R.now=Math.max(R.now,o.time()+1<=target?o.time():target);
    }else{
      const target=R.now+dt*R.speed;
      while(o.time()+1<=target&&room())o.step();
      R.now=Math.max(R.now,o.time()+1<=target?o.time():target);
      while(Q.length&&Q[0].t<=R.now)take('full');
    }
  };
  R.stepOnce=function(){
    WB.touch();
    if(!R.Q.length&&o.canStep&&!o.canStep())return;
    let g=0;while(!R.Q.length&&g++<200000)o.step();
    if(R.Q.length){take('full');R.wait=R.lineMs;}
  };
  let prev=performance.now(),cost=0;
  function frame(n){
    requestAnimationFrame(frame);
    /* 60 fps is plenty on 120/144 Hz screens; drop to 30 when drawing is slow on this machine */
    if(n-prev<(cost>9?28:12))return;
    const dt=Math.min(250,n-prev);prev=n;
    if(R.paused&&n>hotUntil)return;
    const t0=performance.now();
    try{if(!R.paused)R.advance(dt);}catch(e){WB.fail('step',e);}
    try{o.render(R.now);}catch(e){WB.fail('render',e);}
    const live=!R.follow&&!R.paused;views.forEach(v=>v.flush(n,live));
    cost+=(performance.now()-t0-cost)*0.1;
  }
  R.start=()=>{
    prev=performance.now();WB.touch();
    ['input','change','click','pointerup','keyup'].forEach(e=>document.addEventListener(e,WB.touch,{passive:true}));
    window.addEventListener('resize',WB.repaint);
    if(document.fonts&&document.fonts.ready)document.fonts.ready.then(WB.repaint);
    if(document.fonts&&document.fonts.addEventListener)document.fonts.addEventListener('loadingdone',WB.repaint);
    requestAnimationFrame(frame);
  };
};
/* Small control helpers */
WB.toggle=function(id,fn){const b=WB.$(id);b.addEventListener('click',()=>{const on=b.getAttribute('aria-pressed')!=='true';b.setAttribute('aria-pressed',on);fn(on);});return b;};
WB.slider=function(id,fmt,fn){const i=WB.$(id),o=WB.$(id+'V');const upd=()=>{o.textContent=fmt?fmt(+i.value):i.value;};i.addEventListener('input',()=>{upd();fn(+i.value);});upd();return i;};
WB.setSeg=function(id,fn){const g=WB.$(id);g.querySelectorAll('button').forEach(b=>b.addEventListener('click',()=>{g.querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',x===b));fn(b.dataset.v);}));};
/* Standard run controls: pause, step, reset, mode, speed */
WB.bindRun=function(R,hooks){
  const pause=WB.$('pause');
  pause.addEventListener('click',()=>{R.paused=!R.paused;pause.setAttribute('aria-pressed',R.paused);pause.textContent=R.paused?'Resume':'Pause';});
  WB.$('step').addEventListener('click',()=>{R.paused=true;pause.setAttribute('aria-pressed',true);pause.textContent='Resume';R.stepOnce();});
  WB.$('reset').addEventListener('click',()=>{R.reset();if(hooks&&hooks.reset)hooks.reset();});
  WB.setSeg('mode',v=>{R.follow=(v==='follow');R.wait=0;if(hooks&&hooks.mode)hooks.mode(v);});
  const sp=WB.$('speed');if(sp)sp.addEventListener('change',()=>{R.speed=+sp.value;});
  const ls=WB.$('lineSpeed');if(ls)ls.addEventListener('change',()=>{R.lineMs=+ls.value;});
};
})();
