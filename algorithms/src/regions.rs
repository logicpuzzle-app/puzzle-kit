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
    h: usize,
    w: usize,
    borders: Vec<u8>,
    excluded: Vec<usize>,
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
#[cfg(test)]
mod tests {
    use super::*;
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
