//! Slot geometry for Number Place. Labels belong to an external matrix, never
//! to a board entity. Preserve equality even for non-contiguous label values.
use crate::regions;
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) enum Request {
    Regular {
        size: usize,
        dimensions: Option<[usize; 2]>,
    },
    Inspect {
        cells: usize,
        labels: Vec<i64>,
    },
}

#[derive(Serialize, Copy, Clone, Debug, PartialEq)]
struct Blocks {
    height: usize,
    width: usize,
}

#[derive(Serialize)]
pub(crate) struct Layout {
    size: usize,
    blocks: Option<Blocks>,
    // First-seen numbering for f-puzzles, regardless of the generated labels.
    regions: Vec<usize>,
    // Only non-rectangular regions need explicit strokes in the editor.
    walls: Vec<regions::Pair>,
    implicit: bool,
    sdk: bool,
}

impl Request {
    pub(crate) fn evaluate(self) -> Option<Layout> {
        let (size, regions) = match self {
            Self::Regular { size, dimensions } => {
                if !(2..=25).contains(&size) {
                    return None;
                }
                let [height, width] = dimensions.unwrap_or(regions::block([size, size, 0, 0])?);
                if height.checked_mul(width)? != size {
                    return None;
                }
                (size, regions::block_map([size, size, height, width])?)
            }
            Self::Inspect { cells, labels } => {
                let size = cells.isqrt();
                if !(2..=25).contains(&size) || size * size != cells || labels.len() != cells {
                    return None;
                }
                let mut seen = BTreeMap::new();
                let mut counts = vec![0; size];
                let mut regions = Vec::with_capacity(cells);
                for label in labels {
                    if label.unsigned_abs() > (1 << 53) - 1 {
                        return None;
                    }
                    let next = seen.len();
                    let i = *seen.entry(label).or_insert(next);
                    let count = counts.get_mut(i)?;
                    *count += 1;
                    if *count > size {
                        return None;
                    }
                    regions.push(i);
                }
                // Exactly size² entries, no more than size labels, each at
                // most size times. Disconnected custom labels are legal.
                (size, regions)
            }
        };
        // The first run determines the only possible width. Comparing the
        // entire first-seen map also rules out shifted or mixed rectangles.
        let width = regions[..size].iter().take_while(|&&n| n == 0).count();
        let height = size / width;
        let blocks = (height * width == size
            && regions::block_map([size, size, height, width])? == regions)
            .then_some(Blocks { height, width });
        let walls = if blocks.is_none() {
            regions::pairs(size, size)
                .into_iter()
                .filter(|&[a, b]| regions[a] != regions[b])
                .collect()
        } else {
            Vec::new()
        };
        let implicit = blocks.is_some() && height == width;
        let sdk = match size {
            4 | 9 | 16 | 25 => implicit,
            6 => {
                blocks
                    == Some(Blocks {
                        height: 2,
                        width: 3,
                    })
            }
            _ => false,
        };
        Some(Layout {
            size,
            blocks,
            regions,
            walls,
            implicit,
            sdk,
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn generated(size: usize, dimensions: Option<[usize; 2]>) -> Option<Layout> {
        Request::Regular { size, dimensions }.evaluate()
    }
    fn inspect(labels: Vec<i64>) -> Option<Layout> {
        Request::Inspect {
            cells: labels.len(),
            labels,
        }
        .evaluate()
    }
    #[test]
    fn every_rectangle_is_recognized_after_renumbering() {
        for size in 2..=25 {
            for height in 1..=size {
                let width = size / height;
                let layout = generated(size, Some([height, width]));
                if height * width != size {
                    assert!(layout.is_none());
                    continue;
                }
                let layout = layout.unwrap();
                let labels = layout.regions.iter().map(|&i| 73 - 11 * i as i64).collect();
                let out = inspect(labels).unwrap();
                assert_eq!(out.blocks, Some(Blocks { height, width }));
                assert_eq!(out.regions, layout.regions);
                assert_eq!(out.implicit, width == height);
                assert!(out.walls.is_empty());
                assert_eq!(
                    out.sdk,
                    matches!((height, width), (2, 2) | (2, 3) | (3, 3) | (4, 4) | (5, 5))
                );
            }
        }
        let six = generated(6, None).unwrap();
        assert!(six.sdk && !six.implicit);
        assert_eq!(&six.regions[..6], &[0, 0, 0, 1, 1, 1]);
        assert_eq!(&six.regions[12..18], &[2, 2, 2, 3, 3, 3]);
    }
    #[test]
    fn irregular_groups_keep_their_membership_and_internal_edges() {
        let grid = inspect(vec![88, -7, -7, 88]).unwrap();
        assert_eq!(grid.regions, [0, 1, 1, 0]);
        assert_eq!(grid.walls, [[0, 1], [2, 3], [0, 2], [1, 3]]);
        assert!(grid.blocks.is_none() && !grid.sdk && !grid.implicit);
        let mixed = inspect(vec![0, 0, 0, 0, 1, 1, 2, 2, 1, 1, 2, 2, 3, 3, 3, 3]).unwrap();
        assert!(mixed.blocks.is_none());
        assert!(!mixed.walls.contains(&[4, 5]));
        assert!(mixed.walls.contains(&[5, 6]));
    }
    #[test]
    fn bad_areas_lengths_and_numbers_have_no_layout() {
        for size in [0, 1, 26, usize::MAX] {
            assert!(generated(size, None).is_none());
        }
        for dims in [[0, 0], [1, 0], [2, 2], [usize::MAX, 6]] {
            assert!(generated(6, Some(dims)).is_none());
        }
        for labels in [
            vec![],
            vec![0],
            vec![0, 0, 1],
            vec![0, 1, 2, 3],
            vec![0, 0, 1, 0],
            vec![i64::MIN, 1, 1, i64::MIN],
        ] {
            assert!(inspect(labels).is_none());
        }
        assert!(
            Request::Inspect {
                cells: 81,
                labels: vec![1; 4]
            }
            .evaluate()
            .is_none()
        );
    }
}
