use super::*;
use std::collections::{BTreeMap, BTreeSet};

fn side([a, b]: Pair, w: usize) -> Pair {
    let origin = a + a / w;
    if a % w == b % w {
        [origin + w + 1, origin + w + 2]
    } else {
        [origin + 1, origin + w + 2]
    }
}

fn bounds(room: &[usize], w: usize) -> [usize; 4] {
    room.iter().fold(
        [usize::MAX, usize::MAX, 0, 0],
        |[top, left, bottom, right], &i| {
            [
                top.min(i / w),
                left.min(i % w),
                bottom.max(i / w),
                right.max(i % w),
            ]
        },
    )
}

type Points = Vec<(i32, i32)>;
fn outline(room: &[usize], w: usize) -> Points {
    let mut variants = Vec::with_capacity(8);
    for sign in [1, -1] {
        let mut points: Points = room
            .iter()
            .map(|i| ((i / w) as i32, sign * (i % w) as i32))
            .collect();
        for _ in 0..4 {
            let top = points.iter().map(|p| p.0).min().unwrap_or(0);
            let left = points.iter().map(|p| p.1).min().unwrap_or(0);
            let mut normalized: Points = points.iter().map(|&(r, c)| (r - top, c - left)).collect();
            normalized.sort_unstable();
            variants.push(normalized);
            for p in &mut points {
                *p = (p.1, -p.0);
            }
        }
    }
    variants.into_iter().min().unwrap_or_default()
}

fn connected(d: &Input, slots: &[usize]) -> bool {
    let mut remaining: BTreeSet<_> = slots.iter().copied().collect();
    let Some(first) = remaining.pop_first() else {
        return false;
    };
    let mut queue = vec![first];
    while let Some(i) = queue.pop() {
        for dir in 1..=4 {
            if let Some(j) = d.next(i, dir)
                && remaining.remove(&j)
            {
                queue.push(j);
            }
        }
    }
    remaining.is_empty()
}

fn chocolate(d: &Input, room: &Cells, gray: Cells) -> Proof {
    if gray.len() * 2 != room.len() {
        return Some(issue("unequal-parts", room.clone()));
    }
    let white: Cells = room
        .iter()
        .copied()
        .filter(|i| gray.binary_search(i).is_err())
        .collect();
    if !connected(d, &gray) {
        return Some(issue("split-color", gray));
    }
    if !connected(d, &white) {
        return Some(issue("split-color", white));
    }
    (outline(&gray, d.w) != outline(&white, d.w)).then(|| issue("different-parts", room.clone()))
}

#[derive(Default)]
struct Letters {
    offsets: BTreeMap<String, (Points, Cells)>,
    shapes: BTreeMap<Points, Cells>,
}
impl Letters {
    fn inspect(&mut self, d: &Input, room: &Cells, closed: bool) -> Proof {
        let labels: Cells = room
            .iter()
            .copied()
            .filter(|&i| !d.cells[i].is_null())
            .collect();
        if labels.len() > 1 {
            return Some(issue("multiple-letters", labels));
        }
        if !closed {
            return None;
        }
        let Some(&anchor) = labels.first() else {
            return Some(issue("missing-letter", room.clone()));
        };
        let key = d.cells[anchor].as_str()?;
        let offsets: Points = room
            .iter()
            .map(|i| {
                (
                    (i / d.w) as i32 - (anchor / d.w) as i32,
                    (i % d.w) as i32 - (anchor % d.w) as i32,
                )
            })
            .collect();
        if let Some((points, same)) = self.offsets.get(key) {
            return (points != &offsets)
                .then(|| issue("letter-offset", [same.as_slice(), room].concat()));
        }
        let shape = outline(room, d.w);
        if let Some(same) = self.shapes.get(&shape) {
            return Some(issue("same-outline", [same.as_slice(), room].concat()));
        }
        self.shapes.insert(shape, room.clone());
        self.offsets.insert(key.to_owned(), (offsets, room.clone()));
        None
    }
}

fn bend(d: &Input, room: &Cells, closed: bool) -> Proof {
    let corners: Cells = room
        .iter()
        .copied()
        .filter(|&i| d.cells[i].is_number() || d.cells[i] == "circle")
        .collect();
    if corners.len() > 1 {
        return Some(issue("two-corners", corners));
    }
    let corner = corners.first().copied();
    if let Some(n) = corner.and_then(|i| d.cells[i].as_i64())
        && (n < room.len() as i64 || closed && n != room.len() as i64)
    {
        return Some(issue("bend-size", room.clone()));
    }
    if !closed {
        return None;
    }
    if room.len() < 3 {
        return Some(issue("short-l", room.clone()));
    }
    let w = d.w;
    let [t, l, b, r] = bounds(room, w);
    let ends = [t * w + l, t * w + r, b * w + l, b * w + r];
    let bend = ends.iter().copied().find(|&i| {
        r > l
            && b > t
            && room.len() == b - t + r - l + 1
            && room.iter().all(|&j| j % w == i % w || j / w == i / w)
    });
    let Some(center) = bend else {
        return Some(issue("invalid-l", room.clone()));
    };
    if let Some(i) = corner
        && i != center
    {
        return Some(issue("wrong-bend", [i, center]));
    }
    let dist = |i: usize| (i / w).abs_diff(center / w) + (i % w).abs_diff(center % w);
    for &i in room {
        let Some(mark) = d.cells[i].as_str() else {
            continue;
        };
        if matches!(mark, "circle" | "question") {
            continue;
        }
        if !ends.contains(&i)
            || i == center
            || d.target(i)
                .is_none_or(|j| room.binary_search(&j).is_err() || dist(j) >= dist(i))
        {
            return Some(issue(
                "arm-direction",
                if i == center {
                    vec![i]
                } else {
                    vec![i, center]
                },
            ));
        }
    }
    None
}

