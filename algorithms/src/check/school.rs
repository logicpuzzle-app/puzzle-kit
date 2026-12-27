//! School Trip. The first cell of each *submitted* two-cell stroke
//! is its pillow. Never infer pairings from unshaded cells.
use super::*;
use crate::regions::Pair;

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(super) struct Input {
    black: Cells,
    pillars: Labels,
    beds: Vec<Pair>,
}

pub(super) fn evaluate(g: &Grid, r: &mut Report, input: Input) -> Option<()> {
    let Input {
        black,
        pillars,
        beds,
    } = input;
    if g.len() != g.h * g.w
        || beds.len() > 2 * g.len()
        || pillars.iter().any(|&(_, n)| !(UNKNOWN..=4).contains(&n))
    {
        return None;
    }
    let posts = g.lookup(&pillars)?;
    let dark = g.marked(&black)?;
    let mut pillow = vec![false; g.len()];
    let mut used: Vec<_> = posts.iter().map(Option::is_some).collect();
    for &i in &black {
        if std::mem::replace(&mut used[i], true) {
            return None;
        }
    }
    for &[head, foot] in &beds {
        if !g.adj.get(head)?.contains(&foot)
            || std::mem::replace(&mut used[head], true)
            || std::mem::replace(&mut used[foot], true)
        {
            return None;
        }
        pillow[head] = true;
    }
    r.add("bedCover", g.all().find(|&i| !used[i]).map(|i| vec![i]));
    r.add(
        "bedDirection",
        beds.iter()
            .find(|&&[head, foot]| g.pos[head].0 < g.pos[foot].0)
            .copied()
            .map(Vec::from),
    );
    r.add(
        "bedCount",
        pillars.iter().find_map(|&(i, n)| {
            let count = g.adj[i].iter().filter(|&&j| pillow[j]).count() as i64;
            (n != UNKNOWN && n != count).then_some(vec![i])
        }),
    );
    r.add(
        "bedAccess",
        beds.iter()
            .find(|pair| !pair.iter().any(|&i| g.adj[i].iter().any(|&j| dark[j])))
            .copied()
            .map(Vec::from),
    );
    r.add(
        "bedPassage",
        if black.is_empty() {
            Some(vec![])
        } else {
            g.components(black).get(1).cloned()
        },
    );
    r.add("bedSquare", g.square(g.all(), &dark, true, false));
    Some(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn check(g: &Grid, black: &[usize], pillars: &[(usize, i64)], beds: &[Pair]) -> Option<Report> {
        let mut report = Report::default();
        evaluate(
            g,
            &mut report,
            Input {
                black: black.to_vec(),
                pillars: pillars.to_vec(),
                beds: beds.to_vec(),
            },
        )?;
        Some(report)
    }

    #[test]
    fn adjacent_beds_keep_the_submitted_head_and_foot() {
        let g = grid(2, 3);
        let r = check(&g, &[0, 3], &[], &[[1, 2], [5, 4]]).unwrap();
        assert!(r.checks.values().all(|c| c.ok));
        let r = check(&g, &[0, 3], &[], &[[4, 1], [5, 2]]).unwrap();
        assert!(r.checks["bedDirection"].ok);
        assert_eq!(r.checks["bedAccess"].elements, Some(vec![5, 2]));
        let r = check(&g, &[0, 3], &[], &[[1, 4]]).unwrap();
        assert!(!r.checks["bedDirection"].ok);
        assert!(!r.checks["bedCover"].ok);
    }

    #[test]
    fn only_orthogonally_adjacent_pillows_count() {
        let g = grid(2, 2);
        for (n, ok) in [(1, true), (0, false), (-1, true), (4, false)] {
            let r = check(&g, &[1], &[(0, n)], &[[2, 3]]).unwrap();
            assert_eq!(r.checks["bedCount"].ok, ok);
        }
        let r = check(&g, &[1], &[(0, 0)], &[[3, 2]]).unwrap();
        assert!(r.checks.values().all(|c| c.ok));
        let r = check(&g, &[1], &[(0, 1)], &[[3, 2]]).unwrap();
        assert_eq!(r.checks["bedCount"].elements, Some(vec![0]));
    }

    #[test]
    fn passage_is_one_connected_set_without_a_square() {
        let g = grid(2, 2);
        let r = check(&g, &[0, 1, 2, 3], &[], &[]).unwrap();
        assert!(r.checks["bedPassage"].ok);
        assert!(!r.checks["bedSquare"].ok);
        let r = check(&g, &[0, 3], &[(1, 0), (2, 0)], &[]).unwrap();
        assert!(!r.checks["bedPassage"].ok);
        assert!(r.checks["bedSquare"].ok);
        assert!(!check(&g, &[], &[], &[]).unwrap().checks["bedPassage"].ok);
    }

    #[test]
    fn ambiguity_and_invalid_slots_fail_closed() {
        let g = grid(2, 2);
        for beds in [
            &[[0, 3]][..],
            &[[0, 4]],
            &[[0, 0]],
            &[[2, 3], [3, 2]],
            &[[1, 3], [0, 1]],
        ] {
            assert!(check(&g, &[], &[], beds).is_none());
        }
        assert!(check(&g, &[0], &[], &[[1, 0]]).is_none());
        assert!(check(&g, &[], &[(3, 0)], &[[1, 3]]).is_none());
        assert!(check(&g, &[1], &[(1, 1)], &[]).is_none());
        assert!(check(&g, &[], &[(1, 5)], &[]).is_none());
        assert!(check(&g, &[], &[(1, 1), (1, 0)], &[]).is_none());
    }
}
