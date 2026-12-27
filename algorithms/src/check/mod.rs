//! Built-in checklist rules. A family is evaluated once per request. The
//! host applies the schema's order, enabled flags, localized failcodes and
//! optional third-party checks. None always means unavailable.
pub(crate) mod bank;
mod coloring;
mod digits;
mod divisions;
mod entries;
mod growth;
mod kouchoku;
pub(crate) mod paths;
mod school;
mod shade;
mod shape;
mod tiles;

use crate::graph::groups;
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

type Cells = Vec<usize>;
type Labels = Vec<(usize, i64)>;
type Violation = Option<Cells>;
const UNKNOWN: i64 = -1;

#[derive(Serialize)]
struct Check {
    ok: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    elements: Violation,
    #[serde(skip_serializing_if = "Option::is_none")]
    tag: Option<&'static str>,
}

#[derive(Default, Serialize)]
pub(crate) struct Report {
    checks: BTreeMap<&'static str, Check>,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    highlights: Cells,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    bends: Vec<(usize, paths::terrain::Bend)>,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    arrivals: Labels,
}

impl Report {
    fn add(&mut self, name: &'static str, error: Violation) {
        self.checks.insert(
            name,
            Check {
                ok: error.is_none(),
                elements: error,
                tag: None,
            },
        );
    }

    fn test(&mut self, name: &'static str, ok: bool) {
        self.checks.insert(
            name,
            Check {
                ok,
                elements: None,
                tag: None,
            },
        );
    }
}

struct Checks<'a> {
    report: &'a mut Report,
    selected: std::collections::BTreeSet<String>,
}

impl Checks<'_> {
    fn check(&mut self, key: &'static str, f: impl FnOnce() -> Violation) {
        if self.selected.remove(key) {
            self.report.add(key, f());
        }
    }
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Board {
    height: usize,
    width: usize,
    cells: Vec<(usize, usize, Cells)>,
}

struct Grid {
    h: usize,
    w: usize,
    pos: Vec<(usize, usize)>,
    adj: Vec<Cells>,
    by_pos: Vec<Option<usize>>,
    rows: Vec<Cells>,
    cols: Vec<Cells>,
}

const DIRS: [(isize, isize); 4] = [(-1, 0), (1, 0), (0, -1), (0, 1)];

#[cfg(test)]
fn grid(h: usize, w: usize) -> Grid {
    let cells = (0..h * w)
        .map(|i| {
            let adj = (0..h * w)
                .filter(|j| (i / w).abs_diff(j / w) + (i % w).abs_diff(j % w) == 1)
                .collect();
            (i / w, i % w, adj)
        })
        .collect();
    Grid::new(Board {
        height: h,
        width: w,
        cells,
    })
    .unwrap()
}

