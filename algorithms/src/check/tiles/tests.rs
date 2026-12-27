use super::*;

fn report(h: usize, w: usize, input: Input) -> Report {
    let mut r = Report::default();
    evaluate(&grid(h, w), &mut r, input).unwrap();
    r
}

fn marks(values: &[i64]) -> Labels {
    values.iter().copied().enumerate().collect()
}

#[test]
fn slant_distinguishes_the_two_axes_and_empty_cells() {
    let slant = |marks| {
        report(
            1,
            1,
            Input::Slant {
                vertices: vec![Some(0), Some(1), Some(1), Some(0)],
                marks,
            },
        )
    };
    assert!(slant(marks(&[2])).checks.values().all(|c| c.ok));
    assert!(!slant(marks(&[1])).checks["slantDegree"].ok);
    assert!(!slant(vec![]).checks["slantComplete"].ok);
}

#[test]
fn slant_highlights_the_closed_chain_and_no_other_diagonal() {
    let slant = |values: &[i64]| {
        report(
            2,
            3,
            Input::Slant {
                vertices: vec![None; 12],
                marks: marks(values),
            },
        )
    };
    let ring = slant(&[2, 1, 2, 1, 2, 1]);
    let mut cells = ring.checks["slantCycle"].elements.clone().unwrap();
    cells.sort_unstable();
    assert_eq!(cells, vec![0, 1, 3, 4]);
    assert!(slant(&[1, 1, 2, 1, 2, 1]).checks["slantCycle"].ok);
}

#[test]
fn four_black_corners_surround_a_rotated_white_rectangle() {
    let shaka = |values: &[i64]| {
        report(
            2,
            2,
            Input::Shakashaka {
                given: vec![],
                marks: marks(values),
            },
        )
    };
    assert!(shaka(&[1, 2, 4, 3]).checks.values().all(|c| c.ok));
    assert!(!shaka(&[1, 2, 4, 4]).checks["shakaRectangles"].ok);
    assert!(!shaka(&[0, 0, 0, 0]).checks["shakaTriangle"].ok);
    assert!(!shaka(&[]).checks["shakaTriangle"].ok);
    let r = report(
        2,
        2,
        Input::Shakashaka {
            given: vec![(0, 0), (1, -1)],
            marks: vec![(3, 2)],
        },
    );
    assert!(r.checks["shakaCount"].ok);
    let r = report(
        2,
        2,
        Input::Shakashaka {
            given: vec![(0, 0)],
            marks: vec![(1, 2)],
        },
    );
    assert!(!r.checks["shakaCount"].ok);
}

#[test]
fn slash_pack_splits_pieces_by_side_and_allows_a_wildcard() {
    let slash = |marks| {
        report(
            2,
            2,
            Input::SlashPack {
                given: vec![(0, 1), (3, 1)],
                marks,
            },
        )
    };
    assert!(slash(vec![(1, 2), (2, 2)]).checks.values().all(|c| c.ok));
    assert!(!slash(vec![(1, 2)]).checks["slashEndpoint"].ok);
    assert!(!slash(vec![(1, 1), (2, 1)]).checks["slashRegions"].ok);
    assert!(!slash(vec![]).checks["slashRegions"].ok);
    for (a, b, ok) in [
        (1, 2, true),
        (2, -1, true),
        (2, 2, false),
        (-1, -1, false),
        (1, -1, false),
    ] {
        let r = report(
            1,
            2,
            Input::SlashPack {
                given: vec![(0, a), (1, b)],
                marks: vec![],
            },
        );
        assert_eq!(r.checks["slashRegions"].ok, ok);
    }
}

#[test]
fn disallow_overwritten_clues_duplicates_invalid_mark_kinds_and_stale_slots() {
    for input in [
        Input::Shakashaka {
            given: vec![(0, -1)],
            marks: vec![(0, 0)],
        },
        Input::Shakashaka {
            given: vec![],
            marks: vec![(0, 5)],
        },
        Input::Shakashaka {
            given: vec![(0, 5)],
            marks: vec![],
        },
        Input::SlashPack {
            given: vec![],
            marks: vec![(0, 2), (0, 2)],
        },
        Input::SlashPack {
            given: vec![],
            marks: vec![(1, 1)],
        },
        Input::SlashPack {
            given: vec![(0, 0)],
            marks: vec![],
        },
        Input::Slant {
            vertices: vec![None; 4],
            marks: vec![(0, 0)],
        },
        Input::Slant {
            vertices: vec![None; 3],
            marks: vec![(0, 1)],
        },
    ] {
        assert!(evaluate(&grid(1, 1), &mut Report::default(), input).is_none());
    }
}
