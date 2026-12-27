use super::*;

fn input(values: &[i64], names: &[&str]) -> Input {
    Input {
        given: vec![],
        signs: false,
        arrows: false,
        blocked: vec![],
        rooms: None,
        outside: None,
        rim: None,
        sums: None,
        dots: None,
        checks: names.iter().map(|&s| s.to_owned()).collect(),
        entries: values
            .iter()
            .copied()
            .enumerate()
            .filter(|&(_, v)| v != 0)
            .collect(),
    }
}

fn check(g: &Grid, input: Input) -> Report {
    let mut report = Report::default();
    evaluate(g, &mut report, input).unwrap();
    report
}

#[test]
fn count_neighbours_and_require_printed_questions() {
    let g = grid(2, 3);
    let mut board = input(
        &[1, 2, 1, 0, 0, 0],
        &[
            "valueNeighbours",
            "valueConnected",
            "valueRequired",
            "valueUnequal",
        ],
    );
    board.given = vec![(1, UNKNOWN)];
    assert!(check(&g, board).checks.values().all(|c| c.ok));
    let mut board = input(
        &[1, 0, 1, 0, 0, 0],
        &["valueNeighbours", "valueConnected", "valueRequired"],
    );
    board.given = vec![(1, UNKNOWN)];
    assert!(check(&g, board).checks.values().all(|c| !c.ok));
}

#[test]
fn ripples_count_the_cells_between_values_across_room_borders() {
    let g = grid(1, 4);
    let mut board = input(
        &[2, 1, 0, 2],
        &["valueSpacing", "valueRoomOnce", "valueRoomRange"],
    );
    board.rooms = Some(vec![vec![0, 1], vec![2, 3]]);
    assert!(check(&g, board).checks.values().all(|c| c.ok));
    let board = input(&[2, 1, 2, 0], &["valueSpacing"]);
    assert_eq!(
        check(&g, board).checks["valueSpacing"].elements,
        Some(vec![0, 2])
    );
}

#[test]
fn one_placed_number_uses_the_whole_room_including_crosses() {
    let g = grid(2, 2);
    let mut board = input(
        &[2, 0, 0, 2],
        &[
            "valueSeparate",
            "valueRoomOne",
            "valueRoomSize",
            "valueLineOnce",
        ],
    );
    board.blocked = vec![1, 2];
    board.rooms = Some(g.rows.clone());
    assert!(check(&g, board).checks.values().all(|c| c.ok));
    let mut board = input(
        &[2, 1, 0, 0],
        &["valueSeparate", "valueRoomOne", "valueRoomSize"],
    );
    board.rooms = Some(g.rows.clone());
    assert!(check(&g, board).checks.values().all(|c| !c.ok));
}

#[test]
fn cities_use_connected_districts_and_strictly_decreasing_sizes() {
    let g = grid(2, 3);
    let mut board = input(&[1, 1, 2, 3, 1, 2], &["valueRanks", "valueDistricts"]);
    board.rooms = Some(vec![g.all().collect()]);
    assert!(check(&g, board).checks.values().all(|c| c.ok));
    let mut board = input(&[1, 2, 1, 2, 1, 2], &["valueRanks", "valueDistricts"]);
    board.rooms = Some(vec![g.all().collect()]);
    assert!(check(&g, board).checks.values().all(|c| !c.ok));
    let mut board = input(&[1, 1, 1, 1, 1, 1], &["valueBorders"]);
    board.rooms = Some(g.rows.clone());
    assert!(!check(&g, board).checks["valueBorders"].ok);
}

#[test]
fn skylines_follow_each_of_the_four_sides() {
    let g = grid(3, 3);
    let make = |edit: Option<usize>| {
        let mut board = input(
            &[1, 2, 3, 2, 3, 1, 3, 1, 2],
            &["valueLatin", "valueLineOnce", "valueSkyline"],
        );
        let mut hints = vec![3, 2, 1, 1, 2, 2, 1, 2, 2, 3, 2, 1];
        if let Some(i) = edit {
            hints[i] = hints[i] % 3 + 1;
        }
        board.outside = Some(hints.into_iter().map(Some).collect());
        board
    };
    assert!(check(&g, make(None)).checks.values().all(|c| c.ok));
    for i in 0..12 {
        assert!(!check(&g, make(Some(i))).checks["valueSkyline"].ok);
    }
}

