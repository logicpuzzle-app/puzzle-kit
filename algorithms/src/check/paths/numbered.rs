//! Submitted cell-center strokes only. The public solver-kit SDK handles search.
use super::*;

pub(in crate::check) fn nuriloop(
    g: &Grid,
    r: &mut Report,
    paths: Links,
    labels: Labels,
) -> Option<()> {
    let p = Lines::new(g, paths, false)?;
    let given = g.lookup(&labels)?;
    if labels.iter().any(|&(_, n)| n != UNKNOWN && n <= 0) {
        return None;
    }
    let bad = p
        .first(|_, n| n != 0 && n != 2)
        .or_else(|| (p.groups.len() != 1).then(|| p.active.clone()));
    r.add("nuriCycle", bad);
    r.add("nuriAvoid", p.first(|i, n| n != 0 && given[i].is_some()));
    let mut numbers = None;
    let mut area = None;
    for region in g.components(g.all().filter(|&i| p.links[i].is_empty())) {
        let mut marks = region.iter().filter_map(|&i| given[i]);
        match (marks.next(), marks.next()) {
            (Some(n), None) => {
                if n != UNKNOWN && n != region.len() as i64 && area.is_none() {
                    area = Some(region);
                }
            }
            _ => {
                if numbers.is_none() {
                    numbers = Some(region);
                }
            }
        }
    }
    r.add("nuriRegions", numbers);
    r.add("nuriAreas", area);
    Some(())
}

pub(in crate::check) fn keywest(
    g: &Grid,
    r: &mut Report,
    paths: Links,
    given: Labels,
    entries: Labels,
) -> Option<()> {
    let p = Lines::new(g, paths, false)?;
    let fixed = g.lookup(&given)?;
    let digits = g.lookup(&entries)?;
    if given
        .iter()
        .chain(&entries)
        .any(|&(_, n)| !(0..=4).contains(&n))
        || entries.iter().any(|&(i, _)| fixed[i].is_some())
    {
        return None;
    }
    let value = |i: usize| fixed[i].or(digits[i]);
    r.add(
        "westNumbers",
        g.all().find(|&i| value(i).is_none()).map(|i| vec![i]),
    );
    r.add(
        "westBridges",
        p.first(|i, degree| value(i).is_some_and(|n| n != degree as i64)),
    );
    let pair = g.all().find_map(|i| {
        let n = value(i)?;
        g.adj[i]
            .iter()
            .find(|&&j| value(j) == Some(n))
            .map(|&j| vec![i, j])
    });
    r.add("westDifferent", pair);
    // An isolated island with a zero does not belong to the bridge network.
    r.add("westConnected", p.groups.get(1).cloned());
    Some(())
}

#[cfg(test)]
mod tests {
    use super::*;
    fn links(size: usize, edges: &[[usize; 2]]) -> Links {
        let mut paths = vec![Vec::new(); size];
        for &[a, b] in edges {
            paths[a].push((b, 1));
            paths[b].push((a, 1));
        }
        paths
    }
    #[test]
    fn area_excludes_the_loop_and_unknowns_still_count() {
        let g = grid(3, 3);
        let sides = [
            [0, 1],
            [1, 2],
            [2, 5],
            [5, 8],
            [8, 7],
            [7, 6],
            [6, 3],
            [3, 0],
        ];
        let check = |labels| {
            let mut r = Report::default();
            nuriloop(&g, &mut r, links(9, &sides), labels).unwrap();
            r
        };
        for n in [1, UNKNOWN] {
            assert!(check(vec![(4, n)]).checks.values().all(|c| c.ok));
        }
        assert!(!check(vec![(4, 2)]).checks["nuriAreas"].ok);
        assert!(!check(vec![]).checks["nuriRegions"].ok);
        assert!(!check(vec![(0, 1)]).checks["nuriAvoid"].ok);
        let mut r = Report::default();
        nuriloop(&g, &mut r, links(9, &sides[1..]), vec![(4, 1)]).unwrap();
        assert!(!r.checks["nuriCycle"].ok);
        assert!(nuriloop(&g, &mut r, links(9, &sides), vec![(4, 2), (4, 1)]).is_none());
    }
    #[test]
    fn west_counts_each_side_once_and_exempts_isolated_zeros() {
        let check = |n, edges: &[[usize; 2]], fixed, entries| {
            let mut r = Report::default();
            keywest(&grid(1, n), &mut r, links(n, edges), fixed, entries)?;
            Some(r)
        };
        let entries = vec![(0, 1), (1, 2), (2, 1), (3, 0)];
        let bridges = [[0, 1], [1, 2]];
        assert!(
            check(4, &bridges, vec![], entries.clone())
                .unwrap()
                .checks
                .values()
                .all(|c| c.ok)
        );
        assert!(
            !check(4, &bridges, vec![], entries[..3].to_vec())
                .unwrap()
                .checks["westNumbers"]
                .ok
        );
        assert!(
            !check(4, &bridges, vec![(3, 1)], entries[..3].to_vec())
                .unwrap()
                .checks["westBridges"]
                .ok
        );
        assert!(
            !check(4, &bridges, vec![(3, 1)], entries[..3].to_vec())
                .unwrap()
                .checks["westDifferent"]
                .ok
        );
        assert!(
            !check(4, &[[0, 1], [2, 3]], vec![], entries.clone())
                .unwrap()
                .checks["westConnected"]
                .ok
        );
        assert!(check(4, &bridges, vec![(1, 2)], entries).is_none());
        assert!(
            check(1, &[], vec![], vec![(0, 0)])
                .unwrap()
                .checks
                .values()
                .all(|c| c.ok)
        );
    }
}

#[cfg(test)]
#[test]
fn litherslink_is_a_collection_of_trees_on_all_vertices() {
    let check = |vertices: Vec<Cells>, drawn, clues| {
        litherslink(Slitherlink {
            vertices,
            drawn,
            boundaries: vec![vec![0, 1, 2, 3], vec![1, 4, 5, 6]],
            clues,
        })
    };
    let edges = vec![vec![3], vec![4], vec![5], vec![0], vec![1], vec![2]];
    let ok = check(
        edges.clone(),
        vec![0, 1, 4],
        vec![Some((0, Some(2))), Some((1, None))],
    )
    .unwrap();
    assert!(ok.checks.values().all(|c| c.ok));
    assert!(
        !check(edges.clone(), vec![0, 1, 4], vec![Some((1, Some(1)))])
            .unwrap()
            .checks["litherCounts"]
            .ok
    );
    let mut isolated = edges;
    isolated.push(vec![]);
    assert!(!check(isolated, vec![0, 1, 4], vec![]).unwrap().checks["litherDegree"].ok);
    let tree = check(
        vec![vec![1, 2, 3], vec![0], vec![0], vec![0]],
        vec![0, 1, 2],
        vec![],
    )
    .unwrap();
    assert!(!tree.checks["litherSeparate"].ok && tree.checks["litherDegree"].ok);
    let cycle = check(
        vec![
            vec![1, 3],
            vec![0, 2],
            vec![1, 3],
            vec![2, 0],
            vec![5],
            vec![4],
        ],
        vec![0, 1, 2, 3, 4],
        vec![],
    )
    .unwrap();
    assert!(!cycle.checks["litherForest"].ok);
}
