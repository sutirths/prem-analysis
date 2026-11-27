import {normalize,historyFromCSV,prepareModel,forecast,matchProbabilities} from './model.mjs';
export const FEED='https://fantasy.premierleague.com/api/';
let cached=null,inFlight=null;
const historyCache=new Map();
async function retrieve(url,type='json',fetcher=fetch) {
  const response=await fetcher(url,{headers:{'User-Agent':'SutirthPortfolio/1.0','Accept':type==='json'?'application/json':'text/csv'},signal:AbortSignal.timeout(12000)});
  if(!response.ok)throw new Error(`Data provider returned ${response.status}`);
  return type==='json'?response.json():response.text();
}
export async function buildLivePayload({fetcher=fetch,now=new Date()}={}) {
  const [bootstrap,fixtures]=await Promise.all([retrieve(FEED+'bootstrap-static/','json',fetcher),retrieve(FEED+'fixtures/','json',fetcher)]);
  const league=normalize(bootstrap,fixtures);
  const feedYear=league.seasonStart;
  // The official feed determines the season, so promotion and rollover need no code edit.
  const year=now.getUTCFullYear(),currentStart=now.getUTCMonth()>=6?year:year-1;
  if(feedYear<currentStart-1||feedYear>currentStart)throw new Error('Provider season is outside the expected range');
  const prev=feedYear-1,code=`${String(prev).slice(-2)}${String(feedYear).slice(-2)}`;
  const historyUrl=`https://www.football-data.co.uk/mmz4281/${code}/E0.csv`;
  let history=[],historyWarning=null;
  try {
    const entry=historyCache.get(code);
    if(fetcher===fetch&&entry&&Date.now()-entry.time<86400000)history=entry.data;
    else {history=historyFromCSV(await retrieve(historyUrl,'text',fetcher));if(history.length!==380)throw new Error('Incomplete previous season');if(fetcher===fetch)historyCache.set(code,{time:Date.now(),data:history});}
  }catch{historyWarning='Historical results unavailable. Forecast uses a league-average prior.';history=[];}
  const model=prepareModel(league,history);
  const predictions=forecast(model);
  const finished=model.fixtures.filter(f=>f.finished);
  return {fetchedAt:now.toISOString(),season:model.season,completed:finished.length,total:model.fixtures.length,lastResultAt:finished.at(-1)?.kickoff||null,refreshSeconds:120,historyWarning,seasonNotice:feedYear<currentStart?'The provider has not released the new season yet. Showing its latest available season.':null,sources:[{name:'Official Fantasy Premier League',url:'https://fantasy.premierleague.com/',detail:'Clubs, fixture schedule and scores'},{name:'Football-Data',url:historyUrl,detail:'Previous season results for model priors'}],model,predictions,fixtures:model.fixtures.map(f=>({...f,probabilities:matchProbabilities(f)}))};
}
export async function getLivePayload() {
  if(cached&&Date.now()-cached.time<120000)return cached.payload;
  if(inFlight)return inFlight;
  inFlight=buildLivePayload().then(payload=>{cached={time:Date.now(),payload};return payload;}).finally(()=>{inFlight=null;});
  return inFlight;
}
