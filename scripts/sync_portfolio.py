"""Copy the live dashboard into an existing portfolio checkout, then review/push it."""
import argparse
from pathlib import Path
import shutil
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('portfolio',type=Path)
args=parser.parse_args()
source=Path(__file__).resolve().parents[1]
target=args.portfolio.resolve()
if not (target/'dist/index.html').is_file() or not (target/'vercel.json').is_file():
    parser.error('Target must be your existing portfolio checkout.')
for folder in ['lib/prem','dist/prem-analysis','api','tests','scripts']:
    (target/folder).mkdir(parents=True,exist_ok=True)
for name in ['model.mjs','service.mjs']:
    shutil.copy2(source/'live'/name,target/'lib/prem'/name)
for path in (source/'web/prem-analysis').iterdir():
    if path.is_file():shutil.copy2(path,target/'dist/prem-analysis'/path.name)
shutil.copy2(source/'live/model.mjs',target/'dist/prem-analysis/model.mjs')
(target/'api/prem.mjs').write_text((source/'api/prem.mjs').read_text().replace('../live/service.mjs','../lib/prem/service.mjs'))
(target/'tests/prem.test.mjs').write_text((source/'tests/live.test.mjs').read_text().replace('../live/','../lib/prem/'))
(target/'scripts/backtest-prem.mjs').write_text((source/'scripts/backtest.mjs').read_text().replace('../live/','../lib/prem/').replace('web/prem-analysis/validation.json','dist/prem-analysis/validation.json'))
print('Copied live project files. Run npm test in the portfolio, review git diff, then commit and push.')
