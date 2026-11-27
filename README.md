# Premier League Lab

**[Open the live dashboard](https://sutirthsamudrala.vercel.app/prem-analysis/)**

A current-season Premier League analysis page with live-source fixtures and results,
final-table simulations, club-level probability distributions and interactive match scenarios.
It is integrated into Sutirth Samudrala’s portfolio through a **View project** button.

## Run the live project

Requires Node.js 22 or later. No npm dependencies or API key are needed.

```sh
npm start
# Open http://localhost:3000/prem-analysis/

npm run forecast
node live/cli.mjs --json > forecast.json
npm test
npm run backtest -- 2025
```

The older Python analysis, PyTorch/TensorFlow comparison, and committed Gameweek 5
snapshots remain available: see [RESEARCH.md](RESEARCH.md). They are historical
experiments; the live dashboard does not use their frozen snapshot as current data.

## Data and freshness

- Official Fantasy Premier League endpoints supply all 20 clubs and 380 fixtures:
  `https://fantasy.premierleague.com/api/bootstrap-static/` and `/api/fixtures/`.
- The season and promoted clubs are discovered from the provider rather than hard-coded.
- Football-Data.co.uk’s previous-season results supply scoring priors.
- The server fetches on demand and caches for two minutes. Open pages poll every two minutes.
- Scores update when the provider publishes them; there is no guaranteed real-time SLA.
- Incomplete/invalid current feeds return HTTP 503. The UI labels previously loaded data
  as unavailable for refresh rather than showing a fabricated table.
- Historical-feed failure falls back to league-average priors with an explicit notice.
- Provider rollover delays are labelled. No cron task, notebook run or redeployment is
  needed for new results; the next request after cache expiry refreshes the analysis.

## Forecast methodology

A transparent independent Poisson scoring model estimates home/away goals from each
club’s scoring and conceding rates and league home advantage. A ten-match prior from
the preceding Premier League season stabilizes early estimates; promoted clubs get
the league average. Four thousand simulated seasons retain all completed results.
Predicted positions order clubs by average simulated rank. The page reports title,
top-four, and relegation probabilities and an 80% simulated points range.

Scenarios fix one unfinished match to an explicit score. Common random draws for the
other fixtures make comparisons stable. A browser worker prevents the simulation
from blocking page interactions. Current points always remain actual.

## Validation and limits

`web/prem-analysis/validation.json` records a held-out 2025/26 backtest using 2024/25
priors. At 50, 110, 190 and 280 completed matches, model rank MAE was 4.2, 3.1, 2.4
and 1.6 places; the current-table baseline was 4.6, 2.9, 2.2 and 1.5. The model does
**not consistently beat that baseline**. This is one season, not proof of calibrated
probabilities. The script hides all remaining-match scores before forecasting.

This is an educational statistical forecast, distinct from the original neural
network comparison. It does not include injuries, transfers, points deductions,
head-to-head tiebreaks, or time-varying strength. Tables are results-derived. In-play
fixtures are simulated from kickoff rather than conditioned on score/minute.
Ranges describe match randomness, not full parameter uncertainty. Top four does not
guarantee European qualification. Equal points use goal difference, goals scored,
then alphabetical order.

## Publish changes to the portfolio

The portfolio repository hosts the production page and its Vercel API. To synchronize
changes from this checkout:

```sh
python3 scripts/sync_portfolio.py ../website
cd ../website
npm run check
npm test
git add .
git commit -m "Update Premier League dashboard"
git push
```

Keep the portfolio Vercel Root Directory at `./`, output at `dist`, and framework
preset Other. The existing `api/prem.mjs` is deployed as a Node.js function. The
source repository can also run standalone or deploy with its included `vercel.json`.

## Source map

- `live/model.mjs`: validation, standings aggregation, scoring model and simulations.
- `live/service.mjs`: live providers, cache, season rollover and data provenance.
- `api/prem.mjs`: same-origin API with caching and clear failure responses.
- `web/prem-analysis/`: responsive dashboard, scenario worker and backtest report.
- `tests/live.test.mjs`: offline correctness and outage tests.
- `scripts/backtest.mjs`: reproducible temporal validation.
- `scripts/sync_portfolio.py`: controlled synchronization into the portfolio.
