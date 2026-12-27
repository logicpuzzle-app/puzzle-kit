//! Rectangular external samples use an axis-ordered list of shared sides.
//! Region membership uses incidence, with members presented in sample order.
use crate::graph::groups;
use serde::{Deserialize, Serialize};
pub(crate) type Pair = [usize; 2];

pub(crate) fn pairs(h: usize, w: usize) -> Vec<Pair> {
    let mut pairs = Vec::new();
    for i in 0..h * w {
        if i % w + 1 < w {
            pairs.push([i, i + 1]);
        }
    }
    for i in 0..(h - 1) * w {
        pairs.push([i, i + w]);
    }
    pairs
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct Request {
    pub(crate) h: usize,
    pub(crate) w: usize,
    pub(crate) borders: Vec<u8>,
    pub(crate) excluded: Vec<usize>,
}
#[derive(Serialize)]
pub(crate) struct Regions {
    pub(crate) links: Vec<Vec<usize>>,
    pub(crate) labels: Vec<i32>,
    pub(crate) rooms: Vec<Vec<usize>>,
    pub(crate) incomplete: bool,
}

pub(crate) fn partition(input: Request) -> Option<Regions> {
    let Request {
        h,
        w,
        borders,
        excluded,
    } = input;
    if h == 0 || w == 0 || h.checked_mul(w)? > 1_048_576 {
        return None;
    }
    let mut skip = vec![false; h * w];
    for i in excluded {
        *skip.get_mut(i)? = true;
    }
    split(h * w, &pairs(h, w), &borders, &skip)
}

pub(crate) fn split(n: usize, pairs: &[Pair], borders: &[u8], skip: &[bool]) -> Option<Regions> {
    if pairs.len() != borders.len() || skip.len() != n {
        return None;
    }
    let mut links = vec![vec![]; n];
    for (&[a, b], &cut) in pairs.iter().zip(borders) {
        if cut > 1 {
            return None;
        }
        if cut == 1 || skip[a] || skip[b] {
            continue;
        }
        links[a].push(b);
        links[b].push(a);
    }
    let mut rooms = groups(&links, (0..n).filter(|&i| !skip[i]), |_, _| true);
    let mut labels = vec![-1; n];
    for (k, room) in rooms.iter_mut().enumerate() {
        room.sort_unstable();
        for &i in room.iter() {
            labels[i] = k as i32;
        }
    }
    let incomplete = pairs
        .iter()
        .zip(borders)
        .any(|(&[a, b], &cut)| cut == 1 && labels[a] >= 0 && labels[a] == labels[b]);
    Some(Regions {
        links,
        labels,
        rooms,
        incomplete,
    })
}
/// An explicit list may leave cells unlabeled. Preserve each listed room,
/// even a singleton, but never turn the unlabeled area into another room.
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct Listed {
    h: usize,
    w: usize,
    rooms: Vec<Vec<usize>>,
}

#[derive(Serialize)]
pub(crate) struct Layout {
    labels: Vec<i32>,
    borders: Vec<u8>,
    groups: Vec<Vec<usize>>,
}

pub(crate) fn layout(input: Listed) -> Option<Layout> {
    let Listed { h, w, rooms } = input;
    let n = h.checked_mul(w)?;
    if !(1..=1_048_576).contains(&n) || rooms.len() > n {
        return None;
    }
    let mut labels = vec![-1; n];
    for (label, room) in rooms.iter().enumerate() {
        if room.is_empty() {
            return None;
        }
        for &slot in room {
            let old = labels.get_mut(slot)?;
            if *old != -1 {
                return None;
            }
            *old = label as i32;
        }
    }
    let sides = pairs(h, w);
    let borders = sides
        .iter()
        .map(|&[a, b]| u8::from(labels[a] != labels[b]))
        .collect::<Vec<_>>();
    let skip = labels.iter().map(|&label| label == -1).collect::<Vec<_>>();
    let groups = split(n, &sides, &borders, &skip)?.rooms;
    // Since different labels cannot connect, any extra component means a
    // disconnected label. Do not silently split it in the editor.
    (groups.len() == rooms.len()).then_some(Layout {
        labels,
        borders,
        groups,
    })
}

/// A district of area n can contain at most k different positive areas
/// if k(k+1)/2 <= n. Use integer arithmetic at the triangular boundaries.
pub(crate) fn rank(n: u32) -> usize {
    ((1 + 8 * u64::from(n)).isqrt() - 1) as usize / 2
}

pub(crate) fn digit_limits(request: Request, ranked: bool) -> Option<Vec<u32>> {
    let part = partition(request)?;
    let mut limits = vec![0; part.labels.len()];
    for room in part.rooms {
        let max = if ranked {
            rank(room.len() as u32)
        } else {
            room.len()
        };
        for i in room {
            limits[i] = max as u32;
        }
    }
    Some(limits)
}

/// Explicit block dimensions take precedence. For a square of order n,
/// default to the factor pair of n closest to a square.
pub(crate) fn block([h, w, rows, cols]: [usize; 4]) -> Option<[usize; 2]> {
    if !(1..=1_048_576).contains(&h.checked_mul(w)?) {
        return None;
    }
    if rows != 0
        && cols != 0
        && h.is_multiple_of(rows)
        && w.is_multiple_of(cols)
        && (h != w || rows * cols == h)
    {
        return Some([rows, cols]);
    }
    if h != w {
        return Some([h, w]);
    }
    let height = (1..=h.isqrt()).rev().find(|&k| h.is_multiple_of(k))?;
    Some([height, h / height])
}

/// Dense row-major membership for a regular block decoration. Keep the
/// established fallback for rectangular, non-Sudoku number boards.
pub(crate) fn block_map(dimensions: [usize; 4]) -> Option<Vec<usize>> {
    let [h, w, ..] = dimensions;
    let [height, width] = block(dimensions)?;
    Some(
        (0..h * w)
            .map(|i| (i / w / height) * (w / width) + i % w / width)
            .collect(),
    )
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn listed_rooms_match_the_same_slots_after_a_round_trip() {
        let input = |rooms| Listed { h: 2, w: 3, rooms };
        let result = layout(input(vec![vec![5, 2], vec![3]])).unwrap();
        assert_eq!(result.labels, [-1, -1, 0, 1, -1, 0]);
        assert_eq!(result.groups, [vec![2, 5], vec![3]]);
        assert_eq!(result.borders, [0, 1, 1, 1, 1, 0, 0]);
        assert!(layout(input(vec![vec![0, 2]])).is_none());
        assert!(layout(input(vec![vec![0, 1], vec![1]])).is_none());
        assert!(layout(input(vec![vec![]])).is_none());
        assert!(layout(input(vec![vec![6]])).is_none());
    }
    #[test]
    fn block_dimensions_and_area_ranks() {
        assert_eq!(block([9, 9, 2, 4]), Some([3, 3]));
        assert_eq!(block([6, 6, 3, 2]), Some([3, 2]));
        assert_eq!(block([7, 7, 0, 0]), Some([1, 7]));
        assert_eq!(block([8, 6, 0, 0]), Some([8, 6]));
        assert_eq!(block([0, 9, 0, 0]), None);
        assert_eq!(
            [0, 1, 2, 3, 5, 6, 9, 10].map(rank),
            [0, 1, 1, 2, 2, 3, 3, 4]
        );
        let board = Request {
            h: 2,
            w: 2,
            borders: vec![0; 4],
            excluded: vec![1],
        };
        assert_eq!(digit_limits(board, true).unwrap(), [2, 0, 2, 2]);
    }
    #[test]
    fn internal_wall_and_exclusion_use_the_same_incidence() {
        let pairs = pairs(2, 2);
        let r = split(4, &pairs, &[1, 0, 0, 0], &[false; 4]).unwrap();
        assert!(r.incomplete);
        assert_eq!(r.rooms, [vec![0, 1, 2, 3]]);
        let r = split(4, &pairs, &[1, 0, 0, 0], &[false, false, true, false]).unwrap();
        assert!(!r.incomplete);
        assert_eq!(r.rooms, [vec![0], vec![1, 3]]);
        assert_eq!(r.labels, [0, 1, -1, 1]);
    }
}
