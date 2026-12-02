# Ian Book Believers dashboard

## Development and validation

```sh
npm install
npm run dev
npm test
npm run lint
npm run build
npm run test:previews
```

Scores are committed snapshots, not a live feed. The global update timestamp
comes from `src/data/last_export.json`. Scheduled exports follow game nights;
in-progress metrics are provisional, and outcome awards wait for final scores.
Standings and matchup records exclude playoff games. Historical bracket rounds
come from each season's settings and bracket data.

Playoff rounds are not necessarily individual scoring weeks. In 2022, the
semifinals span Weeks 15–16 and the championship spans Weeks 17–18. Settings
preserve ESPN's `matchup_periods` mapping; each bracket round uses its first
scoring week as `week` and includes `scoring_weeks`. Brackets display combined
round scores and link to each weekly box score. Week/matchup pages and their
social previews show that week's points and lineup, with explicit multiweek
context. Rivalries count each completed round once using its aggregate result;
manager scoring histories retain the individual weekly observations.
Byes never count as meetings and have no invented opponent score.

From the repository root, `scripts/.venv/bin/python scripts/export_league_data.py
--playoffs-only` refreshes and validates postseason data for every exported season
without changing owner mappings, transactions, regular-season results, or the
full-export freshness timestamp. Add `--season 2022` to target one season.
This requires the same ESPN credentials as a normal export. Completed playoff
pairings, weekly points, starter-point sums, lineup coverage, and multiweek totals
are validated against ESPN before postseason snapshots are written. A mismatch
or unavailable completed lineup fails explicitly rather than publishing plausible
but incorrect data. The normal exporter uses the same score normalization and
validation; scheduled exports run the importer regression tests first.

Importer tests: `scripts/.venv/bin/python -m unittest discover -s scripts -p
'test_playoff_export.py'`. Frontend postseason coverage is in
`tests/playoffs.test.tsx`, with generated social-preview checks in
`tests/verify-link-previews.mjs`.

Season Matchups defaults to Actual matchups, with an exclusive Schedule comparison
view at `?tab=matchups&matchupView=schedule`. Standings Table and Cards include a
sortable SOS metric: average actual opponent points with a schedule rank,
from easiest (rank 1) to hardest. No second full-league table sits above the comparison.
Its league baseline uses the same finalized regular-season weeks for every team;
weeks with missing scores or byes are excluded for everyone, with visible coverage.
This metric is distinct from all-play schedule luck and opponent win percentage.
Equal averages share a rank; the next rank skips the occupied places.

Borrowed schedules hold the selected manager's actual weekly scores fixed.
Head-to-head meetings with the schedule donor remain unchanged, rather than
comparing a manager against themself. Own schedules reproduce actual records.
Both record summaries cover only weeks with valid scores for the subject, donor,
and resulting opponent. Missing games are explicitly unavailable, not zero scores.
Playoffs and unfinished weeks are excluded. This is a descriptive counterfactual,
not a prediction of different matchup strategy or lineup decisions.
The selected teams (`scoreTeam`, `scheduleTeam`) and changed-results filter
(`scheduleChanges`) are shareable through
the existing Copy link action. Changing seasons retains the selected matchup
view but resets borrowed-schedule team selections and filters for the new season.

Best-possible lineups are hindsight-optimal. "Subbed in" identifies **every**
player added to the starting lineup, and "Subbed out" identifies displaced
starters on the bench. Defense can be left empty when that is optimal.
Teal summaries identify a whole set of changes that would turn a final
loss into a win with the opponent's actual lineup held unchanged. They do not
claim that an individual substitution caused the result.
Best-possible lineups are available only after the week is final. Pending and
in-progress matchups retain actual lineups; weekly lineup efficiency and points
left on bench remain unavailable until final scores, rather than treating
players awaiting kickoff as zero-point missed opportunities.

## Managers, draft, moves and trade sandbox

`/managers` opens the all-time directory. Manager IDs are stable owner IDs, not
franchise IDs; former owners and replacements remain separate. Co-managers
receive the same team results, not fractional wins. Career records count
finalized regular-season games; titles and average finishes count completed
seasons only. Profiles at `/managers/<owner-id>` include overview, season
history, head-to-head meetings, draft, trades and moves. Profile season/tab and
activity filters live in the URL, so copied links restore the view.
The Seasons tab always shows full career history, without a season picker.
Profile headers show crown-and-year badges for completed championships, linked
to the winning season's bracket. Each season's owners receive the credit,
including co-managers; unfinished seasons never receive crowns.

