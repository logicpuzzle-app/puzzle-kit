//! Inspect the submitted straight segments. The projection supplies only
//! the printed vertex slots and the chosen pairs, never candidate lines.
use super::*;
use std::collections::BTreeSet;

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(super) struct Input {
    // Row-major intersections, including the frame. -1 = empty, 0 = dot.
    marks: Vec<i8>,
    segments: Vec<[usize; 2]>,
}

#[derive(Clone, Copy)]
struct Point {
    x: i64,
    y: i64,
}

impl Point {
    fn at(slot: usize, stride: usize) -> Self {
        Self {
            x: (slot % stride) as i64,
            y: (slot / stride) as i64,
        }
    }

    fn to(self, q: Point) -> Self {
        Self {
            x: q.x - self.x,
            y: q.y - self.y,
        }
    }

    fn cross(self, q: Point) -> i64 {
        self.x * q.y - self.y * q.x
    }
}

#[derive(Clone, Copy)]
struct Segment(Point, Point);

impl Segment {
    fn skips(self, marks: &[i8], stride: usize) -> bool {
        let Self(a, b) = self;
        let Point { x: dx, y: dy } = a.to(b);
        let (mut n, mut rest) = (dx.abs(), dy.abs());
        while rest != 0 {
            (n, rest) = (rest, n % rest);
        }
        // Collinear overlap also puts a marked endpoint strictly inside
        // the other segment. Identical pairs are rejected at ingestion.
        (1..n).any(|i| {
            let x = a.x + dx / n * i;
            let y = a.y + dy / n * i;
            marks[y as usize * stride + x as usize] >= 0
        })
    }

    fn separates(self, other: Self) -> bool {
        let Self(a, b) = self;
        let d = a.to(b);
        let side = |p| d.cross(a.to(p)).signum();
        side(other.0) * side(other.1) < 0
    }

    fn bad_crossing(self, other: Self) -> bool {
        let Point { x: dx, y: dy } = self.0.to(self.1);
        let Point { x: ex, y: ey } = other.0.to(other.1);
        // A common endpoint is a turn, not a crossing. The sign test
        // also handles intersections away from lattice vertices exactly.
        dx * ex + dy * ey != 0 && self.separates(other) && other.separates(self)
    }
}

fn right_angles(segments: &mut [Segment]) -> bool {
    // Sweep by the smaller x coordinate. Compare only overlapping boxes.
    segments.sort_unstable_by_key(|s| s.0.x.min(s.1.x));
    for (i, &s) in segments.iter().enumerate() {
        for &t in &segments[i + 1..] {
            if t.0.x.min(t.1.x) > s.0.x.max(s.1.x) {
                break;
            }
            if s.0.y.min(s.1.y) <= t.0.y.max(t.1.y)
                && t.0.y.min(t.1.y) <= s.0.y.max(s.1.y)
                && s.bad_crossing(t)
            {
                return false;
            }
        }
    }
    true
}

