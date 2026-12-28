// The browser and tests use the same scoring and benchmark functions.
function createPrism(data) {
  const names = ["vernakalant","ramelteon","cutamesine"];
  const calc = (a,b) => Math.round(Math.sqrt(a*b)*10000)/10000;
  const rows = data.rows.map(([name,key,a,b,j,discovery,assay,stock,measured,z,hit,targets,c,p,sim,same,m],i)=>{
    const score = calc(a,b);
    if(score!==j || !!discovery!==(p===0 && sim<.20 && !same) || !!data.refs[key]!==!!hit) throw Error("Check "+key);
    const stage=!assay?0:!stock?1:!discovery?2:a<.55||b<.62?3:4;
    return {name,key,a,b,j:score,discovery,assay,stock,measured,z,hit,targets,c,p,sim,same,m:+m,
      stage,nominee:names.includes(name.toLowerCase()),overall:i+1};
  });
  const byKey=new Map(rows.map(x=>[x.key,x]));
  const byName=new Map(rows.map(x=>[x.name.toLowerCase(),x]));
  const nominees=names.map(n=>byName.get(n));
  const stages=[0,1,2,3,4].map(s=>rows.filter(x=>x.stage>=s));
  const groups={all:rows,assay:stages[1],stock:stages[2],eligible:stages[3],short:stages[4],
    disc:rows.filter(x=>x.discovery),other:rows.filter(x=>x.key!=="LUKBXSAWLPMMSZ"),
    measured:rows.filter(x=>x.discovery&&x.measured),launched:rows.filter(x=>x.discovery&&x.m),
    hits:rows.filter(x=>x.hit),picks:nominees};
  function order(items,by="j"){
    return [...items].sort((l,r)=>r[by]-l[by] || (l.key<r.key?-1:l.key>r.key?1:0));
  }
  const cache=new Map();
  function rank(group,by="j"){
    const key=group+"-"+by;
    if(!cache.has(key)) cache.set(key,order(groups[group],by));
    return cache.get(key);
  }
  function summarize(group,by){
    const sorted=rank(group,by), n=sorted.length;
    const hits=sorted.flatMap((x,i)=>x.hit?[i+1]:[]);
    const p=hits.length;
    // Equal scores stay grouped at each threshold for both AUROC and AP.
    let area=0,ap=0,tp=0,fp=0,i=0;
    while(i<n){
      let j=i,t=0;
      do {t+=+sorted[j++].hit} while(j<n && sorted[j][by]===sorted[i][by]);
      const f=j-i-t;
      area+=f*(tp+t/2);
      tp+=t;fp+=f;
      ap+=t*tp/(tp+fp);i=j;
    }
    const auc=area/(p*(n-p));ap/=p;
    const k1=Math.round(n*.01),k5=Math.round(n*.05);
    const found=k=>hits.filter(h=>h<=k).length;
    const metrics=[n,p,k1,k5,found(k1),found(k5),+auc.toFixed(4),+ap.toFixed(4)];
    const check=data.checks[group][by];
    if(metrics.some((x,i)=>x!==check[i])) throw Error("Benchmark drift "+group+" "+by);
    return {n,p,k1,k5,found,auc,ap,hits,lo:check[8],hi:check[9]};
  }
  if(rows.length!==6625 || byKey.size!==rows.length || stages.map(s=>s.length).join()!=="6625,2986,317,289,30" ||
     rank("all").some((r,i)=>r!==rows[i]) || !groups.short[0].hit ||
     nominees.some((x,i)=>x!==groups.short[i+1]||x.hit)) throw Error("Unexpected catalog revision");
  return {rows,nominees,stages,groups,byKey,byName,calc,order,rank,summarize};
}
if(typeof module!=="undefined" && module.exports) module.exports=createPrism;
