/* Workbench shared helpers: code viewer, narration feed, runner with "follow the code" playback */
(function(){
const WB=window.WB={};
WB.$=id=>document.getElementById(id);
WB.fit=function(cv){if(!cv._h)cv._h=+cv.getAttribute('height');const H=cv._h;cv.style.height=H+'px';const r=cv.getBoundingClientRect(),d=window.devicePixelRatio||1;const w=Math.round(r.width*d),h=Math.round(H*d);if(cv.width!==w||cv.height!==h){cv.width=w;cv.height=h;}const x=cv.getContext('2d');x.setTransform(d,0,0,d,0,0);return [x,r.width,H];};
WB.css=n=>getComputedStyle(document.documentElement).getPropertyValue(n).trim();
WB.esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
/* Code viewer: spec={title,file,lines:[[key,text,comment],...]} */
WB.Code=function(el,spec){
  const me=this;me.el=el;me.keys={};
  let h='<div class="ch"><div>'+WB.esc(spec.title)+'<span class="f">'+WB.esc(spec.file||'')+'</span></div><span class="st">waiting</span></div><ol>';
  spec.lines.forEach((l,i)=>{h+='<li data-k="'+l[0]+'"><span class="no">'+(i+1)+'</span><span><span class="t">'+WB.esc(l[1])+'</span>'+(l[2]?'<span class="cm">// '+WB.esc(l[2])+'</span>':'')+'</span></li>';});
  el.classList.add('code');el.innerHTML=h+'</ol>';
  el.querySelectorAll('li').forEach(li=>me.keys[li.dataset.k]=li);
  me.st=el.querySelector('.st');me.now=null;
  me.begin=function(){el.querySelectorAll('li').forEach(li=>li.classList.remove('seen','now'));me.now=null;};
  me.mark=function(k){if(me.now)me.now.classList.replace('now','seen');const li=me.keys[k];if(li){li.classList.remove('seen');li.classList.add('now');me.now=li;}};
  me.status=function(t,c){me.st.textContent=t;me.st.className='st'+(c?' '+c:'');};
  me.idle=function(){if(me.now){me.now.classList.replace('now','seen');me.now=null;}me.status('waiting','');};
};
/* Narration feed, newest first */
WB.Feed=function(el,max){
  const me=this;max=max||40;
  me.say=function(kind,html,stamp){const d=document.createElement('div');d.className='it k-'+kind;d.innerHTML=(stamp?'<small>'+stamp+'</small>':'')+html;el.prepend(d);while(el.children.length>max)el.lastChild.remove();};
  me.clear=function(){el.innerHTML='';};
};
/* Runner. o={reset,step,time,onItem,render,speed,lineMs}. Items: {t, fn?, ...}. */
WB.Runner=function(o){
  const R=this;R.now=0;R.paused=false;R.speed=o.speed||1;R.follow=true;R.lineMs=o.lineMs||450;R.Q=[];R.wait=0;
  R.push=it=>{R.Q.push(it);R.Q.sort((a,b)=>a.t-b.t);};
  R.reset=()=>{R.now=0;R.Q.length=0;R.wait=0;o.reset();};
  function take(){const it=R.Q.shift();R.now=Math.max(R.now,it.t);o.onItem(it);}
  R.advance=function(dt){
    if(R.follow){
      if(R.Q.length){R.wait-=dt;if(R.wait<=0){take();R.wait=R.lineMs;}return;}
      const target=R.now+dt*R.speed;
      const tb=performance.now();while(o.time()+1<=target&&!R.Q.length&&performance.now()-tb<8)o.step();
      if(!R.Q.length)R.now=(o.time()+1<=target)?o.time():target;
    }else{
      const target=R.now+dt*R.speed;
      const tb=performance.now();while(o.time()+1<=target&&performance.now()-tb<8)o.step();
      R.now=(o.time()+1<=target)?o.time():target;
      let n=0;for(const q of R.Q){if(q.t<=R.now)n++;else break;}
      while(R.Q.length&&R.Q[0].t<=R.now){R.Q[0].quiet=(n-->12);take();}
    }
  };
  R.stepOnce=function(){
    let g=0;while(!R.Q.length&&g++<20000)o.step();
    if(R.Q.length){take();R.wait=R.lineMs;}
  };
  let last=performance.now();
  function frame(n){const dt=Math.min(1000,n-last);last=n;if(!R.paused)R.advance(dt);o.render(R.now);requestAnimationFrame(frame);}
  R.start=()=>{last=performance.now();requestAnimationFrame(frame);};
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
  WB.setSeg('mode',v=>{R.follow=(v==='follow');if(!R.follow){R.Q.length=0;}if(hooks&&hooks.mode)hooks.mode(v);});
  const sp=WB.$('speed');if(sp)sp.addEventListener('change',()=>{R.speed=+sp.value;});
  const ls=WB.$('lineSpeed');if(ls)ls.addEventListener('change',()=>{R.lineMs=+ls.value;});
};
})();
