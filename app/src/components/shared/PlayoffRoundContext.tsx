import { Link } from "react-router";
import type { MatchupResult } from "../../models/models";
import type { SeasonLoaderData } from "../../routes/loader";
import { formatScoringWeeks, getRoundScoringWeeks } from "../../utils/playoffRounds";
import { getManagerName, getTeam } from "../../utils/homeViewUtils";

type PlayoffSeason = Pick<SeasonLoaderData, "year" | "settings" | "bracket" | "teams" | "box_scores">;

export default function PlayoffRoundContext({ season, week, matchup }: {
  season: PlayoffSeason;
  week: number;
  matchup?: MatchupResult;
}) {
  if (week <= season.settings.regular_season_length) return null;
  const weeks = getRoundScoringWeeks(season.settings, season.bracket, week);
  if (weeks.length < 2) return null;
  const round = season.bracket.rounds.find((item) => item.week === weeks[0]);
  const game = matchup && round?.games.find((game) =>
    (game.home_team_id === matchup.home_team_id && game.away_team_id === matchup.away_team_id) ||
    (game.home_team_id === matchup.away_team_id && game.away_team_id === matchup.home_team_id),
  );
  const links = matchup ? weeks.flatMap((scoringWeek) => {
    const box = season.box_scores.find((box) =>
      box.week === scoringWeek && box.home_team_id === matchup.home_team_id && box.away_team_id === matchup.away_team_id,
    );
    return box ? [{ week: scoringWeek, path: `/seasons/${season.year}/weeks/${scoringWeek}/matchups/${box.home_team_id}/${box.away_team_id}` }] : [];
  }) : [];

  return <div className="home-panel">
    <p>{formatScoringWeeks(weeks)} playoff round. Scores and lineups on this page are for Week {week} only; the combined score decides who advances.</p>
    {game && <p>
      {game.winner ? "Final round total" : "Round total so far"}:{" "}
      {getManagerName(getTeam(season.teams, game.home_team_id ?? -1))} {game.home_score?.toFixed(2) ?? "Unavailable"} –{" "}
      {getManagerName(getTeam(season.teams, game.away_team_id ?? -1))} {game.away_score?.toFixed(2) ?? "Unavailable"}.
    </p>}
    {links.length > 0 && <ul>{links.map((link) => <li key={link.week}>
      <Link to={link.path} aria-current={link.week === week ? "page" : undefined}>Week {link.week} box score</Link>
    </li>)}</ul>}
    <Link to={`/seasons/${season.year}?tab=bracket`}>View playoff bracket</Link>
  </div>;
}
