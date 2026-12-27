pub(super) mod ants;
pub(super) mod balloon;
pub(crate) mod bombs;
pub(super) mod boxes;
pub(crate) mod curves;
pub(super) mod loops;
pub(super) mod numbered;
pub(super) mod pairs;
pub(super) mod pencils;
pub(super) mod sight;
pub(crate) mod slalom;
pub(super) mod special;
pub(super) mod terrain;
pub(super) mod walk;

use super::*;
use crate::graph::valid_graph;
use std::collections::BTreeSet;

pub(super) type Links = Vec<Vec<(usize, u8)>>;
pub(super) type Arrows = Vec<(usize, i64, isize, isize)>;

struct Lines {
    links: Links,
    active: Cells,
    groups: Vec<Cells>,
}

impl Lines {
    fn new(g: &Grid, links: Links, double: bool) -> Option<Self> {
        if links.len() != g.len() {
            return None;
        }
        for (i, row) in links.iter().enumerate() {
            if row.len() > 4 {
                return None;
            }
            for (k, &(j, w)) in row.iter().enumerate() {
                if w != 1 && !(double && w == 2)
                    || !g.adj[i].contains(&j)
                    || row[..k].iter().any(|&(a, _)| a == j)
                    || !links[j].contains(&(i, w))
                {
                    return None;
                }
            }
        }
        let active: Cells = g.all().filter(|&i| !links[i].is_empty()).collect();
        let groups = groups(&g.adj, active.iter().copied(), |i, j| {
            links[i].iter().any(|&(k, _)| k == j)
        });
        Some(Self {
            links,
            active,
            groups,
        })
    }
    fn straight(&self, g: &Grid, i: usize) -> bool {
        let &[(a, _), (b, _)] = self.links[i].as_slice() else {
            return false;
        };
        g.pos[a].0 == g.pos[b].0 || g.pos[a].1 == g.pos[b].1
    }
    fn first(&self, pred: impl Fn(usize, usize) -> bool) -> Violation {
        self.links
            .iter()
            .enumerate()
            .find(|(i, v)| pred(*i, v.len()))
            .map(|(i, _)| vec![i])
    }
}

pub(super) fn mashu(g: &Grid, r: &mut Report, links: Links, pearls: Option<Labels>) -> Option<()> {
    let p = Lines::new(g, links, false)?;
    r.add("checkLineExist", p.active.is_empty().then(Vec::new));
    r.add("checkLineBranch", p.first(|_, n| n > 2));
    r.add("checkLineCross", p.first(|_, n| n == 4));
    r.add("checkLineDeadend", p.first(|_, n| n == 1));
    r.add("checkLineOneLoop", p.groups.get(1).cloned());
    let Some(pearls) = pearls else {
        return Some(());
    };
    g.lookup(&pearls)?;
    let (mut white, mut black, mut extend, mut turn, mut missing) = (None, None, None, None, None);
    for (i, kind) in pearls {
        let here = &p.links[i];
        if here.is_empty() {
            missing.get_or_insert(vec![i]);
        }
        if here.len() != 2 {
            continue;
        }
        if kind == 1 {
            if !p.straight(g, i) {
                white.get_or_insert(vec![i]);
            }
            if here.iter().all(|&(j, _)| p.straight(g, j)) {
                turn.get_or_insert(vec![i]);
            }
        } else if kind == 2 {
            if p.straight(g, i) {
                black.get_or_insert(vec![i]);
            }
            if here
                .iter()
                .any(|&(j, _)| p.links[j].len() == 2 && !p.straight(g, j))
            {
                extend.get_or_insert(vec![i]);
            }
        } else {
            return None;
        }
    }
    r.add("checkWhitePearlStraight", white);
    r.add("checkBlackPearlTurn", black);
    r.add("checkBlackPearlExtend", extend);
    r.add("checkWhitePearlTurnNeighbor", turn);
    r.add("checkNoLinePearl", missing);
    Some(())
}

pub(super) fn hashikake(g: &Grid, r: &mut Report, links: Links, labels: Labels) -> Option<()> {
    let p = Lines::new(g, links, true)?;
    let values = g.lookup(&labels)?;
    let cross = p.first(|i, n| {
        values[i].is_none() && n > 0 && (!p.straight(g, i) || p.links[i][0].1 != p.links[i][1].1)
    });
    let bad = labels.iter().find_map(|&(i, n)| {
        let count: i64 = p.links[i].iter().map(|&(_, w)| i64::from(w)).sum();
        let ok = n == UNKNOWN || if n == -2 { count > 0 } else { count == n };
        (!ok).then_some(vec![i])
    });
    let active: Cells = g
        .all()
        .filter(|&i| !p.links[i].is_empty() || !matches!(values[i], None | Some(0 | UNKNOWN)))
        .collect();
    let connected = p.groups.len() == 1 && p.active.len() == active.len()
        || p.groups.is_empty() && active.len() == 1;
    r.add("checkCrossLine_hashikake", cross);
    r.add("checkNumberAndLine_hashikake", bad);
    r.add(
        "checkConnectObject_hashikake",
        (!connected || labels.is_empty()).then_some(active),
    );
    Some(())
}

