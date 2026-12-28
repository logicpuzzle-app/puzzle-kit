//! Figure edges are local to a miniature, never to the playable board.
//! Growth paths use the provider's cell order only at the import/export boundary.
use crate::graph::groups;
use serde::{Deserialize, Serialize};

type Point = [usize; 2];
type Segment = [Point; 2];

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub(super) enum Request {
    Decode(Vec<Figure>),
    Encode(Vec<Drawing>),
    Paths(Paths),
    Piece(String),
}

#[derive(Deserialize, Serialize, Debug, PartialEq)]
#[serde(deny_unknown_fields)]
pub(super) struct Figure {
    h: usize,
    w: usize,
    edges: Vec<usize>,
}

#[derive(Deserialize, Serialize, Debug, PartialEq)]
#[serde(deny_unknown_fields)]
pub(super) struct Drawing {
    h: usize,
    w: usize,
    segments: Vec<Segment>,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(super) struct Paths {
    h: usize,
    w: usize,
    paths: Vec<Vec<usize>>,
}

fn fits(h: usize, w: usize) -> bool {
    (1..=50).contains(&h) && (1..=50).contains(&w)
}

fn neighbors([r, c]: Point, [y, x]: Point) -> bool {
    r.abs_diff(y) + c.abs_diff(x) == 1
}

impl Figure {
    fn decode(&self) -> Option<Drawing> {
        let Self { h, w, ref edges } = *self;
        if !fits(h, w) {
            return None;
        }
        let horizontal = h * (w - 1);
        let count = horizontal + (h - 1) * w;
        if edges.is_empty() || edges.len() > count {
            return None;
        }
        let mut used = vec![false; count];
        let mut adj = vec![Vec::new(); h * w];
        let mut segments = Vec::with_capacity(edges.len());
        for &edge in edges {
            if std::mem::replace(used.get_mut(edge)?, true) {
                return None;
            }
            let (a, b) = if edge < horizontal {
                let first = edge + edge / (w - 1);
                (first, first + 1)
            } else {
                let first = edge - horizontal;
                (first, first + w)
            };
            adj[a].push(b);
            adj[b].push(a);
            segments.push([[a / w, a % w], [b / w, b % w]]);
        }
        let occupied = (0..adj.len()).filter(|&i| !adj[i].is_empty());
        (groups(&adj, occupied, |_, _| true).len() == 1).then_some(Drawing { h, w, segments })
    }
}

impl Drawing {
    fn encode(self) -> Option<Figure> {
        let Self { h, w, segments } = self;
        if !fits(h, w) || segments.len() > h * (w - 1) + (h - 1) * w {
            return None;
        }
        let mut edges = Vec::with_capacity(segments.len());
        for [a, b] in segments {
            if [a, b].iter().any(|&[r, c]| r >= h || c >= w) || !neighbors(a, b) {
                return None;
            }
            let [r, c] = a.min(b);
            edges.push(if a[0] == b[0] {
                r * (w - 1) + c
            } else {
                h * (w - 1) + r * w + c
            });
        }
        let figure = Figure { h, w, edges };
        // Reuse exactly the same connectivity and duplicate checks as on import.
        figure.decode()?;
        Some(figure)
    }
}

impl Paths {
    fn check(self) -> Option<Vec<Vec<usize>>> {
        let Self { h, w, paths } = self;
        if !fits(h, w) || paths.len() > 72 {
            return None;
        }
        let mut used = vec![false; h * w];
        for path in &paths {
            if path.len() < 2 {
                return None;
            }
            let mut last = None;
            for &slot in path {
                if std::mem::replace(used.get_mut(slot)?, true) {
                    return None;
                }
                let here = [slot / w, slot % w];
                if last.is_some_and(|there| !neighbors(there, here)) {
                    return None;
                }
                last = Some(here);
            }
        }
        Some(paths)
    }
}

/// A slash-separated piece is a miniature supplied by the puzzle format.
/// Its rows include any padding. Its slots never address the playable board.
fn piece_rows(text: &str) -> Option<Vec<&str>> {
    const LIMIT: usize = 12;
    if text.len() > LIMIT * LIMIT + LIMIT - 1 {
        return None;
    }
    let rows: Vec<_> = text.split('/').collect();
    let w = rows[0].len();
    if rows.len() > LIMIT || !(1..=LIMIT).contains(&w) {
        return None;
    }
    let mut adj = vec![Vec::new(); rows.len() * w];
    let mut filled = Vec::new();
    for (r, row) in rows.iter().enumerate() {
        if row.len() != w {
            return None;
        }
        for (c, symbol) in row.bytes().enumerate() {
            match symbol {
                b'.' => continue,
                b'#' => {}
                _ => return None,
            }
            let i = r * w + c;
            filled.push(i);
            if c > 0 && row.as_bytes()[c - 1] == b'#' {
                adj[i].push(i - 1);
                adj[i - 1].push(i);
            }
            if r > 0 && rows[r - 1].as_bytes()[c] == b'#' {
                adj[i].push(i - w);
                adj[i - w].push(i);
            }
        }
    }
    (groups(&adj, filled, |_, _| true).len() == 1).then_some(rows)
}

impl Request {
    pub fn evaluate(self) -> Option<Vec<u8>> {
        match self {
            Self::Decode(v) if v.len() <= 2500 => {
                serde_json::to_vec(&v.iter().map(Figure::decode).collect::<Option<Vec<_>>>()?)
            }
            Self::Encode(v) if v.len() <= 2500 => serde_json::to_vec(
                &v.into_iter()
                    .map(Drawing::encode)
                    .collect::<Option<Vec<_>>>()?,
            ),
            Self::Paths(p) => serde_json::to_vec(&p.check()?),
            Self::Piece(text) => serde_json::to_vec(&piece_rows(&text)?),
            _ => return None,
        }
        .ok()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn piece_preserves_rows_padding_and_holes() {
        for text in ["#", "#/#/#", "##/#.", ".#./.##/...", "###/#.#/###"] {
            assert_eq!(piece_rows(text).unwrap().join("/"), text);
        }
        let square = ["############"; 12].join("/");
        assert_eq!(piece_rows(&square).unwrap().len(), 12);
    }

    #[test]
    fn piece_rejects_empty_ragged_and_disconnected_shapes() {
        for text in [
            "",
            ".",
            "../..",
            "#/",
            "#//#",
            "#/##",
            "# /##",
            "＃",
            "#x",
            "#./.#",
            "..#/#..",
            "#.#",
            "#############",
        ] {
            assert!(piece_rows(text).is_none(), "{text}");
        }
        assert!(piece_rows(&["#"; 13].join("/")).is_none());
    }

    #[test]
    fn all_edges_round_trip_including_single_rows_and_columns() {
        for h in [1, 2, 5, 50] {
            for w in [1, 3, 8, 50] {
                let count = h * (w - 1) + (h - 1) * w;
                let edges: Vec<_> = (0..count).rev().collect();
                let drawing = Figure {
                    h,
                    w,
                    edges: edges.clone(),
                }
                .decode();
                if count == 0 {
                    assert!(drawing.is_none());
                } else {
                    assert_eq!(drawing.unwrap().encode(), Some(Figure { h, w, edges }));
                }
            }
        }
    }

    #[test]
    fn connected_branches_preserve_order_and_padding() {
        let figure = Figure {
            h: 3,
            w: 4,
            edges: vec![10, 4, 3],
        };
        let drawing = figure.decode().unwrap();
        assert_eq!(
            drawing.segments,
            [[[0, 1], [1, 1]], [[1, 1], [1, 2]], [[1, 0], [1, 1]]]
        );
        assert_eq!(drawing.encode().unwrap().edges, [10, 4, 3]);
    }

    #[test]
    fn reject_duplicates_disconnected_and_bad_endpoints() {
        for edges in [vec![], vec![0, 0], vec![0, 1], vec![4], vec![usize::MAX]] {
            assert!(Figure { h: 2, w: 2, edges }.decode().is_none());
        }
        for segments in [
            vec![[[0, 0], [1, 1]]],
            vec![[[0, 0], [0, 1]], [[0, 1], [0, 0]]],
            vec![[[0, 0], [usize::MAX, usize::MAX]]],
            vec![[[0, 1], [0, 2]]],
        ] {
            assert!(
                Drawing {
                    h: 2,
                    w: 2,
                    segments
                }
                .encode()
                .is_none()
            );
        }
    }

    #[test]
    fn paths_are_directed_orthogonal_and_disjoint() {
        let check = |paths| Paths { h: 3, w: 3, paths }.check();
        let good = vec![vec![8, 5, 4, 1], vec![3, 0]];
        assert_eq!(check(good.clone()), Some(good));
        for paths in [
            vec![vec![1]],
            vec![vec![2, 3]],
            vec![vec![3, 4, 3]],
            vec![vec![1, 2], vec![2, 5]],
            vec![vec![8, 9]],
            vec![vec![0, 4]],
        ] {
            assert!(check(paths).is_none());
        }
        let paths = (0..73).map(|i| vec![2 * i, 2 * i + 1]).collect();
        assert!(Paths { h: 3, w: 50, paths }.check().is_none());
    }
}
