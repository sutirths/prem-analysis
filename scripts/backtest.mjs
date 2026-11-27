import {writeFile} from 'node:fs/promises';
import {historyFromCSV,parseCSV,normalize,prepareModel,forecast} from '../live/model.mjs';
const season=Number(process.argv[2]||2025);
const url=year=>`https://www.football-data.co.uk/mmz4281/${String(year).slice(-2)}${String(year+1).slice(-2)}/E0.csv`;
async function download(u){const r=await fetch(u,{signal:AbortSignal.timeout(20000)});if(!r.ok)throw new Error(`HTTP ${r.status}`);return r.text();}
const [priorCSV,testCSV]=await Promise.all([download(url(season-1)),download(url(season))]);
const records=parseCSV(testCSV).filter(r=>r.FTHG!==''&&r.FTAG!=='');
if(records.length!==380)throw new Error('Validation season must be complete');
const names=[...new Set(records.flatMap(r=>[r.HomeTeam,r.AwayTeam]))].sort();
const bootstrap={teams:names.map((name,i)=>({id:i+1,name,short_name:name.slice(0,3)}))};
const index=new Map(names.map((name,i)=>[name,i+1]));
const fixtures=records.map((r,i)=>{const [day,month,year]=r.Date.split('/');return {id:i+1,team_h:index.get(r.HomeTeam),team_a:index.get(r.AwayTeam),team_h_score:Number(r.FTHG),team_a_score:Number(r.FTAG),finished:true,started:true,kickoff_time:`${year.length===2?'20'+year:year}-${month}-${day}T${r.Time||'15:00'}:00Z`};}).sort((a,b)=>a.kickoff_time.localeCompare(b.kickoff_time));
const actual=normalize(bootstrap,fixtures).teams;
const checkpoints=[50,110,190,280];
const result=[];
for(const count of checkpoints){
 const partial=fixtures.map((f,i)=>i<count?f:{...f,finished:false,started:false,team_h_score:null,team_a_score:null});
 const league=normalize(bootstrap,partial),prediction=forecast(prepareModel(league,historyFromCSV(priorCSV)));
 const mae=fn=>actual.reduce((sum,t)=>sum+Math.abs(fn(t.id)-t.position),0)/20;
 result.push({completedMatches:count,modelMAE:mae(id=>prediction.rows.find(t=>t.id===id).predictedPosition),currentTableMAE:mae(id=>league.teams.find(t=>t.id===id).position)});
}
const report={season:`${season}/${String(season+1).slice(-2)}`,priorSeason:`${season-1}/${String(season).slice(-2)}`,generatedAt:new Date().toISOString(),model:'poisson-shrinkage-v1',runs:4000,metrics:result,sources:[url(season-1),url(season)],limitations:'One held-out season; not probability calibration. Results-derived final rankings omit administrative deductions. Every checkpoint uses only earlier-season priors and matches completed by the cutoff. Remaining fixture results are hidden.'};
await writeFile('web/prem-analysis/validation.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report,null,2));
