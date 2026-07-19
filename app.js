const money=new Intl.NumberFormat("en-GB",{style:"currency",currency:"GBP"});
let cards=[],history={},state={search:"",sort:"dex",ownedOnly:false,range:7};
const $=s=>document.querySelector(s);
const owned=JSON.parse(localStorage.getItem("ownedCards")||"{}");
const purchases=JSON.parse(localStorage.getItem("purchaseData")||"{}");

async function load(){
  [cards,history]=await Promise.all([fetch("./data/cards.json?"+Date.now()).then(r=>r.json()),fetch("./data/history.json?"+Date.now()).then(r=>r.json())]);
  render();
}
function fmt(v){return Number.isFinite(Number(v))?money.format(Number(v)):"—"}
function changeClass(v){return Number(v)>=0?"positive":"negative"}
function latestUpdate(){const dates=cards.map(c=>c.updatedAt).filter(Boolean).sort();return dates.at(-1)}
function isOwned(c){return !!owned[c.dexNumber]}
function render(){
  const priced=cards.filter(c=>c.currentPriceGbp!=null);
  const total=priced.reduce((s,c)=>s+Number(c.currentPriceGbp),0);
  const avg=priced.reduce((s,c)=>s+Number(c.sevenDayAverageGbp||c.currentPriceGbp),0);
  const delta=avg?((total/avg)-1)*100:0;
  const own=cards.filter(isOwned),ownValue=own.reduce((s,c)=>s+Number(c.currentPriceGbp||0),0);
  $("#totalValue").textContent=fmt(total);$("#pricedCount").textContent=`${priced.length} of ${cards.length} cards priced`;
  $("#portfolioChange").textContent=priced.length?`${delta>=0?"+":""}${delta.toFixed(1)}%`:"—";
  $("#portfolioChange").className=changeClass(delta);
  $("#ownedValue").textContent=fmt(ownValue);$("#ownedCount").textContent=`${own.length} cards marked owned`;
  const updated=latestUpdate();$("#lastUpdated").textContent=updated?`Updated ${new Date(updated).toLocaleString("en-GB")}`:"First update pending";
  renderChart();renderMovers();renderCards();
}
function filtered(){
  let out=cards.filter(c=>`${c.name} ${c.number} ${c.groupName}`.toLowerCase().includes(state.search.toLowerCase()));
  if(state.ownedOnly)out=out.filter(isOwned);
  const sorters={dex:(a,b)=>a.dexNumber-b.dexNumber,name:(a,b)=>a.name.localeCompare(b.name),
    "price-desc":(a,b)=>(b.currentPriceGbp??-1)-(a.currentPriceGbp??-1),
    "change-desc":(a,b)=>(b.sevenDayChangePct??-999)-(a.sevenDayChangePct??-999),
    "change-asc":(a,b)=>(a.sevenDayChangePct??999)-(b.sevenDayChangePct??999)};
  return out.sort(sorters[state.sort]);
}
function renderCards(){
  const list=filtered();$("#resultCount").textContent=list.length;
  $("#cardGrid").innerHTML=list.map(c=>`<article class="card" data-id="${c.dexNumber}">
    <button class="owned-button ${isOwned(c)?"active":""}" data-owned="${c.dexNumber}" aria-label="Toggle owned">${isOwned(c)?"✓ Owned":"+ Own"}</button>
    <div class="card-image">${c.imageUrl?`<img loading="lazy" src="${c.imageUrl}" alt="${c.name} card">`:`<span class="placeholder">#${c.dexNumber}</span>`}</div>
    <div class="card-body"><div class="card-title"><h3>${escapeHtml(c.name)}</h3><span class="card-number">${escapeHtml(c.number)}</span></div>
    <div class="set-name">${escapeHtml(c.groupName||"TCGplayer match pending")}</div>
    <div class="price-row"><span class="price">${fmt(c.currentPriceGbp)}</span><span class="change ${changeClass(c.sevenDayChangePct)}">${c.sevenDayChangePct==null?"":`${c.sevenDayChangePct>=0?"+":""}${c.sevenDayChangePct.toFixed(1)}%`}</span></div></div></article>`).join("");
}
function renderMovers(){
  const list=cards.filter(c=>c.sevenDayChangePct!=null).sort((a,b)=>Math.abs(b.sevenDayChangePct)-Math.abs(a.sevenDayChangePct)).slice(0,5);
  $("#moverList").innerHTML=list.length?list.map(c=>`<div class="mover"><strong>${escapeHtml(c.name)}</strong><span>${escapeHtml(c.number)}</span><strong class="${changeClass(c.sevenDayChangePct)}">${c.sevenDayChangePct>=0?"+":""}${c.sevenDayChangePct.toFixed(1)}%</strong></div>`).join(""):`<div class="empty">Movers appear after prices have been collected.</div>`;
}
function portfolioSeries(){
  const map=new Map();
  cards.forEach(c=>(history[String(c.tcgplayerProductId)]||[]).forEach(p=>map.set(p.date,(map.get(p.date)||0)+Number(p.gbp||0))));
  return [...map].sort((a,b)=>a[0].localeCompare(b[0])).slice(-state.range);
}
function renderChart(){
  const data=portfolioSeries(),box=$("#portfolioChart");
  if(data.length<2){box.innerHTML='<div class="empty">History starts building after the first daily update.</div>';return}
  const w=900,h=210,p=28,vals=data.map(x=>x[1]),min=Math.min(...vals)*.98,max=Math.max(...vals)*1.02,span=max-min||1;
  const pts=data.map((d,i)=>[p+i*(w-2*p)/(data.length-1),h-p-(d[1]-min)*(h-2*p)/span]);
  const line=pts.map(x=>x.join(",")).join(" "),area=`M ${pts[0][0]} ${h-p} L ${pts.map(x=>x.join(" ")).join(" L ")} L ${pts.at(-1)[0]} ${h-p} Z`;
  box.innerHTML=`<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none"><defs><linearGradient id="areaGradient" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--accent)" stop-opacity=".3"/><stop offset="1" stop-color="var(--accent)" stop-opacity="0"/></linearGradient></defs>
  <line class="grid" x1="${p}" y1="${p}" x2="${w-p}" y2="${p}"/><line class="grid" x1="${p}" y1="${h-p}" x2="${w-p}" y2="${h-p}"/>
  <path class="area" d="${area}"/><polyline class="line" points="${line}"/><text x="${p}" y="16">${fmt(max)}</text><text x="${p}" y="${h-5}">${data[0][0]}</text><text text-anchor="end" x="${w-p}" y="${h-5}">${data.at(-1)[0]}</text></svg>`;
}
function openCard(id){
  const c=cards.find(x=>x.dexNumber===id),series=(history[String(c.tcgplayerProductId)]||[]).slice(-30);
  $("#dialogContent").innerHTML=`<div class="dialog-layout"><div>${c.imageUrl?`<img src="${c.imageUrl}" alt="${c.name}">`:`<div class="card-image placeholder">#${c.dexNumber}</div>`}</div>
  <div><p class="eyebrow">#${c.dexNumber} · ${escapeHtml(c.groupName||"MATCH PENDING")}</p><h2>${escapeHtml(c.name)}</h2><div class="card-number">${escapeHtml(c.number)} · ${escapeHtml(c.priceType||"Price type pending")}</div>
  <div class="dialog-price">${fmt(c.currentPriceGbp)}</div>
  <div class="detail-grid"><div class="detail"><span>7-day average</span><strong>${fmt(c.sevenDayAverageGbp)}</strong></div><div class="detail"><span>7-day change</span><strong class="${changeClass(c.sevenDayChangePct)}">${c.sevenDayChangePct==null?"—":`${c.sevenDayChangePct>=0?"+":""}${c.sevenDayChangePct.toFixed(1)}%`}</strong></div>
  <div class="detail"><span>TCGplayer ID</span><strong>${c.tcgplayerProductId||"Pending"}</strong></div><div class="detail"><span>Owned</span><strong>${isOwned(c)?"Yes":"No"}</strong></div></div>
  <div class="actions"><a class="button" href="${c.ebayUrl}" target="_blank" rel="noopener">Search eBay UK</a>${c.tcgplayerUrl?`<a class="button secondary" href="${c.tcgplayerUrl}" target="_blank" rel="noopener">TCGplayer</a>`:""}</div></div></div>`;
  $("#cardDialog").showModal();
}
function escapeHtml(s){return String(s??"").replace(/[&<>"']/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[m]))}
$("#searchInput").addEventListener("input",e=>{state.search=e.target.value;renderCards()});
$("#sortSelect").addEventListener("change",e=>{state.sort=e.target.value;renderCards()});
$("#ownedOnly").addEventListener("change",e=>{state.ownedOnly=e.target.checked;renderCards()});
$("#chartRange").addEventListener("change",e=>{state.range=Number(e.target.value);renderChart()});
$("#cardGrid").addEventListener("click",e=>{const own=e.target.closest("[data-owned]");if(own){e.stopPropagation();const id=Number(own.dataset.owned);owned[id]=!owned[id];localStorage.setItem("ownedCards",JSON.stringify(owned));render();return}const card=e.target.closest("[data-id]");if(card)openCard(Number(card.dataset.id))});
$("#closeDialog").addEventListener("click",()=>$("#cardDialog").close());
$("#cardDialog").addEventListener("click",e=>{if(e.target===$("#cardDialog"))$("#cardDialog").close()});
$("#themeButton").addEventListener("click",()=>{document.documentElement.classList.toggle("light");localStorage.setItem("theme",document.documentElement.classList.contains("light")?"light":"dark")});
if(localStorage.getItem("theme")==="light")document.documentElement.classList.add("light");
if("serviceWorker"in navigator)navigator.serviceWorker.register("./service-worker.js");
load().catch(err=>{$("#cardGrid").innerHTML=`<div class="empty">Could not load portfolio data: ${escapeHtml(err.message)}</div>`;console.error(err)});
