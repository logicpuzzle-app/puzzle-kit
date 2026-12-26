//! Check terrain and number rules on an already drawn set of center lines.
//! A crossing on ice has two strands. A used energy cell is a junction.
use super::loops::{Shape, side, strands};
use super::*;
use crate::regions::Pair;

#[cfg(test)]
mod tests;

#[derive(Deserialize, PartialEq, Eq, Copy, Clone)]
#[serde(rename_all = "lowercase")]
enum Kind {
    Barns,
    Icewalk,
    Energywalk,
    Geradeweg,
    Koburin,
    Ringring,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(in crate::check) struct Input {
    kind: Kind,
    paths: Links,
    #[serde(default)]
    marks: Cells,
    #[serde(default)]
    labels: Labels,
    #[serde(default)]
    borders: Vec<Pair>,
    #[serde(default)]
    black: Cells,
    checks: BTreeSet<String>,
}

pub(in crate::check) fn evaluate(g: &Grid, report: &mut Report, input: Input) -> Option<()> {
    use Kind::*;
    let kind = input.kind;
    if g.len() != g.h * g.w
        || (kind != Barns && !input.borders.is_empty())
        || (kind != Koburin && !input.black.is_empty())
        || (matches!(kind, Barns | Ringring) && !input.labels.is_empty())
        || (matches!(kind, Geradeweg | Koburin) && !input.marks.is_empty())
    {
        return None;
    }
    let p = Lines::new(g, input.paths, false)?;
    let marks = g.marked(&input.marks)?;
    let black = g.marked(&input.black)?;
    let values = g.lookup(&input.labels)?;
    let max = if kind == Koburin { 4 } else { 1_048_576 };
    if input
        .labels
        .iter()
        .any(|&(_, n)| !(UNKNOWN..=max).contains(&n))
    {
        return None;
    }
    let mut walls = BTreeSet::new();
    for &[i, j] in &input.borders {
        if !g.adj.get(i)?.contains(&j) || !walls.insert(side(i, j)) {
            return None;
        }
    }
    let mut c = Checks {
        report,
        selected: input.checks,
    };
    if matches!(kind, Barns | Icewalk | Geradeweg | Koburin) {
        c.check("terrainCycle", || {
            if !matches!(kind, Barns | Icewalk)
                && let Some(i) = p.first(|_, d| d > 2)
            {
                return Some(i);
            }
            strands(g, &p, Shape::Single)
        });
    }
    if matches!(kind, Barns | Icewalk) {
        c.check("terrainIce", || {
            p.first(|i, d| {
                if marks[i] {
                    d == 2 && !p.straight(g, i)
                } else {
                    d > 2
                }
            })
        });
    }
    if matches!(kind, Barns | Ringring | Koburin) {
        c.check("terrainCover", || {
            p.first(|i, d| {
                let blocked = match kind {
                    Koburin => values[i].is_some() || black[i],
                    Ringring => marks[i],
                    _ => false,
                };
                (d == 0) != blocked
            })
        });
    }
    if matches!(kind, Icewalk | Energywalk | Geradeweg) {
        c.check("terrainVisit", || {
            p.first(|i, d| values[i].is_some() && d == 0)
        });
    }
    if matches!(kind, Icewalk | Energywalk) {
        c.check("terrainLength", || lengths(g, &p, &marks, &values));
    }
    match kind {
        Barns => c.check("terrainWalls", || {
            input
                .borders
                .iter()
                .find(|&&[i, j]| p.links[i].contains(&(j, 1)))
                .copied()
                .map(Vec::from)
        }),
        Ringring => c.check("terrainBoxes", || strands(g, &p, Shape::Rectangles)),
        Energywalk => {
            c.check("terrainNetwork", || {
                if p.active.is_empty() {
                    return Some(vec![]);
                }
                p.first(|i, d| d > 0 && (d < 2 || d != if marks[i] { g.adj[i].len() } else { 2 }))
                    .or_else(|| p.groups.get(1).cloned())
            });
            c.check("terrainReturn", || returns(g, &p, &marks));
        }
        Geradeweg => c.check("terrainMeasure", || measure(g, &p, &input.labels)),
        Koburin => {
            c.check("terrainBlack", || {
                input.black.iter().find_map(|&i| {
                    if values[i].is_some() {
                        return Some(vec![i]);
                    }
                    g.adj[i].iter().find(|&&j| black[j]).map(|&j| vec![i, j])
                })
            });
            c.check("terrainAdjacent", || {
                input.labels.iter().find_map(|&(i, n)| {
                    (n != UNKNOWN && g.adj[i].iter().filter(|&&j| black[j]).count() as i64 != n)
                        .then_some(vec![i])
                })
            });
        }
        Icewalk => (),
    }
    c.selected.is_empty().then_some(())
}

// Count cells along the submitted links only. Neighbouring white cells
// across a missing edge need not belong to the same stretch.
fn lengths(g: &Grid, p: &Lines, marks: &[bool], values: &[Option<i64>]) -> Violation {
    for cells in groups(&g.adj, p.active.iter().copied(), |i, j| {
        marks[i] == marks[j] && p.links[i].contains(&(j, 1))
    }) {
        let exact = !marks[cells[0]] || cells.iter().all(|&i| p.links[i].len() == 2);
        for &i in &cells {
            if let Some(n) = values[i]
                && n != UNKNOWN
                && (cells.len() as i64 > n || (exact && cells.len() as i64 != n))
            {
                return Some(vec![i]);
            }
        }
    }
    None
}

// Any two ends of a white stretch incident to the same energy cell
// would lead straight back to that cell without visiting another one.
fn returns(g: &Grid, p: &Lines, marks: &[bool]) -> Violation {
    let white = p.active.iter().copied().filter(|&i| !marks[i]);
    let mut touched = vec![None; g.len()];
    for cells in groups(&g.adj, white, |i, j| p.links[i].contains(&(j, 1))) {
        let id = cells[0];
        for i in cells {
            for &(j, _) in &p.links[i] {
                if marks[j] && touched[j].replace(id) == Some(id) {
                    return Some(vec![j]);
                }
            }
        }
    }
    None
}

// Record the length in edges of every maximal straight section once
// per axis, including its two corners. A circle on a bend reads both.
fn measure(g: &Grid, p: &Lines, labels: &Labels) -> Violation {
    let mut sizes = vec![[0usize; 2]; g.len()];
    for (axis, lines) in [&g.rows, &g.cols].into_iter().enumerate() {
        for row in lines {
            let mut start = 0;
            for end in 1..=row.len() {
                if end == row.len() || !p.links[row[end - 1]].contains(&(row[end], 1)) {
                    for &i in &row[start..end] {
                        sizes[i][axis] = end - start - 1;
                    }
                    start = end;
                }
            }
        }
    }
    labels.iter().find_map(|&(i, n)| {
        let [x, y] = sizes[i];
        ((x != 0 && y != 0 && x != y) || (n > 0 && x.max(y) as i64 != n)).then_some(vec![i])
    })
}
