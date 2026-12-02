import type { Bracket, Settings } from "../models/models";

export function getPlayoffRounds(settings: Settings, bracket: Bracket) {
  const mappedRounds = settings.matchup_periods
    ? Object.values(settings.matchup_periods)
      .filter((weeks) => weeks.length > 0 && Math.min(...weeks) > settings.regular_season_length)
      .map((weeks) => Math.min(...weeks))
    : settings.playoff_weeks;
  const weeks = [...new Set([
    ...mappedRounds,
    ...bracket.rounds.map(({ week }) => week),
  ])].sort((left, right) => left - right);

  return weeks.map((week, index) => ({
    week,
    label: index === weeks.length - 1
      ? "Championship"
      : index === weeks.length - 2
        ? "Semifinals"
        : index === weeks.length - 3
          ? "Quarterfinals"
          : `Round ${index + 1}`,
  }));
}

export function getRoundScoringWeeks(settings: Settings, bracket: Bracket, week: number) {
  return (bracket.rounds.find((round) => round.week === week)?.scoring_weeks ??
    Object.values(settings.matchup_periods ?? {}).find((weeks) => weeks.includes(week)) ??
    [week]).toSorted((left, right) => left - right);
}

export function formatScoringWeeks(weeks: number[]) {
  return weeks.length > 1
    ? `Weeks ${weeks.join("–")}`
    : `Week ${weeks[0]}`;
}