#[test]
fn one_and_two_allow_either_dot_but_never_an_unmarked_edge() {
    let g = grid(2, 2);
    for dot in 0..=2 {
        let mut board = input(&[2, 1, 1, 2], &["valueDots"]);
        board.dots = Some(vec![1, 2, dot, 2]);
        assert_eq!(check(&g, board).checks["valueDots"].ok, dot != 0);
    }
    let mut board = input(&[1, 3, 2, 4], &["valueDots"]);
    board.dots = Some(vec![0, 2, 2, 1]);
    assert!(check(&g, board).checks["valueDots"].ok);
}

#[test]
fn difference_sums_skip_absent_circles() {
    let g = grid(2, 2);
    for n in [9, 10] {
        let mut board = input(&[5, n, 0, 5], &["valueComplete", "valueDifferences"]);
        board.blocked = vec![2];
        let r = check(&g, board);
        assert!(r.checks["valueComplete"].ok);
        assert_eq!(r.checks["valueDifferences"].ok, n == 10);
    }
}

#[test]
fn incorrect_scopes_and_incomplete_input_are_unavailable() {
    let g = grid(1, 3);
    let invalid = |test| evaluate(&g, &mut Report::default(), test).is_none();
    for name in ["valueSkyline", "valueDots", "valueRoomSize", "unknown"] {
        assert!(invalid(input(&[1, 2, 1], &[name])));
    }
    for rooms in [
        vec![vec![0, 1]],
        vec![vec![0, 2], vec![1]],
        vec![vec![0, 1], vec![1, 2]],
    ] {
        let mut board = input(&[], &["valueRoomOne"]);
        board.rooms = Some(rooms);
        assert!(invalid(board));
    }
    for given in [vec![(0, 1)], vec![(1, 2), (1, 1)], vec![(3, 1)]] {
        let mut board = input(&[1, 0, 0], &["valueComplete"]);
        board.given = given;
        assert!(invalid(board));
    }
    let mut board = input(&[1, 0, 0], &["valueComplete"]);
    board.blocked = vec![0];
    assert!(invalid(board));
}

const LATIN: &[i64] = &[0, 1, 0, 2, 2, 0, 1, 0, 0, 2, 0, 1, 1, 0, 2, 0];

fn blocks() -> Input {
    let mut board = input(
        LATIN,
        &[
            "valueTwoBlocks",
            "valueBetweenBlocks",
            "valueComplete",
            "valueLineOnce",
        ],
    );
    board.rim = Some(Rim::Blocks);
    board.blocked = vec![0, 2, 5, 7, 8, 10, 13, 15];
    let mut outside = vec![None; 16];
    outside[..4].copy_from_slice(&[Some(2), Some(2), Some(1), Some(1)]);
    outside[12..].copy_from_slice(&[Some(1), Some(1), Some(2), Some(2)]);
    board.outside = Some(outside);
    board
}

#[test]
fn block_sums_distinguish_adjacent_blocks_missing_values_and_printed_givens() {
    let g = grid(4, 4);
    let mut data = blocks();
    data.given.push(data.entries.remove(0));
    assert!(check(&g, data).checks.values().all(|r| r.ok));
    let mut data = blocks();
    data.entries.remove(0);
    let report = check(&g, data);
    assert!(!report.checks["valueComplete"].ok);
    assert!(report.checks["valueTwoBlocks"].ok);
    let mut data = blocks();
    data.blocked.pop();
    assert!(!check(&g, data).checks["valueTwoBlocks"].ok);
    let mut data = blocks();
    data.outside.as_mut().unwrap()[12] = Some(0);
    assert!(!check(&g, data).checks["valueBetweenBlocks"].ok);
    let mut data = input(
        &[0, 0, 1, 1, 0, 0, 0, 1, 0],
        &["valueTwoBlocks", "valueBetweenBlocks", "valueComplete"],
    );
    data.rim = Some(Rim::Blocks);
    data.blocked = vec![0, 1, 4, 5, 6, 8];
    let mut outside = vec![None; 12];
    outside[9] = Some(0);
    outside[11] = Some(1);
    data.outside = Some(outside);
    assert!(check(&grid(3, 3), data).checks.values().all(|r| r.ok));
}

