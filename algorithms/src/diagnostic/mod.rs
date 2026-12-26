//! Local explanations for negative verdicts. All locations are ephemeral
//! indices into the same validated provider request. An absent proof must
//! never be interpreted as a positive verdict.
mod borders;
mod geometry;
mod paths;

use crate::regions::{Pair, pairs, split};
use serde::{Deserialize, Serialize};
use serde_json::Value;

type Cells = Vec<usize>;
type Links = Vec<Cells>;
type Proof = Option<Evidence>;

#[derive(Deserialize, PartialEq, Eq, Copy, Clone)]
#[serde(rename_all = "lowercase")]
enum Kind {
    Country,
    Lasso,
    Detour,
    Tatami,
    Photo,
    Chocolate,
    Bends,
    Letters,
    Digits,
    Arrows,
    Triangles,
    Slant,
    Angles,
}
use Kind::*;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct Input {
    h: usize,
    w: usize,
    kind: Kind,
    cells: Vec<Value>,
    borders: Option<Vec<u8>>,
    vertex_clues: Option<Vec<Value>>,
    overlays: Option<Vec<Option<(String, Value)>>>,
    values: Vec<Option<i64>>,
    judge: bool,
}
#[derive(Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct Evidence {
    reason: &'static str,
    cells: Cells,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    vertices: Cells,
    #[serde(skip_serializing_if = "Option::is_none")]
    cell_segments: Option<Vec<Pair>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    vertex_segments: Option<Vec<Pair>>,
}

fn issue(reason: &'static str, cells: impl Into<Cells>) -> Evidence {
    Evidence {
        reason,
        cells: cells.into(),
        ..Default::default()
    }
}
impl Evidence {
    fn at(mut self, v: usize) -> Self {
        self.vertices.push(v);
        self
    }
    fn lines(mut self, segments: Vec<Pair>) -> Self {
        self.cell_segments = Some(segments);
        self
    }
    fn sides(mut self, segments: Vec<Pair>) -> Self {
        self.vertex_segments = Some(segments);
        self
    }
}

pub(crate) fn inspect(d: Input) -> Proof {
    let n = d.h.checked_mul(d.w)?;
    if n == 0
        || n > 65536
        || d.cells.len() != n
        || d.overlays.as_ref().is_some_and(|v| v.len() != n)
    {
        return None;
    }
    let vertices = (d.h + 1) * (d.w + 1);
    if d.vertex_clues.as_ref().is_some_and(|v| v.len() != vertices) {
        return None;
    }
    let pairs = pairs(d.h, d.w);
    let size = match d.kind {
        Slant | Triangles | Digits | Arrows => n,
        Angles => {
            let count = d
                .vertex_clues
                .as_ref()?
                .iter()
                .filter(|v| !v.is_null())
                .count();
            count.checked_mul(count.saturating_sub(1))? / 2
        }
        _ => pairs.len(),
    };
    if d.values.len() != size
        || d.values
            .iter()
            .flatten()
            .any(|&v| !(0..=1_048_576).contains(&v))
    {
        return None;
    }
    match d.kind {
        Country | Lasso | Detour => paths::path(&d, &pairs),
        Digits => paths::digits(&d, &pairs),
        Arrows => paths::arrows(&d, &pairs),
        Tatami | Photo | Chocolate | Bends | Letters => borders::inspect(&d, &pairs),
        Slant => geometry::diagonals(&d),
        Triangles => geometry::triangles(&d, &pairs),
        Angles => geometry::angles(&d),
    }
}

impl Input {
    fn n(&self) -> usize {
        self.cells.len()
    }
    fn next(&self, i: usize, direction: i64) -> Option<usize> {
        match direction {
            1 if i >= self.w => Some(i - self.w),
            2 if i % self.w + 1 < self.w => Some(i + 1),
            3 if i + self.w < self.n() => Some(i + self.w),
            4 if !i.is_multiple_of(self.w) => Some(i - 1),
            _ => None,
        }
    }
    fn target(&self, i: usize) -> Option<usize> {
        let arrow = &self.cells[i];
        let dir = match arrow.as_str() {
            Some("up") => 1,
            Some("right") => 2,
            Some("down") => 3,
            Some("left") => 4,
            _ => arrow.as_i64()?,
        };
        self.next(i, dir)
    }
    fn value(&self, i: usize) -> i64 {
        self.values[i].unwrap_or(0)
    }
}

fn path(links: &Links, a: usize, b: usize) -> Option<Cells> {
    let mut parent = vec![usize::MAX; links.len()];
    let mut queue = vec![a];
    parent[a] = a;
    let mut k = 0;
    while k < queue.len() {
        let i = queue[k];
        k += 1;
        if i == b {
            let mut steps = vec![b];
            let mut cur = b;
            while cur != a {
                cur = parent[cur];
                steps.push(cur);
            }
            steps.reverse();
            return Some(steps);
        }
        for &j in &links[i] {
            if parent[j] == usize::MAX {
                parent[j] = i;
                queue.push(j);
            }
        }
    }
    None
}

fn circuits(links: &Links) -> impl Iterator<Item = (Cells, Vec<Pair>)> + '_ {
    let mut seen = vec![false; links.len()];
    (0..links.len()).filter_map(move |start| {
        if links[start].len() != 2 || seen[start] {
            return None;
        }
        seen[start] = true;
        let mut members = vec![start];
        let mut lines = vec![];
        let mut closed = true;
        let mut k = 0;
        while k < members.len() {
            let i = members[k];
            k += 1;
            closed &= links[i].len() == 2;
            for &j in &links[i] {
                if !std::mem::replace(&mut seen[j], true) {
                    members.push(j);
                }
                if i < j {
                    lines.push([i, j]);
                }
            }
        }
        closed.then_some((members, lines))
    })
}