The directory has Standings / Rivalries tabs. `/managers/rivalries` offers a
compact grid or list and inline selected-pair meeting receipts. Both league and
profile rivalry views default to current managers; `managers=all` includes
former owners without changing the historical years counted. Single-season
rivalries count finalized regular-season meetings; All time includes labeled
playoffs. Selected pairs, filters and sorting survive sharing and reload.
Profile opponent labels read "vs Name".
Playoff byes are excluded from manager game histories and scoring charts;
they are not meetings and never receive matchup links.

Single-season overview charts use weekly scores and scoring ranks; career
charts use annual ranks and completed finishes. Missing observations stay
missing, and one observation becomes a labeled snapshot rather than a line.

Season Draft and Moves are available at `?tab=draft` and `?tab=moves`. Draft
production is explicitly **observed** in finalized roster snapshots; starter
points are credited only to the drafting team's actual starts. Unobserved
weeks are not assumed zero. Moves show executed transactions and separately
recorded trades; failed, pending and canceled claims are not listed as moves.
Draft has exclusive Table / Board views, including mobile scrolling and sticky
round/slot headings. The stronger teal heat scale shows drafting-team starter
production, not a draft grade; striped gray means unavailable, not zero.
The scale remains stable when filtering picks. Shared tables support header
sorting and reset.
Draft highlights and receipts show pick counts without repeated data-coverage
warnings. A single small footnote appears only when the filtered picks include
players with no recorded roster data; missing production is not treated as zero.

Moves include FAAB ledgers using executed bids and exported budgets only.
Moves default to newest first, with oldest-first and highest/lowest-bid sorting.
The FA & waiver adds filter combines both acquisition types. Bid sorting includes
$0 additions, keeps trades/drop-only moves last, and breaks equal bids by newest
first. Sorting and filters are shareable in the URL; Reset filters restores the
default chronological view. These controls are shared with manager Moves views.
Unknown budgets/balances remain explicitly unavailable; annual budgets are not
pooled across career views. Pickup highlights count that team's season starter
production, not strictly production after acquisition. Trade receipts count
received players' actual starts from the first full week after the trade;
they are usage receipts, not automatic fleece verdicts.
Season pickup/draft award actions open the corresponding manager-filtered
activity views rather than placeholders. Draft scoring shares are fractions
internally and converted to percentages once for display.
On mobile, Draft/Moves supporting panels are collapsed above the main content;
on desktop they sit alongside it. Primary embedded actions have bordered, 44px-minimum
tap targets, and inline navigation links are visibly underlined.
Mobile navigation scrolls with the page and uses an opaque, unfiltered
background; the translucent backdrop blur is reserved for sticky desktop
navigation to avoid an unnecessary backdrop-compositing layer during mobile scrolling.

`/seasons/<year>/trades/<trade-id>` compares actual results, optimal actual
rosters and optimal keep-original rosters. Reverse exactly one trade in each
actual weekly roster, starting the week after the recorded trade week, and
hold opponents' actual scores unchanged. Evaluate finalized regular-season
weeks only. Never unwind later trades or regenerate playoffs. Missing
score/position/required-slot coverage excludes a week, with a visible reason.
Later trades and restored players on the actual opponent are explicitly
flagged; this comparison is not a feasible rewritten league.
The trade page leads with both managers' post-trade results, production receipts
and optimal paths, all visible without opening an accordion. A separate Manager
lineup details section below contains the manager/week selectors and sandbox.
Those selectors affect only that section, never the both-manager comparison.
Actual starters are labeled with the selected manager and week; original-player
usage is separately labeled as pre-trade history, and efficiency as full-season
context. These reference sections are also expanded, not hidden in accordions.

