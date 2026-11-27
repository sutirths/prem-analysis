const $=s=>document.querySelector(s);
const esc=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pct=x=>x===0?'0%':x<.001?'<0.1%':`${(x*100).toFixed(1)}%`;
const date=s=>s?new Intl.DateTimeFormat(undefined,{day:'numeric',month:'short'}).format(new Date(s)):'Not started';
const kickoff=s=>s?new Intl.DateTimeFormat(undefined,{day:'numeric',month:'short',hour:'numeric',minute:'2-digit'}).format(new Date(s)):'Date to be confirmed';
let payload=null,output=null,selected=null,order='projected',scenario=null,loading=false,job=0,worker=null,failed=false;
function badge(t){return `<span class="badge" aria-hidden="true">${esc(t.short)}</span>`;}
function team(id){return payload.model.teams.find(t=>t.id===id);}
function notify(message){$('#error').hidden=!message;$('#error').textContent=message;}
function renderFeed(){
 if(!payload)return;
 const age=Math.max(0,Math.round((Date.now()-Date.parse(payload.fetchedAt))/60000));
 const stale=failed||age>5;
 $('#feed-dot').classList.toggle('good',!stale);
 $('#feed-status').textContent=`${stale?'Updates unavailable · showing previous data':'Official feed connected'} · checked ${age<1?'just now':`${age} min ago`} · checks every 2 min`;
}
function render(){
 if(!payload||!output)return;
 $('#season').textContent=payload.season;$('#progress').innerHTML=`${payload.completed}<small>/ ${payload.total}</small>`;
 $('#progress-fill').style.width=`${payload.completed/payload.total*100}%`;$('#runs').textContent=output.runs.toLocaleString();
 const favourite=[...output.rows].sort((a,b)=>b.title-a.title)[0];
 $('#favourite').textContent=favourite.name;$('#title-chance').textContent=`${pct(favourite.title)} simulated title chance${scenario?' · scenario':''}`;
 $('#last-result').textContent=date(payload.lastResultAt);
 renderTable();renderClub();renderFeed();
 $('#scenario-banner').hidden=!scenario;
 if(scenario){const f=payload.fixtures.find(f=>f.id===scenario.fixtureId);$('#scenario-banner').textContent=`WHAT IF · ${team(f.home).name} ${scenario.homeGoals}–${scenario.awayGoals} ${team(f.away).name}. All projections below reflect this hypothetical result. Current points remain actual.`;}
 $('#reset-scenario').disabled=!scenario;
 $('#download').disabled=false;
}
function renderTable(){
 const q=$('#search').value.trim().toLowerCase();
 const rows=[...output.rows].sort(order==='current'?(a,b)=>a.position-b.position:(a,b)=>a.predictedPosition-b.predictedPosition).filter(t=>`${t.name} ${t.short}`.toLowerCase().includes(q));
 $('#table-body').innerHTML=rows.map(t=>{
  const rank=order==='current'?t.position:t.predictedPosition,move=t.position-t.predictedPosition;
  return `<tr class="${rank<=4?'top-four':rank>=18?'bottom-three':''} ${selected===t.id?'selected':''}"><td>${String(rank).padStart(2,'0')}</td><td><button class="club-button" data-club="${t.id}" aria-pressed="${selected===t.id}">${badge(t)}<span>${esc(t.name)}</span></button></td><td>${t.played}</td><td>${t.points}</td><td class="projected-cell"><strong>${t.expectedPoints.toFixed(1)}</strong><span class="range-track" title="80% simulated points range: ${t.lowPoints}–${t.highPoints}"><i style="left:${t.lowPoints/114*100}%;width:${(t.highPoints-t.lowPoints)/114*100}%"></i></span></td><td class="probability">${esc(pct(t.title))}</td><td class="${move>0?'rise':move<0?'fall':''}">${move>0?'+':''}${move||'—'}</td></tr>`;
 }).join('')||'<tr><td colspan="7" class="loading">No clubs match that search.</td></tr>';
}
function renderClub(){
 const t=output.rows.find(t=>t.id===selected)||output.rows[0];selected=t.id;
 const peak=Math.max(...t.distribution,.001);
 const live=payload.predictions.rows.find(r=>r.id===t.id);
 const delta=t.expectedPoints-live.expectedPoints;
 $('#club-detail').innerHTML=`<div class="club-head"><span class="eyebrow">CLUB SPOTLIGHT</span>${badge(t)}</div><h3>${esc(t.name)}</h3><div class="form" aria-label="Last five results: ${t.form.join(', ')}">${t.form.map(x=>`<span class="${x}">${x}</span>`).join('')}</div><div class="club-summary"><div class="club-position">${String(t.predictedPosition).padStart(2,'0')}<small>Projected finish</small></div><div><strong>${t.expectedPoints.toFixed(1)}</strong><p class="small muted">projected points</p></div></div><div class="odds">${[['Title',t.title],['Top four',t.topFour],['Relegation',t.relegation]].map(([label,p])=>`<div><span>${label}</span><strong>${esc(pct(p))}</strong></div><section class="odds-track" aria-label="${label}: ${esc(pct(p))}"><i style="--p:${p*100}%"></i></section>`).join('')}</div><span class="eyebrow">WHERE COULD THEY FINISH?</span><div class="distribution" role="img" aria-label="Simulated finishing probabilities. ${esc(t.distribution.map((p,i)=>`Position ${i+1}: ${pct(p)}`).join('; '))}">${t.distribution.map((p,i)=>`<span style="--h:${p/peak*100}%" title="${i+1}${i===0?'st':i===1?'nd':i===2?'rd':'th'}: ${esc(pct(p))}"></span>`).join('')}</div><div class="distribution-axis"><span>1ST</span><span>10TH</span><span>20TH</span></div><p class="panel-note"><strong>${t.lowPoints}–${t.highPoints} points</strong> in the middle 80% of simulations.<br>Attack: ${t.attack.toFixed(2)}× league average.<br>Goals conceded: ${t.defense.toFixed(2)}× league average.<br>${esc(t.prior)}.${scenario?`<br><strong class="accent">${delta>=0?'+':''}${delta.toFixed(1)} points vs live forecast.</strong>`:''}</p>`;
}
function renderFixtures(){
 const upcoming=payload.fixtures.filter(f=>!f.finished);
 const previous=$('#fixture-select').value;
 $('#fixture-select').innerHTML=upcoming.map(f=>`<option value="${f.id}">${esc(team(f.home).name)} vs ${esc(team(f.away).name)} · ${esc(date(f.kickoff))}${f.started?' · IN PLAY':''}</option>`).join('')||'<option>Season complete</option>';
 if(upcoming.some(f=>String(f.id)===previous))$('#fixture-select').value=previous;
 $('#fixture-select').disabled=!upcoming.length;
 document.querySelectorAll('[data-score]').forEach(b=>b.disabled=!upcoming.length);
 updateFixtureNames();
 $('#fixtures').innerHTML=upcoming.slice(0,8).map(f=>`<article class="fixture-card"><p class="fixture-meta">${f.started?'IN PLAY · ':`GW ${f.gameweek||'TBC'} · `}${esc(kickoff(f.kickoff))}</p><div class="fixture-team"><strong>${esc(team(f.home).name)}</strong><span>${f.started?f.homeGoals??'—':'H'}</span></div><div class="fixture-team"><strong>${esc(team(f.away).name)}</strong><span>${f.started?f.awayGoals??'—':'A'}</span></div><div class="match-bar" aria-hidden="true"><i style="width:${f.probabilities.home*100}%"></i><i style="width:${f.probabilities.draw*100}%"></i><i style="width:${f.probabilities.away*100}%"></i></div><div class="match-odds"><span>H ${Math.round(f.probabilities.home*100)}%</span><span>D ${Math.round(f.probabilities.draw*100)}%</span><span>A ${Math.round(f.probabilities.away*100)}%</span></div><button class="text-button" data-fixture="${f.id}">Try a result +</button></article>`).join('')||'<p class="muted">Every fixture is complete. Final results are reflected in the table.</p>';
 $('#data-notes').textContent=[`Fetched ${new Date(payload.fetchedAt).toLocaleString()}. Season ${payload.season}.`,payload.historyWarning,payload.seasonNotice].filter(Boolean).join(' ');
}
function updateFixtureNames(){
 if(!payload)return;
 const f=payload.fixtures.find(f=>f.id===Number($('#fixture-select').value));
 if(f){$('#home-name').textContent=team(f.home).name;$('#away-name').textContent=team(f.away).name;}
 document.querySelectorAll('[data-score]').forEach(b=>{const [h,a]=b.dataset.score.split(',').map(Number);b.setAttribute('aria-pressed',String(scenario?.fixtureId===f?.id&&scenario?.homeGoals===h&&scenario?.awayGoals===a));});
}
function runScenario(next){
 scenario=next;job++;
 if(!scenario){output=payload.predictions;$('#scenario-status').textContent='Back to the live-data forecast.';render();updateFixtureNames();return;}
 $('#scenario-status').textContent='Replaying 4,000 seasons…';
 if(!worker){worker=new Worker('/prem-analysis/worker.mjs',{type:'module'});worker.onmessage=({data})=>{if(data.id!==job)return;if(data.error){$('#scenario-status').textContent=data.error;return;}output=data.result;render();updateFixtureNames();$('#scenario-status').textContent='Scenario complete. The table and club probabilities above now reflect your result.';};worker.onerror=()=>{worker.terminate();worker=null;scenario=null;job++;output=payload.predictions;render();updateFixtureNames();$('#scenario-status').textContent='Scenario computation failed. Showing the live forecast again.';};}
 worker.postMessage({id:job,model:payload.model,scenario});
}
async function refresh(){
 if(loading||document.hidden)return;loading=true;$('#refresh').disabled=true;$('#refresh').textContent='Refreshing…';
 try{
  const r=await fetch('/api/prem',{signal:AbortSignal.timeout(45000),cache:'no-cache'});
  if(!r.ok)throw new Error('Feed unavailable');
  const data=await r.json();
  if(!data?.model?.teams?.length||!data.predictions?.rows?.length)throw new Error('Incomplete analysis');
  payload=data;output=data.predictions;failed=false;
  if(!payload.model.teams.some(t=>t.id===selected))selected=output.rows[0].id;
  notify(payload.historyWarning||payload.seasonNotice||'');renderFixtures();
  if(scenario&&payload.fixtures.some(f=>f.id===scenario.fixtureId&&!f.finished))runScenario(scenario);
  else {scenario=null;job++;render();}
 }catch{
  failed=true;notify(payload?'The data provider could not be refreshed. These are the previous results, not a fresh feed. We’ll retry automatically.':'The live feed is temporarily unavailable. No sample data is being shown. Use Refresh data to try again.');
  if(!payload){$('#feed-status').textContent='Live feed unavailable';$('#table-body').innerHTML='<tr><td colspan="7" class="loading">Unable to load live data. Please retry shortly.</td></tr>';}
  renderFeed();
 }finally{loading=false;$('#refresh').disabled=false;$('#refresh').textContent='Refresh data ↻';}
}
$('#table-body').addEventListener('click',e=>{const b=e.target.closest('[data-club]');if(b){selected=Number(b.dataset.club);renderTable();renderClub();$(`[data-club="${selected}"]`)?.focus({preventScroll:true});}});
for(const [id,value] of [['projected-tab','projected'],['current-tab','current']])$( '#'+id).addEventListener('click',()=>{order=value;$('#projected-tab').setAttribute('aria-pressed',String(value==='projected'));$('#current-tab').setAttribute('aria-pressed',String(value==='current'));if(output)renderTable();});
$('#search').addEventListener('input',()=>{if(output)renderTable();});
$('#refresh').addEventListener('click',refresh);$('#fixture-select').addEventListener('change',updateFixtureNames);
document.querySelectorAll('[data-score]').forEach(b=>b.addEventListener('click',()=>{const [homeGoals,awayGoals]=b.dataset.score.split(',').map(Number);runScenario({fixtureId:Number($('#fixture-select').value),homeGoals,awayGoals});}));
$('#reset-scenario').addEventListener('click',()=>runScenario(null));
$('#fixtures').addEventListener('click',e=>{const b=e.target.closest('[data-fixture]');if(b){$('#fixture-select').value=b.dataset.fixture;updateFixtureNames();$('#scenarios').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});$('#fixture-select').focus({preventScroll:true});}});
$('#download').addEventListener('click',()=>{const blob=new Blob([JSON.stringify({...payload,predictions:output,scenario},null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=`prem-analysis-${payload.season.replace('/','-')}${scenario?'-scenario':''}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});
setInterval(refresh,120000);setInterval(renderFeed,30000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh();});refresh();
fetch('/prem-analysis/validation.json').then(r=>{if(!r.ok)throw new Error();return r.json();}).then(report=>{
 $('#validation-note').innerHTML=`<strong>Held-out check: ${esc(report.season)}</strong><br>Mean absolute error in final league places (lower is better):<br>${report.metrics.map(m=>`${m.completedMatches} completed matches: model ${m.modelMAE.toFixed(1)}, current-table baseline ${m.currentTableMAE.toFixed(1)}`).join('<br>')}<br><br>The model does not consistently beat the current-table baseline in this single-season test. These results do not establish probability calibration. <a href="/prem-analysis/validation.json">Download validation details</a>.`;
}).catch(()=>{});
