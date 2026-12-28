(() => {
"use strict";
const rawHTML="<!doctype html>\n"+document.documentElement.outerHTML;
const $=id=>document.getElementById(id);
const snap=JSON.parse($("snapshot").textContent);
const model=createPrism(snap);
const {groups,byKey,byName,rank}=model;
const N=x=>x.toLocaleString("en-US");
const f=(v,n=4)=>Number(v).toFixed(n);
const esc=s=>String(s).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
const label=x=>esc(x.name[0].toUpperCase()+x.name.slice(1));
const structure=x=>snap.structures[x.key]?`<div class="molecule" aria-label="Scored parent structure of ${label(x)}" role="img">${snap.structures[x.key]}</div>`:"";
const colors={a:"#266f60",b:"#ad632e",j:"#873e5e",m:"#3d6587",p:"#786b55"};
const titles={j:"PRISM combined",a:"Mechanism",b:"Exposure",m:"Marketed flag",p:"Phenol count"};
const stages=["all","assay","stock","eligible","short","picks"];
const groupNames={all:"Entire catalog",assay:"Assay eligible",stock:"Stock verified",eligible:"Eligible pool",short:"Shortlist",picks:"Nominees",hits:"Published hits",disc:"Discovery group",other:"Without resveratrol",measured:"Measured discovery",launched:"Marketed discovery"};
const groupLabel=g=>groupNames[g]+" · "+N(groups[g].length);
const names=["SIRT1 activation","AMPK activation","Nrf2 agonism","NQO2 inhibition","ESRRA agonism","PDE4D inhibition","GSK3β inhibition","mTOR inhibition","SIRT2 modulation","BACE1 inhibition"];
const src=key=>snap.refs[key].includes("/")?"https://doi.org/"+snap.refs[key]:"https://pubmed.ncbi.nlm.nih.gov/"+snap.refs[key]+"/";
const paper=k=>`<a href="${src(k)}" target="_blank" rel="noopener"><span class="paper-id">${snap.refs[k].includes("/")?"DOI":snap.refs[k]}</span><span class="paper-short">Read</span> ↗</a>`;
const btn=(x,t)=>`<button class="textbtn" data-jump="${x.key}">${t}</button>`;
const mini=(x,s,long=false)=>`<div class="mini" style="--bar:${colors[s]}"><b>${long?titles[s]:s.toUpperCase()}</b><span class="track"><i style="width:${x[s]*100}%"></i></span><span>${f(x[s])}</span></div>`;
const target=(t,v,scale=1,unit="")=>`<div class="target"><span>${t}</span><span class="target-track"><i style="width:${100*v/scale}%"></i></span><span>${unit?v+unit:f(v)}</span></div>`;
const option=g=>`<option value="${g}">${groupLabel(g)}</option>`;
function setPressed(parent,attribute,val){
  $(parent).querySelectorAll("button").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset[attribute]===String(val))));
}
function onGroup(container,attr,fn){
  $(container).addEventListener("click",ev=>{
    const b=ev.target.closest("button");
    if(b?.dataset[attr]) fn(b.dataset[attr]);
  });
}
function save(name,body,mime){
  const url=URL.createObjectURL(new Blob([body],{type:mime+";charset=utf-8"}));
  const a=document.createElement("a");a.href=url;a.download=name;document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),10000);
}
function csv(filename,lines){
  const cell=x=>{
    let s=String(x);
    if(typeof x==="string" && /^[=+@\t\r-]/.test(s)) s="'"+s;
    return '"'+s.replaceAll('"','""')+'"';
  };
  save(filename+".csv",lines.map(row=>row.map(cell).join(",")).join("\r\n")+"\r\n","text/csv");
}
$("save").onclick=()=>save("PRISM explorer.html",rawHTML,"text/html");