fn letters() -> Input {
    let mut data = input(
        LATIN,
        &["valueLetterCount", "valueLineOnce", "valueFirstLetter"],
    );
    data.rim = Some(Rim::Letters(2));
    data.outside = Some(
        [2, 1, 1, 2, 2, 1, 1, 2, 1, 2, 2, 1, 1, 2, 2, 1]
            .into_iter()
            .map(Some)
            .collect(),
    );
    data
}

#[test]
fn first_visible_letters_skip_blanks_on_all_sides() {
    let g = grid(4, 4);
    assert!(check(&g, letters()).checks.values().all(|r| r.ok));
    for slot in 0..16 {
        let mut data = letters();
        let hint = &mut data.outside.as_mut().unwrap()[slot];
        *hint = Some(3 - hint.unwrap());
        assert!(!check(&g, data).checks["valueFirstLetter"].ok);
    }
    let mut data = letters();
    data.entries.remove(0);
    assert!(!check(&g, data).checks["valueLetterCount"].ok);
    let mut data = letters();
    data.entries[0].1 = 2;
    let result = check(&g, data);
    assert!(result.checks["valueLetterCount"].ok);
    assert!(!result.checks["valueLineOnce"].ok);
}

#[test]
fn rejects_inapplicable_rims_and_out_of_range_marks() {
    let bad = |data| evaluate(&grid(4, 4), &mut Report::default(), data).is_none();
    for count in [0, 1, 5] {
        let mut data = letters();
        data.rim = Some(Rim::Letters(count));
        assert!(bad(data));
    }
    let mut data = letters();
    data.blocked.push(0);
    assert!(bad(data));
    let mut data = letters();
    data.outside.as_mut().unwrap()[0] = Some(0);
    assert!(bad(data));
    for (slot, v) in [(4, 1), (11, 2), (0, 4)] {
        let mut data = blocks();
        data.outside.as_mut().unwrap()[slot] = Some(v);
        assert!(bad(data));
    }
    let mut data = blocks();
    data.entries[0].1 = 3;
    assert!(bad(data));
    let mut data = blocks();
    data.outside = None;
    assert!(bad(data));
}

fn signs(values: &[i64], rooms: Vec<Cells>) -> Input {
    let mut board = input(
        values,
        &[
            "valueSignGroup",
            "valueSignPair",
            "valueSignSize",
            "valueComplete",
        ],
    );
    board.signs = true;
    board.rooms = Some(rooms);
    board
}

#[test]
fn one_partner_can_share_several_sides() {
    let g = grid(2, 4);
    let rooms = vec![vec![0, 1, 2, 3], vec![4, 5, 6, 7]];
    let valid = signs(&[1, 1, 2, 2, 1, 1, 2, 2], rooms.clone());
    assert!(check(&g, valid).checks.values().all(|v| v.ok));
    let split = check(&g, signs(&[1, 2, 2, 1, 1, 1, 2, 2], rooms.clone()));
    assert!(!split.checks["valueSignGroup"].ok);
    assert!(!check(&g, signs(&[1, 2, 2, 2, 1, 1, 2, 2], rooms)).checks["valueSignSize"].ok);
    let three = signs(&[3, 3, 3], vec![vec![0], vec![1], vec![2]]);
    assert_eq!(
        check(&grid(1, 3), three).checks["valueSignPair"].elements,
        Some(vec![1])
    );
    let alone = signs(&[1, 2], vec![vec![0], vec![1]]);
    assert!(!check(&grid(1, 2), alone).checks["valueSignPair"].ok);
}

