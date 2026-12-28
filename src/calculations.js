// A and B remain the frozen model outputs. This is a reconstruction from
// rounded components, not a new model fit or an input to the ranking.
function explainPrism(inputs) {
  const weights=[22,16,10,13,12,14,5,8];
  const clip=v=>Math.max(0,Math.min(1,v));
  const n=inputs.length, bounds=new Map();
  inputs.map(r=>r[0]).sort((a,b)=>a-b).forEach((s,i)=>{
    if(!bounds.has(s))bounds.set(s,[i+1,i+1]);
    else bounds.get(s)[1]=i+1;
  });
  const fusion=(r,l)=>1-(1-.76*r)*(1-.65*l);
  function explain(x){
    const [synergy,phase,oral,gut,caco,hlm,bbb,logBB,logER,cns,dili,herg,pains,reactive]=inputs[x.overall-1];
    const ranks=bounds.get(synergy);
    const r=ranks.map(v=>v/n);
    const l=clip(x.z/10);
    // Rounding can conceal the order even when two displayed values coincide.
    const rangeA=[fusion(r[0],clip((x.z-.00005)/10)),fusion(r[1],clip((x.z+.00005)/10))];
    const traits=[phase,oral,gut,clip(Math.log10(caco)/1.15),
      clip((2.1-Math.log10(1+hlm))/1.6),.55*bbb+.45*clip((logBB+.8)/1.3),
      clip(1-logER),clip(cns/5)];
    const terms=weights.map((w,i)=>w*traits[i]/100);
    const total=terms.reduce((a,b)=>a+b,0);
    // Carry both possibilities if the rounded number lands on a strict cutoff.
    const liver=[1-dili*(dili>=.65?.55:.15),1-dili*(dili>.65?.55:.15)];
    const heart=[herg>=.85?.82:1,herg>.85?.82:1];
    const alerts=(pains||reactive)?.25:1;
    const estimates=liver.flatMap(d=>heart.map(h=>total*d*h*alerts));
    return {synergy,ranks,r,l,rangeA,traits,terms,total,liver,heart,alerts,estimates,
      caco,hlm,bbb,logBB,logER,cns,dili,herg,pains,reactive};
  }
  return {weights,explain,fusion};
}
if(typeof module!=="undefined")module.exports=explainPrism;