// The map uses untransformed 0–1 scores. Only the shortlist view zooms in.
let layer="all",marked=model.nominees[0],points=[];
const canvas=$("map");
function draw(){
  const w=canvas.clientWidth,h=canvas.clientHeight;
  if(!w || !h)return;
  const dpr=Math.min(3,window.devicePixelRatio||1);
  canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
  const ctx=canvas.getContext("2d");ctx.scale(dpr,dpr);
  const tight=w<380,zoom=layer==="short";
  const l=tight?42:51,t=16,r=w-12,b=h-43;
  const x0=zoom?.5:0, y0=zoom?.55:0;
  const X=v=>l+(r-l)*(v-x0)/(1-x0),Y=v=>b-(b-t)*(v-y0)/(1-y0);
  const font=(size,weight=500)=>ctx.font=weight+" "+size+"px 'DM Sans',sans-serif";
  function line(x,y,u,v,c){
    ctx.strokeStyle=c;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(u,v);ctx.stroke();
  }
  ctx.fillStyle="#f7e9e9";ctx.fillRect(X(.55),t,r-X(.55),Y(.62)-t);
  font(11);ctx.textAlign="center";ctx.fillStyle="#536960";
  for(const v of (zoom?[.5,.6,.7,.8,.9,1]:[0,.2,.4,.6,.8,1])){
    line(X(v),t,X(v),b,"#e3e7e1");ctx.fillText(f(v,1),X(v),b+15);
  }
  ctx.textAlign="right";
  for(const v of (zoom?[.6,.7,.8,.9,1]:[0,.2,.4,.6,.8,1])){
    line(l,Y(v),r,Y(v),"#e3e7e1");ctx.fillText(f(v,1),l-7,Y(v)+4);
  }
  ctx.setLineDash([4,4]);line(X(.55),t,X(.55),b,"#ae6f82");line(l,Y(.62),r,Y(.62),"#ae6f82");ctx.setLineDash([]);
  font(tight?11:12,680);ctx.fillStyle="#314f46";ctx.textAlign="center";
  ctx.fillText("Mechanism (A) →",(l+r)/2,h-4);
  ctx.save();ctx.translate(11,(t+b)/2);ctx.rotate(-Math.PI/2);ctx.fillText("Exposure (B) →",0,0);ctx.restore();
  points=[];
  for(const row of [...groups[layer]].reverse()){
    const x=X(row.a),y=Y(row.b);
    points.push({x,y,row});
    if(row.nominee)continue;
    const pick=row.stage===4;
    ctx.fillStyle=pick?"#8a3251":layer==="all"?"rgba(40,124,107,.30)":"rgba(40,124,107,.65)";
    ctx.beginPath();ctx.arc(x,y,pick?(zoom?4.8:3.3):layer==="all"?1.65:2.7,0,2*Math.PI);ctx.fill();
  }
  for(const row of model.nominees){
    ctx.save();ctx.translate(X(row.a),Y(row.b));ctx.rotate(Math.PI/4);ctx.fillStyle="#f1a03c";ctx.strokeStyle="#703b24";
    ctx.fillRect(-4,-4,8,8);ctx.strokeRect(-4,-4,8,8);ctx.restore();
  }
  const x=X(marked.a),y=Y(marked.b);
  ctx.strokeStyle="#142f28";ctx.lineWidth=1.8;ctx.beginPath();ctx.arc(x,y,7.3,0,Math.PI*2);ctx.stroke();
  const text=marked.name.length>25?marked.name.slice(0,22)+"…":marked.name[0].toUpperCase()+marked.name.slice(1);
  font(12,650);const tw=ctx.measureText(text).width+16;
  const tx=Math.min(r-tw,Math.max(l,x-tw/2)),ty=y>t+32?y-36:y+12;
  ctx.fillStyle="#173931";ctx.beginPath();if(ctx.roundRect)ctx.roundRect(tx,ty,tw,22,5);else ctx.rect(tx,ty,tw,22);ctx.fill();
  ctx.fillStyle="white";ctx.fillText(text,tx+tw/2,ty+15);
}
$("map-select").innerHTML=model.nominees.map(x=>`<button data-mark="${x.key}">${label(x)}</button>`).join("");
onGroup("map-select","mark",key=>{marked=byKey.get(key);mapUpdate()});
function mapUpdate(){
  setPressed("map-select","mark",marked.key);
  setPressed("map-controls","map",layer);
  $("map-count").textContent=N(groups[layer].length)+" compounds";
  $("map-read").innerHTML=`<div><b>${label(marked)}</b><br>A ${f(marked.a)} &nbsp; B ${f(marked.b)} &nbsp; Joint ${f(marked.j)}</div>${btn(marked,"View scores →")}`;
  $("map-caption").textContent=(layer==="short"?"Zoomed to the 30 shortlisted compounds. ":layer==="eligible"?"After feasibility and chemistry filters. ":"Choose a dot to inspect its scores. ")+"Dashed lines mark A = 0.55 and B = 0.62. Two nominees nearly overlap. Select a name to locate each one.";
  draw();
}
onGroup("map-controls","map",v=>{layer=v;if(!groups[v].includes(marked))marked=model.nominees[0];mapUpdate()});
canvas.onclick=ev=>{
  const box=canvas.getBoundingClientRect();let best=Infinity;
  for(const p of points){
    const dist=(p.x-ev.clientX+box.left)**2+(p.y-ev.clientY+box.top)**2;
    if(dist<best){marked=p.row;best=dist}
  }
  mapUpdate();
};
new ResizeObserver(draw).observe($("map-box"));
document.fonts.ready.then(draw);
mapUpdate();

