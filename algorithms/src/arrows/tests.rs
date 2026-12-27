use super::*;
use serde_json::{Value, json};

#[test]
fn retain_fractional_coordinates_across_the_json_boundary() {
    let start = [76.2102355330306, 106.81415022205297];
    let request = json!({"arrows":{"chain":{"mode":"normalize",
        "lines":[[[start,[90.,120.]],[0,1],null]]}}});
    let bytes = crate::evaluate(&serde_json::to_vec(&request).unwrap()).unwrap();
    let response: Value = serde_json::from_slice(&bytes).unwrap();
    assert_eq!(response["path"]["start"], json!(start));
}

fn line(a: usize, b: usize) -> Stroke {
    Stroke([[a as f64, 0.], [b as f64, 0.]], Some([a, b]), None)
}

fn result(q: Value) -> Option<Value> {
    let q: Request = serde_json::from_value(q).unwrap();
    q.evaluate().map(|r| serde_json::to_value(r).unwrap())
}

#[test]
fn slots_prevent_coincident_points_from_gluing_distinct_paths() {
    let lines = vec![line(0, 1), Stroke([[1., 0.], [2., 0.]], Some([2, 3]), None)];
    let d = Drawing::new(lines).unwrap();
    assert!(d.groups(false).is_empty());
    assert!(d.trace(chain::Mode::Endpoint, None).is_none());
    assert!(
        Drawing::new(vec![
            line(0, 1),
            Stroke([[1., 2.], [2., 0.]], Some([1, 2]), None)
        ])
        .is_none()
    );
    assert!(Drawing::new(vec![line(0, 2)]).is_none());
    assert!(Drawing::new(vec![line(0, 0)]).is_none());
    assert!(Drawing::new(vec![Stroke([[0., 0.], [0., 0.]], Some([0, 1]), None)]).is_none());
}

#[test]
fn preserve_typed_anchors_and_keep_free_coordinates_separate() {
    let a = Stroke([[0., 0.], [1., 0.]], None, None);
    let b = Stroke([[1.09, 0.], [2., 0.]], None, None);
    let d = Drawing::new(vec![a, line(1, 2), b]).unwrap();
    assert_eq!(d.groups(true), vec![vec![0, 2]]);
    let raw = |x: f64| Stroke([[x, 0.], [x, 1.]], None, None);
    assert!(Drawing::new(vec![raw(1.), raw(1.15), raw(1.075)]).is_none());
}

#[test]
fn groups_follow_first_appearance_and_preserve_input_order() {
    let d = Drawing::new(vec![
        line(3, 4),
        line(1, 2),
        line(3, 2),
        line(5, 6),
        line(6, 7),
    ])
    .unwrap();
    for axis in [false, true] {
        assert_eq!(d.groups(axis), vec![vec![0, 1, 2], vec![3, 4]]);
    }
    assert_eq!(
        groups::custom(6, vec![[4, 2], [1, 3], [3, 5]]).unwrap(),
        vec![vec![1, 3, 5], vec![2, 4]]
    );
    assert!(groups::custom(2, vec![[0, 2]]).is_none());
    assert!(groups::custom(MAX_SEGMENTS + 1, vec![]).is_none());
}

#[test]
fn collinear_partition_agrees_with_pairwise_test_at_busy_junctions() {
    // Include headings across the horizontal seam and nearly parallel
    // strokes whose transitive closure joins the two outermost headings.
    for n in [4, 7, 19, 64, 209, 513] {
        let lines = (1..=n)
            .map(|i| {
                let theta = (i as f64) * 1.3221 + ((i * i) % 11) as f64;
                Stroke([[0., 0.], [theta.cos(), theta.sin()]], Some([0, i]), None)
            })
            .collect();
        let d = Drawing::new(lines).unwrap();
        let mut pairs = vec![];
        for i in 0..n {
            for j in 0..i {
                if aligned(d.edges[i].direction, d.edges[j].direction, ANGLE) {
                    pairs.push([i, j]);
                }
            }
        }
        assert_eq!(d.groups(true), groups::custom(n, pairs).unwrap());
    }
}

#[test]
fn chain_tracks_reversed_segments_and_revalidates_the_whole_split() {
    let lines = json!([
        [[[2, 0], [1, 0]], [2, 1], null],
        [[[0, 0], [1, 0]], [0, 1], true],
        [[[2, 0], [2, 2]], [2, 3], null]
    ]);
    let path = result(json!({"chain":{"lines":lines,"mode":"existing"}})).unwrap();
    assert_eq!(
        path["path"]["steps"],
        json!([[1, true], [0, false], [2, true]])
    );
    let cut = |order: Value, bounds: Value| {
        result(json!({"split":{"lines":lines,"at":0,"order":order,"bounds":bounds}}))
    };
    let bounds = json!([[0, 0], [2, 2]]);
    let parts = cut(path["path"]["steps"].clone(), bounds.clone()).unwrap();
    assert_eq!(parts[0]["end"], json!([1.0, 0.0]));
    assert_eq!(parts[1]["steps"], json!([[0, false], [2, true]]));
    assert!(cut(json!([[1, true], [0, true], [2, true]]), bounds.clone()).is_none());
    assert!(cut(json!([[1, true], [0, false], [0, false]]), bounds).is_none());
    assert!(cut(path["path"]["steps"].clone(), json!([[0, 0], [3, 2]])).is_none());
}

#[test]
fn no_partial_chain_for_disconnected_components_cycles_and_branches() {
    let closed = || vec![line(0, 1), line(1, 2), line(2, 0)];
    let mut mixed = closed();
    mixed.push(line(3, 4));
    for lines in [mixed, vec![line(0, 1), line(1, 2), line(1, 3)]] {
        let d = Drawing::new(lines).unwrap();
        assert!(d.trace(chain::Mode::Normalize, None).is_none());
        assert!(d.trace(chain::Mode::Endpoint, None).is_none());
    }
    let d = Drawing::new(closed()).unwrap();
    assert!(d.trace(chain::Mode::Normalize, None).is_none());
    assert!(d.trace(chain::Mode::Endpoint, None).is_some());
}

#[test]
fn linear_chains_do_not_recurse_or_compare_every_pair() {
    let count = 30_000;
    let d = Drawing::new((0..count).rev().map(|i| line(i, i + 1)).collect()).unwrap();
    assert_eq!(d.groups(true)[0].len(), count);
    assert!(d.trace(chain::Mode::Normalize, None).is_some());
}
