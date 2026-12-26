use crate::evaluate;
use serde_json::{Value, json};

fn run(task: Value) -> Option<Value> {
    let bytes = serde_json::to_vec(&json!({"print":task})).unwrap();
    serde_json::from_slice(&evaluate(&bytes)?).ok()
}

fn grid(cols: i32, rows: i32, missing: &[usize]) -> Value {
    json!({"cols":cols,"rows":rows,"missing":missing})
}

#[test]
fn join_only_through_degree_two_in_source_order() {
    let paths = |records: Value| {
        run(
            json!({"lines":{"points":[[0,1],[1,1],[1,0],[1,2],[2,1],[1,1]],"records":records,"join":true}}),
        )
    };
    // Point 5 shares the position of point 1 without being incident.
    let branch = paths(json!([[0, 0, 1], [1, 2, 1], [2, 1, 3], [3, 5, 4]])).unwrap();
    assert_eq!(branch["paths"], json!([[0, 1], [1, 2], [1, 3], [5, 4]]));
    let looped = paths(json!([[0, 0, 1], [1, 2, 0], [2, 1, 2]])).unwrap();
    assert_eq!(looped["paths"], json!([[0, 1, 2, 0]]));
    let twin = paths(json!([[0, 0, 1], [1, 0, 1]])).unwrap();
    assert_eq!(twin["paths"], json!([[0, 1, 0]]));
    let alias = paths(json!([[0, 0, 1], [0, 0, 1], [1, 1, 2]])).unwrap();
    assert_eq!(alias["paths"], json!([[1, 0], [1, 2]]));
    assert!(paths(json!([[0, 0, 1], [0, 1, 2]])).is_none());
    assert!(paths(json!([[0, 0, 6]])).is_none());
    assert!(paths(json!([[42, 0, 1]])).is_none());
}

#[test]
fn clip_each_stroke_in_its_original_direction() {
    let clip = |a, b| {
        run(json!({"lines":{"trim":grid(3,2,&[1]),"points":[[0,1],[3,1]],"records":[[0,a,b]],"join":true}})).unwrap()
    };
    assert_eq!(
        clip(0, 1),
        json!({"added":[[1,1],[2,1]],"paths":[[0,2],[3,1]]})
    );
    assert_eq!(
        clip(1, 0),
        json!({"added":[[2,1],[1,1]],"paths":[[1,2],[3,0]]})
    );
    let free=run(json!({"lines":{"trim":grid(2,2,&[]),"points":[[0,0],[2,0],[2,2]],"records":[[0,0,1],[1,0,2]],"join":false}})).unwrap();
    assert_eq!(free, json!({"added":[],"paths":[[0,2]]}));
}

#[test]
fn open_sides_do_not_erase_isolated_or_repainted_cells() {
    let cut = |missing: &[usize], borders: Value| {
        run(json!({"cutouts":{"grid":grid(3,2,missing),"erased":[[0,1],[2,1],[4,3]],"borders":borders}})).unwrap()
    };
    assert_eq!(cut(&[], json!([])), json!([0, 1]));
    assert_eq!(cut(&[], json!([[[0, 2], [0, 0]]])), json!([]));
    assert_eq!(cut(&[5], json!([[[0, 2], [0, 0]]])), json!([5, 4]));
    assert_eq!(cut(&[], json!([[[0, 0], [1, 1]]])), json!([0, 1]));
}

#[test]
fn grid_frames_support_holes_and_touching_corners() {
    let draw = |g: Value| run(json!({"rim":{"grid":g,"outset":1}}));
    let full = draw(grid(3, 2, &[])).unwrap();
    assert_eq!(
        full["lines"],
        json!([[0, 1, 3, 0], [1, 0, 0, 2], [2, 0, 0, 2]])
    );
    assert_eq!(
        full["frames"][0],
        json!([
            [0, 0, -1.0, -1.0],
            [3, 0, 1.0, -1.0],
            [3, 2, 1.0, 1.0],
            [0, 2, -1.0, 1.0]
        ])
    );
    let ring = draw(grid(3, 3, &[4])).unwrap();
    assert_eq!(ring["frames"].as_array().unwrap().len(), 2);
    assert_eq!(
        ring["frames"][1],
        json!([
            [2, 1, -1.0, 1.0],
            [1, 1, 1.0, 1.0],
            [1, 2, 1.0, -1.0],
            [2, 2, -1.0, -1.0]
        ])
    );
    let touch = draw(grid(2, 2, &[1, 2])).unwrap();
    assert_eq!(touch["frames"].as_array().unwrap().len(), 1);
    assert_eq!(touch["frames"][0].as_array().unwrap().len(), 8);
    for bad in [
        grid(0, 1, &[]),
        grid(1, 101, &[]),
        grid(1, 1, &[0]),
        grid(2, 2, &[1, 1]),
        grid(2, 2, &[4]),
    ] {
        assert!(draw(bad).is_none());
    }
}

#[test]
fn compass_break_keeps_the_start_join_on_a_loop() {
    let gaps = run(
        json!({"gaps":{"origin":[0,0],"margin":0,"cell":10,"offset":0.3,
        "paths":[[[[0.5,0.5],[2.5,0.5],[2.5,1.5],[0.5,1.5],[0.5,0.5]],true]],
        "circles":[[1.5,0.5]],"compass":[[[0.5,0.5],1,1],[[2.5,0.5],3,1]]}}),
    )
    .unwrap();
    assert_eq!(gaps["overlap"], true);
    assert_eq!(gaps["strokes"][0]["moves"], json!([3]));
    assert_eq!(
        gaps["strokes"][0]["points"],
        json!([
            [9.0, 5.0],
            [25.0, 5.0],
            [25.0, 7.0],
            [25.0, 9.0],
            [25.0, 15.0],
            [5.0, 15.0],
            [5.0, 5.0],
            [7.0, 5.0]
        ])
    );
}