// Each step is a subset of its predecessor, except that the final three are
// the study's explicit prospective choices, not a replacement sorting rule.
const stepTitles=["Catalog","Assay fit","Stock check","Chemistry","Shortlist","Nominees"];
const notes=[
  "Every catalog compound has a mechanism and an exposure score. The ranking starts with all 6,625 desalted parent skeletons, including the resveratrol reference.",
  "The assay screen excludes annotated worm paralyzants/anesthetics, OP50-killing antibiotics and Brenk/reactive structural alerts (2,986 retained). Annotation filters cannot catch every channel-modulating mechanism or guarantee safety.",
  "Because 1–2% DMSO itself delays Aβ paralysis in C. elegans (Sadananda et al. 2021), Stage 3 requires recorded 100 mM water or ethanol stock solubility (0% DMSO). Intersecting 711 stock flags with Stage 2 retains 317 compounds; flags record stock eligibility rather than sterility.",
  "To test non-phenolic scaffolds distinct from resveratrol, Stage 4 requires 0 phenolic OH groups, 2D Morgan Tanimoto similarity below 0.20 and a non-stilbene Murcko scaffold (289 retained).",
  "The 30 shortlisted finalists satisfy A ≥ 0.55 and B ≥ 0.62. Of these, 28 have measured L1000 profiles (9 saturate at L = 1.000), compared with 2 of 93 unprofiled eligible compounds.",
  "After setting aside #1 memantine (a published 10 mM CL4176 reference comparator; Xin et al. 2013), Ranks #2–#4 (vernakalant, ramelteon, cutamesine) span three distinct drug classes for blinded wet-lab testing."
];
$("steps").innerHTML=stages.map((g,i)=>`<button data-step="${i}"><small>0${i+1} ${i<5?"→":"·"}</small><b>${N(groups[g].length)}</b><span>${stepTitles[i]}</span></button>`).join("");
function step(i){
  setPressed("steps","step",i);
  const group=stages[i];
  $("step-note").innerHTML=`<p>${notes[i]}</p><button data-pool="${group}">Explore ${N(groups[group].length)} →</button>`;
}
onGroup("steps","step",v=>step(+v));step(4);
const classes=["Atrial Na⁺/K⁺ channels (IV clinical product)","Melatonin MT1/MT2 receptors (oral)","ER Sigma-1 chaperone (oral Phase 2)"];
function profileNote(x){
  if(x.key==="ZZZRUAITSXLWBH")return 'The <a href="https://elifesciences.org/articles/40314" target="_blank" rel="noopener">published minocycline result</a> has a different tautomer connectivity key (DYKFCLLONBREIL) in the evidence ledger. This catalog entry remains unlabeled and falls outside the zero-phenol discovery group.';
  if(x.name==="memantine")return 'Published CL4176 reference comparator (10 mM, 100× our planned 100 µM dose) · '+paper(x.key);
  if(x.name==="levobunolol")return 'Planned Gate-2 high-human-B, low-A comparator (B = 0.8851, A = 0.0781; ophthalmic β-blocker; C. elegans lacks β-adrenergic receptors).';
  if(x.hit)return "Published worm Aβ literature record · "+paper(x.key);
  if(x.nominee)return "Prospective wet-lab nominee (100 µM, blinded 54-plate CL2006 trial). No worm outcome yet.";
  return "No positive label in this benchmark. The outcome is unknown here.";
}
function nomineeEvidence(x){
  if(!x.nominee)return "";
  const highest=x.targets.indexOf(Math.max(...x.targets));
  const bio=x.name==="ramelteon"?
    'The <a href="https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=9de82310-70e8-47b9-b1fc-6c6848b99455" target="_blank" rel="noopener">ramelteon FDA label</a> reports ≥84% GI absorption and 1.8% unchanged oral parent bioavailability due to first-pass CYP1A2 oxidation (forming active CNS metabolite M-II). Clinical ramelteon is selective for MT1/MT2 over MT3/NQO2; the NQO2 bar below is a structure-classifier prediction, whereas measured gene concordance (z = +13.89 → L = 1.000) drives A = 0.7073.':
    x.name==="vernakalant"?
    'The <a href="https://www.ema.europa.eu/en/medicines/human/EPAR/brinavess" target="_blank" rel="noopener">European Medicines Agency</a> describes vernakalant as an intravenous atrial Na⁺/K⁺ channel blocker (oral development was discontinued). Its PDE4D score (0.9331) is an unverified classifier output. Because channel blockade could alter body-wall muscle excitability directly on a paralysis readout, any positive hit requires wild-type N2 motility verification.':
    'Cutamesine (SA4503) is an orally bioavailable endoplasmic-reticulum sigma-1 receptor chaperone agonist tested in Phase 2 stroke recovery, achieving shortlist #1 on Mechanism A (0.8533; R ≈ 0.7643, L = 1.000) while taking an 18% predicted hERG discount on B (0.6875).';
  return `<details><summary>What does this prediction mean, and what are its caveats?</summary>
    <p>${bio}</p><p>Target classifier outputs act as uncalibrated ranking signals (only predictions above the catalog median earn credit). The highest raw target output here is ${names[highest]} (${f(x.targets[highest])}).</p></details>`;
}
$("picks").innerHTML=model.nominees.map((x,i)=>`<button class="pick" data-jump="${x.key}">
<span class="kicker">Shortlist #${groups.short.indexOf(x)+1}</span>${structure(x)}
<h3>${label(x)}</h3><p>${classes[i]}</p>${mini(x,"a",true)}${mini(x,"b",true)}
<span class="row"><strong>${f(x.j)}</strong> Inspect score →</span></button>`).join("");
const pool=$("pool"),sort=$("sort"),query=$("query");
pool.innerHTML=[...stages,"hits","disc"].map(option).join("");
$("quick").innerHTML+=["resveratrol","memantine","vernakalant","ramelteon","cutamesine","levobunolol","caffeine","nicotine"].map(n=>{
  const x=byName.get(n);return btn(x,label(x));
}).join("");
let selected,filtered=[],start=0;
const size=8;
const flag=(ok,what)=>`<li><span class="${ok?"yes":"no"}">${ok?"Pass":"Out"}</span>${what}</li>`;
function profile(x){
  const panel=$("detail");
  const keep=new Set([...panel.querySelectorAll("details[open] summary")].map(s=>s.textContent));
  const pos=rank(pool.value,sort.value).indexOf(x)+1;
  const role=x.nominee?"Planned nominee":x.name==="levobunolol"?"Gate-2 comparator":x.hit?"Published hit":x.stage===4?"Shortlisted":"Catalog compound";
  const filteredOut=["Assay eligibility","Stock verification","Chemistry rules","Score thresholds"];
  const gate=x.stage===4?`Shortlist rank ${groups.short.indexOf(x)+1} of 30.`:`${filteredOut[x.stage]} excluded this compound from the shortlist.`;
  const relative=groups[pool.value];
  const ranks=["a","b","j"].map(k=>[titles[k],rank(pool.value,k).indexOf(x)+1]);
  panel.innerHTML=`<div class="score-title"><div><div class="kicker">${role}</div><h3>${label(x)}</h3>
    <p>Rank ${N(pos)} of ${N(relative.length)} · ${titles[sort.value]}</p></div>${structure(x)}</div>
    ${mini(x,"a",true)}${mini(x,"b",true)}
    <div class="calc"><div class="row"><span>√(${f(x.a)} × ${f(x.b)})</span><strong>${f(x.j)}</strong></div><small>Combined score · geometric mean</small></div>
    <a class="trace-score" href="#methods" data-trace="${x.key}">See how A and B were calculated ↓</a>
    <p><b>${gate}</b> Overall joint rank ${N(x.overall)} of 6,625.</p>
    <p class="hint">${profileNote(x)}</p>
    ${nomineeEvidence(x)}
    <details><summary>How would the rank change?</summary>
    <p>A longer bar means a higher rank among these ${N(relative.length)} compounds.</p>
    ${ranks.map(([t,k])=>`<div class="target"><span>${t}</span><span class="target-track"><i style="width:${100*(relative.length-k+1)/relative.length}%"></i></span><span>#${N(k)}</span></div>`).join("")}</details>
    <details><summary>Ten targets and gene expression</summary>
    <p>Raw target classifier outputs act as ranking signals (rescaled by catalog percentile above the median and grouped by module max before fusion with L).</p>
    ${names.map((name,i)=>target(name,x.targets[i])).join("")}
    <p class="hint"><b>${x.measured?"Measured L1000 consensus match":"Model estimate · no measured match"}</b><br>Signed expression score ${f(x.z)} → ${f(Math.min(1,Math.max(0,x.z/10)))} after scaling. <a href="#methods" data-trace="${x.key}">See method</a></p>
    </details>
    <details><summary>Selection checks and worm prediction</summary>
    <ul>${flag(x.assay,"Assay fit")}${flag(x.stock,"Stock verification (0% DMSO)")}${flag(x.discovery,"Chemistry · "+x.p+" phenolic OH, similarity "+f(x.sim,3)+", "+(x.same?"same":"different")+" scaffold")}
    ${flag(x.a>=.55,"Mechanism ≥ 0.55")}${flag(x.b>=.62,"Exposure ≥ 0.62")}</ul>
    <p>The separate whole-worm accumulation prediction (Axis C) is ${f(x.c)} (0.104–0.173 across resveratrol and our nominees, showing limited dynamic range here). It carries zero weight in Joint and cannot confirm internal cuticular delivery.</p>
    <p class="id">Parent key · ${x.key}</p></details><a class="back-list" href="#explore">↑ Back to rankings</a>`;
  panel.querySelectorAll("details").forEach(d=>d.open=keep.has(d.querySelector("summary").textContent));
}
function showList(){
  const group=pool.value,by=sort.value,ranked=rank(group,by);
  const text=query.value.trim().toLowerCase();
  filtered=ranked.map((x,i)=>({x,r:i+1})).filter(({x})=>x.name.toLowerCase().includes(text)||x.key.toLowerCase()===text);
  const page=filtered.slice(start,start+size);
  if(!page.some(({x})=>x===selected))selected=page[0]?.x;
  $("list-title").textContent=groupNames[group];
  $("results").innerHTML=page.map(({x,r})=>`<tr class="${x===selected?"selected":""}"><td>${N(r)}</td>
    <td><button data-key="${x.key}" aria-controls="detail" aria-pressed="${x===selected}">${label(x)}</button></td>
    <td>${f(x.a)}</td><td>${f(x.b)}</td><td>${f(x.j)}</td></tr>`).join("");
  $("none").hidden=!!filtered.length;$("widen").hidden=group==="all";
  $("prev").disabled=start<=0;$("next").disabled=start+size>=filtered.length;
  $("page").textContent=filtered.length?N(start+1)+"–"+N(start+page.length)+" of "+N(filtered.length):"0 results";
  $("detail").hidden=!selected;$("csv").disabled=!selected;
  if(selected)profile(selected);
}
function openList(group="short",x=model.nominees[0],focus=false){
  pool.value=group;sort.value="j";query.value="";selected=x;
  start=x?Math.max(0,Math.floor(rank(group).indexOf(x)/size)*size):0;
  showList();
  if(focus){
    const narrow=x && window.matchMedia("(max-width:900px)").matches;
    location.hash="explore";
    (narrow?$("detail"):$("explore")).scrollIntoView();
    (narrow?$("detail"):pool).focus({preventScroll:true});
  }
}
document.addEventListener("click",e=>{
  const b=e.target.closest("button");if(!b)return;
  if(b.dataset.jump){
    const x=byKey.get(b.dataset.jump);
    openList(x.stage===4?"short":"all",x,true);
  }else if(b.dataset.pool)openList(b.dataset.pool,null,true);
});
onGroup("results","key",k=>{
  selected=byKey.get(k);
  $("results").querySelectorAll("button").forEach(btn=>{
    const active=btn.dataset.key===k;
    btn.setAttribute("aria-pressed",String(active));btn.closest("tr").classList.toggle("selected",active);
  });
  profile(selected);
  if(window.matchMedia("(max-width:900px)").matches)$("detail").scrollIntoView({block:"start"});
});
$("prev").onclick=()=>{start=Math.max(0,start-size);showList()};
$("next").onclick=()=>{start+=size;showList()};
$("reset").onclick=()=>openList();
$("widen").onclick=()=>{pool.value="all";start=0;showList()};
query.oninput=()=>{start=0;showList()};
pool.onchange=()=>{query.value="";start=0;selected=null;showList()};
sort.onchange=()=>{
  const visible=new Set(filtered.map(u=>u.x));
  const rows=rank(pool.value,sort.value).filter(x=>visible.has(x));
  start=Math.max(0,Math.floor(rows.indexOf(selected)/size)*size);showList();
};
// Old compound bookmarks now open the corresponding PRISM profile.
const bookmark=location.hash.match(/^#explorer\/(caffeine|aspirin|riboflavin|curcumin|resveratrol)$/);
if(bookmark)openList("all",byName.get(bookmark[1]),true);
else openList();
function exportRanks(group,by,set){
  const header=["group","rank_by","group_rank","compound","parent_key14","A","B","joint","discovery","assay","stock","shortlist","nominee","measured_expression","expression_z","worm_C","published_hit","source","phenol_count","similarity","shared_scaffold","marketed",...names];
  csv("PRISM-"+group+"-"+by,[header,...set.map(({x,r})=>[group,by,r,x.name,x.key,x.a,x.b,x.j,x.discovery,x.assay,x.stock,x.stage===4,x.nominee,x.measured,x.z,x.c,x.hit,x.hit?src(x.key):"",x.p,x.sim,x.same,!!x.m,...x.targets])]);
}
$("csv").onclick=()=>exportRanks(pool.value,sort.value,filtered);
$("all-csv").onclick=()=>exportRanks("all","j",model.rows.map(x=>({x,r:x.overall})));

// Retrospective ranking comparisons use a different population from feasibility.
const cohort=$("cohort"),cut=$("cut"),core=["j","a","b"];
cohort.innerHTML=Object.keys(snap.checks).map(option).join("");
const stats={};
for(const [key,methods] of Object.entries(snap.checks)){
  stats[key]={};
  for(const by of Object.keys(methods))stats[key][by]=model.summarize(key,by);
}
// The explanatory chart always describes the discovery benchmark. The
// adjustable comparisons below it can display any of the five groups.
const discoveryHits=rank("disc").filter(x=>x.hit);
const rankPercent=r=>100*(r-1)/(groups.disc.length-1);
const positions=discoveryHits.map(x=>({
  x, exposure:rank("disc","b").indexOf(x)+1, joint:rank("disc").indexOf(x)+1
}));
$("move-list").innerHTML=positions.map(({x,exposure,joint})=>{
  const b=rankPercent(exposure),j=rankPercent(joint);
  return `<button class="move-row" data-hit="${x.key}" aria-controls="move-read"
    aria-label="${label(x)}. Exposure rank ${N(exposure)}, combined rank ${N(joint)}.">
    <span>${label(x)}</span>
    <span class="move-line" aria-hidden="true">
      <i style="left:${Math.min(b,j)}%;width:${Math.abs(b-j)}%"></i>
      <i class="from" style="left:${b}%"></i><i class="to" style="left:${j}%"></i></span>
    <span class="move-numbers">${N(exposure)} → ${N(joint)}</span></button>`;
}).join("");
function describeMove(key){
  const {x,exposure,joint}=positions.find(row=>row.x.key===key);
  const change=exposure-joint;
  setPressed("move-list","hit",key);
  const expression=Math.min(1,Math.max(0,x.z/10));
  $("move-read").innerHTML=`<b>${label(x)} ${change>0?"rose":"fell"} ${N(Math.abs(change))} places</b>
    <div>Exposure rank ${N(exposure)} → PRISM rank ${N(joint)}</div>
    <div>√(A × B) = √(${f(x.a)} × ${f(x.b)}) ≈ ${f(x.j)}</div>
    <div class="hint">${x.measured?"Measured":"Estimated"} expression similarity ${f(x.z)} → ${f(expression)} after scaling · Nrf2 output ${f(x.targets[2])}. <a href="${src(key)}" target="_blank" rel="noopener">Worm study ↗</a></div>`;
}
onGroup("move-list","hit",describeMove);
describeMove(byName.get("nicotine").key);
const popNotes={disc:"Zero-phenol chemistry filters only (Phase II rule = 1.00 for all 5,865), before assay and stock checks.",all:"All 6,625 compounds including phenolic hits and the resveratrol reference.",other:"Entire catalog excluding the resveratrol reference compound.",measured:"Zero-phenol discovery compounds with measured L1000 expression.",launched:"Zero-phenol discovery compounds recorded as clinically launched."};
function showEvidence(){
  const g=cohort.value,s=stats[g],{n,p}=s.j;
  $("bench-summary").textContent=N(n)+" compounds · "+p+" published hits. "+popNotes[g];
  $("auc").innerHTML=`<div class="axis-row heading"><span>Ranking rule</span><span class="scale"><span>0</span><span>0.5</span><span>1</span></span><span style="text-align:right">AUROC</span></div>`+core.map(k=>{
    const m=s[k];
    return `<div class="axis-row" style="--bar:${colors[k]}"><strong>${titles[k]}<small>AP ${f(m.ap)}</small></strong>
      <span class="axis-line" aria-label="95% interval ${f(m.lo)} to ${f(m.hi)}"><i style="left:${m.lo*100}%;width:${(m.hi-m.lo)*100}%"></i><span style="left:${m.auc*100}%"></span></span>
      <b>${f(m.auc)}</b></div>`;
  }).join("");
  $("uncertainty").textContent=g==="disc"?"Exposure minus combined AUROC was +0.1385 (paired 95% interval −0.0831 to +0.3936, crossing zero). Top-5% PRISM enrichment was 7.28× (95% interval 1.82× to 12.74×).":"With only "+p+" published hits, the estimates are sensitive to individual compounds. These groups overlap.";
  // Suppress a simple baseline count only if breaking a cutoff tie can change it.
  function hitCell(key,metric,limit){
    if(key==="m"||key==="p"){
      const list=rank(g,key), v=list[limit-1][key];
      if(list[limit][key]===v){
        const tied=list.filter(x=>x[key]===v);
        if(tied.some(x=>x.hit)&&tied.some(x=>!x.hit))return "Tied";
      }
    }
    return metric.found(limit);
  }
  $("metrics").innerHTML=`<thead><tr><th>Ranking</th><th>Top ${s.j.k1}</th><th>Top ${s.j.k5}</th><th>AUROC</th><th>95% interval</th><th>AP</th></tr></thead><tbody>`+
  Object.entries(s).map(([k,m])=>`<tr><td>${titles[k]}</td><td>${hitCell(k,m,m.k1)}</td><td>${hitCell(k,m,m.k5)}</td><td>${f(m.auc)}</td><td>${f(m.lo)} – ${f(m.hi)}</td><td>${f(m.ap)}</td></tr>`).join("")+"</tbody>";
  const headers=[...$("metrics").querySelectorAll("th")].map(el=>el.textContent);
  $("metrics").querySelectorAll("td").forEach(el=>el.dataset.label=headers[el.cellIndex]);
  drawCurve(s);
  cut.max=n;setCut(5);
}
// Every step is at the exact rank of a positive label. Keep both axes linear.
function drawCurve(s){
  const {n,p}=s.j;
  $("curve-max").textContent=p+" hits";
  const mid=Math.floor(p/2);
  $("curve-mid").textContent=mid;
  $("curve-mid").style.bottom=(mid/p*100)+"%";
  $("curve-key").innerHTML=[...core,"random"].map(key=>
    `<span><i style="border-color:${colors[key]||"#70807a"}"></i>${titles[key]||"Random mean"}</span>`).join("");
  const chart=$("curve");
  chart.setAttribute("viewBox",`0 0 ${n} ${p}`);
  const path=(d,stroke,width,dash="none")=>
    `<path d="${d}" stroke="${stroke}" stroke-width="${width}" stroke-dasharray="${dash}" fill="none" vector-effect="non-scaling-stroke"/>`;
  const grid=[.25,.5,.75].map(v=>path(`M${n*v} 0V${p}`,"#e2e9e2",1)).join("")+
    path(`M0 ${p-mid}H${n}`,"#dce6dd",1);
  const steps=["a","b","j"].map(key=>{
    const d=s[key].hits.map((pos,i)=>`H${pos}V${p-i-1}`).join("");
    return path(`M0 ${p}${d}H${n}`,colors[key],key==="j"?2.7:2);
  }).join("");
  chart.innerHTML=grid+path(`M0 ${p}L${n} 0`,"#70807a",1.7,"5 4")+steps+
    `<line id="cursor" y1="0" y2="${p}" stroke="#183931" stroke-width="1.4" vector-effect="non-scaling-stroke"/>`;
}
$("curve").onclick=e=>{
  const rect=$("curve").getBoundingClientRect();
  cut.value=Math.max(1,Math.round((e.clientX-rect.left)*cut.max/rect.width));
  showCut();
};
function setCut(pc){cut.value=Math.round(+cut.max*pc/100);showCut()}
const hitPositions=(g,x)=>core.map(k=>rank(g,k).indexOf(x)+1);
function showCut(){
  const g=cohort.value,s=stats[g],{n,p}=s.j,k=+cut.value;
  setPressed("cut-controls","cut",[1,5,10,25].find(v=>Math.round(n*v/100)===k)||0);
  $("cutlabel").textContent="Top "+N(k)+" of "+N(n);
  $("cursor").setAttribute("x1",k);$("cursor").setAttribute("x2",k);
  const random=p*k/n;
  $("curve-read").textContent="Top "+N(k)+" · "+core.map(key=>titles[key]+" "+s[key].found(k)).join(" · ")+" · Random "+f(random,random<.01?4:2);
  $("recovery").innerHTML=[...core,"random"].map(key=>{
    const v=key==="random"?random:s[key].found(k);
    return `<div class="rec-row" style="--bar:${colors[key]||"#70807a"}"><strong>${titles[key]||"Random mean"}</strong><div class="rec-track"><i style="width:${100*v/p}%"></i></div>
      <b>${key==="random"?f(v,v<.01?4:2):v+" / "+p}</b></div>`;
  }).join("");
  const matched=rank(g).slice(0,k).filter(x=>x.hit);
  $("cut-note").textContent="At this cutoff PRISM recovers "+matched.length+" published "+(matched.length===1?"hit":"hits")+", "+f(matched.length/random,2)+"× the expected count under random ordering. Changing the cutoff explores the same data.";
  $("ledger-description").textContent=p+" labeled compounds in this group, sorted by combined rank. A and B show each compound’s position when ranked on that axis alone.";
  $("sources").innerHTML=`<thead><tr><th>Compound</th><th>Joint</th><th>A</th><th>B</th><th>Paper</th></tr></thead><tbody>`+
    rank(g).filter(x=>x.hit).map(x=>`<tr><td>${btn(x,label(x)+(x.name==="memantine"?" (10 mM ref.)":""))}</td>${hitPositions(g,x).map(i=>`<td class="${i<=k?"good":""}">${N(i)}</td>`).join("")}<td>${paper(x.key)}</td></tr>`).join("")+"</tbody>";
}
onGroup("cut-controls","cut",setCut);cohort.onchange=showEvidence;cut.oninput=showCut;
$("audit-csv").onclick=()=>{
  const g=cohort.value;
  csv("PRISM-literature-"+g,[["group","compound","parent_key14","joint_rank","A_rank","B_rank","joint","A","B","source"],
    ...rank(g).filter(x=>x.hit).map(x=>[g,x.name,x.key,...hitPositions(g,x),x.j,x.a,x.b,src(x.key)])]);
};
const math=explainPrism(JSON.parse($("score-inputs").textContent));
const traits=[
  ["Phenolic Phase II rule","clip(1 − 0.35·Phenol − 0.35·Catechol − 0.25·Resorcinol) using RDKit SMARTS match counts (catechols/resorcinols also count as phenols, scoring resveratrol 0.00). Identically 1.00 across all 5,865 zero-phenol discovery compounds; does not detect non-phenolic UGT/SULT conjugation."],
  ["Oral availability","LightGBM score trained on TDC Bioavailability_Ma (F ≥ 20%). Estimates relative likelihood of unchanged oral systemic availability, not %F."],
  ["Gut absorption","LightGBM score trained on TDC HIA_Hou (FA > 30%). High intestinal uptake can still undergo first-pass hepatic clearance."],
  ["Cell permeability","clip(log(P) ÷ 1.15), where P is predicted Caco-2 monolayer permeability in 10⁻⁶ cm/s (reaches 1.0 above ~14.1 × 10⁻⁶ cm/s)."],
  ["Liver stability","clip((2.1 − log(1 + C)) ÷ 1.6), where C is predicted human liver microsomal CLint in mL/min/kg (sole 12% Phase I CYP oxidation term)."],
  ["Brain distribution","0.55 × calibrated BBB classifier score + 0.45 × clip((logBB + 0.8) ÷ 1.3), blending binary penetration probability with total brain-to-blood partitioning."],
  ["Low transport out","clip(1 − log(ER)), where ER is predicted MDR1-MDCK efflux ratio (Biogen dataset; higher P-gp efflux earns less credit)."],
  ["Brain-related properties","Mean of five [0, 1] structure ramps adapted from Wager et al. (2010): clip((500 − MW) ÷ 140), clip((5 − cLogP) ÷ 2), clip((3.5 − HBD) ÷ 3), the phenolic Phase II score above (adding 1.6% nominal weight) and trapezoidal TPSA (max(0.3, S ÷ 40) below 40 Å², 1.0 from 40–90 Å², clip((120 − S) ÷ 30) above 90 Å²)."]
];
$("trait-rules").innerHTML=traits.map(([title,rule],i)=>`<dt>${title} · ${math.weights[i]}%</dt><dd>${rule}</dd>`).join("");
const example=$("example");
const examples=["ramelteon","vernakalant","cutamesine","memantine","resveratrol","levobunolol","caffeine","nicotine","betaine"].map(n=>byName.get(n));
let fromExplorer;
function range(values,format){
  return [...new Set(values.map(v=>format(v)))].join("–");
}
function drawExample(x){
  const d=math.explain(x);
  const rText=range(d.r,v=>f(v,5)), tied=d.ranks[0]!==d.ranks[1];
  const preset=fromExplorer&&!examples.includes(fromExplorer)?[fromExplorer,...examples]:examples;
  example.innerHTML=preset.map(y=>`<option value="${y.key}">${label(y)}</option>`).join("");
  example.value=x.key;
  const notes={
    ramelteon:"Modest target rank (R = 0.21525, position 1,426) combines with full gene concordance (z = +13.89 → L = 1.000) to yield A = 0.7073.",
    memantine:"Shortlist #1 (10 mM CL4176 comparator in Xin et al. 2013): R ≈ 0.2467 and full gene concordance (z = +10.70 → L = 1.000) yield A = 0.7156 and Joint = 0.7736.",
    resveratrol:"The reference anchor ranks 108th from the top on target synergy (1.9036 → R = 0.98385, L = 1.000 → A = 0.9117), while 3 phenols and DILI > 0.65 reduce B to 0.2542.",
    cutamesine:"Strong dual mechanism signals (R ≈ 0.7643, L = 1.000 → A = 0.8533) absorb an 18% predicted hERG discount (h = 0.941 → B = 0.6875).",
    vernakalant:"Above-median target rank (positions 3,698–3,699 → R ≈ 0.5583) and positive gene concordance (z = +7.6197 → L = 0.7620) reconcile exactly to saved A = 0.7095.",
    levobunolol:"Gate-2 comparator: below-median target rank (R ≈ 0.1027) and negative gene match (z = −0.6528 → L = 0) yield A = 0.0781 alongside high predicted human B = 0.8851.",
    caffeine:"Indirect worm SKN-1 modulator: scores 0.153 on human Nrf2 (below median → 0 Nrf2 credit; R ≈ 0.1531) and z = −6.48 on L1000 (L = 0 → A = 0.1164).",
    nicotine:"Indirect worm SKN-1 modulator via nAChRs: scores 0.153 on human Nrf2 (below median; R = 0.0634) and z = −4.78 on L1000 (L = 0 → A = 0.0482).",
    betaine:"Acts via CBS outside PRISM’s 10 targets (Synergy = 0.0000, tied positions 1–70) and lacks a measured L1000 profile (shrunk z = +0.0192 → A = 0.0053)."
  };
  $("takeaway").innerHTML=`<b>${label(x)}.</b> ${notes[x.name]||(!x.measured?"Without a measured gene match, PRISM relies mainly on target predictions.":d.l===0?"The gene match earned no credit. All mechanism points came from targets.":d.l===1?"The gene match reached the cap and earned full credit.":"The measured gene match added to the target prediction.")}`;
  $("example-limit").hidden=x.name!=="ramelteon";
  $("a-value").textContent=f(x.a);
  $("b-value").textContent=f(x.b);
  const signal=(title,val,num)=>`<div class="signal"><div class="row"><span>${title}</span><b>${num}</b></div><div class="target-track"><i style="width:${100*val}%"></i></div></div>`;
  $("rank-signal").innerHTML=signal("Target rank (R)",d.r[0],rText);
  $("gene-signal").innerHTML=signal(x.measured?"Gene match (L)":"Estimated match (L)",d.l,f(d.l));
  const targetPoints=range(d.r,v=>f(.76*v));
  const genePoints=range([...d.r].reverse(),v=>f((1-.76*v)*.65*d.l));
  $("a-points").innerHTML=`<div class="row"><span>From targets (0.76R)</span><b>≈ ${targetPoints}</b></div>
    <div class="row"><span>Added by genes ((1 − 0.76R) × 0.65L)</span><b>≈ ${genePoints}</b></div>`;
  $("a-steps").innerHTML=`<p><b>Target rank.</b> Combined target synergy ${f(d.synergy)} places ${label(x)} ${tied?"at positions":"at position"} ${range(d.ranks,N)} of 6,625 counting from the bottom, giving R ≈ ${rText}.${tied?" Rounded synergy ties across those positions, so both bounds are shown.":""}</p>
    <p><b>Gene match.</b> ${x.measured?"Measured consensus z":"Shrunk fallback estimate z"} = ${f(x.z)} → L = clip(z ÷ 10, 0, 1) ≈ ${f(d.l)}.</p>
    <p><b>Noisy-OR fusion.</b> A = 0.76R + 0.65L − 0.494RL = 1 − (1 − 0.76R)(1 − 0.65L). Starting from 0.76R ≈ ${targetPoints}, gene concordance fills 0.65L of the remaining headroom (adding ≈ ${genePoints}).</p>
    <p class="equation">A = 0.76R + 0.65L − 0.494RL<br>${tied?"Feasible A from rounded inputs":"Recomputed A"} ≈ ${range(d.rangeA,v=>f(v))}<br>Saved A = ${f(x.a)}</p>`;
  $("weights").innerHTML=`<table class="terms"><caption class="sr">Contribution to exposure before adjustments</caption><thead><tr><th>Trait</th><th>Weight</th><th>Points</th></tr></thead><tbody>${traits.map(([title],i)=>
    `<tr><td>${title}<div class="target-track" style="width:${100*math.weights[i]/22}%"><i style="width:${100*d.traits[i]}%"></i></div></td><td>${math.weights[i]}%</td><td>${f(d.terms[i],4)}</td></tr>`).join("")}</tbody></table>`;
  const factors=arr=>[...new Set(arr.map(v=>f(v,5).replace(/0+$/,"").replace(/\.$/,"")))].join(" or ");
  const ambiguous=d.liver[0]!==d.liver[1]||d.heart[0]!==d.heart[1];
  $("adjustments").innerHTML=`<div class="row"><span>Before adjustments</span><b>≈ ${f(d.total)}</b></div>
    <div class="row"><span>After adjustments</span><b>${f(x.b)}</b></div>`;
  const inputNotes=["SMARTS count rule","Oral F model","HIA model","Papp = "+d.caco,"CLint = "+d.hlm,`BBB ${d.bbb}, logBB ${d.logBB}`,"log(ER) = "+d.logER,"Sum = "+d.cns+" of 5"];
  $("b-steps").innerHTML=`<p>Multiply each [0, 1] trait by its nominal weight and sum (in the zero-phenol discovery cohort, trait 1 contributes a constant 0.2200 to every compound):</p>
    <ol class="step-math">${d.traits.map((v,i)=>`<li><b>${traits[i][0]}</b> · ${inputNotes[i]}<br>${f(v)} × ${f(math.weights[i]/100,2)} ≈ ${f(d.terms[i])}</li>`).join("")}</ol>
    <p><b>Apply three multipliers.</b><br>DILI prediction ${f(d.dili,3)} → × ${factors(d.liver)}<br>hERG prediction ${f(d.herg,3)} → × ${factors(d.heart)}<br>PAINS / reactive alert ${d.alerts===1?"absent":"present"} → × ${d.alerts}</p>
    <p class="equation">${ambiguous?"At least one rounded value sits on a strict cutoff; both branches are checked.":`${f(d.total,5)} × ${factors(d.liver)} × ${factors(d.heart)} × ${d.alerts} ≈ ${f(d.estimates[0],5)}`}<br>Saved B = ${f(x.b)}</p>`;
  $("joint-example").innerHTML=`<div><b>${label(x)} · Combined score</b><p>The geometric mean penalizes weakness on either axis.</p></div><strong>√(${f(x.a)} × ${f(x.b)}) ≈ ${f(x.j)}</strong>${btn(x,"View in explorer ↑")}`;
}
example.onchange=()=>drawExample(byKey.get(example.value));
$("show-data").onclick=()=>{$("data-sources").open=true};
$("detail").addEventListener("click",e=>{
  const link=e.target.closest("[data-trace]");
  if(link){fromExplorer=byKey.get(link.dataset.trace);drawExample(fromExplorer)}
});
drawExample(examples[0]);

