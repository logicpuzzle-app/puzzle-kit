//! Check terrain and number rules on an already drawn set of center lines.
//! A crossing on ice has two strands. A used energy cell is a junction.
use super::loops::{Shape, side, strands};
use super::*;
use crate::regions::Pair;

mod fire;
pub(in crate::check) use fire::Bend;
#[cfg(test)]
mod tests;

#[derive(Deserialize, PartialEq, Eq, Copy, Clone)]
#[serde(rename_all = "lowercase")]
enum Kind {
    Barns,
    Icewalk,
    Firewalk,
    Energywalk,
    Forestwalk,
    Morningwalk,
    Waterwalk,
    Geradeweg,
    Koburin,
    Ringring,
    Reflect,
}

/// Named for the open sides of the cell, opposite the printed triangle.
#[derive(Deserialize, PartialEq, Eq, Copy, Clone)]
#[serde(rename_all = "kebab-case")]
enum Mirror {
    BendUr,
    BendLu,
    BendDl,
    BendRd,
    Junction,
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
    mirrors: Vec<(usize, Mirror)>,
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
        || (matches!(kind, Geradeweg | Koburin | Reflect) && !input.marks.is_empty())
        || (kind != Reflect && !input.mirrors.is_empty())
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
    if matches!(
        kind,
        Barns | Icewalk | Geradeweg | Koburin | Morningwalk | Waterwalk | Reflect
    ) {
        c.check("terrainCycle", || {
            if !matches!(kind, Barns | Icewalk | Reflect)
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
    if kind == Firewalk {
        let bends = fire::bends(g, &p, &marks);
        c.report.bends = bends
            .iter()
            .enumerate()
            .filter_map(|(i, &b)| b.map(|b| (i, b)))
            .collect();
        c.check("terrainCycle", || strands(g, &p, Shape::Fire(&bends)));
        c.check("terrainFire", || {
            p.first(|i, d| {
                if marks[i] {
                    d == 2 && p.straight(g, i)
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
    let walk = matches!(
        kind,
        Icewalk | Firewalk | Energywalk | Forestwalk | Morningwalk | Waterwalk
    );
    if walk || kind == Geradeweg {
        c.check("terrainVisit", || {
            p.first(|i, d| values[i].is_some() && d == 0)
        });
    }
    if walk {
        let sections = Sections::new(g, &p, &marks);
        c.check("terrainLength", || sections.numbers(&p, &marks, &values));
        if kind == Morningwalk {
            c.check("terrainChange", || sections.changes(&p, &marks));
        }
        if kind == Waterwalk {
            c.check("terrainWater", || sections.water(&marks));
        }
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
        Energywalk | Forestwalk => {
            let forest = kind == Forestwalk;
            c.check(
                if forest {
                    "terrainForest"
                } else {
                    "terrainNetwork"
                },
                || {
                    if p.active.is_empty() {
                        return Some(vec![]);
                    }
                    p.first(|i, d| {
                        let required = if !marks[i] {
                            2
                        } else if forest {
                            3
                        } else {
                            g.adj[i].len()
                        };
                        d > 0 && (d < 2 || d != required)
                    })
                    .or_else(|| p.groups.get(1).cloned())
                },
            );
            if !forest {
                c.check("terrainReturn", || returns(g, &p, &marks));
            }
        }
        Reflect => reflect(g, &p, &input.mirrors, &input.labels, &mut c)?,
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
        Icewalk | Firewalk | Morningwalk | Waterwalk => (),
    }
    c.selected.is_empty().then_some(())
}

// Count cells along the submitted links only. A cell on the other
// side of a missing line may belong to a different stretch of the same color.
struct Sections {
    groups: Vec<Cells>,
    lengths: Cells,
}

impl Sections {
    fn new(g: &Grid, p: &Lines, marks: &[bool]) -> Self {
        let groups = groups(&g.adj, p.active.iter().copied(), |i, j| {
            marks[i] == marks[j] && p.links[i].contains(&(j, 1))
        });
        let mut lengths = vec![0; g.len()];
        for group in &groups {
            for &i in group {
                lengths[i] = group.len();
            }
        }
        Self { groups, lengths }
    }

    fn numbers(&self, p: &Lines, marks: &[bool], values: &[Option<i64>]) -> Violation {
        for cells in &self.groups {
            let exact = !marks[cells[0]] || cells.iter().all(|&i| p.links[i].len() == 2);
            for &i in cells {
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

    fn changes(&self, p: &Lines, marks: &[bool]) -> Violation {
        p.active.iter().find_map(|&i| {
            p.links[i]
                .iter()
                .find(|&&(j, _)| marks[i] != marks[j] && self.lengths[i] == self.lengths[j])
                .map(|&(j, _)| vec![i, j])
        })
    }

    fn water(&self, marks: &[bool]) -> Violation {
        self.groups
            .iter()
            .find(|v| marks[v[0]] && v.len() > 2)
            .cloned()
    }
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
// per axis, including its two corners. A crossing continues on both axes.
fn spans(g: &Grid, p: &Lines) -> Vec<[usize; 2]> {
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
    sizes
}

fn measure(g: &Grid, p: &Lines, labels: &Labels) -> Violation {
    let sizes = spans(g, p);
    labels.iter().find_map(|&(i, n)| {
        let [x, y] = sizes[i];
        ((x != 0 && y != 0 && x != y) || (n > 0 && x.max(y) as i64 != n)).then_some(vec![i])
    })
}
fn reflect(
    g: &Grid,
    p: &Lines,
    mirrors: &[(usize, Mirror)],
    labels: &Labels,
    c: &mut Checks,
) -> Option<()> {
    use Mirror::*;
    let sites = g.lookup(mirrors)?;
    for &(i, n) in labels {
        if !(1..=(g.h + g.w - 1) as i64).contains(&n) || matches!(sites[i], None | Some(Junction)) {
            return None;
        }
    }
    c.check("reflectCross", || {
        p.first(|i, d| (d == 4) != (sites[i] == Some(Junction)))
    });
    c.check("reflectTurn", || {
        p.first(|i, d| {
            let dirs = match sites[i] {
                None | Some(Junction) => return false,
                Some(BendUr) => [(-1, 0), (0, 1)],
                Some(BendLu) => [(0, -1), (-1, 0)],
                Some(BendDl) => [(1, 0), (0, -1)],
                Some(BendRd) => [(0, 1), (1, 0)],
            };
            d != 2
                || dirs
                    .into_iter()
                    .any(|dir| !g.step(i, dir).is_some_and(|j| p.links[i].contains(&(j, 1))))
        })
    });
    c.check("reflectLength", || {
        if labels.is_empty() {
            return None;
        }
        let sizes = spans(g, p);
        labels.iter().find_map(|&(i, n)| {
            let [horizontal, vertical] = sizes[i];
            // Both arms include the next corner. The shared cell counts once.
            (horizontal + vertical + 1 != n as usize).then_some(vec![i])
        })
    });
    Some(())
}