#[test]
fn fixed_questions_match_rooms_not_patches_and_do_not_affect_size() {
    let g = grid(3, 3);
    let rooms = vec![vec![0, 1, 2], vec![3, 4, 5], vec![6, 7, 8]];
    // All three question marks at the top touch the same *room*.
    let mut board = signs(&[0, 0, 0, 0, 2, 0, 2, 2, 2], rooms);
    board.given = [0, 1, 2, 3, 5].map(|i| (i, UNKNOWN)).to_vec();
    assert!(check(&g, board).checks.values().all(|v| v.ok));
}

#[test]
fn sign_grids_reject_unknown_answers_overwrites_and_invalid_partitions() {
    let g = grid(1, 2);
    let base = || signs(&[1, 1], vec![vec![0], vec![1]]);
    let mut conflicting = base();
    conflicting.given = vec![(0, UNKNOWN)];
    let mut missing = base();
    missing.rooms = None;
    let mut invalid = base();
    invalid.entries[0].1 = 4;
    let mut unknown = base();
    unknown.entries[0].1 = UNKNOWN;
    for data in [conflicting, missing, invalid, unknown] {
        assert!(evaluate(&g, &mut Report::default(), data).is_none());
    }
    let mut unfinished = base();
    unfinished.entries.pop();
    assert!(!check(&g, unfinished).checks["valueComplete"].ok);
}

fn directions(written: &[i64], given: Labels, rooms: Vec<Cells>) -> Input {
    let mut v = input(
        written,
        &["valueComplete", "valueRoomDirections", "valueGoal"],
    );
    v.arrows = true;
    v.given = given;
    v.rooms = Some(rooms);
    v
}

#[test]
fn arrows_follow_fixed_clues_and_accept_multiple_goals_per_room() {
    let g = grid(2, 3);
    let run = |values: &[i64]| {
        check(
            &g,
            directions(
                values,
                vec![(0, 5), (2, 5), (1, -1), (3, 1)],
                vec![vec![0, 1, 2, 3, 4, 5]],
            ),
        )
    };
    let off_board = run(&[0, 3, 0, 0, 2, 4]);
    // Arrow down at the bottom edge is off the board.
    assert!(!off_board.checks["valueGoal"].ok);
    let good = check(
        &g,
        directions(
            &[0, 3, 0, 1, 1, 1],
            vec![(0, 5), (2, 5), (1, -1)],
            vec![vec![0, 1, 2], vec![3], vec![4], vec![5]],
        ),
    );
    assert!(good.checks.values().all(|v| v.ok));
    let duplicate = run(&[0, 3, 0, 0, 3, 1]);
    assert!(duplicate.checks["valueGoal"].ok);
    assert!(!duplicate.checks["valueRoomDirections"].ok);
    let missing = run(&[0, 0, 0, 0, 3, 1]);
    assert!(!missing.checks["valueComplete"].ok);
}

#[test]
fn goals_stop_paths_and_the_diagnostic_contains_only_the_cycle() {
    let g = grid(1, 5);
    let report = check(
        &g,
        directions(
            &[0, 4, 4, 4, 3],
            vec![(0, 5)],
            g.all().map(|i| vec![i]).collect(),
        ),
    );
    assert_eq!(report.checks["valueGoal"].elements, Some(vec![3, 4]));
    let yes = check(
        &g,
        directions(
            &[0, 3, 0, 4, 0],
            vec![(0, 5), (2, 5), (4, 5)],
            vec![g.all().collect()],
        ),
    );
    assert!(yes.checks.values().all(|v| v.ok));
    let w = 4096;
    let long = grid(1, w);
    let mut entries = vec![4; w];
    entries[w - 1] = 0;
    let v = check(
        &long,
        directions(
            &entries,
            vec![(w - 1, 5)],
            long.all().map(|i| vec![i]).collect(),
        ),
    );
    assert!(v.checks.values().all(|r| r.ok));
}

