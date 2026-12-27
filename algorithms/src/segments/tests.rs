use super::*;

fn batch() -> Batch {
    Batch {
        points: (0..10).map(|i| [i as f64, 0.0]).collect(),
        lines: vec![
            Some(Source(0, [3, 5], false)),
            Some(Source(0, [0, 2], false)),
            Some(Source(0, [5, 7], false)),
            Some(Source(0, [4, 1], false)),
            Some(Source(0, [7, 9], false)),
            Some(Source(0, [4, 6], false)),
        ],
    }
}

#[test]
fn transitive_union_preserves_scan_order_and_reverses_only_legacy_extents() {
    for legacy in [false, true] {
        let mut input = batch();
        input.lines[0] = Some(Source(0, [3, 5], legacy));
        let expected = if legacy { [7, 0] } else { [0, 7] };
        assert_eq!(
            Request::Merge(input).evaluate(),
            Some(Reply::Merge(Merged {
                line: Span(0, expected, true),
                removed: vec![3, 5, 1, 2]
            }))
        );
    }
}

#[test]
fn short_redraw_reuses_the_old_record_but_extension_drops_the_old_edge() {
    let mut data = batch();
    data.lines = vec![
        Some(Source(3, [2, 4], true)),
        Some(Source(3, [6, 2], false)),
        Some(Source(0, [0, 9], false)),
        Some(Source(3, [3, 5], true)),
        None,
    ];
    assert_eq!(
        data.normalize().unwrap(),
        vec![
            None,
            None,
            Some(Span(2, [0, 9], false)),
            Some(Span(1, [6, 2], false)),
            None,
        ]
    );
    let mut data = batch();
    data.lines = vec![
        Some(Source(0, [1, 4], false)),
        Some(Source(0, [2, 5], false)),
        Some(Source(0, [2, 3], true)),
        Some(Source(0, [5, 6], true)),
    ];
    assert_eq!(
        data.normalize().unwrap(),
        vec![
            None,
            None,
            Some(Span(1, [1, 5], true)),
            Some(Span(3, [5, 6], false))
        ]
    );
}

#[test]
fn collisions_and_touches_preserve_every_anchor() {
    let mut data = batch();
    data.points[0] = [1.0, -0.0]; // Different slots at the same physical location.
    data.lines = vec![
        Some(Source(0, [1, 3], false)),
        Some(Source(0, [0, 4], false)),
        Some(Source(0, [4, 5], false)),
        Some(Source(0, [7, 7], false)),
    ];
    assert!(data.normalize().unwrap().iter().all(Option::is_some));
    assert_eq!(
        Request::Merge(data).evaluate(),
        Some(Reply::Merge(Merged {
            line: Span(0, [1, 3], false),
            removed: vec![]
        }))
    );
    let mut data = batch();
    data.lines[0] = Some(Source(0, [2, 10], false));
    assert!(Request::Normalize(data).evaluate().is_none());
    let mut data = batch();
    data.lines[0] = None;
    assert!(Request::Merge(data).evaluate().is_none());
}

#[test]
fn narrow_contacts_and_off_axis_strokes_do_not_extend_a_segment() {
    for (x, y, merge) in [
        (6., 0., false),
        (6. - 0.5e-6, 0., false),
        (6. - 1.5e-6, 0., true),
        (5., 0.5e-6, true),
        (5., 1e-6, false),
        (5., 2e-6, false),
    ] {
        let input = Batch {
            points: vec![[0., 0.], [6., 0.], [x, y], [8., y]],
            lines: vec![
                Some(Source(1, [0, 1], false)),
                Some(Source(1, [2, 3], false)),
            ],
        };
        let Some(Reply::Merge(result)) = Request::Merge(input).evaluate() else {
            panic!()
        };
        assert_eq!(result.line.2, merge);
    }
}

#[test]
fn nearest_uses_clamped_distance_and_the_first_strict_hit() {
    let a = [[1., 1.], [5., 4.]];
    assert_eq!(distance([1., 1.], a), Some(0.));
    assert_eq!(distance([-2., -3.], a), Some(5.));
    assert_eq!(distance([9., 7.], a), Some(5.));
    assert_eq!(distance([4., 5.], [[1., 1.]; 2]), Some(5.));
    assert_eq!(distance([4., 5.], [[0., 5.], [10., 5.]]), Some(0.));
    let nearest = |limit| {
        Request::Nearest {
            point: [1., 2.],
            limit,
            lines: vec![[[0., 4.], [1., 4.]], [[1., 1.]; 2], [[0., 3.], [5., 3.]]],
        }
        .evaluate()
    };
    assert_eq!(nearest(1.), Some(Reply::Nearest { nearest: None }));
    assert_eq!(nearest(2.), Some(Reply::Nearest { nearest: Some(1) }));
    assert!(nearest(-1.).is_none());
}

#[test]
fn a_reversed_chain_is_processed_without_repeated_projection() {
    let n = 50_000;
    let points = (0..n + 2)
        .map(|i| [i as f64 * 4.0, -3.0 * i as f64])
        .collect();
    let lines = std::iter::once(0)
        .chain((1..n).rev())
        .map(|i| Some(Source(0, [i, i + 2], false)))
        .collect();
    let Some(Reply::Merge(merged)) = Request::Merge(Batch { points, lines }).evaluate() else {
        panic!()
    };
    assert_eq!(merged.line, Span(0, [0, n + 1], true));
    assert_eq!(merged.removed, (1..n).rev().collect::<Vec<_>>());
}

#[test]
fn sparse_imports_replay_in_source_order_with_a_margin_for_nearly_parallel_lines() {
    let n = 10_000;
    let mut data = Batch {
        points: vec![],
        lines: vec![],
    };
    for i in (0..n).rev() {
        let base = data.points.len();
        let (x, y) = ((i % 100) as f64 * 10., (i / 100) as f64 * 10.);
        data.points.extend([
            [x + 4., y],
            [x, y],
            [x + 3., y + 0.5e-6],
            [x + 5., y + 0.5e-6],
        ]);
        data.lines.extend([
            Some(Source(5, [base, base + 1], false)),
            Some(Source(4, [base + 2, base + 3], false)),
            Some(Source(5, [base + 2, base + 3], true)),
            None,
        ]);
    }
    let output = data.normalize().unwrap();
    for i in (0..4 * n).step_by(4) {
        assert_eq!(
            &output[i..i + 4],
            &[
                None,
                Some(Span(i + 1, [i + 2, i + 3], false)),
                Some(Span(i + 2, [i + 3, i + 1], true)),
                None
            ]
        );
    }
}