impl Grid {
    fn new(board: Board) -> Option<Self> {
        let Board {
            height: h,
            width: w,
            cells,
        } = board;
        let area = h.checked_mul(w)?;
        if area > 1_048_576 || h > 65536 || w > 65536 || cells.is_empty() || cells.len() > area {
            return None;
        }
        let mut g = Grid {
            h,
            w,
            pos: vec![],
            adj: vec![],
            by_pos: vec![None; area],
            rows: vec![vec![]; h],
            cols: vec![vec![]; w],
        };
        for (i, (r, c, neighbors)) in cells.into_iter().enumerate() {
            if r >= h || c >= w || g.by_pos[r * w + c].replace(i).is_some() || neighbors.len() > 4 {
                return None;
            }
            g.pos.push((r, c));
            g.adj.push(neighbors);
        }
        for (index, cell) in g.by_pos.iter().enumerate() {
            if let Some(i) = cell {
                g.rows[index / w].push(*i);
                g.cols[index % w].push(*i);
            }
        }
        // The list order comes from the current view. Reject broken incidence
        // rather than inferring a replacement from a square coordinate.
        for (i, links) in g.adj.iter().enumerate() {
            let mut count = 0;
            for dir in DIRS {
                if let Some(j) = g.step(i, dir) {
                    if !links.contains(&j) {
                        return None;
                    }
                    count += 1;
                }
            }
            if count != links.len() {
                return None;
            }
        }
        Some(g)
    }
    fn len(&self) -> usize {
        self.pos.len()
    }
    fn all(&self) -> std::ops::Range<usize> {
        0..self.len()
    }
    fn at(&self, r: usize, c: usize) -> Option<usize> {
        if r >= self.h || c >= self.w {
            return None;
        }
        self.by_pos[r * self.w + c]
    }
    fn step(&self, i: usize, (dr, dc): (isize, isize)) -> Option<usize> {
        let (r, c) = self.pos[i];
        self.at(r.checked_add_signed(dr)?, c.checked_add_signed(dc)?)
    }
    fn marked(&self, items: &[usize]) -> Option<Vec<bool>> {
        let mut flags = vec![false; self.len()];
        for &i in items {
            if std::mem::replace(flags.get_mut(i)?, true) {
                return None;
            }
        }
        Some(flags)
    }
    fn lookup<T: Copy>(&self, entries: &[(usize, T)]) -> Option<Vec<Option<T>>> {
        let mut result = vec![None; self.len()];
        for &(i, value) in entries {
            if result.get_mut(i)?.replace(value).is_some() {
                return None;
            }
        }
        Some(result)
    }
    fn owners(&self, rooms: &[Cells]) -> Option<Cells> {
        let mut owner = vec![usize::MAX; self.len()];
        for (n, room) in rooms.iter().enumerate() {
            if room.is_empty() {
                return None;
            }
            for &i in room {
                if std::mem::replace(owner.get_mut(i)?, n) != usize::MAX {
                    return None;
                }
            }
        }
        (!owner.contains(&usize::MAX)).then_some(owner)
    }
    fn components(&self, keys: impl IntoIterator<Item = usize>) -> Vec<Cells> {
        groups(&self.adj, keys, |_, _| true)
    }
    fn bounds(&self, group: &[usize]) -> [usize; 4] {
        let mut range = [self.h, self.w, 0, 0];
        for &i in group {
            let (r, c) = self.pos[i];
            range = [
                range[0].min(r),
                range[1].min(c),
                range[2].max(r),
                range[3].max(c),
            ];
        }
        range
    }
    fn rectangular(&self, group: &[usize]) -> bool {
        let [top, left, bottom, right] = self.bounds(group);
        (bottom - top + 1) * (right - left + 1) == group.len()
    }
    fn square(
        &self,
        order: impl IntoIterator<Item = usize>,
        flags: &[bool],
        target: bool,
        down_first: bool,
    ) -> Violation {
        order.into_iter().find_map(|i| {
            if flags[i] != target {
                return None;
            }
            let (r, c) = self.pos[i];
            let a = self.at(r, c + 1)?;
            let b = self.at(r + 1, c)?;
            let d = self.at(r + 1, c + 1)?;
            if flags[a] != target || flags[b] != target || flags[d] != target {
                return None;
            }
            Some(if down_first {
                vec![i, b, a, d]
            } else {
                vec![i, a, b, d]
            })
        })
    }
    fn adjacent(&self, order: &[usize], flags: &[bool]) -> Violation {
        order
            .iter()
            .find_map(|&i| self.adj[i].iter().find(|&&j| flags[j]).map(|&j| vec![i, j]))
    }
    fn line_totals(&self, dark: &[bool], totals: &[Option<usize>]) -> Option<Violation> {
        if totals.len() != self.h + self.w
            || self
                .lines()
                .zip(totals)
                .any(|(line, n)| n.is_some_and(|v| v > line.len()))
        {
            return None;
        }
        Some(
            self.lines()
                .zip(totals.iter().copied())
                .find_map(|(line, n)| {
                    let count = n?;
                    (line.iter().filter(|&&i| dark[i]).count() != count).then(|| line.clone())
                }),
        )
    }

    fn lines(&self) -> impl Iterator<Item = &Cells> {
        self.rows.iter().chain(&self.cols)
    }
}