#[test]
fn reject_malformed_goal_and_arrow_submissions() {
    let g = grid(1, 2);
    let make = || directions(&[4, 0], vec![(1, 5)], vec![vec![0, 1]]);
    let rejects = |v| assert!(evaluate(&g, &mut Report::default(), v).is_none());
    for value in [-1, 0, 5, 6] {
        let mut v = make();
        v.entries[0].1 = value;
        rejects(v);
    }
    let mut v = make();
    v.given.push((0, 4));
    rejects(v);
    let mut v = make();
    v.given[0].1 = 6;
    rejects(v);
    let mut v = make();
    v.rooms = None;
    rejects(v);
    let mut v = make();
    v.signs = true;
    rejects(v);
    let mut v = make();
    v.blocked.push(0);
    rejects(v);
}

fn sums() -> Input {
    let mut data = input(
        &[1, 2, 0, 3, 0, 3, 0, 0, 0, 2],
        &["valueComplete", "valueLineOnce", "valueRunSums"],
    );
    data.blocked = vec![2, 4, 6, 7, 8];
    data.given.push(data.entries.remove(0));
    data.sums = Some(sums::Clues {
        max: 3,
        top: vec![
            Some(vec![4]),
            None,
            None,
            Some(vec![3]),
            Some(vec![UNKNOWN]),
        ],
        left: vec![Some(vec![3, UNKNOWN]), Some(vec![3, 2])],
    });
    data
}

#[test]
fn sum_runs_preserve_axes_and_allow_unclued_all_black_lines() {
    let g = grid(2, 5);
    assert!(check(&g, sums()).checks.values().all(|r| r.ok));
    let mut data = sums();
    data.sums.as_mut().unwrap().left[1] = Some(vec![2, 3]);
    assert_eq!(
        check(&g, data).checks["valueRunSums"].elements,
        Some(vec![5, 6, 7, 8, 9])
    );
    let mut data = sums();
    data.sums.as_mut().unwrap().top[2] = Some(vec![UNKNOWN]);
    assert_eq!(
        check(&g, data).checks["valueRunSums"].elements,
        Some(vec![2, 7])
    );
}

#[test]
fn a_sum_question_needs_exactly_one_run() {
    let g = grid(2, 5);
    for list in [vec![3], vec![UNKNOWN], vec![UNKNOWN, 3, UNKNOWN]] {
        let mut data = sums();
        data.sums.as_mut().unwrap().left[0] = Some(list);
        assert!(!check(&g, data).checks["valueRunSums"].ok);
    }
}

#[test]
fn sums_distinguish_missing_duplicate_and_blocked_entries() {
    let g = grid(2, 5);
    let mut data = sums();
    data.blocked.remove(0);
    let report = check(&g, data);
    assert!(!report.checks["valueComplete"].ok);
    assert!(report.checks["valueRunSums"].ok);
    let mut data = sums();
    data.entries[0].1 = 1;
    assert!(!check(&g, data).checks["valueLineOnce"].ok);
    let mut data = sums();
    data.blocked.push(0);
    assert!(evaluate(&g, &mut Report::default(), data).is_none());
}

#[test]
fn sums_reject_invalid_dimensions_parameters_and_values() {
    let g = grid(2, 5);
    let invalid = |data| evaluate(&g, &mut Report::default(), data).is_none();
    for max in [0, 2, 10] {
        let mut data = sums();
        data.sums.as_mut().unwrap().max = max;
        assert!(invalid(data));
    }
    let mut data = sums();
    data.sums.as_mut().unwrap().top.pop();
    assert!(invalid(data));
    let mut data = sums();
    data.given[0].1 = UNKNOWN;
    assert!(invalid(data));
    for clue in [vec![], vec![0], vec![46], vec![-2], vec![1, 2]] {
        let mut data = sums();
        data.sums.as_mut().unwrap().left[0] = Some(vec![1]);
        data.sums.as_mut().unwrap().top[4] = Some(clue);
        assert!(invalid(data));
    }
}