pub(super) fn numlin(g: &Grid, r: &mut Report, links: Links, labels: Labels) -> Option<()> {
    let p = Lines::new(g, links, false)?;
    let values = g.lookup(&labels)?;
    r.add("checkLineExist_numlin", p.active.is_empty().then(Vec::new));
    r.add("checkLineBranch_numlin", p.first(|_, n| n == 3));
    r.add("checkLineCross_numlin", p.first(|_, n| n > 3));
    let (mut triple, mut different, mut disconnected) = (None, None, None);
    for cells in &p.groups {
        let ends: Cells = cells
            .iter()
            .copied()
            .filter(|&i| values[i].is_some())
            .collect();
        match ends.as_slice() {
            [] | [_] => {
                disconnected.get_or_insert_with(|| cells.clone());
            }
            &[i, j] => {
                if values[i] != values[j] {
                    different.get_or_insert(ends);
                }
            }
            _ => {
                triple.get_or_insert(ends);
            }
        }
    }
    r.add("checkTripleObject", triple);
    r.add("checkLinkSameNumber", different);
    r.add(
        "checkLineOverLetter",
        labels
            .iter()
            .find(|(i, _)| p.links[*i].len() > 1)
            .map(|&(i, _)| vec![i]),
    );
    r.add(
        "checkDeadendConnectLine",
        p.first(|i, n| n == 1 && values[i].is_none()),
    );
    r.add("checkDisconnectLine", disconnected);
    r.add(
        "checkNoLineObject",
        labels
            .iter()
            .find(|(i, _)| p.links[*i].is_empty())
            .map(|&(i, _)| vec![i]),
    );
    Some(())
}

/// Kurarin has a submitted route and a submitted shading. A shaded
/// square may not carry a line, every remaining square must carry two.
pub(super) fn white_loop(
    g: &Grid,
    checks: &mut Checks,
    links: Links,
    black: &[bool],
) -> Option<()> {
    let p = Lines::new(g, links, false)?;
    checks.check("fillLoopDegree", || {
        p.first(|i, n| n != if black[i] { 0 } else { 2 })
    });
    checks.check("fillLoopSingle", || match p.groups.as_slice() {
        [] => Some(vec![]),
        [_] => None,
        [_, other, ..] => Some(other.clone()),
    });
    Some(())
}

pub(super) fn simpleloop(g: &Grid, r: &mut Report, links: Links, skipped: Cells) -> Option<()> {
    let p = Lines::new(g, links, false)?;
    let skip = g.marked(&skipped)?;
    r.add("checkNoLine", p.first(|i, n| skip[i] == (n != 0)));
    Some(())
}

pub(super) fn ray_counts(g: &Grid, dark: &[bool]) -> Vec<[i64; 4]> {
    // Prefix counts avoid quadratic scans on long rows of clues.
    let mut counts = vec![[0i64; 4]; g.len()];
    for (axis, lines) in [&g.rows, &g.cols].into_iter().enumerate() {
        for line in lines {
            let total = line.iter().filter(|&&i| dark[i]).count() as i64;
            let mut before = 0;
            for &i in line {
                counts[i][axis * 2] = before;
                before += i64::from(dark[i]);
                counts[i][axis * 2 + 1] = total - before;
            }
        }
    }
    counts
}

// A clue sees every position to the edge, skipping holes. Unknown or
// undirected marks are not satisfied and do not impose a count.
pub(super) fn arrows(g: &Grid, r: &mut Report, dark: &[bool], arrows: &Arrows) -> Option<()> {
    let mut bad = None;
    let mut seen = vec![false; g.len()];
    let counts = ray_counts(g, dark);
    for &(i, n, dr, dc) in arrows {
        if std::mem::replace(seen.get_mut(i)?, true) {
            return None;
        }
        let slot = match (dr, dc) {
            (0, 0) => continue,
            (0, -1) => 0,
            (0, 1) => 1,
            (-1, 0) => 2,
            (1, 0) => 3,
            _ => return None,
        };
        if n == UNKNOWN {
            continue;
        }
        if counts[i][slot] == n {
            r.highlights.push(i);
        } else {
            bad.get_or_insert(vec![i]);
        }
    }
    r.add("checkArrowNumber", bad);
    Some(())
}

