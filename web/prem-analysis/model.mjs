// Dependency-free forecast shared by the API, browser worker, and research CLI.
export const MODEL_VERSION = 'poisson-shrinkage-v1';
export const SIMULATIONS = 4000;
const clip = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
export function canonical(name) {
  const aliases = {'manchester city':'man city','manchester united':'man utd','tottenham':'spurs','tottenham hotspur':'spurs','nottingham forest':"nott'm forest",'coventry city':'coventry','hull city':'hull','ipswich town':'ipswich','leeds united':'leeds','brighton and hove albion':'brighton'};
  const key = name.toLowerCase().replace(/&/g, 'and').trim();
  return aliases[key] || key;
}
export function parseCSV(text) {
  const rows = []; let row = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') { if (quoted && text[i+1] === '"') { cell += '"'; i++; } else quoted = !quoted; }
    else if (!quoted && (c === ',' || c === '\n')) { row.push(cell.replace(/\r$/, '')); cell = ''; if (c === '\n') { rows.push(row); row = []; } }
    else cell += c;
  }
  if (quoted) throw new Error('Incomplete CSV');
  if (cell || row.length) { row.push(cell.replace(/\r$/, '')); rows.push(row); }
  const header = rows.shift()?.map(x => x.replace(/^\uFEFF/, ''));
  if (!header?.includes('HomeTeam') || !header.includes('FTHG')) throw new Error('Invalid results CSV');
  return rows.filter(r => r.some(Boolean)).map(r => Object.fromEntries(header.map((k,i) => [k,r[i] ?? ''])));
}
export function historyFromCSV(text) {
  return parseCSV(text).filter(r => r.FTHG !== '' && r.FTAG !== '').map(r => {
    const homeGoals = Number(r.FTHG), awayGoals = Number(r.FTAG);
    if (!Number.isInteger(homeGoals) || !Number.isInteger(awayGoals) || homeGoals < 0 || awayGoals < 0) throw new Error('Invalid historical score');
    return {home:r.HomeTeam, away:r.AwayTeam, homeGoals, awayGoals};
  });
}
export function sortTable(rows) {
  return [...rows].sort((a,b) => b.points-a.points || (b.gf-b.ga)-(a.gf-a.ga) || b.gf-a.gf || a.name.localeCompare(b.name));
}
function result(home, away, hg, ag) {
  home.played++; away.played++; home.gf += hg; home.ga += ag; away.gf += ag; away.ga += hg;
  if (hg > ag) { home.points+=3; home.w++; away.l++; }
  else if (hg < ag) { away.points+=3; away.w++; home.l++; }
  else { home.points++; away.points++; home.d++; away.d++; }
}
export function normalize(bootstrap, rawFixtures) {
  if (!Array.isArray(bootstrap?.teams) || bootstrap.teams.length !== 20 || !Array.isArray(rawFixtures) || rawFixtures.length !== 380) throw new Error('Incomplete league feed');
  const teams = bootstrap.teams.map(t => ({id:t.id, name:t.name, short:t.short_name, code:t.code, points:0, gf:0,ga:0,played:0,w:0,d:0,l:0,form:[]}));
  const byId = new Map(teams.map(t=>[t.id,t]));
  if (byId.size !== 20) throw new Error('Duplicate clubs');
  const pairs = new Set(), ids = new Set();
  const fixtures = rawFixtures.map(f => {
    if (!byId.has(f.team_h) || !byId.has(f.team_a) || f.team_h===f.team_a || ids.has(f.id)) throw new Error('Invalid fixture');
    const pair = `${f.team_h}:${f.team_a}`;
    if (pairs.has(pair)) throw new Error('Duplicate home/away pairing');
    pairs.add(pair); ids.add(f.id);
    if(f.kickoff_time!==null && (!f.kickoff_time || !Number.isFinite(Date.parse(f.kickoff_time)))) throw new Error('Invalid fixture date');
    const finished = f.finished === true;
    if (finished && (![f.team_h_score,f.team_a_score].every(x=>Number.isInteger(x)&&x>=0))) throw new Error('Finished fixture missing score');
    return {id:f.id,home:f.team_h,away:f.team_a,homeGoals:f.team_h_score,awayGoals:f.team_a_score,finished,started:f.started===true,kickoff:f.kickoff_time,gameweek:f.event,minutes:f.minutes};
  }).sort((a,b)=>(a.kickoff||'9999').localeCompare(b.kickoff||'9999')||a.id-b.id);
  for (const f of fixtures.filter(f=>f.finished)) {
    const h=byId.get(f.home),a=byId.get(f.away); result(h,a,f.homeGoals,f.awayGoals);
    h.form.push(f.homeGoals>f.awayGoals?'W':f.homeGoals<f.awayGoals?'L':'D');
    a.form.push(f.homeGoals<f.awayGoals?'W':f.homeGoals>f.awayGoals?'L':'D');
  }
  for(const t of teams) t.form=t.form.slice(-5);
  const ranked=sortTable(teams).map((t,i)=>({...t,position:i+1}));
  const first = fixtures.find(f=>f.kickoff)?.kickoff;
  if (!first || !Number.isFinite(Date.parse(first))) throw new Error('Season dates unavailable');
  const seasonStart=Number(first.slice(0,4));
  return {teams:ranked,fixtures,seasonStart,season:`${seasonStart}/${String(seasonStart+1).slice(-2)}`};
}
export function prepareModel(league, history=[]) {
  const prior = new Map();
  let histHome=0,histAway=0;
  for (const m of history) {
    for(const [name,gf,ga] of [[m.home,m.homeGoals,m.awayGoals],[m.away,m.awayGoals,m.homeGoals]]) {
      const key=canonical(name), t=prior.get(key)||{gf:0,ga:0,n:0};t.gf+=gf;t.ga+=ga;t.n++;prior.set(key,t);
    }
    histHome+=m.homeGoals;histAway+=m.awayGoals;
  }
  const completed=league.fixtures.filter(f=>f.finished);
  const baseCount=history.length+completed.length;
  const homeMean=baseCount ? (histHome+completed.reduce((s,f)=>s+f.homeGoals,0))/baseCount : 1.55;
  const awayMean=baseCount ? (histAway+completed.reduce((s,f)=>s+f.awayGoals,0))/baseCount : 1.2;
  const goalMean=(homeMean+awayMean)/2 || 1.35;
  const teams=league.teams.map(t=>{
    const prev=prior.get(canonical(t.name));
    const priorGF=prev ? prev.gf/prev.n:goalMean, priorGA=prev ? prev.ga/prev.n:goalMean;
    const priorWeight=10;
    return {...t,attack:clip((t.gf+priorWeight*priorGF)/(t.played+priorWeight)/goalMean,.35,2.5),defense:clip((t.ga+priorWeight*priorGA)/(t.played+priorWeight)/goalMean,.35,2.5),prior:prev?'Previous Premier League season':'League-average prior'};
  });
  const map=new Map(teams.map(t=>[t.id,t]));
  const fixtures=league.fixtures.map(f=>({...f,lambdaHome:clip(homeMean*map.get(f.home).attack*map.get(f.away).defense,.15,4.5),lambdaAway:clip(awayMean*map.get(f.away).attack*map.get(f.home).defense,.15,4.5)}));
  return {...league,teams,fixtures,modelVersion:MODEL_VERSION,priorMatches:10};
}
function random(seed) {let a=seed>>>0;return()=>{a+=0x6D2B79F5;let t=a;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296;};}
function poisson(mean, rng) {const l=Math.exp(-mean);let k=0,p=1;do{k++;p*=rng();}while(p>l);return k-1;}
function quantile(values,q){return values[Math.floor((values.length-1)*q)];}
export function forecast(model,{runs=SIMULATIONS,seed=2026,scenario=null}={}) {
  if (!Number.isInteger(runs)||runs<1||runs>10000) throw new Error('Invalid simulation count');
  if(scenario && (!model.fixtures.some(f=>f.id===scenario.fixtureId&&!f.finished)||![scenario.homeGoals,scenario.awayGoals].every(x=>Number.isInteger(x)&&x>=0&&x<=10))) throw new Error('Invalid scenario');
  const rng=random(seed), n=model.teams.length, index=new Map(model.teams.map((t,i)=>[t.id,i]));
  const stats=model.teams.map(()=>({ranks:Array(n).fill(0),points:[],sumRank:0}));
  const remaining=model.fixtures.filter(f=>!f.finished).map(f=>({...f,hi:index.get(f.home),ai:index.get(f.away)}));
  for(let s=0;s<runs;s++) {
    const table=model.teams.map(t=>({...t}));
    for(const f of remaining) {
      const forced=scenario?.fixtureId===f.id;
      const hg=poisson(f.lambdaHome,rng),ag=poisson(f.lambdaAway,rng);
      result(table[f.hi],table[f.ai],forced?scenario.homeGoals:hg,forced?scenario.awayGoals:ag);
    }
    sortTable(table).forEach((t,r)=>{const stat=stats[index.get(t.id)];stat.ranks[r]++;stat.sumRank+=r+1;stat.points.push(t.points);});
  }
  const rows=model.teams.map((t,i)=>{
    const s=stats[i];s.points.sort((a,b)=>a-b);
    return {...t,expectedRank:s.sumRank/runs,expectedPoints:s.points.reduce((a,b)=>a+b,0)/runs,lowPoints:quantile(s.points,.1),highPoints:quantile(s.points,.9),title:s.ranks[0]/runs,topFour:s.ranks.slice(0,4).reduce((a,b)=>a+b,0)/runs,relegation:s.ranks.slice(-3).reduce((a,b)=>a+b,0)/runs,distribution:s.ranks.map(v=>v/runs)};
  }).sort((a,b)=>a.expectedRank-b.expectedRank||b.expectedPoints-a.expectedPoints||a.name.localeCompare(b.name));
  return {runs,rows:rows.map((t,i)=>({...t,predictedPosition:i+1})),scenario};
}
export function matchProbabilities(f) {
  const pois=(mean,k)=>{let p=Math.exp(-mean);for(let j=1;j<=k;j++)p*=mean/j;return p;};
  let home=0,draw=0,away=0;
  for(let h=0;h<25;h++)for(let a=0;a<25;a++){const p=pois(f.lambdaHome,h)*pois(f.lambdaAway,a);if(h>a)home+=p;else if(h<a)away+=p;else draw+=p;}
  return {home,draw,away};
}
