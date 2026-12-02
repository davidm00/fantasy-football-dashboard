import unittest
from types import SimpleNamespace
from unittest.mock import Mock, patch

import export_league_data as export


def league_fixture():
    return SimpleNamespace(
        year=2022, current_week=18, currentMatchupPeriod=16,
        settings=SimpleNamespace(
            matchup_periods={"14": [14], "15": [16, 15], "16": [17, 18]},
            reg_season_count=14,
        ),
        espn_request=SimpleNamespace(league_get=Mock()),
    )


def schedule_fixture(period=16):
    return [{
        "matchupPeriodId": period, "playoffTierType": "WINNERS_BRACKET", "winner": "AWAY",
        "home": {"teamId": 2, "totalPoints": 181.18, "pointsByScoringPeriod": {"17": 87.6, "18": 93.58}},
        "away": {"teamId": 10, "totalPoints": 196.98, "pointsByScoringPeriod": {"17": 103.16, "18": 93.82}},
    }]


class PlayoffExportTests(unittest.TestCase):
    def championship_boxes(self):
        return [
            {"week": week, "home_team_id": 2, "away_team_id": 10,
             "home_score": home, "away_score": away,
             "home_lineup": [{"slot_position": "QB", "points": home}, {"slot_position": "BE", "points": 100}],
             "away_lineup": [{"slot_position": "QB", "points": away}]}
            for week, home, away in [(17, 87.6, 103.16), (18, 93.58, 93.82)]
        ]

    def test_scoring_week_count_includes_final_leg(self):
        self.assertEqual(export.total_weeks(league_fixture()), 18)

    def test_schedule_filter_uses_matchup_period_not_scoring_week(self):
        league = league_fixture()
        league.espn_request.league_get.return_value = {"schedule": schedule_fixture()}
        entries = export.fetch_week_schedule_raw(league, 18)
        import json
        request = league.espn_request.league_get.call_args.kwargs
        self.assertEqual(json.loads(request["headers"]["x-fantasy-filter"])["schedule"]["filterMatchupPeriodIds"]["value"], [16])
        self.assertEqual(request["params"]["scoringPeriodId"], 18)
        self.assertEqual(entries[0]["home"]["teamId"], 2)

    def test_wrong_period_response_is_rejected(self):
        league = league_fixture()
        league.espn_request.league_get.return_value = {"schedule": schedule_fixture(15)}
        with self.assertRaisesRegex(RuntimeError, "matchup period"):
            export.fetch_week_schedule_raw(league, 18)

    def test_status_uses_current_scoring_week_and_not_aggregate_winner_mid_round(self):
        league = league_fixture()
        league._get_pro_schedule = Mock(return_value={})
        self.assertEqual(export.compute_week_status(league, 17, 18, schedule_fixture()), "final")
        self.assertEqual(export.compute_week_status(league, 18, 18, schedule_fixture()), "final")
        self.assertEqual(export.compute_week_status(league, 17, 17, schedule_fixture()), "in_progress")
        self.assertEqual(export.compute_week_status(league, 18, 17, schedule_fixture()), "not_started")

    def test_bracket_contains_two_rounds_with_week_ranges_and_aggregate_scores(self):
        league = league_fixture()
        semifinal = schedule_fixture(15)
        final = schedule_fixture()
        bracket = export.build_bracket_public(
            2022, {15: semifinal, 16: semifinal, 17: final, 18: final}, 14, 18,
            league.settings.matchup_periods,
        )
        self.assertEqual([(r["week"], r["scoring_weeks"]) for r in bracket["rounds"]], [(15, [15, 16]), (17, [17, 18])])
        self.assertEqual(bracket["champion"], {"team_id": 10})
        self.assertEqual(bracket["rounds"][-1]["games"][0]["home_score"], 181.18)
        self.assertEqual(bracket["rounds"][-1]["games"][0]["away_score"], 196.98)

    def test_week_scores_use_explicit_scoring_period_not_matchup_total(self):
        league = league_fixture()
        boxes = [{"week": 17, "home_team_id": 2, "away_team_id": 10, "home_score": 181.18, "away_score": 196.98}]
        result = export.normalize_week_scores(league, 17, boxes, schedule_fixture())
        self.assertEqual(result[0]["home_score"], 87.6)
        self.assertEqual(result[0]["away_score"], 103.16)
        self.assertEqual(boxes[0]["home_score"], 181.18)

    def test_missing_multiweek_score_stays_missing_not_aggregate_or_zero(self):
        league = league_fixture()
        schedule = schedule_fixture()
        del schedule[0]["home"]["pointsByScoringPeriod"]["17"]
        result = export.normalize_week_scores(league, 17, [{"home_team_id": 2, "away_team_id": 10}], schedule)
        self.assertIsNone(result[0]["home_score"])

    def test_zero_negative_scores_and_single_week_total_fallback(self):
        league = league_fixture()
        schedule = [{"matchupPeriodId": 14, "home": {"teamId": 2, "totalPoints": 0},
                     "away": {"teamId": 10, "totalPoints": -2}}]
        result = export.normalize_week_scores(league, 14, [{"home_team_id": 2, "away_team_id": 10}], schedule)
        self.assertEqual((result[0]["home_score"], result[0]["away_score"]), (0, -2))

    def test_mismatched_box_pairing_is_rejected(self):
        with self.assertRaisesRegex(RuntimeError, "pairing"):
            export.normalize_week_scores(league_fixture(), 17, [{"home_team_id": 2, "away_team_id": 3}], schedule_fixture())

    def test_schedule_failures_are_not_silently_replaced_by_empty_data(self):
        league = league_fixture()
        with patch.object(export, "fetch_week_schedule_raw", side_effect=RuntimeError("API failed")):
            with self.assertRaisesRegex(RuntimeError, "API failed"):
                export.compute_all_week_statuses(league, 18)

    def test_completed_playoffs_reconcile_weekly_lineups_and_aggregate_totals(self):
        audit = export.validate_playoff_scores(
            league_fixture(), self.championship_boxes(), {17: "final", 18: "final"},
            {17: schedule_fixture(), 18: schedule_fixture()},
        )
        self.assertEqual(audit, {"weekly_games": 2, "lineups": 4})

    def test_validation_rejects_missing_lineups_and_incorrect_starter_points(self):
        for lineup in [[], [{"slot_position": "QB", "points": 181.18}]]:
            boxes = self.championship_boxes()
            boxes[0]["home_lineup"] = lineup
            with self.subTest(lineup=lineup), self.assertRaises(RuntimeError):
                export.validate_playoff_scores(
                    league_fixture(), boxes, {17: "final", 18: "final"},
                    {17: schedule_fixture(), 18: schedule_fixture()},
                )

    def test_validation_rejects_missing_weeks_pairings_and_incorrect_round_totals(self):
        for schedule in [{17: [], 18: schedule_fixture()}, {17: schedule_fixture(), 18: schedule_fixture()}]:
            if schedule[17]:
                schedule[17][0]["home"]["totalPoints"] = 999
            with self.subTest(schedule=schedule), self.assertRaises(RuntimeError):
                export.validate_playoff_scores(
                    league_fixture(), self.championship_boxes(), {17: "final", 18: "final"}, schedule,
                )
        with self.assertRaisesRegex(RuntimeError, "pairing"):
            export.validate_playoff_scores(
                league_fixture(), self.championship_boxes()[1:], {17: "final", 18: "final"},
                {17: schedule_fixture(), 18: schedule_fixture()},
            )

    def test_undecided_or_tied_title_does_not_invent_a_champion(self):
        for winner in ["UNDECIDED", "TIE"]:
            schedule = schedule_fixture()
            schedule[0]["winner"] = winner
            bracket = export.build_bracket_public(2022, {17: schedule}, 14, 18, {"16": [17, 18]})
            self.assertIsNone(bracket["champion"])
            self.assertIsNone(bracket["rounds"][0]["games"][0]["winner"])

    def test_bye_is_not_a_fake_game_or_a_championship(self):
        schedule = schedule_fixture()
        del schedule[0]["away"]
        bracket = export.build_bracket_public(2022, {17: schedule}, 14, 18, {"16": [17, 18]})
        self.assertIsNone(bracket["champion"])
        self.assertTrue(bracket["rounds"][0]["games"][0]["is_bye"])

    def test_bye_team_lineups_are_validated_without_inventing_an_opponent(self):
        boxes = self.championship_boxes()
        schedule = schedule_fixture()
        del schedule[0]["away"]
        for box in boxes:
            box.update(away_team_id=None, away_score=None, away_lineup=[])
        audit = export.validate_playoff_scores(
            league_fixture(), boxes, {17: "final", 18: "final"}, {17: schedule, 18: schedule},
        )
        self.assertEqual(audit, {"weekly_games": 0, "lineups": 2})
        boxes[0]["away_score"] = 0
        with self.assertRaisesRegex(RuntimeError, "invented opponent"):
            export.validate_playoff_scores(
                league_fixture(), boxes, {17: "final", 18: "final"}, {17: schedule, 18: schedule},
            )

    def test_playoff_refresh_preserves_regular_results_and_upcoming_pairings(self):
        league = league_fixture()
        settings = {"current_week": 12, "week_status": {"1": "final", "14": "not_started"}}
        regular_box = {"week": 1, "home_team_id": 2, "away_team_id": 10, "home_score": 1, "away_score": 2}
        def fake_boxes(_league, week, _status, _schedule, _cache):
            return [{**regular_box, "week": week}], True
        with (
            patch.object(export, "load_json_if_exists", side_effect=lambda path: settings if path.name == "settings.json" else [regular_box]),
            patch.object(export, "fetch_week_schedule_raw", return_value=schedule_fixture()) as schedule_call,
            patch.object(export, "fetch_box_score_week", side_effect=fake_boxes),
            patch.object(export, "validate_playoff_scores", return_value={}),
            patch.object(export, "serialize_settings_raw", return_value=settings),
            patch.object(export, "clean_settings_public", return_value=settings),
            patch.object(export, "clean_box_score_public", side_effect=lambda box: box),
            patch.object(export, "build_bracket_public", return_value={}),
            patch.object(export, "write_json") as write,
            patch.object(export.time, "sleep"),
        ):
            export.refresh_playoffs(league)
        written = {call.args[0].name: call.args[1] for call in write.call_args_list}
        self.assertEqual(written["box_scores.json"][0], regular_box)
        self.assertEqual(written["matchups.json"][0]["matchups"][0]["home_score"], 1)
        self.assertEqual(written["matchups.json"][13]["matchups"][0]["away_team_id"], 10)
        self.assertIsNone(written["matchups.json"][13]["matchups"][0]["home_score"])
        schedule_call.assert_any_call(league, 14)


if __name__ == "__main__":
    unittest.main()
