//! Straight sections and local evidence for detailed rule-engine reports.
//! An unclosed wall still ends a section, even inside a connected room.
use crate::regions::{pairs, split};
use serde::Deserialize;
use std::collections::BTreeMap;

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct Board {
    h: usize,
    w: usize,
    borders: Vec<u8>,
}

impl Board {
    fn size(&self) -> Option<usize> {
        let n = self.h.checked_mul(self.w)?;
        (n > 0
            && n <= 1_048_576
            && self.borders.len() == 2 * n - self.w - self.h
            && self.borders.iter().all(|&v| v <= 1))
        .then_some(n)
    }

    fn for_each(&self, mut visit: impl FnMut(&[usize])) {
        let Self { h, w, borders } = self;
        let mut run = Vec::with_capacity((*w).max(*h));
        for r in 0..*h {
            for c in 0..*w {
                run.push(r * w + c);
                if c + 1 == *w || borders[r * (w - 1) + c] != 0 {
                    visit(&run);
                    run.clear();
                }
            }
        }
        let offset = h * (w - 1);
        for c in 0..*w {
            for r in 0..*h {
                run.push(r * w + c);
                if r + 1 == *h || borders[offset + r * w + c] != 0 {
                    visit(&run);
                    run.clear();
                }
            }
        }
    }
}

pub(crate) fn limits(board: Board) -> Option<Vec<usize>> {
    let mut result = vec![usize::MAX; board.size()?];
    board.for_each(|run| {
        for &i in run {
            result[i] = result[i].min(run.len());
        }
    });
    Some(result)
}

#[derive(Deserialize)]
#[serde(tag = "layer", rename_all = "camelCase", deny_unknown_fields)]
pub(crate) enum Request {
    Value {
        board: Board,
        marks: Vec<Option<usize>>,
    },
    Shade {
        board: Board,
        marks: Vec<Option<u8>>,
        quota: usize,
    },
}

type Witness = (&'static str, Vec<usize>);
pub(crate) fn witnesses(input: Request) -> Option<Vec<Witness>> {
    let mut result = Vec::new();
    match input {
        Request::Value { board, marks } => {
            if marks.len() != board.size()? {
                return None;
            }
            for (i, digit) in marks.iter().enumerate() {
                if digit.is_none() {
                    result.push(("empty-cell", vec![i]));
                }
            }
            board.for_each(|run| {
                let mut seen = BTreeMap::<usize, Vec<usize>>::new();
                for &i in run {
                    if let Some(digit) = marks[i] {
                        seen.entry(digit).or_default().push(i);
                    }
                }
                for cells in seen.into_values().filter(|v| v.len() > 1) {
                    result.push(("section-repeat", cells));
                }
            });
        }
        Request::Shade {
            board,
            marks,
            quota,
        } => {
            let n = board.size()?;
            if quota == 0 || marks.len() != n || marks.iter().flatten().any(|&v| v > 1) {
                return None;
            }
            let Board { h, w, borders } = board;
            let rooms = split(n, &pairs(h, w), &borders, &vec![false; n])?.rooms;
            let rows = (0..h).map(|r| (r * w..(r + 1) * w).collect());
            let columns = (0..w).map(|c| (c..n).step_by(w).collect());
            let collect = |group: &[usize], digit| {
                group
                    .iter()
                    .copied()
                    .filter(|&i| marks[i] == Some(digit))
                    .collect::<Vec<_>>()
            };
            let mut short = false;
            for group in rows.chain(columns).chain(rooms) {
                let stars = collect(&group, 1);
                let crosses = collect(&group, 0);
                if stars.len() > quota {
                    result.push(("star-excess", stars));
                } else if group.len() - crosses.len() < quota {
                    result.push(("star-blocked", crosses));
                } else if stars.len() < quota {
                    short = true;
                }
            }
            if short {
                result.push(("star-short", Vec::new()));
            }
            for i in 0..n {
                if marks[i] != Some(1) {
                    continue;
                }
                for y in i / w..=(i / w + 1).min(h - 1) {
                    for x in (i % w).saturating_sub(1)..=(i % w + 1).min(w - 1) {
                        let j = y * w + x;
                        if i < j && marks[j] == Some(1) {
                            result.push(("star-touch", vec![i, j]));
                        }
                    }
                }
            }
        }
    }
    Some(result)
}

#[cfg(test)]
mod tests {
    use super::*;
    fn sample() -> Board {
        Board {
            h: 2,
            w: 3,
            borders: vec![1, 0, 0, 0, 0, 0, 1],
        }
    }
    #[test]
    fn loose_walls_still_end_sections() {
        assert_eq!(limits(sample()).unwrap(), [1, 2, 1, 2, 2, 1]);
        let evidence = witnesses(Request::Value {
            board: sample(),
            marks: vec![Some(1), Some(1), Some(1), Some(2), None, Some(1)],
        })
        .unwrap();
        assert_eq!(
            evidence,
            [("empty-cell", vec![4]), ("section-repeat", vec![1, 2])]
        );
    }
    #[test]
    fn no_row_wrap_or_implicit_cross() {
        let evidence = witnesses(Request::Shade {
            board: sample(),
            marks: vec![Some(0), None, Some(1), Some(1), Some(1), Some(0)],
            quota: 1,
        })
        .unwrap();
        assert!(evidence.contains(&("star-touch", vec![2, 4])));
        assert!(!evidence.contains(&("star-touch", vec![2, 3])));
        assert!(!evidence.contains(&("star-blocked", vec![0])));
    }
}