pub(super) fn inspect(d: &Input, pairs: &[Pair]) -> Proof {
    let overlay = |i: usize| d.overlays.as_ref()?.get(i)?.as_ref();
    let mark = |i: usize| {
        overlay(i)
            .map(|c| c.0.as_str())
            .or_else(|| d.cells[i].as_str())
    };
    let digit = |i: usize| overlay(i).map(|c| &c.1).unwrap_or(&d.cells[i]);
    let mut meetings = BTreeMap::<usize, Vec<Pair>>::new();
    for (k, &[a, b]) in pairs.iter().enumerate() {
        if d.value(k) != 1 {
            continue;
        }
        let line = side([a, b], d.w);
        if d.kind == Photo && mark(a) == Some("circle") && mark(b) == Some("circle") {
            return Some(issue("separated-circles", [a, b]).sides(vec![line]));
        }
        if d.kind == Bends
            && (d.cells[a].is_string() && d.target(a) == Some(b)
                || d.cells[b].is_string() && d.target(b) == Some(a))
        {
            return Some(issue("arm-end", [a, b]).sides(vec![line]));
        }
        if d.kind == Tatami {
            for v in line {
                let lines = meetings.entry(v).or_default();
                lines.push(line);
                if lines.len() == 4 {
                    return Some(issue("four-mats", []).at(v).sides(lines.clone()));
                }
            }
        }
    }

    let excluded: Vec<_> = d.cells.iter().map(|v| v == "unused").collect();
    let borders: Vec<_> = d.values.iter().map(|&v| u8::from(v != Some(0))).collect();
    let layout = split(d.n(), pairs, &borders, &excluded)?;
    let mut open = vec![false; layout.rooms.len()];
    for (k, &[a, b]) in pairs.iter().enumerate() {
        let (x, y) = (layout.labels[a], layout.labels[b]);
        if x < 0 || y < 0 {
            continue;
        }
        if d.value(k) == 1 && x == y {
            let route = path(&layout.links, a, b)?;
            return Some(issue("internal-border", route).sides(vec![side([a, b], d.w)]));
        }
        if d.values[k].is_none() && x != y {
            open[x as usize] = true;
            open[y as usize] = true;
        }
    }
    let mut letters = Letters::default();
    for (n, room) in layout.rooms.iter().enumerate() {
        let closed = !open[n];
        if d.kind == Letters {
            if let Some(bad) = letters.inspect(d, room, closed) {
                return Some(bad);
            }
            continue;
        }
        if d.kind == Bends {
            if let Some(bad) = bend(d, room, closed) {
                return Some(bad);
            }
            continue;
        }
        if d.kind == Chocolate {
            let gray: Cells = room
                .iter()
                .copied()
                .filter(|&i| mark(i) == Some("gray"))
                .collect();
            for &i in room {
                let count = if mark(i) == Some("gray") {
                    gray.len()
                } else {
                    room.len() - gray.len()
                } as i64;
                if let Some(size) = digit(i).as_i64()
                    && (count > size || closed && count != size)
                {
                    return Some(issue("color-count", room.clone()));
                }
            }
            if closed && let Some(bad) = chocolate(d, room, gray) {
                return Some(bad);
            }
            continue;
        }
        let clues: Cells = room
            .iter()
            .copied()
            .filter(|&i| digit(i).is_number() || digit(i) == "question" || digit(i) == "?")
            .collect();
        if clues.len() > 1 {
            return Some(issue("multiple-clues", clues));
        }
        if closed && clues.is_empty() {
            return Some(issue("missing-clue", room.clone()));
        }
        let size = clues.first().and_then(|&i| digit(i).as_i64());
        let [top, left, bottom, right] = bounds(room, d.w);
        if d.kind == Tatami {
            if left != right && top != bottom {
                return Some(issue("mat-width", room.clone()));
            }
            if closed && size == Some(room.len() as i64) {
                return Some(issue("mat-length", room.clone()));
            }
        } else if d.kind == Photo {
            if closed && room.len() != (bottom - top + 1) * (right - left + 1) {
                return Some(issue("photo-shape", room.clone()));
            }
            let count = room.iter().filter(|&&i| mark(i) == Some("circle")).count() as i64;
            if size.is_some_and(|goal| count > goal || closed && count != goal) {
                return Some(issue("photo-count", room.clone()));
            }
        }
    }
    None
}