The editable sandbox defaults to an optimal reversed-trade lineup. Individual
slot selections live in `team`, `week` and comma-separated `lineup` URL
parameters (`_` means empty). Ineligible, duplicated and unavailable players
produce a visible error/reset instead of a fabricated score. "Preserve actual
starters" retains unaffected starters and fills gaps with eligible originals,
prioritizing prior observed starts. This suggestion is not a historical fact.
Choose Move on a player, then Here directly on an eligible roster row or the
bench. Eligible starters swap; bench replacements send displaced starters to
the bench. Invalid destinations look disabled, and clicking one, clicking
elsewhere or pressing Escape cancels without changing the lineup. There is no
move dialog. Any starter can be benched, including all starters if desired;
empty slots score zero. IR/ER players appear directly after the bench in the
same roster, labeled read-only rather than hidden in a reserves accordion.
They cannot be moved to or from reserve slots. Sorting changes
display order, not assignments. Users can restore Optimal and inspect
the bench. Summary records remain optimal; a custom lineup evaluates the
selected week only. Prior starter usage and season lineup efficiency are
context, not predictions of alternate starting decisions.

See [the implementation plan](../MANAGERS-IMPLEMENTATION.md) for reviewed mocks,
decisions, completed steps and deferred extensions.

## Link previews and deployment

`npm run build` runs TypeScript, Vite, then
`scripts/generate-link-previews.mjs`. It generates crawler-readable HTML and
1200x630 PNG cards for managers, trades, seasons, weeks, and matchups with available box scores.
Byes and future games without a box score do not get misleading matchup pages.
Image filenames are content-hashed so updated scores receive a new image URL.
Manager, Rivalries and trade URLs have dedicated previews. Query-string filters and custom
lineups use that route's canonical preview, not an image of arbitrary user edits.
Trade cards show “Was this a fleece?” above the received-player starter-points
bars, manager names, totals, and coverage from the same receipt calculation as
the trade page. Only finalized full regular-season weeks after the trade count;
missing coverage is unavailable, not zero. Rebuilds update the content-hashed
image URL when those receipts change.

Vercel must use `app/` as its project root. The configuration runs the full
build, serves `dist/`, and resolves generated `.html` files through clean URLs
before the extensionless SPA fallback. `SITE_URL` can override the canonical
site origin; it defaults to `https://ian-book-believers.vercel.app`.

`npm run test:previews` verifies every generated route, metadata URL, PNG
dimension, and React entrypoint. Vite's local preview server does not implement
Vercel clean URLs: use `/seasons/2025.html` to inspect generated metadata locally.
After deployment, check extensionless URLs and PNG content types with `curl`;
social platforms may cache older page metadata until they re-scrape the URL.

### Vercel CLI troubleshooting

Use the CLI without a global installation:

```sh
npx --yes vercel@latest login
npx --yes vercel@latest whoami
npx --yes vercel@latest project inspect ian-book-believers --scope davidm00s-projects
npx --yes vercel@latest list ian-book-believers --scope davidm00s-projects
npx --yes vercel@latest inspect https://ian-book-believers.vercel.app --scope davidm00s-projects
```

Complete login in your normal browser. To read a deployment's build logs, run
`npx --yes vercel@latest inspect <deployment-url> --logs --scope davidm00s-projects`.
Check Vercel's deployment history directly: GitHub deployment records may not
reflect deployments created manually in Vercel.

If pushes do not create deployments, verify the connected repository, production
branch (`main`), GitHub App permissions, account login connection, and build-skip
settings. Empty commits are not a reliable trigger test when unaffected projects
can be skipped; use an actual change within `app/` and confirm the deployed SHA.
Redeploying an old deployment may rebuild its old commit rather than latest
`main`. CLI production deployment is separate from these inspection commands;
link the existing project from the repository root before deploying, so its
configured `app/` root directory is respected.

## Tooling reference

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the Oxlint configuration

If you are developing a production application, we recommend enabling type-aware lint rules by installing `oxlint-tsgolint` and editing `.oxlintrc.json`:

```json
{
  "$schema": "./node_modules/oxlint/configuration_schema.json",
  "plugins": ["react", "typescript", "oxc"],
  "options": {
    "typeAware": true
  },
  "rules": {
    "react/rules-of-hooks": "error",
    "react/only-export-components": ["warn", { "allowConstantExport": true }]
  }
}
```

See the [Oxlint rules documentation](https://oxc.rs/docs/guide/usage/linter/rules) for the full list of rules and categories.
