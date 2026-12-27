use crate::evaluate;
use serde_json::{Value, json};

fn call(value: Value) -> Option<Value> {
    let data = evaluate(&serde_json::to_vec(&value).unwrap())?;
    serde_json::from_slice(&data).ok()
}

fn directions(orthogonal: bool, diagonal: bool, half: bool) -> Value {
    json!({ "orthogonal":orthogonal, "diagonal":diagonal, "half":half })
}

#[test]
fn straight_lines_keep_direction_endpoints_and_signed_margins() {
    let dirs = directions(true, true, false);
    let path = |a, b| call(json!({"gridPath":{"directions":dirs,"from":a,"to":b}}));
    assert_eq!(
        path(json!(["cell", -2, 1]), json!(["cell", 1, 4])),
        Some(json!([[-1, 2], [0, 3], [1, 4]]))
    );
    assert_eq!(
        path(json!(["edge-v", 0, 4]), json!(["edge-v", 0, 1])),
        Some(json!([[0, 3], [0, 2], [0, 1]]))
    );
    assert_eq!(
        path(json!(["vertex", -3, 1]), json!(["vertex", -3, 1])),
        None
    );
    assert_eq!(path(json!(["cell", 0, 0]), json!(["cell", 2, 3])), None);
    assert_eq!(path(json!(["cell", 0, 0]), json!(["vertex", 0, 0])), None);
    for n in [i32::MIN, i32::MAX] {
        assert_eq!(path(json!(["vertex", n, 0]), json!(["vertex", 0, 0])), None);
    }
    assert_eq!(
        call(json!({"gridHeading":{"from":["cell",0,0],"to":["cell",2,3],"directions":dirs}})),
        Some(json!(true))
    );
}

#[test]
fn mixed_steps_are_adjacent_and_symmetric_on_the_doubled_lattice() {
    for (from, to, orth) in [
        (json!(["cell", 0, -2]), json!(["edge-h", 1, -2]), true),
        (json!(["cell", 0, -2]), json!(["edge-v", 0, -1]), true),
        (json!(["vertex", 0, -2]), json!(["edge-v", -1, -2]), true),
        (json!(["vertex", 0, -2]), json!(["edge-h", 0, -3]), true),
        (json!(["edge-h", 0, -2]), json!(["edge-v", -1, -1]), false),
        (json!(["cell", 0, -2]), json!(["vertex", 1, -1]), false),
    ] {
        for (a, b) in [(&from, &to), (&to, &from)] {
            let path = |dirs| call(json!({"gridPath":{"from":a,"to":b,"directions":dirs}}));
            assert_eq!(
                path(directions(orth, !orth, true)),
                Some(json!([[b[1], b[2]]]))
            );
            assert_eq!(path(directions(!orth, orth, true)), None);
            assert_eq!(path(directions(true, true, false)), None);
        }
    }
    assert_eq!(
        call(
            json!({"gridPath":{"from":["edge-h",1,0],"to":["edge-v",1,2],
          "directions":directions(true,true,true)}})
        ),
        None
    );
}

#[test]
fn vertex_snapping_preserves_axis_preference_parity_and_boundaries() {
    let path = |from: [i32; 2], to: [i32; 2], delta: [f64; 2], orth| {
        call(json!({"vertexSnap":{
        "from":from,"to":to,"bounds":[4,5],"delta":delta,"directions":directions(orth,!orth,false)}}))
    };
    assert_eq!(
        path([0, 0], [4, 2], [4., 4.], true),
        Some(json!([[0, 1], [0, 2]]))
    );
    assert_eq!(path([0, 0], [1, 3], [2., 3.], true), Some(json!([[1, 0]])));
    assert_eq!(
        path([0, 5], [4, 5], [0., 4.], false),
        Some(json!([[1, 4], [2, 5], [3, 4], [4, 5]]))
    );
    assert_eq!(
        path([4, 4], [2, 0], [0., 0.], false),
        Some(json!([[3, 3], [2, 2], [1, 1], [2, 0]]))
    );
    assert_eq!(path([0, 1], [3, 1], [0., 2.], false), None);
    assert_eq!(path([0, 1], [6, 1], [0., 2.], false), None);
}

#[test]
fn skipped_samples_follow_the_segment_and_never_break_ties_by_id() {
    let segment = |points| call(json!({"collinear":{"points":points,"from":1,"to":3}}));
    assert_eq!(
        segment(json!([[1, 1], [3, 3], [2, 2], [0, 0], [1, 2], [-1, -1]])),
        Some(json!([2, 0, 3]))
    );
    assert_eq!(segment(json!([[1, 1], [3, 3], [1, 1], [0, 0]])), None);
    assert_eq!(
        segment(json!([[1, 1], [3, 3], [1.000000001, 1], [0, 0]])),
        None
    );
    assert_eq!(segment(json!([[1, 1], [3, 3], [0, 0], [3, 3]])), None);
    assert_eq!(segment(json!([[1, 1], [3, 3], [0, 0]])), None);
}

#[test]
fn edges_sharing_a_cell_have_priority_over_bends_and_invalid_directions() {
    let edge = |slot, cell, end| json!({"edge":{"slot":slot,"vertices":[0,slot],"cells":[cell],"ends":[[0,0],end]}});
    let chain = |second, orth| {
        call(
            json!({"touches":{"nodes":[edge(1,0,[1,0]),second],"directions":directions(orth,!orth,false)}}),
        )
    };
    assert_eq!(chain(edge(2, 0, [0, 1]), true), Some(json!(true)));
    assert_eq!(chain(edge(2, 0, [0, 1]), false), Some(json!(false)));
    assert_eq!(chain(edge(2, 1, [0, 1]), false), Some(json!(true)));
    assert_eq!(chain(edge(2, 1, [-1, 0]), true), Some(json!(true)));
    assert_eq!(chain(edge(2, 1, [0, 0]), true), None);
}

#[test]
fn typed_incidence_rejects_disagreement_and_reused_slots_within_a_kind() {
    let a = json!({"cell":{"slot":0,"neighbors":[1],"vertices":[0],"edges":[0]}});
    let valid =
        |b| call(json!({"touches":{"nodes":[a,b],"directions":directions(true,true,true)}}));
    assert_eq!(
        valid(json!({"vertex":{"slot":0,"neighbors":[1],"cells":[0],"edges":[0]}})),
        Some(json!(true))
    );
    assert_eq!(
        valid(json!({"vertex":{"slot":0,"neighbors":[1],"cells":[3],"edges":[0]}})),
        Some(json!(false))
    );
    assert_eq!(
        valid(json!({"cell":{"slot":1,"neighbors":[],"vertices":[0],"edges":[0]}})),
        Some(json!(false))
    );
    assert_eq!(
        valid(json!({"cell":{"slot":1,"neighbors":[0,0],"vertices":[0],"edges":[0]}})),
        None
    );
    assert_eq!(valid(a.clone()), Some(json!(false)));
}

#[test]
fn seeded_regions_use_live_links_and_keep_discovery_order() {
    let region = |start, included| {
        call(json!({"region":{"adj":[[2,1],[0,3],[0,3],[1,2]],"start":start,"included":included}}))
    };
    assert_eq!(region(0, vec![true; 4]), Some(json!([0, 2, 1, 3])));
    assert_eq!(region(1, vec![false, true, true, false]), Some(json!([1])));
    assert_eq!(region(0, vec![false; 4]), Some(json!([])));
    assert_eq!(region(0, vec![true; 3]), None);
    assert_eq!(region(4, vec![true; 4]), None);
}