pub(super) fn yajilin(
    g: &Grid,
    r: &mut Report,
    links: Links,
    black: Cells,
    unused: Cells,
    clues: Arrows,
) -> Option<()> {
    let p = Lines::new(g, links, false)?;
    let dark = g.marked(&black)?;
    arrows(g, r, &dark, &clues)?;
    let order: Cells = unused
        .into_iter()
        .chain(clues.iter().map(|&(i, _, _, _)| i))
        .collect();
    let blocked = g.marked(&order)?;
    let on = order
        .iter()
        .find(|&&i| dark[i] || !p.links[i].is_empty())
        .or_else(|| black.iter().find(|&&i| !p.links[i].is_empty()));
    r.add("checkLineOnShadeCell", on.map(|&i| vec![i]));
    r.add("checkAdjacentShadeCell_yajilin", g.adjacent(&black, &dark));
    r.add(
        "checkEmptyCell_yajilin",
        p.first(|i, n| !blocked[i] && !dark[i] && n == 0),
    );
    r.add(
        "checkLineOneLoop_yajilin",
        (p.groups.len() != 1).then_some(p.active),
    );
    Some(())
}

/// Slitherlink accepts arbitrary polygons and uses real incidence instead
/// of the square lattice. Vertices, edges and cells have distinct scopes.
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct Slitherlink {
    vertices: Vec<Cells>,
    drawn: Cells,
    boundaries: Vec<Cells>,
    clues: Vec<Option<(usize, Option<i64>)>>,
}

pub(crate) fn slitherlink(input: Slitherlink) -> Option<Report> {
    edge_counts(input, false)
}

pub(crate) fn litherslink(input: Slitherlink) -> Option<Report> {
    edge_counts(input, true)
}

fn edge_counts(input: Slitherlink, forest: bool) -> Option<Report> {
    let Slitherlink {
        vertices,
        drawn,
        boundaries,
        clues,
    } = input;
    if !valid_graph(&vertices)
        || (!forest && vertices.iter().any(Vec::is_empty))
        || (forest && vertices.is_empty())
        || vertices.iter().map(Vec::len).sum::<usize>() != drawn.len() * 2
    {
        return None;
    }
    let edges: BTreeSet<_> = boundaries.iter().flatten().copied().collect();
    if drawn.iter().any(|i| !edges.contains(i)) {
        return None;
    }
    let present: BTreeSet<_> = drawn.iter().copied().collect();
    if present.len() != drawn.len() {
        return None;
    }
    let mut r = Report::default();
    let degree = |name, pred: fn(usize) -> bool| {
        let ids: Cells = vertices
            .iter()
            .enumerate()
            .filter(|(_, links)| pred(links.len()))
            .map(|(i, _)| i)
            .collect();
        (name, (!ids.is_empty()).then_some(ids))
    };
    let parts = groups(&vertices, 0..vertices.len(), |_, _| true);
    if forest {
        let (name, bad) = degree("litherDegree", |n| !matches!(n, 1 | 3 | 4));
        r.add(name, bad);
        r.test("litherSeparate", parts.len() >= 2);
        // In an undirected connected component a tree has n-1 edges.
        let cycle = parts.into_iter().find(|part| {
            part.iter().map(|&i| vertices[i].len()).sum::<usize>() != 2 * (part.len() - 1)
        });
        r.add("litherForest", cycle);
    } else {
        r.test("checkEdgeExist", !drawn.is_empty());
        for (name, bad) in [
            degree("checkEdgeBranch", |n| n == 3 || n > 4),
            degree("checkEdgeCross", |n| n == 4),
            degree("checkEdgeDeadend", |n| n == 1),
        ] {
            r.add(name, bad);
        }
        r.test("checkEdgeOneLoop", parts.len() <= 1);
    }
    let mut bad = None;
    let mut seen = BTreeSet::new();
    for entry in clues {
        let Some((i, expected)) = entry else {
            return (!forest).then_some(r);
        };
        if forest
            && (i >= boundaries.len()
                || !seen.insert(i)
                || expected.is_some_and(|n| !(0..=4).contains(&n)))
        {
            return None;
        }
        if let Some(n) = expected {
            let count = boundaries
                .get(i)?
                .iter()
                .filter(|id| present.contains(id))
                .count();
            if count as i64 != n {
                bad = Some(vec![i]);
                break;
            }
        }
    }
    r.add(
        if forest {
            "litherCounts"
        } else {
            "checkdir4BorderEdge"
        },
        bad,
    );
    Some(r)
}
