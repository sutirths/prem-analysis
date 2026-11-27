import {buildLivePayload} from './service.mjs';
try {
 const d=await buildLivePayload();
 if(process.argv.includes('--json'))console.log(JSON.stringify(d,null,2));
 else {console.log(`${d.season} · ${d.completed}/${d.total} matches · fetched ${d.fetchedAt}`);if(d.historyWarning)console.warn(d.historyWarning);console.table(d.predictions.rows.map(t=>({club:t.name,current:t.position,predicted:t.predictedPosition,points:Number(t.expectedPoints.toFixed(1)),title:`${(t.title*100).toFixed(1)}%`,topFour:`${(t.topFour*100).toFixed(1)}%`,relegation:`${(t.relegation*100).toFixed(1)}%`})));}
}catch(e){console.error(`Live feed unavailable: ${e.message}`);process.exitCode=1;}
