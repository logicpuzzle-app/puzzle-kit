//! Constraints on a supplied two-colour assignment. Checks are independent
//! of a preset name. The same checks apply to edited constraint sets.
mod boundary;
mod islands;
mod marks;
mod rooms;
mod shapes;
#[cfg(test)]
mod tests;

use super::*;
use std::collections::BTreeSet;

const CORNERS: [(isize, isize); 4] = [(-1, -1), (-1, 1), (1, -1), (1, 1)];

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(super) struct Input {
    black: Cells,
    labels: Labels,
    rooms: Option<Vec<Cells>>,
    vertices: Option<Vec<Option<u8>>>,
    boundary: Option<boundary::Boundary>,
    paths: Option<paths::Links>,
    dots: Option<Vec<(usize, usize, marks::Dot)>>,
    directions: Option<marks::Directions>,
    checks: BTreeSet<String>,
}

struct Colors<'a> {
    g: &'a Grid,
    dark: Vec<bool>,
    labels: Vec<Option<i64>>,
    black: Vec<Cells>,
    white: Vec<Cells>,
}

pub(super) fn evaluate(g: &Grid, report: &mut Report, input: Input) -> Option<()> {
    if g.len() != g.h * g.w || input.labels.iter().any(|&(_, n)| n < UNKNOWN) {
        return None;
    }
    let dark = g.marked(&input.black)?;
    let p = Colors {
        g,
        labels: g.lookup(&input.labels)?,
        black: g.components(g.all().filter(|&i| dark[i])),
        white: g.components(g.all().filter(|&i| !dark[i])),
        dark,
    };
    let mut checks = Checks {
        report,
        selected: input.checks,
    };
    if checks.selected.contains("fillRoadDegree") && input.labels.iter().any(|&(_, n)| n != 3) {
        return None;
    }
    p.cells(&mut checks, &input.black);
    p.islands(&mut checks);
    p.shape_checks(&mut checks);
    checks.check("fillNoThree", || p.no_three());
    if let Some(dots) = input.dots {
        p.points(&mut checks, dots, input.paths.is_some())?;
    }
    if let Some(links) = input.paths {
        paths::white_loop(g, &mut checks, links, &p.dark)?;
    }
    if let Some(directions) = input.directions {
        p.directions(&mut checks, directions)?;
    }
    if let Some(rooms) = &input.rooms {
        p.rooms(&mut checks, rooms)?;
    }
    p.placements(&mut checks);
    if let Some(boundary) = input.boundary {
        p.boundary(&mut checks, boundary, input.rooms.as_deref())?;
    }
    if let Some(vertices) = input.vertices {
        if vertices.len() != (g.h + 1) * (g.w + 1) || vertices.iter().flatten().any(|&n| n > 4) {
            return None;
        }
        checks.check("fillVertex", || p.vertex(&vertices));
    }
    // A missing input family or an unsupported rule must never count as a pass.
    checks.selected.is_empty().then_some(())
}

