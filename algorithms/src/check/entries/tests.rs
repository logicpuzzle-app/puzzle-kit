use super::*;

fn input(values: &[i64], names: &[&str]) -> Input {
    Input {
        given: vec![],
        blocked: vec![],
        rooms: None,
        outside: None,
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
