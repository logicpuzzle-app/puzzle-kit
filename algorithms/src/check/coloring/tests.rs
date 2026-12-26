use super::*;

fn grid(h: usize, w: usize) -> Grid {
    let cells = (0..h * w)
        .map(|i| {
            let adj = (0..h * w)
                .filter(|j| (i / w).abs_diff(j / w) + (i % w).abs_diff(j % w) == 1)
                .collect();
            (i / w, i % w, adj)
        })
        .collect();
    Grid::new(Board {
        height: h,
        width: w,
        cells,
    })
    .unwrap()
}

fn input(black: Cells, labels: Labels, names: &[&str]) -> Input {
    Input {
        black,
        labels,
        rooms: None,
        vertices: None,
        checks: names.iter().map(|&s| s.to_owned()).collect(),
    }
}

fn check(g: &Grid, test: Input) -> Report {
    let mut report = Report::default();
    evaluate(g, &mut report, test).unwrap();
    report
}

#[test]
fn groups_touching_several_sides_are_counted_once() {
    let g = grid(3, 3);
    let r = check(
        &g,
        input(
            vec![0, 1, 3],
            vec![(4, 3)],
            &["fillTouch", "fillMines", "fillSides"],
        ),
    );
    assert!(r.checks["fillTouch"].ok && r.checks["fillMines"].ok);
    assert!(!r.checks["fillSides"].ok);
    let wrong = check(&g, input(vec![0, 1, 3], vec![(4, 6)], &["fillTouch"]));
    let mut cells = wrong.checks["fillTouch"].elements.clone().unwrap();
    cells.sort_unstable();
    assert_eq!(cells, vec![0, 1, 3, 4]);
}

#[test]
fn sight_stops_at_the_first_opposite_colour() {
    let g = grid(1, 7);
    let r = check(
        &g,
        input(
            vec![1, 4, 5],
            vec![(3, 2)],
            &["fillSight", "fillCanal", "fillSeparate"],
        ),
    );
    assert!(r.checks["fillSight"].ok && r.checks["fillCanal"].ok);
    assert_eq!(r.checks["fillSeparate"].elements, Some(vec![4, 5]));
}

#[test]
fn black_numbers_count_diagonally_in_context() {
    let g = grid(3, 3);
    let r = check(
        &g,
        input(
            vec![0, 8, 4],
            vec![(4, 2), (3, 2), (6, UNKNOWN)],
            &["fillContext", "fillGiveWhite"],
        ),
    );
    assert!(r.checks["fillContext"].ok);
    assert!(!r.checks["fillGiveWhite"].ok);
}

#[test]
fn island_sizes_apply_to_every_chain() {
    let g = grid(3, 5);
    let chain = |cells| check(&g, input(cells, vec![], &["fillChain"])).checks["fillChain"].ok;
    assert!(chain(vec![0, 6, 11]));
    assert!(!chain(vec![0, 6, 11, 4]));
    assert!(!chain(vec![0, 6]));
    assert!(!chain(vec![0, 6, 7, 8]));
    let r = check(
        &g,
        input(
            vec![0, 6, 12],
            vec![(0, 3)],
            &["fillCornerArea", "fillIslandArea"],
        ),
    );
    assert!(r.checks["fillCornerArea"].ok);
    assert!(!r.checks["fillIslandArea"].ok);
}

#[test]
fn pieces_count_only_their_own_room() {
    let g = grid(2, 3);
    let mut request = input(
        vec![0, 2, 3, 4, 5],
        vec![(1, 1)],
        &["fillTwice", "fillTwins", "fillNoContact", "fillOnePiece"],
    );
    request.rooms = Some(vec![vec![0, 1, 2], vec![3, 4, 5]]);
    let r = check(&g, request);
    assert!(r.checks["fillTwice"].ok);
    assert_eq!(r.checks["fillTwins"].elements, Some(vec![3, 4, 5]));
    assert_eq!(r.checks["fillOnePiece"].elements, Some(vec![0, 1, 2]));
    assert!(!r.checks["fillNoContact"].ok);
}

#[test]
fn falling_stones_do_not_shear() {
    let g = grid(4, 2);
    let stones = |black: Cells| {
        let mut request = input(black, vec![], &["fillGravity"]);
        request.rooms = Some(vec![vec![0, 1, 2, 3], vec![4, 5, 6, 7]]);
        check(&g, request).checks["fillGravity"].ok
    };
    assert!(stones(vec![0, 1, 6, 7]));
    assert!(!stones(vec![0, 1, 4, 6]));
    assert!(!stones(vec![0, 1, 6]));
    let mut request = input(vec![0, 1, 2, 5], vec![], &["fillGravity"]);
    request.rooms = Some(vec![vec![0, 1, 2, 4, 6], vec![3, 5, 7]]);
    assert!(check(&g, request).checks["fillGravity"].ok);
}

#[test]
fn a_corner_sees_one_cell_and_slots_cannot_be_guessed() {
    let g = grid(1, 2);
    let mut request = input(vec![0], vec![], &["fillVertex"]);
    request.vertices = Some(vec![Some(1), Some(1), Some(0), None, None, None]);
    assert!(check(&g, request).checks["fillVertex"].ok);
    for invalid in [
        input(vec![2], vec![], &["fillBlack"]),
        input(vec![1, 1], vec![], &["fillBlack"]),
        input(vec![], vec![(2, 1)], &["fillWhite"]),
        input(vec![], vec![], &["fillTotal"]),
        input(vec![], vec![], &["fillVertex"]),
        input(vec![], vec![], &["unknown"]),
    ] {
        assert!(evaluate(&g, &mut Report::default(), invalid).is_none());
    }
}
