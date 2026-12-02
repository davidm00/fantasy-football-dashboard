import { describe, expect, it } from "vitest";
import PlayoffBracket from "../src/components/shared/PlayoffBracket";
import RivalryDetail from "../src/components/shared/RivalryDetail";
import Matchup from "../src/routes/Matchup";
import { formatScoringWeeks, getPlayoffRounds, getRoundScoringWeeks } from "../src/utils/playoffRounds";
import { getChampionshipDetails } from "../src/utils/homeViewUtils";
import { getManagerGames, getManagerMeetings, getManagerRivals, getRivalryMeetings } from "../src/utils/managerMetrics";
import { loadMatchup, loadSeason, renderRoute } from "./fixtures";

describe("complete historical playoff coverage", () => {
  it.each([
    [2022, 20, 2], [2023, 10, 2], [2024, 17, 3], [2025, 17, 3],
  ])("reconciles all playoff tiers, weekly scores, lineups, byes and rounds in %i", (year, expectedGames, expectedRounds) => {
    const season = loadSeason(year);
    const rounds = getPlayoffRounds(season.settings, season.bracket);
    expect(rounds).toHaveLength(expectedRounds);
    const visited = new Set<string>();
    let games = 0;
    for (const round of season.bracket.rounds) {
      const weeks = getRoundScoringWeeks(season.settings, season.bracket, round.week);
      for (const week of weeks) {
        expect(season.settings.week_status[week]).toBe("final");
        const matchupWeek = season.matchups.find((item) => item.week === week);
        expect(matchupWeek?.matchups).toHaveLength(round.games.length);
      }
      for (const game of round.games) {
        let homeTotal = 0;
        let awayTotal = 0;
        for (const week of weeks) {
          const box = season.box_scores.find((box) => box.week === week &&
            box.home_team_id === game.home_team_id && box.away_team_id === game.away_team_id);
          expect(box).toBeDefined();
          if (!box) throw new Error("Missing historical playoff box score");
          const key = `${week}-${box.home_team_id}-${box.away_team_id}`;
          expect(visited.has(key)).toBe(false);
          visited.add(key);
          const homePoints = box.home_lineup
            .filter(({ slot_position }) => !["BE", "IR", "ER"].includes(slot_position))
            .reduce((sum, player) => sum + player.points, 0);
          expect(box.home_lineup.length).toBeGreaterThan(0);
          expect(box.home_score).toBeCloseTo(homePoints, 2);
          if (game.is_bye) {
            expect(box.away_team_id).toBeNull();
            expect(box.away_score).toBeNull();
            continue;
          }
          games++;
          const data = loadMatchup(season, week, box.home_team_id, box.away_team_id);
          expect(data.recordsThroughWeek).toBe(season.settings.regular_season_length);
          for (const side of ["home", "away"] as const) {
            expect(box[`${side}_lineup`].length).toBeGreaterThan(0);
            const points = box[`${side}_lineup`]
              .filter(({ slot_position }) => !["BE", "IR", "ER"].includes(slot_position))
              .reduce((sum, player) => sum + player.points, 0);
            expect(box[`${side}_score`]).toBeCloseTo(points, 2);
          }
          homeTotal += box.home_score;
          awayTotal += box.away_score;
        }
        if (!game.is_bye) {
          expect(homeTotal).toBeCloseTo(game.home_score!, 2);
          expect(awayTotal).toBeCloseTo(game.away_score!, 2);
        }
      }
    }
    expect(games).toBe(expectedGames);
    const champion = season.standings.find(({ final_standing }) => final_standing === 1);
    expect(season.bracket.champion?.team_id).toBe(champion?.team_id);
    const allPlayoffBoxes = season.box_scores.filter(({ week }) => week > season.settings.regular_season_length);
    expect(allPlayoffBoxes).toHaveLength(visited.size);
  });

  it("shows the recovered 2022 championship with both weekly links and combined totals", () => {
    const season = loadSeason(2022);
    const markup = renderRoute(() => <PlayoffBracket season={season} seeds={season.teams.slice(0, 4)} />);
    expect(markup).toContain("Weeks 15–16");
    expect(markup).toContain("Weeks 17–18");
    expect(markup).toContain("181.18");
    expect(markup).toContain("196.98");
    expect(markup).not.toContain("not available");
    for (const week of [17, 18]) {
      expect(markup).toContain(`/seasons/2022/weeks/${week}/matchups/2/10`);
    }
    expect(getChampionshipDetails(season)).toMatchObject({
      week: 17, weekLabel: "Weeks 17–18", championScore: 196.98, runnerUpScore: 181.18,
    });
  });

  it.each([[17, 87.6, 103.16], [18, 93.58, 93.82]])(
    "renders the actual Week %i championship lineup with explicit aggregate context",
    (week, homeScore, awayScore) => {
      const season = loadSeason(2022);
      const matchup = loadMatchup(season, week, 2, 10);
      expect(matchup.boxScore.home_score).toBe(homeScore);
      expect(matchup.boxScore.away_score).toBe(awayScore);
      const markup = renderRoute(Matchup, matchup);
      expect(markup).toContain(`Scores and lineups on this page are for Week ${week} only`);
      expect(markup).toContain("Final round total");
      expect(markup).toContain("Devon 181.18");
      expect(markup).toContain("Joey 196.98");
      expect(markup).toContain("/seasons/2022/weeks/17/matchups/2/10");
      expect(markup).toContain("/seasons/2022/weeks/18/matchups/2/10");
    },
  );

  it("counts two-week playoff rounds once for rivalries while keeping weekly scoring histories", () => {
    const season = loadSeason(2022);
    const team = season.teams.find(({ team_id }) => team_id === 6)!;
    const entries = [{ season, team }];
    expect(getManagerGames(season, 6).filter(({ playoff }) => playoff)).toHaveLength(4);
    const playoffs = getManagerMeetings(season, 6).filter(({ playoff }) => playoff);
    expect(playoffs).toHaveLength(2);
    // Team 6 lost Week 17, but won the combined consolation round.
    expect(playoffs.find(({ week }) => week === 17)).toMatchObject({
      scoringWeeks: [17, 18], score: 195.2, opponentScore: 189.94, result: "W",
    });
    const opponent = season.teams.find(({ team_id }) => team_id === 1)!.owners[0];
    const rival = getManagerRivals(entries).find(({ id }) => id === opponent.id)!;
    expect(rival.playoffGames).toBe(1);
    const meetings = getRivalryMeetings(entries, opponent.id);
    expect(meetings.filter(({ playoff }) => playoff)).toHaveLength(1);
    const markup = renderRoute(() => <RivalryDetail manager={team.owners[0]} rival={rival} meetings={meetings} scope="all" />);
    expect(markup).toContain("W17–18");
    expect(markup).toContain("combined score");
    const pending = { ...season, settings: { ...season.settings, week_status: { ...season.settings.week_status, 18: "in_progress" as const } } };
    expect(getManagerMeetings(pending, 6).some(({ week }) => week === 17)).toBe(false);
  });

  it("keeps upcoming playoffs empty and excludes byes from rivalry meetings", () => {
    const upcoming = loadSeason(2026);
    expect(upcoming.bracket).toEqual({ champion: null, rounds: [] });
    expect(getPlayoffRounds(upcoming.settings, upcoming.bracket)).toHaveLength(3);
    expect(upcoming.box_scores.some(({ is_playoff }) => is_playoff)).toBe(false);
    for (const year of [2024, 2025]) {
      const season = loadSeason(year);
      for (const bye of season.bracket.rounds[0].games.filter(({ is_bye }) => is_bye)) {
        expect(getManagerMeetings(season, bye.home_team_id!).some(({ week }) => week === 15)).toBe(false);
      }
    }
    expect(formatScoringWeeks([15])).toBe("Week 15");
  });
});
