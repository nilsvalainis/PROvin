(()=>{const $=(q,r=document)=>[...r.querySelectorAll(q)],R=document.documentElement;
const key="provin-maketi-t";let t=new URLSearchParams(location.search).get("t");try{t=t||localStorage.getItem(key)}catch{}
const setT=v=>{R.dataset.t=v;$("[data-theme]").forEach(b=>b.textContent=v==="d"?"Gaišs":"Tumšs");try{localStorage.setItem(key,v)}catch{}};
setT(t||(matchMedia("(prefers-color-scheme:dark)").matches?"d":"l"));
const scr=$(".scr"),first=scr[0]&&scr[0].id;let last=null;
const closeAll=()=>$(".lay").forEach(l=>l.hidden=true);
const open=id=>{closeAll();const l=document.getElementById(id);if(!l)return;l.hidden=false;last=document.activeElement;const h=l.querySelector("h2");if(h){h.tabIndex=-1;h.style.outline="none";h.focus({preventScroll:true})}};
const show=()=>{if(!first)return;const id=decodeURIComponent(location.hash.slice(1));const s=scr.find(x=>x.id===id)||scr[0];closeAll();
scr.forEach(x=>x.hidden=x!==s);$("[data-info]").forEach(x=>x.hidden=x.dataset.info!==s.id);
$(".st>nav a").forEach(a=>a.getAttribute("href")==="#"+s.id?a.setAttribute("aria-current","page"):a.removeAttribute("aria-current"));
const b=s.querySelector(".bd");if(b)b.scrollTop=0;document.title=(s.dataset.t||"Makets")+" - makets"};
addEventListener("hashchange",show);show();
let tt;const toast=m=>{const p=$(".scr").find(s=>!s.hidden)||document.body;$(".toast").forEach(x=>x.remove());const e=document.createElement("div");e.className="toast";e.setAttribute("role","status");e.textContent=m;p.append(e);clearTimeout(tt);tt=setTimeout(()=>e.remove(),2200)};
document.addEventListener("click",e=>{const q=s=>e.target.closest(s);let x;
if(q("[data-theme]"))return setT(R.dataset.t==="d"?"l":"d");
if(x=q("[data-aria-tabs]>button")){[...x.parentNode.children].forEach(b=>b.setAttribute("aria-selected",b===x));const g=x.dataset.pane;if(g){const box=x.closest(".scr,.lay,.dk")||document;$("[data-panes='"+g.split(":")[0]+"']",box).forEach(p=>p.hidden=p.dataset.id!==g.split(":")[1])}return}
if(x=q(".chips button"))return[...x.parentNode.children].forEach(b=>b.setAttribute("aria-pressed",b===x));
if(x=q("[data-pick]")){[...x.parentNode.querySelectorAll(".ck")].forEach(c=>c.remove());const c=document.createElement("span");c.className="ck";x.append(c);return}
if(x=q("[data-open]"))return open(x.dataset.open);
if(q("[data-info-open]")){const s=scr.find(s=>!s.hidden);return open("info-"+s.id)}
if(x=q("[data-toast]")){closeAll();return toast(x.dataset.toast)}
if(q("[data-close]")||e.target.classList.contains("lay")){closeAll();last&&last.focus&&last.focus({preventScroll:true})}});
document.addEventListener("keydown",e=>{if(e.key==="Escape")closeAll()});
})();
