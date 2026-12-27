//! Inspect only the paths in a submitted answer. Neither rule chooses
//! a route, makes a move or produces any answer annotations.
use super::*;

fn ordered(p: &Lines, start: usize, len: usize) -> Option<Cells> {
    let mut path = Vec::with_capacity(len);
    let mut at = start;
    loop {
        let mut next = p.links[at]
            .iter()
            .map(|&(j, _)| j)
            .filter(|j| Some(j) != path.last());
        let step = next.next();
        if next.next().is_some() || path.len() >= len {
            return None;
        }
        path.push(at);
        match step {
            Some(j) => at = j,
            None => return (path.len() == len).then_some(path),
        }
    }
}

const EITHER: i64 = -1;
const UP: i64 = -2;
const DOWN: i64 = -3;

// After each clue the possible floors are an interval, possibly
// excluding one point. A directed move uses only one extreme. An
// undirected move excludes the old floor only if it was forced.
#[derive(Clone, Copy)]
struct Floors {
    low: i64,
    high: i64,
    excluded: Option<i64>,
}

impl Floors {
    fn range(low: i64, high: i64, excluded: Option<i64>) -> Option<Self> {
        let low = low + i64::from(excluded == Some(low));
        let high = high - i64::from(excluded == Some(high));
        (low <= high).then_some(Self {
            low,
            high,
            excluded,
        })
    }
    fn follow(self, n: i64, ceiling: i64) -> Option<Self> {
        match n {
            UP => Self::range(self.low + 1, ceiling, None),
            DOWN => Self::range(1, self.high - 1, None),
            EITHER => Self::range(1, ceiling, (self.low == self.high).then_some(self.low)),
            floor => (self.low <= floor && floor <= self.high && self.excluded != Some(floor))
                .then_some(Self {
                    low: floor,
                    high: floor,
                    excluded: None,
                }),
        }
    }
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(in crate::check) struct Building {
    paths: Links,
    start: Cells,
    goal: Cells,
    labels: Labels,
    unlimited: bool,
}

pub(in crate::check) fn building(g: &Grid, r: &mut Report, input: Building) -> Option<()> {
    let Building {
        paths,
        start,
        goal,
        labels,
        unlimited,
    } = input;
    let p = Lines::new(g, paths, false)?;
    let marks = g.lookup(&labels)?;
    let first = g.marked(&start)?;
    let last = g.marked(&goal)?;
    if g.len() != g.w * g.h
        || labels.iter().any(|&(i, n)| {
            !matches!(n, EITHER | UP | DOWN | 1..=4094) || n < 0 && (first[i] || last[i])
        })
    {
        return None;
    }
    let endpoints = start.len() == 1 && goal.len() == 1 && start != goal;
    r.add(
        "floorEnds",
        (!endpoints).then(|| [start.as_slice(), goal.as_slice()].concat()),
    );
    let bad = p
        .first(|i, n| {
            if first[i] || last[i] {
                n != 1
            } else {
                n != 0 && n != 2
            }
        })
        .or_else(|| (p.groups.len() > 1).then(|| p.groups[1].clone()));
    let missing = p.first(|i, n| n == 0 && marks[i].is_some());
    let ready = endpoints && bad.is_none() && missing.is_none();
    r.add("floorPath", bad);
    r.add("floorVisit", missing);
    let highest = labels.iter().map(|&(_, n)| n).filter(|&n| n > 0).max();
    r.test("floorLimit", unlimited || highest.is_some());
    let mut conflict = None;
    if ready && (unlimited || highest.is_some()) {
        let path = ordered(&p, start[0], p.active.len())?;
        if path.last() != goal.first() {
            return None;
        }
        // Above the largest given, at most one additional floor per
        // elevator can be necessary. This also covers an unbounded walk
        // with no printed floor at all.
        let ceiling = highest.unwrap_or(1)
            + if unlimited {
                labels.iter().filter(|(_, n)| *n < 0).count() as i64
            } else {
                0
            };
        let mut floors = Floors::range(1, ceiling, None)?;
        let mut prev = start[0];
        for i in path {
            let Some(n) = marks[i] else {
                continue;
            };
            let Some(next) = floors.follow(n, ceiling) else {
                conflict = Some(if i == prev { vec![i] } else { vec![prev, i] });
                break;
            };
            floors = next;
            prev = i;
        }
    }
    r.add("floorChange", conflict);
    Some(())
}

// The end of a stroke may be a turn, but need not be. Compare the
// forced landing offsets with every turn and every wet landing site.
fn fits(g: &Grid, path: &[usize], water: &[bool], label: i64) -> bool {
    let len = path.len() - 1;
    let turns: Cells = path
        .windows(3)
        .enumerate()
        .filter_map(|(i, s)| {
            let (y, x) = g.pos[s[0]];
            let (v, u) = g.pos[s[2]];
            (x != u && y != v).then_some(i + 1)
        })
        .collect();
    let check = |mut step: usize| {
        let mut offset = 0;
        let mut turn = 0;
        while offset < len {
            if step == 0 || step > len - offset {
                return false;
            }
            offset += step;
            if water[path[offset]] {
                return false;
            }
            if let Some(&bend) = turns.get(turn) {
                if bend < offset {
                    return false;
                }
                if bend == offset {
                    turn += 1;
                }
            }
            step -= 1;
        }
        true
    };
    if label > 0 {
        return !water[path[0]] && check(label as usize);
    }
    // For a blank ball, the submitted length L fixes the first distance
    // for each possible stroke count k: 2L = k (2d - k + 1).
    let len = len as u64;
    let mut k = turns.len() as u64 + 1;
    while k * (k + 1) <= 2 * len {
        let numerator = 2 * len + k * (k - 1);
        if numerator.is_multiple_of(2 * k) && check((numerator / (2 * k)) as usize) {
            return true;
        }
        k += 1;
    }
    false
}

pub(in crate::check) fn golf(
    g: &Grid,
    r: &mut Report,
    paths: Links,
    labels: Labels,
    water: Cells,
) -> Option<()> {
    let p = Lines::new(g, paths, false)?;
    let marks = g.lookup(&labels)?;
    let wet = g.marked(&water)?;
    if g.len() != g.h * g.w || labels.iter().any(|&(_, n)| !(UNKNOWN..=4095).contains(&n)) {
        return None;
    }
    let balls = |i: usize| marks[i].is_some_and(|n| n != 0);
    let holes = |i: usize| marks[i] == Some(0);
    r.test(
        "golfBalls",
        g.all().any(balls)
            && g.all().filter(|&i| balls(i)).count() == g.all().filter(|&i| holes(i)).count(),
    );
    let degree = p.first(|i, n| {
        if marks[i].is_some() {
            n != 1
        } else {
            n != 0 && n != 2
        }
    });
    let mut pairs = None;
    let mut invalid = None;
    if degree.is_none() {
        for group in &p.groups {
            let Some(&start) = group.iter().find(|&&i| balls(i)) else {
                pairs.get_or_insert_with(|| group.clone());
                continue;
            };
            let path = ordered(&p, start, group.len())?;
            if !holes(*path.last()?) {
                pairs.get_or_insert(path);
            } else if !fits(g, &path, &wet, marks[start]?) {
                invalid.get_or_insert(path);
            }
        }
    }
    r.add("golfPath", degree.or(pairs));
    r.add("golfStrokes", invalid);
    Some(())
}

#[cfg(test)]
mod tests {
    use super::*;
    fn links(n: usize, route: &[usize]) -> Links {
        let mut p = vec![vec![]; n];
        for w in route.windows(2) {
            p[w[0]].push((w[1], 1));
            p[w[1]].push((w[0], 1));
        }
        p
    }
    fn walk(values: &[i64], unlimited: bool) -> Report {
        let n = values.len();
        let mut r = Report::default();
        let labels = values
            .iter()
            .enumerate()
            .filter_map(|(i, &v)| (v != 0).then_some((i, v)))
            .collect();
        let paths = links(n, &(0..n).collect::<Cells>());
        building(
            &grid(1, n),
            &mut r,
            Building {
                paths,
                start: vec![0],
                goal: vec![n - 1],
                labels,
                unlimited,
            },
        )
        .unwrap();
        r
    }
    #[test]
    fn a_lift_always_moves_and_repeated_numbers_keep_the_same_floor() {
        for values in [
            &[1, UP, 3, 3, DOWN, 1][..],
            &[1, 0, EITHER, 3, 0],
            &[1, EITHER, EITHER, 1, UP, 3],
            &[5, DOWN, DOWN, 1],
        ] {
            assert!(walk(values, false).checks.values().all(|c| c.ok));
        }
        for values in [
            &[2, 0, 1][..],
            &[1, DOWN, 2],
            &[2, UP, 2],
            &[2, EITHER, 2],
            &[3, DOWN, DOWN, 2],
            &[2, EITHER, 0, 2, UP, 3],
        ] {
            assert!(!walk(values, false).checks["floorChange"].ok);
        }
    }
    #[test]
    fn ceiling_is_part_of_the_problem() {
        let path = [1, UP, UP, DOWN, 1];
        assert!(!walk(&path, false).checks["floorChange"].ok);
        assert!(walk(&path, true).checks.values().all(|c| c.ok));
        assert!(walk(&[0, EITHER, 0], true).checks.values().all(|c| c.ok));
        assert!(!walk(&[0, EITHER, 0], false).checks["floorLimit"].ok);
        assert!(!walk(&[1, EITHER, 1], true).checks["floorChange"].ok);
    }
    #[test]
    fn no_extra_cycles_missing_endpoints_or_ignored_hints() {
        let mut r = Report::default();
        let input = |start: Cells, labels: Labels| Building {
            paths: links(6, &[0, 1, 2]),
            start,
            goal: vec![2],
            labels,
            unlimited: true,
        };
        building(&grid(2, 3), &mut r, input(vec![0], vec![(5, 1)])).unwrap();
        assert!(!r.checks["floorVisit"].ok);
        building(&grid(2, 3), &mut r, input(vec![0, 1], vec![])).unwrap();
        assert!(!r.checks["floorEnds"].ok);
        let mut extra = input(vec![0], vec![]);
        extra.paths = links(6, &[0, 1]);
        extra.goal = vec![1];
        let ring = links(6, &[2, 3, 5, 4, 2]);
        extra.paths[2..].clone_from_slice(&ring[2..]);
        building(&grid(3, 2), &mut r, extra).unwrap();
        assert!(!r.checks["floorPath"].ok);
        for labels in [
            vec![(0, UP)],
            vec![(1, 0)],
            vec![(4, 1), (4, 1)],
            vec![(6, 1)],
        ] {
            assert!(building(&grid(2, 3), &mut r, input(vec![0], labels)).is_none());
        }
    }
    #[test]
    fn straight_strokes_may_continue_across_water_but_cannot_land_there() {
        let g = grid(1, 7);
        let line = [0, 1, 2, 3, 4, 5, 6];
        let course = |n: i64, water: Cells| fits(&g, &line, &g.marked(&water).unwrap(), n);
        assert!(course(3, vec![1, 2, 4]));
        assert!(!course(3, vec![3]));
        assert!(!course(3, vec![5]));
        assert!(!course(3, vec![0]));
        assert!(!course(2, vec![]));
        assert!(course(6, vec![3, 5]));
        assert!(course(UNKNOWN, vec![3, 5]));
        assert!(!course(UNKNOWN, vec![6]));
    }
    #[test]
    fn a_turn_must_finish_a_stroke() {
        let g = grid(3, 4);
        let route = [0, 1, 2, 3, 7, 11];
        let wet = vec![false; 12];
        assert!(fits(&g, &route, &wet, 3));
        assert!(fits(&g, &route, &wet, UNKNOWN));
        assert!(!fits(&g, &route, &wet, 5));
        assert!(!fits(&g, &route, &g.marked(&[3]).unwrap(), UNKNOWN));
        assert!(!fits(&g, &[1, 2, 3, 7, 11], &wet, UNKNOWN));
    }
    #[test]
    fn each_course_has_one_ball_and_one_hole() {
        let mut r = Report::default();
        let layout = || links(4, &[0, 1, 3]);
        let g = grid(2, 2);
        golf(&g, &mut r, layout(), vec![(0, 2), (3, 0)], vec![]).unwrap();
        assert!(!r.checks["golfStrokes"].ok);
        golf(&g, &mut r, layout(), vec![(0, 1), (1, 0), (3, 0)], vec![]).unwrap();
        assert!(!r.checks["golfPath"].ok);
        let pairs = vec![vec![(1, 1)], vec![(0, 1)], vec![(3, 1)], vec![(2, 1)]];
        golf(
            &g,
            &mut r,
            pairs.clone(),
            vec![(0, 1), (1, 0), (2, UNKNOWN), (3, 0)],
            vec![],
        )
        .unwrap();
        assert!(r.checks.values().all(|c| c.ok));
        golf(
            &g,
            &mut r,
            pairs,
            vec![(0, 1), (1, 1), (2, 0), (3, 0)],
            vec![],
        )
        .unwrap();
        assert!(!r.checks["golfPath"].ok);
        assert!(golf(&g, &mut r, layout(), vec![(0, -2)], vec![]).is_none());
        assert!(golf(&g, &mut r, layout(), vec![], vec![4]).is_none());
    }
}