impl Colors<'_> {
    fn numbered(&self, check: impl Fn(usize) -> Cells) -> Violation {
        self.labels.iter().enumerate().find_map(|(i, &n)| {
            let target = n.filter(|&value| value != UNKNOWN)?;
            let mut cells = check(i);
            if target == cells.len() as i64 {
                return None;
            }
            if !cells.contains(&i) {
                cells.push(i);
            }
            Some(cells)
        })
    }

    fn sight(&self, start: usize, black: bool) -> Cells {
        let mut cells = if black { vec![] } else { vec![start] };
        for dir in DIRS {
            let mut pos = start;
            while let Some(next) = self.g.step(pos, dir) {
                if self.dark[next] != black {
                    break;
                }
                cells.push(next);
                pos = next;
            }
        }
        cells
    }

    fn neighbors(&self, i: usize, sides: bool, corners: bool) -> Cells {
        let mut result = vec![];
        if sides {
            result.extend(self.g.adj[i].iter().copied().filter(|&j| self.dark[j]));
        }
        if corners {
            result.extend(
                CORNERS
                    .into_iter()
                    .filter_map(|d| self.g.step(i, d))
                    .filter(|&j| self.dark[j]),
            );
        }
        result
    }

    fn touching(&self) -> Violation {
        let mut owner = vec![None; self.g.len()];
        for (k, cells) in self.black.iter().enumerate() {
            for &i in cells {
                owner[i] = Some(k);
            }
        }
        self.numbered(|i| {
            self.g.adj[i]
                .iter()
                .filter_map(|&j| owner[j])
                .collect::<BTreeSet<_>>()
                .into_iter()
                .flat_map(|k| self.black[k].iter().copied())
                .collect()
        })
    }

    fn vertex(&self, clues: &[Option<u8>]) -> Violation {
        let width = self.g.w + 1;
        clues.iter().enumerate().find_map(|(index, &value)| {
            let target = value?;
            let (row, col) = (index / width, index % width);
            let cells = [(-1, -1), (-1, 0), (0, -1), (0, 0)]
                .into_iter()
                .filter_map(|(dr, dc)| {
                    self.g
                        .at(row.checked_add_signed(dr)?, col.checked_add_signed(dc)?)
                })
                .collect::<Cells>();
            (cells.iter().filter(|&&i| self.dark[i]).count() != usize::from(target))
                .then_some(cells)
        })
    }

    fn white_tree(&self, cells: &[usize]) -> bool {
        let degree = cells
            .iter()
            .map(|&i| self.g.adj[i].iter().filter(|&&j| !self.dark[j]).count())
            .sum::<usize>();
        degree == 2 * (cells.len() - 1)
    }

    fn cells(&self, r: &mut Checks, black: &[usize]) {
        let g = self.g;
        r.check("fillGiveWhite", || {
            black
                .iter()
                .find(|&&i| self.labels[i].is_some())
                .map(|&i| vec![i])
        });
        r.check("fillCircles", || {
            g.all()
                .find(|&i| self.labels[i].is_some_and(|n| n != i64::from(self.dark[i])))
                .map(|i| vec![i])
        });
        // Sansa Road uses adjacency of all remaining white squares.
        // A printed triangle requires three white neighbors and is white
        // itself. An ordinary white cell must have two neighbors.
        r.check("fillRoadDegree", || {
            g.all().find_map(|i| {
                let triangle = self.labels[i].is_some();
                let bad = if self.dark[i] {
                    triangle
                } else {
                    let degree = g.adj[i].iter().filter(|&&j| !self.dark[j]).count();
                    degree != if triangle { 3 } else { 2 }
                };
                bad.then(|| vec![i])
            })
        });
        r.check("fillRoadJoin", || self.white.get(1).cloned());
        r.check("fillSome", || black.is_empty().then(Vec::new));
        r.check("fillSeparate", || g.adjacent(black, &self.dark));
        r.check("fillWhite", || match self.white.len() {
            0 => Some(black.to_vec()),
            1 => None,
            _ => Some(self.white[1].clone()),
        });
        r.check("fillBlack", || self.black.get(1).cloned());
        r.check("fillDarkSquare", || {
            g.square(g.all(), &self.dark, true, false)
        });
        r.check("fillLightSquare", || {
            g.square(g.all(), &self.dark, false, false)
        });
        r.check("fillSight", || self.numbered(|i| self.sight(i, false)));
        r.check("fillCanal", || self.numbered(|i| self.sight(i, true)));
        r.check("fillMines", || {
            self.numbered(|i| self.neighbors(i, true, true))
        });
        r.check("fillSides", || {
            self.numbered(|i| self.neighbors(i, true, false))
        });
        r.check("fillContext", || {
            self.numbered(|i| self.neighbors(i, !self.dark[i], self.dark[i]))
        });
        r.check("fillTouch", || self.touching());
        r.check("fillEdge", || {
            self.black
                .iter()
                .find(|cells| cells.iter().all(|&i| g.adj[i].len() == 4))
                .cloned()
        });
        r.check("fillRun", || {
            g.lines().find_map(|line| {
                line.windows(4)
                    .find(|cells| cells.iter().all(|&i| self.dark[i] == self.dark[cells[0]]))
                    .map(<[_]>::to_vec)
            })
        });
        r.check("fillRectangle", || {
            self.black
                .iter()
                .find(|cells| !g.rectangular(cells))
                .cloned()
        });
        r.check("fillSquares", || self.non_square(&self.white));
        r.check("fillTree", || {
            self.white
                .iter()
                .find(|cells| !self.white_tree(cells))
                .cloned()
        });
        r.check("fillMaze", || self.maze_marks());
        r.check("fillBars", || {
            self.black
                .iter()
                .find(|cells| {
                    let [top, left, bottom, right] = g.bounds(cells);
                    cells.len() < 2 || (top != bottom && left != right)
                })
                .cloned()
        });
        r.check("fillPairs", || {
            self.black.iter().find(|cells| cells.len() != 2).cloned()
        });
        r.check("fillArea", || self.one_area_label(&self.white));
    }
}
