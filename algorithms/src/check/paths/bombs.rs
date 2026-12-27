//! Submitted paths and the projection of public solver-kit countdown marks.
use super::*;

const ROCK: i64 = 0;
const DOT: i64 = -1;

fn start(mark: Option<i64>) -> bool {
    mark.is_some_and(|n| n != ROCK)
}

pub(in crate::check) fn submitted(
    g: &Grid,
    r: &mut Report,
    paths: Links,
    labels: Labels,
) -> Option<()> {
    let p = Lines::new(g, paths, false)?;
    let marks = g.lookup(&labels)?;
    if labels.iter().any(|&(_, n)| !(UNKNOWN..=4095).contains(&n)) {
        return None;
    }
    let mut owner = vec![None; g.len()];
    let mut stops = vec![false; g.len()];
    let mut shape = p.first(|i, n| match marks[i] {
        Some(ROCK) => n != 0,
        Some(_) => n != 1,
        None => n > 2,
    });
    let mut steps = None;
    for (index, group) in p.groups.iter().enumerate() {
        for &i in group {
            owner[i] = Some(index);
        }
        let mut origins = group.iter().copied().filter(|&i| start(marks[i]));
        let mut ends = group
            .iter()
            .copied()
            .filter(|&i| marks[i].is_none() && p.links[i].len() == 1);
        if let (Some(a), None, Some(b), None) =
            (origins.next(), origins.next(), ends.next(), ends.next())
        {
            stops[b] = true;
            let distance = marks[a]?;
            if steps.is_none() && distance != UNKNOWN && distance != (group.len() - 1) as i64 {
                steps = Some(group.clone());
            }
        } else if shape.is_none() {
            shape = Some(group.clone());
        }
    }
    r.add("bombPaths", shape);
    r.add("bombSteps", steps);
    // Contacts between different paths are allowed only at two starts.
    let contact = p.active.iter().find_map(|&i| {
        g.adj[i]
            .iter()
            .find(|&&j| {
                owner[j].is_some() && owner[j] != owner[i] && !(start(marks[i]) && start(marks[j]))
            })
            .map(|&j| vec![i, j])
    });
    r.add("bombContact", contact);
    let rock = labels.iter().find(|&&(i, n)| {
        n == ROCK
            && !(-1..=1).any(|dr| (-1..=1).any(|dc| g.step(i, (dr, dc)).is_some_and(|j| stops[j])))
    });
    r.add("bombRocks", rock.map(|&(i, _)| vec![i]));
    Some(())
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct Countdown {
    height: usize,
    width: usize,
    // SDK slots only, in row-major order. A printed zero is a rock.
    given: Vec<Option<i64>>,
    // No reports means an input compatibility check before calling the SDK.
    // In a report -1 denotes a dot, 0 a stop and null an omitted cell.
    reports: Option<Vec<Option<i64>>>,
    complete: bool,
}

impl Countdown {
    pub(crate) fn edges(self) -> Option<Vec<(usize, usize, bool)>> {
        let Self {
            height: h,
            width: w,
            given,
            reports,
            complete,
        } = self;
        let area = h.checked_mul(w)?;
        if area == 0
            || area > 1_048_576
            || given.len() != area
            || given.iter().flatten().any(|&v| !(0..=4095).contains(&v))
        {
            return None;
        }
        let sides = |i: usize| {
            [
                (i % w + 1 < w).then_some(i + 1),
                (i + w < area).then_some(i + w),
            ]
        };
        // The SDK allows a question clue to stay still, and rejects two
        // touching starts. Both shapes remain available to the player.
        for i in 0..area {
            if start(given[i]) && sides(i).into_iter().flatten().any(|j| start(given[j])) {
                return None;
            }
        }
        let Some(reports) = reports else {
            return (!complete).then(Vec::new);
        };
        if reports.len() != area {
            return None;
        }
        for (clue, mark) in given.iter().zip(&reports) {
            if clue.is_some() && mark.is_some()
                || complete && clue.is_none() && mark.is_none()
                || mark.is_some_and(|n| !(DOT..=4094).contains(&n))
            {
                return None;
            }
        }
        // A full SDK response explicitly numbers every used position in
        // descending order to zero. An adjacent difference of one is the
        // segment itself: different paths may never touch here. A partial
        // response never supplies an edge through an unreported position.
        let remaining = |i: usize| match given[i] {
            Some(ROCK) => None,
            Some(n) => Some(n),
            None => reports[i].filter(|&n| n != DOT),
        };
        let mut edges = Vec::new();
        let mut incoming = vec![false; area];
        let mut outgoing = vec![false; area];
        for i in 0..area {
            let Some(a) = remaining(i) else { continue };
            for j in sides(i).into_iter().flatten() {
                let Some(b) = remaining(j) else { continue };
                if a.abs_diff(b) != 1 {
                    continue;
                }
                let (from, to) = if a > b { (i, j) } else { (j, i) };
                if given[to].is_some() || incoming[to] || outgoing[from] {
                    return None;
                }
                incoming[to] = true;
                outgoing[from] = true;
                edges.push((i / w, i % w, i / w == j / w));
            }
        }
        if complete {
            for i in 0..area {
                if let Some(n) = remaining(i)
                    && (incoming[i] != given[i].is_none() || outgoing[i] != (n > 0))
                {
                    return None;
                }
            }
        }
        Some(edges)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn check(h: usize, w: usize, labels: Labels, strokes: &[(usize, usize)]) -> Report {
        let mut links = vec![vec![]; h * w];
        for &(a, b) in strokes {
            links[a].push((b, 1));
            links[b].push((a, 1));
        }
        let mut r = Report::default();
        submitted(&grid(h, w), &mut r, links, labels).unwrap();
        r
    }
    #[test]
    fn count_steps_and_protect_rocks() {
        let path = [(0, 1), (1, 4)];
        for n in [2, UNKNOWN] {
            let r = check(2, 3, vec![(0, n), (2, ROCK)], &path);
            assert!(r.checks.values().all(|c| c.ok));
        }
        for (key, labels) in [
            ("bombSteps", vec![(0, 3)]),
            ("bombPaths", vec![(0, 1), (1, ROCK)]),
            ("bombPaths", vec![(0, 2), (4, 1)]),
            ("bombPaths", vec![(1, 2)]),
            ("bombPaths", vec![(0, 2), (3, UNKNOWN)]),
            ("bombPaths", vec![]),
        ] {
            assert!(!check(2, 3, labels, &path).checks[key].ok);
        }
        assert!(!check(2, 3, vec![(0, 1), (5, ROCK)], &[(0, 3)]).checks["bombRocks"].ok);
        assert!(!check(2, 3, vec![(0, 3)], &[(0, 1), (1, 2), (1, 4)]).checks["bombPaths"].ok);
        assert!(!check(2, 2, vec![], &[(0, 1), (1, 3), (3, 2), (2, 0)]).checks["bombPaths"].ok);
    }
    #[test]
    fn different_paths_may_touch_only_at_starts() {
        let ok = check(1, 4, vec![(1, 1), (2, 1)], &[(0, 1), (2, 3)]);
        assert!(ok.checks.values().all(|c| c.ok));
        let bad = check(2, 2, vec![(0, 1), (2, 1)], &[(0, 1), (2, 3)]);
        assert!(!bad.checks["bombContact"].ok);
        let bent = check(2, 2, vec![(0, 3)], &[(0, 1), (1, 3), (3, 2)]);
        assert!(bent.checks.values().all(|c| c.ok));
    }
    #[test]
    fn sdk_limits_do_not_restrict_manual_boards() {
        let accepts = |given: Vec<Option<i64>>| {
            Countdown {
                height: 1,
                width: given.len(),
                given,
                reports: None,
                complete: false,
            }
            .edges()
            .is_some()
        };
        assert!(accepts(vec![Some(1), None, Some(ROCK)]));
        assert!(!accepts(vec![None, Some(1), Some(1), None]));
        assert!(!accepts(vec![Some(UNKNOWN), Some(ROCK)]));
        assert!(!accepts(vec![Some(4096)]));
    }
    #[test]
    fn project_only_sides_between_explicit_countdown_reports() {
        let project = |complete, reports| {
            Countdown {
                height: 2,
                width: 2,
                given: vec![Some(3), None, None, None],
                reports: Some(reports),
                complete,
            }
            .edges()
        };
        let full = vec![None, Some(2), Some(0), Some(1)];
        assert_eq!(
            project(true, full),
            Some(vec![(0, 0, true), (0, 1, false), (1, 0, true)])
        );
        let partial = vec![None, None, Some(0), Some(1)];
        assert_eq!(project(false, partial.clone()), Some(vec![(1, 0, true)]));
        assert_eq!(project(true, partial), None);
        assert_eq!(project(true, vec![None, Some(2), Some(2), Some(1)]), None);
        assert_eq!(
            project(true, vec![Some(0), Some(2), Some(0), Some(1)]),
            None
        );
        assert_eq!(project(true, vec![None, Some(2), Some(DOT), Some(1)]), None);
        assert_eq!(project(false, vec![None, Some(1)]), None);
    }
}