// Interactive sensitivity & perturbation audit across the 289 zero-DMSO eligible pool.
let sAlpha=0.5,sDiv=10,sPen="step",sFb="shrunk";
const frozenNominees=new Set(model.nominees.map(x=>x.key));
function updateSensitivity(){
  setPressed("sens-alpha","alpha",sAlpha);
  setPressed("sens-div","div",sDiv);
  setPressed("sens-pen","pen",sPen);
  setPressed("sens-fb","fb",sFb);
  const pool289=groups.eligible.filter(x=>!x.hit).map(x=>{
    const d=math.explain(x);
    const zEff=sFb==="zero"&&!x.measured?0:x.z;
    const a=sDiv===10&&(sFb==="shrunk"||x.measured)?x.a:math.fusion((d.r[0]+d.r[1])/2,Math.max(0,Math.min(1,zEff/sDiv)));
    let b=x.b;
    if(sPen==="smooth"){
      const l=d.dili<=.65?1-.15*d.dili:Math.max(0,.9025-.55*(d.dili-.65));
      const h=d.herg<=.75?1:d.herg>=.95?.82:1-.18*(d.herg-.75)/.2;
      b=d.total*l*h*d.alerts;
    }
    const j=a**sAlpha*b**(1-sAlpha);
    return {x,a,b,j};
  }).filter(item=>item.a>=.55 && item.b>=.62).sort((u,v)=>v.j-u.j || (u.x.key<v.x.key?-1:1));
  const top3=pool289.slice(0,3);
  const overlap=top3.filter(item=>frozenNominees.has(item.x.key)).length;
  const isFrozen=sAlpha===0.5 && sDiv===10 && sPen==="step" && sFb==="shrunk";
  $("sens-status").innerHTML=`<span class="sens-badge ${overlap===3?"same":"shift"}">${overlap===3?"All 3 wet-lab nominees unchanged":overlap+" of 3 nominees retained"}</span>
    <span><b>${pool289.length}</b> of 288 non-memantine eligible compounds pass A ≥ 0.55 &amp; B ≥ 0.62 ${isFrozen?"(frozen v0.6.6 baseline)":"under this perturbation"}. ${overlap===3?"Only their internal #1–#3 order permutes, and all three are tested in parallel at Genspace.":"Extreme mechanism weighting pulls high-A, lower-B shortlist compounds into the top three."}</span>`;
  $("sens-rows").innerHTML=pool289.slice(0,5).map(({x,a,b,j},i)=>{
    const idx=groups.short.indexOf(x);
    return `<tr><td>#${i+1}</td>
    <td>${btn(x,label(x))}</td><td>${f(a)}</td><td>${f(b)}</td><td>${f(j)}</td>
    <td><span class="${x.nominee?"yes":"muted-role"}">${x.nominee?"Planned nominee":idx>=0?"Shortlist #"+(idx+1):"Eligible pool"}</span></td></tr>`;
  }).join("");
}
onGroup("sens-alpha","alpha",v=>{sAlpha=+v;updateSensitivity()});
onGroup("sens-div","div",v=>{sDiv=+v;updateSensitivity()});
onGroup("sens-pen","pen",v=>{sPen=v;updateSensitivity()});
onGroup("sens-fb","fb",v=>{sFb=v;updateSensitivity()});
$("sens-reset").onclick=()=>{sAlpha=0.5;sDiv=10;sPen="step";sFb="shrunk";updateSensitivity()};
updateSensitivity();

cohort.value="disc";showEvidence();
$("loading").hidden=true;
})();
