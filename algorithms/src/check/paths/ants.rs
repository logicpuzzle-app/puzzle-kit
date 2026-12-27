//! Inspect only submitted paths and ranks. No moves or unknown ranks
//! are inferred. An untouched start is itself the last square.
use super::*;

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(in crate::check) struct Input {
    paths: Links,
    walls: Vec<[usize; 2]>,
    given: Labels,
    entries: Labels,
}

pub(in crate::check) fn evaluate(g: &Grid, r: &mut Report, input: Input) -> Option<()> {
    let lines = Lines::new(g, input.paths, false)?;
    let starts = g.lookup(&input.given)?;
    let entered = g.lookup(&input.entries)?;
    if input
        .given
        .iter()
        .any(|&(_, n)| n != UNKNOWN && !(1..=4095).contains(&n))
        || input.entries.iter().any(|&(_, n)| !(1..=4095).contains(&n))
    {
        return None;
    }
    let mut cuts = BTreeSet::new();
    let mut crossed = None;
    for [a, b] in input.walls {
        if !g.adj.get(a)?.contains(&b) || !cuts.insert((a.min(b), a.max(b))) {
            return None;
        }
        if lines.links[a].contains(&(b, 1)) {
            crossed.get_or_insert(vec![a, b]);
        }
    }
    r.add("antWalls", crossed);

    let mut ends = starts.clone();
    let mut broken = None;
    for path in &lines.groups {
        let mut origin = None;
        let mut target = None;
        let valid = path
            .iter()
            .all(|&i| match (lines.links[i].len(), starts[i]) {
                (1, Some(n)) => origin.replace((i, n)).is_none(),
                (1, None) => target.replace(i).is_none(),
                (2, None) => true,
                _ => false,
            });
        if let (true, Some((from, n)), Some(to)) = (valid, origin, target) {
            ends[from] = None;
            ends[to] = Some(n);
        } else {
            broken.get_or_insert_with(|| path.clone());
        }
    }
    let connected = broken.is_none();
    r.add("antPaths", broken);

    // Return the actual endpoint slots so a player can see a moved
    // number without entering it twice. Do not allocate board IDs.
    let (mut wrong, mut missing) = (None, None);
    for i in g.all() {
        if let Some(n) = ends[i]
            && (starts[i].is_none() || n == UNKNOWN)
        {
            r.arrivals.push((i, n));
        }
        match (ends[i], entered[i]) {
            (Some(UNKNOWN), Some(n)) => ends[i] = Some(n),
            (Some(UNKNOWN), None) => {
                missing.get_or_insert(vec![i]);
            }
            (Some(n), Some(m)) if starts[i].is_none() && n == m => {}
            (_, Some(_)) => {
                wrong.get_or_insert(vec![i]);
            }
            (_, None) => {}
        }
    }
    r.add("antLabels", wrong);
    r.add("antMissing", missing);

    // A file of ants uses final cell adjacency, even across a wall.
    // The order is the one on the board, not the order of traversal.
    let (mut ranks, mut order) = (None, None);
    if connected {
        for file in g.components(g.all().filter(|&i| ends[i].is_some())) {
            let mut by_rank = vec![None; file.len()];
            for &i in &file {
                let n = ends[i]?;
                if n == UNKNOWN {
                    continue;
                }
                let Some(slot) = by_rank.get_mut(n as usize - 1) else {
                    ranks.get_or_insert_with(|| file.clone());
                    break;
                };
                if let Some(other) = slot.replace(i) {
                    ranks.get_or_insert(vec![other, i]);
                    break;
                }
            }
            for pair in by_rank.windows(2) {
                if let [Some(a), Some(b)] = *pair
                    && !g.adj[a].contains(&b)
                {
                    order.get_or_insert(vec![a, b]);
                    break;
                }
            }
        }
    }
    r.add("antRanks", ranks);
    r.add("antOrder", order);
    Some(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample(given: Labels, edges: &[(usize, usize)]) -> Input {
        let mut paths = vec![vec![]; 6];
        for &(a, b) in edges {
            paths[a].push((b, 1));
            paths[b].push((a, 1));
        }
        Input {
            paths,
            given,
            entries: vec![],
            walls: vec![],
        }
    }
    fn check(input: Input) -> Option<Report> {
        let mut r = Report::default();
        evaluate(&grid(2, 3), &mut r, input)?;
        Some(r)
    }

    #[test]
    fn turns_stationary_ants_and_separate_files() {
        let mut a = sample(vec![(0, 1), (5, 2), (2, 3)], &[(0, 1), (1, 4)]);
        a.walls.push([4, 5]);
        let r = check(a).unwrap();
        assert!(r.checks.values().all(|c| c.ok));
        assert_eq!(r.arrivals, vec![(4, 1)]);
        let a = sample(vec![(0, 1), (1, 2), (5, 1)], &[]);
        assert!(check(a).unwrap().checks.values().all(|c| c.ok));
    }

    #[test]
    fn no_crossings_shared_start_or_unanchored_strokes() {
        for edges in [
            vec![(1, 2)],
            vec![(0, 1), (1, 2), (1, 4)],
            vec![(0, 1), (0, 3)],
            vec![(1, 2), (2, 5), (5, 4), (4, 1)],
        ] {
            assert!(!check(sample(vec![(0, 1)], &edges)).unwrap().checks["antPaths"].ok);
        }
        assert!(
            !check(sample(vec![(0, 1), (1, 2)], &[(0, 1)]))
                .unwrap()
                .checks["antPaths"]
                .ok
        );
        let mut a = sample(vec![(0, 1)], &[(0, 3)]);
        a.walls.push([3, 0]);
        assert!(!check(a).unwrap().checks["antWalls"].ok);
    }

    #[test]
    fn only_explicit_labels_fill_unknown_ranks() {
        let make = || sample(vec![(0, UNKNOWN), (1, 2), (5, UNKNOWN)], &[(0, 3)]);
        assert!(!check(make()).unwrap().checks["antMissing"].ok);
        let mut a = make();
        a.entries = vec![(3, 1), (5, 1)];
        assert!(!check(a).unwrap().checks["antRanks"].ok);
        let mut a = sample(vec![(0, UNKNOWN), (1, 2), (5, UNKNOWN)], &[]);
        a.entries = vec![(0, 1), (5, 1)];
        assert!(check(a).unwrap().checks.values().all(|c| c.ok));
        let mut a = sample(vec![(3, UNKNOWN), (1, 2)], &[(3, 0)]);
        a.entries = vec![(0, 1)];
        assert!(check(a).unwrap().checks.values().all(|c| c.ok));
        for entry in [(1, 2), (0, 1), (3, 2), (5, 3)] {
            let mut a = sample(vec![(0, 1), (1, 2)], &[(0, 3)]);
            a.entries.push(entry);
            assert!(!check(a).unwrap().checks["antLabels"].ok);
        }
    }

    #[test]
    fn rank_order_and_reference_integrity() {
        let a = sample(vec![(0, 1), (1, 3), (2, 2)], &[]);
        assert!(!check(a).unwrap().checks["antOrder"].ok);
        for given in [vec![(0, 2)], vec![(0, 1), (1, 1)]] {
            assert!(!check(sample(given, &[])).unwrap().checks["antRanks"].ok);
        }
        for given in [
            vec![(0, 0)],
            vec![(6, 1)],
            vec![(1, 2), (1, 2)],
            vec![(0, -2)],
        ] {
            assert!(check(sample(given, &[])).is_none());
        }
        for walls in [vec![[0, 2]], vec![[6, 3]], vec![[0, 1], [1, 0]]] {
            let mut a = sample(vec![], &[]);
            a.walls = walls;
            assert!(check(a).is_none());
        }
    }
}