pub(super) fn evaluate(g: &Grid, r: &mut Report, input: Input) -> Option<()> {
    let Input { marks, segments } = input;
    let stride = g.w + 1;
    if g.len() != g.h * g.w
        || marks.len() != (g.h + 1) * stride
        || marks.iter().any(|&n| !(-1..=26).contains(&n))
    {
        return None;
    }
    let mut pairs = BTreeSet::new();
    let mut links = BTreeMap::<usize, Vec<usize>>::new();
    let mut lines = Vec::new();
    let mut boundaries = [0usize; 27];
    let mut letters = true;
    for [a, b] in segments {
        let (&u, &v) = (marks.get(a)?, marks.get(b)?);
        if u < 0 || v < 0 || a == b || !pairs.insert((a.min(b), a.max(b))) {
            return None;
        }
        links.entry(a).or_default().push(b);
        links.entry(b).or_default().push(a);
        lines.push(Segment(Point::at(a, stride), Point::at(b, stride)));
        if u != v {
            letters &= u == 0 || v == 0;
            boundaries[u.max(v) as usize] += 1;
        }
    }
    let count = marks.iter().filter(|&&n| n >= 0).count();
    let degrees = count >= 3 && links.len() == count && links.values().all(|adj| adj.len() == 2);
    r.test("straightDegree", degrees);
    // Only a two-regular drawing can be a loop. Follow its submitted
    // edges once and check that it visits all marked vertices.
    let mut one = false;
    if degrees {
        let first = *links.keys().next()?;
        let (mut prev, mut at) = (first, first);
        for step in 1..=count {
            let adj = links.get(&at)?;
            (prev, at) = (at, if adj[0] == prev { adj[1] } else { adj[0] });
            if at == first {
                one = step == count;
                break;
            }
        }
    }
    r.test("straightLoop", one);
    r.test(
        "straightMarks",
        !lines.iter().any(|s| s.skips(&marks, stride)),
    );
    r.test("straightAngle", right_angles(&mut lines));
    // In a single cycle, each contiguous block of a letter has exactly
    // two edges to dots. Count both ends even when a letter occurs once.
    letters &= marks.iter().all(|&n| n <= 0 || boundaries[n as usize] == 2);
    r.test("straightLetters", letters);
    Some(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn cycle(points: &[usize]) -> Vec<[usize; 2]> {
        points
            .iter()
            .zip(points.iter().cycle().skip(1))
            .map(|(&a, &b)| [a, b])
            .collect()
    }

    fn inspect(points: &[usize], labels: &[i8]) -> Report {
        let mut marks = vec![-1; 9];
        for (&p, &label) in points.iter().zip(labels) {
            marks[p] = label;
        }
        let mut result = Report::default();
        evaluate(
            &grid(2, 2),
            &mut result,
            Input {
                marks,
                segments: cycle(points),
            },
        )
        .unwrap();
        result
    }

    #[test]
    fn interior_crossings_are_distinct_from_turns_and_empty_slots() {
        for order in [[0, 8, 2, 6], [6, 2, 8, 0], [0, 1, 8, 6]] {
            assert!(inspect(&order, &[0; 4]).checks.values().all(|c| c.ok));
        }
        let wrong = inspect(&[0, 7, 1, 6], &[0; 4]);
        assert!(!wrong.checks["straightAngle"].ok);
        assert!(wrong.checks["straightMarks"].ok);
        assert!(wrong.checks["straightLoop"].ok);
        let a = Segment(Point::at(0, 2), Point::at(3, 2));
        let b = Segment(Point::at(1, 2), Point::at(2, 2));
        assert!(!a.bad_crossing(b));
    }

    #[test]
    fn a_straight_continuation_requires_two_explicit_segments_at_a_mark() {
        assert!(
            inspect(&[0, 1, 2, 8, 6], &[0; 5])
                .checks
                .values()
                .all(|c| c.ok)
        );
        for order in [[0, 2, 1, 8, 6], [6, 8, 1, 2, 0]] {
            assert!(!inspect(&order, &[0; 5]).checks["straightMarks"].ok);
        }
    }

    #[test]
    fn a_letter_group_may_span_the_start_of_the_cycle_but_must_end_at_dots() {
        for labels in [[26, 0, 0, 26], [1, 1, 0, 0], [3, 0, 1, 0]] {
            assert!(inspect(&[0, 2, 8, 6], &labels).checks["straightLetters"].ok);
        }
        for labels in [[1, 0, 1, 0], [1, 1, 1, 1], [1, 2, 0, 0]] {
            assert!(!inspect(&[0, 2, 8, 6], &labels).checks["straightLetters"].ok);
        }
    }

    #[test]
    fn every_mark_needs_degree_two_and_the_loop_must_be_connected() {
        let mut data = Input {
            marks: vec![0, 0, 0, -1, -1, -1, 0, 0, 0],
            segments: cycle(&[0, 1, 7, 6]),
        };
        let mut report = Report::default();
        evaluate(&grid(2, 2), &mut report, data).unwrap();
        assert!(!report.checks["straightDegree"].ok);
        data = Input {
            marks: vec![0, 0, 0, -1, -1, -1, 0, 0, 0],
            segments: cycle(&[0, 1, 6]),
        };
        data.segments.extend(cycle(&[2, 7, 8]));
        evaluate(&grid(2, 2), &mut report, data).unwrap();
        assert!(report.checks["straightDegree"].ok);
        assert!(!report.checks["straightLoop"].ok);
    }

    #[test]
    fn wrong_lengths_invalid_labels_and_repeated_or_unmarked_pairs_are_not_boards() {
        let invalid = |marks, segments| {
            evaluate(
                &grid(1, 1),
                &mut Report::default(),
                Input { marks, segments },
            )
            .is_none()
        };
        assert!(invalid(vec![0; 3], vec![]));
        assert!(invalid(vec![0, 27, 0, 0], vec![]));
        for pairs in [
            vec![[0, 0]],
            vec![[0, 4]],
            vec![[0, 1], [1, 0]],
            vec![[1, 2]],
        ] {
            assert!(invalid(vec![0, 0, -1, 0], pairs));
        }
    }
}