fn duplicates(groups: impl IntoIterator<Item = Cells>, values: &[Option<i64>]) -> Violation {
    for group in groups {
        let mut seen = BTreeMap::new();
        for i in group {
            if let Some(n) = values[i]
                && let Some(other) = seen.insert(n, i)
            {
                return Some(vec![other, i]);
            }
        }
    }
    None
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
enum Family {
    Slalom(paths::slalom::Input),
    Curvedata(paths::curves::Input),
    Balloon(paths::balloon::Input),
    Pencils(paths::pencils::Input),
    Battleship(bank::Fleet),
    Statuepark(bank::Input),
    Evolmino(growth::Input),
    Shugaku(school::Input),
    Kouchoku(kouchoku::Input),
    Coloring(coloring::Input),
    Entries(entries::Input),
    Tiles(tiles::Input),
    Divisions(divisions::Input),
    RoomLoop(paths::loops::Input),
    Terrain(paths::terrain::Input),
    Mashu {
        paths: paths::Links,
        pearls: Option<Labels>,
    },
    Hashikake {
        paths: paths::Links,
        labels: Labels,
    },
    Coffeemilk {
        paths: paths::Links,
        labels: Labels,
    },
    Yajisoko(paths::boxes::Input),
    Armyants(paths::ants::Input),
    Bdwalk(paths::walk::Building),
    Herugolf {
        paths: paths::Links,
        labels: Labels,
        water: Cells,
    },
    Castle {
        paths: paths::Links,
        walls: paths::special::Walls,
    },
    Loopsp {
        paths: paths::Links,
        circles: Labels,
        pipes: Labels,
    },
    Firefly {
        paths: paths::Links,
        clues: paths::sight::Clues,
    },
    Hebiichigo {
        clues: paths::sight::Clues,
        entries: Labels,
    },
    Timebomb {
        paths: paths::Links,
        labels: Labels,
    },
    Mintonette {
        paths: paths::Links,
        labels: Labels,
    },
    Numlin {
        paths: paths::Links,
        labels: Labels,
    },
    Keywest {
        paths: paths::Links,
        given: Labels,
        entries: Labels,
    },
    Nuriloop {
        paths: paths::Links,
        labels: Labels,
    },
    Simpleloop {
        paths: paths::Links,
        skipped: Cells,
    },
    Yajilin {
        paths: paths::Links,
        black: Cells,
        unused: Cells,
        arrows: paths::Arrows,
    },
    Arrows {
        black: Cells,
        arrows: paths::Arrows,
    },
    Sudoku {
        unused: Cells,
        rooms: Vec<Cells>,
        given: Labels,
        entries: Labels,
    },
    Simplegako {
        given: Labels,
        entries: Labels,
    },
    Nanro {
        rooms: Vec<Cells>,
        given: Labels,
        entries: Labels,
        circles: Cells,
    },
    Kakuro {
        sums: Vec<(usize, [Option<i64>; 2])>,
        entries: Labels,
        rows: Vec<Option<i64>>,
        cols: Vec<Option<i64>>,
    },
    Shikaku {
        labels: Labels,
        borders: Vec<[usize; 2]>,
    },
    Fillomino {
        unused: Cells,
        given: Labels,
        entries: Labels,
        walls: Vec<[usize; 2]>,
        borders: Vec<[usize; 2]>,
    },
    Shade {
        black: Cells,
    },
    Rooms {
        black: Cells,
        rooms: Vec<Cells>,
    },
    RoomClues {
        black: Cells,
        rooms: Vec<Cells>,
        labels: Labels,
    },
    Lits {
        black: Cells,
        rooms: Vec<Cells>,
    },
    Cbanana {
        black: Cells,
        labels: Option<Labels>,
    },
    Hitori {
        black: Cells,
        labels: Labels,
    },
    Nurikabe {
        black: Cells,
        labels: Labels,
    },
    Nurimisaki {
        black: Cells,
        labels: Labels,
    },
    Tapa {
        black: Cells,
        clues: Vec<(usize, Vec<i64>)>,
    },
    Nonogram {
        black: Cells,
        rows: Vec<Vec<i64>>,
        cols: Vec<Vec<i64>>,
    },
    Akari {
        walls: Cells,
        lamps: Cells,
        labels: Labels,
    },
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct Request {
    board: Board,
    rules: Family,
}

pub(crate) fn validate(input: Request) -> Option<Report> {
    use Family::*;
    let grid = Grid::new(input.board)?;
    let g = &grid;
    let mut out = Report::default();
    let r = &mut out;
    match input.rules {
        Slalom(input) => paths::slalom::evaluate(g, r, input)?,
        Curvedata(input) => paths::curves::evaluate(g, r, input)?,
        Balloon(input) => paths::balloon::evaluate(g, r, input)?,
        Pencils(input) => paths::pencils::evaluate(g, r, input)?,
        Battleship(input) => bank::fleet(g, r, input)?,
        Statuepark(input) => bank::evaluate(g, r, input)?,
        Evolmino(input) => growth::evaluate(g, r, input)?,
        Shugaku(input) => school::evaluate(g, r, input)?,
        Kouchoku(input) => kouchoku::evaluate(g, r, input)?,
        Coloring(input) => coloring::evaluate(g, r, input)?,
        Entries(input) => entries::evaluate(g, r, input)?,
        Tiles(input) => tiles::evaluate(g, r, input)?,
        Divisions(input) => divisions::evaluate(g, r, input)?,
        RoomLoop(input) => paths::loops::evaluate(g, r, input)?,
        Terrain(input) => paths::terrain::evaluate(g, r, input)?,
        Mashu { paths, pearls } => paths::mashu(g, r, paths, pearls)?,
        Hashikake { paths, labels } => paths::hashikake(g, r, paths, labels)?,
        Coffeemilk { paths, labels } => paths::pairs::coffee(g, r, paths, labels)?,
        Bdwalk(input) => paths::walk::building(g, r, input)?,
        Herugolf {
            paths,
            labels,
            water,
        } => paths::walk::golf(g, r, paths, labels, water)?,
        Castle { paths, walls } => paths::special::castle(g, r, paths, walls)?,
        Loopsp {
            paths,
            circles,
            pipes,
        } => paths::special::loopsp(g, r, paths, circles, pipes)?,
        Firefly { paths, clues } => paths::sight::firefly(g, r, paths, clues)?,
        Hebiichigo { clues, entries } => paths::sight::hebi(g, r, clues, entries)?,
        Yajisoko(input) => paths::boxes::evaluate(g, r, input)?,
        Armyants(input) => paths::ants::evaluate(g, r, input)?,
        Timebomb { paths, labels } => paths::bombs::submitted(g, r, paths, labels)?,
        Mintonette { paths, labels } => paths::pairs::mintonette(g, r, paths, labels)?,
        Numlin { paths, labels } => paths::numlin(g, r, paths, labels)?,
        Keywest {
            paths,
            given,
            entries,
        } => paths::numbered::keywest(g, r, paths, given, entries)?,
        Nuriloop { paths, labels } => paths::numbered::nuriloop(g, r, paths, labels)?,
        Simpleloop { paths, skipped } => paths::simpleloop(g, r, paths, skipped)?,
        Yajilin {
            paths,
            black,
            unused,
            arrows,
        } => paths::yajilin(g, r, paths, black, unused, arrows)?,
        Arrows { black, arrows } => paths::arrows(g, r, &g.marked(&black)?, &arrows)?,
        Sudoku {
            unused,
            rooms,
            given,
            entries,
        } => digits::sudoku(g, r, unused, rooms, given, entries)?,
        Simplegako { given, entries } => digits::simplegako(g, r, given, entries)?,
        Nanro {
            rooms,
            given,
            entries,
            circles,
        } => digits::nanro(g, r, rooms, given, entries, circles)?,
        Kakuro {
            sums,
            entries,
            rows,
            cols,
        } => digits::kakuro(g, r, sums, entries, rows, cols)?,
        Shikaku { labels, borders } => digits::shikaku(g, r, labels, borders)?,
        Fillomino {
            unused,
            given,
            entries,
            walls,
            borders,
        } => digits::fillomino(g, r, unused, given, entries, walls, borders)?,
        Shade { black } => shade::common(g, r, black)?,
        Rooms { black, rooms } => shade::rooms(g, r, black, rooms)?,
        RoomClues {
            black,
            rooms,
            labels,
        } => shade::room_clues(g, r, black, rooms, labels)?,
        Lits { black, rooms } => shade::lits(g, r, black, rooms)?,
        Cbanana { black, labels } => shade::cbanana(g, r, black, labels)?,
        Hitori { black, labels } => shade::hitori(g, r, black, labels)?,
        Nurikabe { black, labels } => shade::nurikabe(g, r, black, labels)?,
        Nurimisaki { black, labels } => shade::nurimisaki(g, r, black, labels)?,
        Tapa { black, clues } => shade::tapa(g, r, black, clues)?,
        Nonogram { black, rows, cols } => shade::nonogram(g, r, black, rows, cols)?,
        Akari {
            walls,
            lamps,
            labels,
        } => shade::akari(g, r, walls, lamps, labels)?,
    }
    Some(out)
}
