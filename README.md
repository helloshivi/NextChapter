# NextChapter: live demo

NextChapter is a personal job-search agent built in Google Sheets and Apps Script. This repository is its public demo: the same dashboard, running on about 70 real job ads across 7 fields (Data science, Analytics, Marketing, Strategy, Writing, Full stack and Finance), refreshed every Monday.

Visitors can filter the jobs, open any of them, mark them Interested or Applied, and add their CV to see their own match and chance of hearing back. **The CV is read in the visitor's browser and never uploaded.**

## How it works

- **Every Monday**, a GitHub Actions workflow (`.github/workflows/refresh.yml`) runs `scripts/fetch-jobs.mjs`. It reads public job boards, sorts the jobs into the 7 fields, picks 10 per field, and saves them in `site/data/`.
- **GitHub Pages** publishes the `site` folder.
- **Scoring runs in the browser** (`site/assets/core.js`): a field and skills match, then a chance of hearing back that starts at 40 points and moves with level, years asked, field, skills, location, visa and language.
- Visitors' marks and answers are saved only in their own browser.

## Data you can reuse

Each refresh also adds to two CSV files, handy for Data Studio, Tableau or a Google Sheet (`=IMPORTDATA("<page address>/data/market-weekly.csv")`):

- `site/data/market-weekly.csv`: one row per field per week (jobs found, remote share, median pay, top skills)
- `site/data/picks-history.csv`: the jobs picked each week

## Sources and credits

Company jobs come from public careers pages on Greenhouse, Lever and Ashby. Remote jobs come via [Remotive](https://remotive.com), [Jobicy](https://jobicy.com), [Himalayas](https://himalayas.app) and [Arbeitnow](https://www.arbeitnow.com). Every job links to its original ad. Board list: `scripts/sources.json`.

Third-party files in `site/vendor` and `site/fonts` are listed with their licences in `site/vendor/LICENSES.txt`.

## Small changes

- **Credit line:** in `site/index.html`, search for `CREDIT LINE` and change the words in the line below it.
- **A board keeps failing:** open the latest run on the Actions tab, check the summary table, and delete that board's line from `scripts/sources.json`.
- **Refresh now:** Actions tab, "Refresh jobs and publish", "Run workflow".
