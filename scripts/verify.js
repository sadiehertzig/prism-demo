#!/usr/bin/env node
"use strict";

const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const read = file => fs.readFileSync(path.resolve(__dirname, "..", file), "utf8");
const page = read("index.html");
const data = JSON.parse(page.split('id="snapshot">')[1].split("</script>")[0]);
assert.equal(data.revision, "28987e2cf1ffc605b1ea0f661a4a9c2ac1d25cfe");
const digest = crypto.createHash("sha256").update(JSON.stringify(data)).digest("hex");
assert.equal(digest, "40ebf7326fc0730136d27ab069dd2ac00f73399c21e69546f2fe1bc498c387be",
  "The reviewed snapshot changed. Verify the new release against its research files.");
for (const file of ["src/model.js", "src/calculations.js", "src/view.js", "src/style.css"]) {
  assert.ok(page.includes(read(file)), "Rebuild to include " + file);
}
assert.doesNotMatch(page, /<script[^>]+\bsrc=|\bdrugbank_id\b|canonical_smiles|blinding_seed|\/Users\//i);
assert.doesNotMatch(page, /earlier\.html|earlier-test|Earlier experiment|The mystery sample/i);
assert.equal(Object.keys(data.structures).length, 51);
for (const svg of Object.values(data.structures)) assert.doesNotMatch(svg, /<[^/]*(?:script|image|foreignObject)|href=/i);

const model = require("../src/model.js")(data);
const {rows, rank, groups, byKey} = model;
assert.equal(rows.length, 6625);
assert.equal(byKey.size, rows.length);
for (let i = 0; i < rows.length; i++) {
  const x = rows[i];
  assert.match(x.key, /^[A-Z]{14}$/);
  assert.equal(x.j, +Math.sqrt(x.a*x.b).toFixed(4));
  assert.equal(x.targets.length, 10);
  assert.ok([x.a,x.b,x.c,...x.targets].every(v => Number.isFinite(v) && v>=0 && v<=1));
  assert.equal(x.discovery, x.p===0 && x.sim<.2 && !x.same);
  assert.equal(x.stage===4, x.discovery && x.assay && x.stock && x.a>=.55 && x.b>=.62);
  if (i) {
    const prev=rows[i-1];
    assert.ok(prev.j>x.j || (prev.j===x.j && prev.key<x.key));
  }
}
assert.deepEqual(model.stages.map(x=>x.length), [6625,2986,317,289,30]);
assert.equal(rows.filter(x=>x.stock).length,711);
assert.equal(rows.filter(x=>x.measured).length,3467);
assert.equal(groups.short.filter(x=>x.measured).length,28);
assert.deepEqual(groups.short.slice(0,4).map(x=>[x.name,x.overall,x.j,x.hit]),[
  ["memantine",15,.7736,true], ["vernakalant",16,.7734,false],
  ["ramelteon",19,.7677,false], ["cutamesine",21,.7659,false]
]);
assert.deepEqual(model.nominees.map(x=>["a","b"].map(k=>rank("short",k).indexOf(x)+1)),[[8,2],[9,5],[1,19]]);
assert.equal(Object.keys(data.refs).length,19);
assert.equal(new Set(Object.values(data.refs)).size,18);
assert.equal(data.refs.FPUXKXIZEIDQKW, "17167099");
console.log("PASS · 6,625 scores and selections, 30 finalists, 3 nominees and 19 labels");

// Exercise the same explanatory inputs and calculations embedded in the demo.
// The saved A and B scores stay authoritative, even for a rounded cutoff.
const inputs=JSON.parse(page.split('id="score-inputs">')[1].split("</script>")[0]);
assert.equal(inputs.length,rows.length);
assert.equal(crypto.createHash("sha256").update(JSON.stringify(inputs)).digest("hex"),
  "d00028f02007add90b999f90864e171267a4825fbd939eed455a6b8ce82ae383",
  "Recheck the explanatory inputs and their row order against the frozen catalog.");
const {weights,explain,fusion}=require("../src/calculations.js")(inputs);
assert.deepEqual(weights,[22,16,10,13,12,14,5,8]);
assert.equal(weights.reduce((a,b)=>a+b,0),100);
const unit=v=>Number.isFinite(v) && v>=0 && v<=1;
const counts={ties:0,exactUntiedA:0,liver:0,heart:0,alerts:0,upperBranch:0};
const noisyOr=(r,l)=>0.76*r+0.65*l-0.494*r*l;
for(const x of rows){
  const input=inputs[x.overall-1];
  assert.equal(input.length,14);
  assert.ok(input.every(Number.isFinite));
  const d=explain(x);
  const [lo,hi]=d.rangeA;
  assert.ok([...d.r,d.l,lo,hi,...d.traits,...d.terms,d.total,...d.estimates].every(unit),x.name);
  assert.equal(d.l,Math.max(0,Math.min(1,x.z/10)));
  // Verify equivalence of both noisy-OR forms and assert saved A from R and L across all 6,625 rows.
  for(const r of d.r) assert.ok(Math.abs(fusion(r,d.l)-noisyOr(r,d.l))<1e-15,x.name);
  const loZ=Math.max(0,Math.min(1,(x.z-.00005)/10)),hiZ=Math.max(0,Math.min(1,(x.z+.00005)/10));
  assert.equal(lo,fusion(d.r[0],loZ));
  assert.equal(hi,fusion(d.r[1],hiZ));
  assert.ok(lo<=hi && x.a>=lo-.00005 && x.a<=hi+.00005,"Noisy-OR Axis A mismatch for "+x.name);
  if(d.ranks[0]!==d.ranks[1])counts.ties++;
  else{
    assert.ok(Math.abs(x.a-noisyOr(d.r[0],d.l))<.000055,"Untied noisy-OR Axis A drift for "+x.name);
    if(+noisyOr(d.r[0],d.l).toFixed(4)===x.a)counts.exactUntiedA++;
  }
  if(x.discovery) assert.equal(d.traits[0],1,"Zero-phenol discovery Phase II trait for "+x.name);
  assert.equal(d.traits.length,weights.length);
  assert.deepEqual(d.terms,d.traits.map((v,i)=>v*weights[i]/100));
  assert.equal(d.total,d.terms.reduce((a,b)=>a+b,0));

  // A displayed .650 or .850 can represent a value on either side of a strict threshold.
  const liver=[1-d.dili*(d.dili>.65?.55:.15)],heart=[d.herg>.85?.82:1];
  if(d.dili===.65){liver.push(1-.55*d.dili);counts.liver++}
  if(d.herg===.85){heart.push(.82);counts.heart++}
  assert.equal(d.alerts,(d.pains||d.reactive)?.25:1);
  if(d.alerts===.25)counts.alerts++;
  const feasible=liver.flatMap(l=>heart.map(h=>d.total*l*h*d.alerts));
  assert.deepEqual(new Set(d.estimates),new Set(feasible),x.name);
  // Allow the observed rounding error in the exported inputs, never an arbitrary
  // score in the gap between two possible penalties.
  assert.ok(feasible.some(b=>Math.abs(x.b-b)<.0004),"Exposure reconstruction for "+x.name);
  if(Math.abs(x.b-feasible[0])>=.0004)counts.upperBranch++;
}
assert.deepEqual(counts,{ties:2306,exactUntiedA:4297,liver:5,heart:12,alerts:821,upperBranch:8});

// Pin all six Table 3 worked examples (anchor, validation comparator, 3 nominees, pathway-negative control)
// so prose tables can never drift from R -> noisy-OR A -> saved B -> Joint.
const table3=["resveratrol","memantine","vernakalant","ramelteon","cutamesine","levobunolol"].map(n=>{
  const x=model.byName.get(n), d=explain(x);
  return [x.name,x.overall,d.synergy,d.ranks,+d.l.toFixed(4),x.a,+d.total.toFixed(4),x.b,x.j];
});
assert.deepEqual(table3,[
  ["resveratrol",2163,1.9036,[6518,6518],1,.9117,.4212,.2542,.4814],
  ["memantine",15,.3613,[1634,1635],1,.7156,.8701,.8362,.7736],
  ["vernakalant",16,.7281,[3698,3699],.762,.7095,.8607,.8431,.7734],
  ["ramelteon",19,.3266,[1426,1426],1,.7073,.8787,.8333,.7677],
  ["cutamesine",21,1.0356,[5063,5064],1,.8533,.8524,.6875,.7659],
  ["levobunolol",5161,.1831,[680,681],0,.0781,.8962,.8851,.2629]
]);
// Confirm the assertion rejects all three misquoted R figures from earlier prose drafts.
assert.ok(Math.abs(noisyOr(.505,.76197)-model.byName.get("vernakalant").a)>.02);
assert.ok(Math.abs(noisyOr(.858,1)-model.byName.get("cutamesine").a)>.02);
assert.ok(Math.abs(noisyOr(.762,1)-model.byName.get("cutamesine").a)>.0005);
assert.ok(Math.abs(noisyOr(1,1)-model.byName.get("resveratrol").a)>.004);

const [vernakalant,ramelteon,cutamesine]=model.nominees.map(explain);
assert.equal(+fusion(1426/6625,1).toFixed(4),.7073);
assert.deepEqual([ramelteon,cutamesine].map(d=>[
  +d.total.toFixed(6),d.liver[0],d.heart[0],d.alerts,+d.estimates[0].toFixed(6)
]),[[.878713,.94825,1,1,.833240],[.852444,.9835,.82,1,.687471]]);
assert.deepEqual(model.nominees.map(x=>[x.a,x.b]),[[.7095,.8431],[.7073,.8333],[.8533,.6875]]);

// Audit correlation, shortlist L saturation, variance balance, 50/50 rule and perturbation stability.
const meanA=rows.reduce((s,x)=>s+x.a,0)/rows.length,meanB=rows.reduce((s,x)=>s+x.b,0)/rows.length;
const covAB=rows.reduce((s,x)=>s+(x.a-meanA)*(x.b-meanB),0);
const varA=rows.reduce((s,x)=>s+(x.a-meanA)**2,0),varB=rows.reduce((s,x)=>s+(x.b-meanB)**2,0);
assert.equal(+(covAB/Math.sqrt(varA*varB)).toFixed(3),-.271);
assert.equal(groups.short.filter(x=>explain(x).l===1).length,9);
assert.equal(groups.short.filter(x=>explain(x).r.every(r=>.5*(r+explain(x).l)>=.55)).length,14);
const logVar=vals=>{const m=vals.reduce((s,v)=>s+v,0)/vals.length;return vals.reduce((s,v)=>s+(v-m)**2,0)/vals.length};
assert.ok(logVar(groups.short.map(x=>.5*Math.log(x.a)))>logVar(groups.short.map(x=>.5*Math.log(x.b))));
const nomineeSet=new Set(model.nominees.map(x=>x.name));
for(const alpha of [.35,.4,.5,.6]){
  const top3=groups.short.filter(x=>!x.hit).sort((u,v)=>v.a**alpha*v.b**(1-alpha)-u.a**alpha*u.b**(1-alpha)).slice(0,3);
  assert.deepEqual(new Set(top3.map(x=>x.name)),nomineeSet,"Alpha sensitivity "+alpha);
}
for(const div of [10,12,15]){
  const top3=groups.eligible.filter(x=>!x.hit).map(x=>{
    const d=explain(x),r=(d.r[0]+d.r[1])/2,a=fusion(r,Math.max(0,Math.min(1,x.z/div)));
    return {name:x.name,a,b:x.b,j:Math.sqrt(a*x.b)};
  }).filter(x=>x.a>=.55 && x.b>=.62).sort((u,v)=>v.j-u.j).slice(0,3);
  assert.deepEqual(new Set(top3.map(x=>x.name)),nomineeSet,"L divisor sensitivity "+div);
}
const smoothEligible=groups.eligible.filter(x=>!x.hit).map(x=>{
  const d=explain(x);
  const l=d.dili<=.65?1-.15*d.dili:Math.max(0,.9025-.55*(d.dili-.65));
  const h=d.herg<=.75?1:d.herg>=.95?.82:1-.18*(d.herg-.75)/.2;
  const b=d.total*l*h*d.alerts;
  return {name:x.name,a:x.a,b,j:Math.sqrt(x.a*b)};
}).filter(x=>x.a>=.55 && x.b>=.62).sort((u,v)=>v.j-u.j);
assert.equal(smoothEligible.length,40);
assert.deepEqual(new Set(smoothEligible.slice(0,3).map(x=>x.name)),nomineeSet,"Smooth penalty sensitivity");
const zeroFbShort=groups.eligible.map(x=>{
  const d=explain(x),a=x.measured?x.a:fusion((d.r[0]+d.r[1])/2,0);
  return {name:x.name,a,b:x.b,j:Math.sqrt(a*x.b)};
}).filter(x=>x.a>=.55 && x.b>=.62).sort((u,v)=>v.j-u.j);
assert.deepEqual(zeroFbShort.map(x=>x.name),groups.short.map(x=>x.name),"Zeroed L1000 fallback shortlist invariance");
console.log("PASS · 6,625 noisy-OR Axis A & Exposure B checks, 6 Table 3 examples and perturbation invariants");

let count=0;
for(const [group,methods] of Object.entries(data.checks)){
  for(const key of Object.keys(methods)){
    const s=model.summarize(group,key);
    const order=rank(group,key);
    assert.equal(s.found(0),0);
    assert.equal(s.found(s.n),s.p);
    // Count ties at each hit's threshold independently of the browser's traversal.
    let ap=0,auc=0;
    for(const x of order.filter(x=>x.hit)){
      const above=order.filter(y=>y[key]>=x[key]);
      ap+=above.filter(y=>y.hit).length/above.length;
      const tied=above.filter(y=>y[key]===x[key] && !y.hit).length;
      auc+=order.filter(y=>!y.hit && y[key]<x[key]).length+tied/2;
    }
    assert.ok(Math.abs(auc/(s.n-s.p)/s.p-s.auc)<1e-12);
    assert.ok(Math.abs(ap/s.p-s.ap)<1e-12);
    let retrieved=0;
    order.forEach((x,i)=>{retrieved+=Number(x.hit);assert.equal(s.found(i+1),retrieved)});
    count++;
  }
}
assert.equal(count,24);
const joint=model.summarize("disc","j");
assert.deepEqual(joint.hits.slice(0,4),[15,172,212,280]);
assert.deepEqual(joint.hits.slice(0,4).map(i=>rank("disc")[i-1].name),
  ["memantine","cholecalciferol","metformin","lycopene"]);
const expected=joint.k5*joint.p/joint.n;
assert.equal(expected.toFixed(2),"0.55");
assert.equal((joint.found(joint.k5)/expected).toFixed(2),"7.28");
assert.equal((100*joint.found(joint.k5)/joint.k5).toFixed(2),"1.37");
assert.deepEqual(["j","a","b"].map(k=>model.summarize("disc",k).found(joint.k5)),[4,1,3]);
console.log("PASS · All 24 benchmark comparisons and every cutoff across five groups");

// Why the top-5% hit count and overall ordering tell different stories.
const exposure=model.summarize("disc","b");
const half=Math.floor(joint.n/2);
assert.deepEqual([joint.found(half),exposure.found(half)], [7,10]);
assert.deepEqual([joint.auc,exposure.auc].map(v=>(100*v).toFixed(1)), ["62.6","76.5"]);
assert.equal((exposure.auc-joint.auc).toFixed(4),"0.1385");
assert.deepEqual(data.paired.ci95.map(v=>-v).reverse(),[-.0831,.3936]);
const hits=groups.disc.filter(x=>x.hit);
const background=groups.disc.filter(x=>!x.hit);
const duel=(x,k)=>background.reduce((v,y)=>v+(x[k]===y[k]?.5:Number(x[k]>y[k])),0);
const moves=hits.map(x=>({
  name:x.name, before:rank("disc","b").indexOf(x)+1, after:rank("disc").indexOf(x)+1,
  gain:duel(x,"j")-duel(x,"b")
}));
assert.equal(moves.filter(x=>x.after<x.before).length,6);
assert.equal(moves.filter(x=>x.after>x.before).length,5);
assert.deepEqual(moves.filter(x=>x.before<=293).map(x=>x.name),["memantine","galantamine","nicotine"]);
const drops=moves.filter(x=>x.after-x.before>3500);
assert.deepEqual(drops.map(x=>[x.name,x.before,x.after]),[
  ["caffeine",695,4279], ["nicotine",122,5201], ["betaine",1127,5795]
]);
const sum=items=>items.reduce((s,x)=>s+x.gain,0);
assert.equal(sum(drops),-13316.5);
assert.equal(sum(moves),-8921.5);
assert.ok(-sum(drops)>sum(moves.filter(x=>x.gain>0)));
assert.ok(Math.abs(sum(moves)/(hits.length*background.length)-(joint.auc-exposure.auc))<1e-12);
assert.deepEqual(drops.map(x=>model.byName.get(x.name)).map(x=>[x.measured,x.z,x.a]),[
  [true,-6.4773,.1164],[true,-4.779,.0482],[false,.0192,.0053]
]);
// Cause 1 check: nicotine and caffeine act via worm SKN-1/Nrf2 indirectly, yet both sit below the
// catalog median on structure-based human Nrf2_ago (0.153, ~19th percentile -> 0 Nrf2 credit), while betaine has 0 synergy.
const nrf2Sorted=rows.map(x=>x.targets[2]).sort((a,b)=>a-b);
const nrf2Median=nrf2Sorted[Math.floor(nrf2Sorted.length/2)];
for(const n of ["caffeine","nicotine"]) assert.ok(model.byName.get(n).targets[2]<nrf2Median,n);
assert.equal(explain(model.byName.get("betaine")).synergy,0);
// Ex-memantine sensitivity: setting aside the 10 mM CL4176 reference comparator still leaves PRISM ahead at top 5% (3/10 vs 2/10).
const exMemJ=rank("disc","j").filter(x=>x.name!=="memantine"),exMemB=rank("disc","b").filter(x=>x.name!=="memantine");
const k5Ex=Math.round(exMemJ.length*.05);
assert.deepEqual([exMemJ,exMemB].map(list=>list.slice(0,k5Ex).filter(x=>x.hit).length),[3,2]);
const [first,second]=rank("disc","b");
assert.ok(first.name==="galantamine" && first.b>second.b);
assert.equal(rank("disc").indexOf(first)+1,971);
assert.equal((1/exposure.p).toFixed(4),"0.0909");
assert.equal(exposure.ap.toFixed(4),"0.0983");
assert.equal(hits.filter(x=>x.m).length,10);
assert.equal(Math.round(groups.launched.length*100/joint.n),35);
assert.deepEqual(["launched","measured","all"].map(g=>["b","j"].map(k=>+model.summarize(g,k).auc.toFixed(4))),
  [[.7435,.5852],[.7709,.5851],[.4919,.5161]]);
console.log("PASS · Rank changes, pairwise AUROC gap, Nrf2/L1000 diagnostics, ex-memantine check and average precision");
