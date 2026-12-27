//! Validate only the submitted movements. Origins and destinations
//! have distinct roles even if a box stays in its original cell.
use super::*;

const COVER: i64 = -2;

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(in crate::check) struct Input {
    paths: Links,
    boxes: Cells,
    walls: Cells,
    arrows: sight::Clues,
}

pub(in crate::check) fn evaluate(g: &Grid, report: &mut Report, input: Input) -> Option<()> {
    let Input {
        paths,
        boxes,
        walls,
        arrows,
    } = input;
    let p = Lines::new(g, paths, false)?;
    let source = g.marked(&boxes)?;
    let blocked = g.marked(&walls)?;
    if boxes.iter().any(|&i| blocked[i]) {
        return None;
    }
    let marks = g.lookup(&arrows)?;
    for &(i, (d, n)) in &arrows {
        if source[i]
            || blocked[i]
            || d > 4
            || !(COVER..=4095).contains(&n)
            || d == 0 && n != UNKNOWN
        {
            return None;
        }
    }
    let mut at = vec![false; g.len()];
    for &i in &boxes {
        at[i] = p.links[i].is_empty();
    }
    let mut shape = None;
    let mut straight = None;
    let mut forbidden = None;
    for group in &p.groups {
        let mut origin = None;
        let mut end = None;
        let mut valid = true;
        for &i in group {
            if blocked[i] {
                forbidden.get_or_insert(vec![i]);
                valid = false;
            }
            match (source[i], p.links[i].len()) {
                (true, 1) if origin.is_none() => origin = Some(i),
                (false, 1) if end.is_none() => end = Some(i),
                (false, 2) => {
                    if !p.straight(g, i) {
                        straight.get_or_insert(vec![i]);
                        valid = false;
                    }
                }
                _ => {
                    shape.get_or_insert_with(|| group.clone());
                    valid = false;
                }
            }
        }
        if origin.is_none() || end.is_none() {
            shape.get_or_insert_with(|| group.clone());
        } else if valid {
            at[end?] = true;
        }
    }
    let complete = shape.is_none() && straight.is_none() && forbidden.is_none();
    report.add("boxPath", shape);
    report.add("boxStraight", straight);
    report.add("boxForbidden", forbidden);
    let mut cover = None;
    let mut wrong = None;
    if complete {
        let counts = ray_counts(g, &at);
        for i in g.all() {
            if at[i] {
                // Keep the projection within this report. A one identifies
                // an arrival and a zero a box with no movement.
                report.arrivals.push((i, i64::from(!source[i])));
                continue;
            }
            let Some((direction, n)) = marks[i] else {
                continue;
            };
            if n == COVER {
                cover.get_or_insert(vec![i]);
            }
            if n >= 0 {
                let ray = [2, 3, 0, 1][direction - 1];
                if counts[i][ray] != n {
                    wrong.get_or_insert(vec![i]);
                }
            }
        }
    }
    report.add("boxCover", cover);
    report.add("boxCount", wrong);
    Some(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample() -> Input {
        let mut paths = vec![vec![]; 9];
        for (a, b) in [(0, 1), (1, 2)] {
            paths[a].push((b, 1));
            paths[b].push((a, 1));
        }
        Input {
            paths,
            boxes: vec![0, 8],
            walls: vec![],
            arrows: vec![(1, (4, 1)), (2, (1, COVER)), (5, (1, 1)), (6, (4, 1))],
        }
    }

    fn checked(input: Input) -> Report {
        let mut report = Report::default();
        evaluate(&grid(3, 3), &mut report, input).unwrap();
        report
    }

    #[test]
    fn stationary_and_moved_boxes_count_only_at_their_destinations() {
        let r = checked(sample());
        assert!(r.checks.values().all(|c| c.ok));
        assert_eq!(r.arrivals, vec![(2, 1), (8, 0)]);
        let mut t = sample();
        t.arrows.push((3, (1, 1)));
        assert_eq!(checked(t).checks["boxCount"].elements, Some(vec![3]));
    }

    #[test]
    fn the_track_alone_does_not_cover_a_clue() {
        let mut t = sample();
        t.arrows[0] = (1, (2, COVER));
        assert!(!checked(t).checks["boxCover"].ok);
        let mut t = sample();
        t.arrows[1] = (2, (3, 4095));
        t.arrows[0] = (1, (0, UNKNOWN));
        assert!(checked(t).checks.values().all(|c| c.ok));
        let mut t = sample();
        t.arrows[0] = (1, (3, 1));
        assert!(!checked(t).checks["boxCount"].ok);
    }

    #[test]
    fn a_track_needs_one_origin_at_an_end_and_cannot_turn_or_cross_a_wall() {
        let mut t = sample();
        t.boxes.pop();
        t.arrows.clear();
        t.walls.push(1);
        assert!(!checked(t).checks["boxForbidden"].ok);
        let mut t = sample();
        t.paths[1][1] = (4, 1);
        t.paths[2].clear();
        t.paths[4].push((1, 1));
        assert!(!checked(t).checks["boxStraight"].ok);
        for boxes in [vec![], vec![1], vec![0, 2]] {
            let mut t = sample();
            t.arrows.clear();
            t.boxes = boxes;
            let r = checked(t);
            assert!(!r.checks["boxPath"].ok);
            assert!(r.arrivals.is_empty());
        }
        let mut t = sample();
        t.paths[1].push((4, 1));
        t.paths[4].push((1, 1));
        assert!(!checked(t).checks["boxPath"].ok);
    }

    #[test]
    fn reject_conflicting_invalid_or_unresolved_marks() {
        for mark in [
            (0, (1, 0)),
            (1, (1, 1)),
            (9, (1, 1)),
            (3, (0, 1)),
            (3, (0, COVER)),
            (3, (5, 0)),
            (3, (4, -3)),
        ] {
            let mut t = sample();
            t.arrows.push(mark);
            assert!(evaluate(&grid(3, 3), &mut Report::default(), t).is_none());
        }
    }
}
