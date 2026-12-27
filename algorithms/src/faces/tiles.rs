//! Square-based collections. Unit square numbers in the fixed dissections
//! are indices into the generator's input, never puzzle cell references.
use super::*;

pub(super) fn outlined(size: usize) -> Option<Diagram> {
    let groups: &[&[usize]] = match size {
        6 => &[&[0, 1], &[3, 4], &[18, 24, 25], &[27, 28]],
        8 => &[
            &[0, 8],
            &[3, 4],
            &[14, 15],
            &[25, 33],
            &[28, 36],
            &[30, 38, 39],
            &[48, 56, 57],
            &[52, 60],
            &[54, 55, 63],
        ],
        10 => &[
            &[0, 1, 10],
            &[4, 13, 14],
            &[6, 16, 17],
            &[30, 40, 41],
            &[33, 34],
            &[36, 46],
            &[61, 71],
            &[63, 73, 74],
            &[66, 67, 77],
        ],
        _ => return None,
    };
    let mut d = Diagram::new(size, size, size);
    let mut groups_at = vec![None; size * size];
    for &group in groups {
        for &slot in group {
            if groups_at.get_mut(slot)?.replace(group).is_some() {
                return None;
            }
        }
    }
    for (i, group) in groups_at.into_iter().enumerate() {
        let group = group.unwrap_or(std::slice::from_ref(&i));
        if group.first() != Some(&i) {
            continue;
        }
        let squares: Vec<_> = group
            .iter()
            .map(|&slot| [(slot % size) as i32, (slot / size) as i32])
            .collect();
        d.faces.push(outline(&squares)?);
    }
    Some(d)
}

// Remove opposite unit edges. Trace clockwise from the first square,
// retaining collinear corners where neighbors can meet.
fn outline(squares: &[Key]) -> Option<Face> {
    let mut edges = BTreeSet::new();
    for &[x, y] in squares {
        let p = [[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1]];
        for i in 0..4 {
            let (a, b) = (p[i], p[(i + 1) % 4]);
            if !edges.remove(&(b, a)) && !edges.insert((a, b)) {
                return None;
            }
        }
    }
    let mut next = BTreeMap::new();
    for (a, b) in edges {
        if next.insert(a, b).is_some() {
            return None;
        }
    }
    let start = *squares.first()?;
    let mut p = start;
    let mut points = Vec::new();
    while !next.is_empty() {
        points.push(p.map(f64::from));
        p = next.remove(&p)?;
    }
    if p != start {
        return None;
    }
    // Labels on an L belong inside its bend, clear of the concave corner.
    let bend = squares.iter().find(|&&[x, y]| {
        squares
            .iter()
            .filter(|&&[u, v]| (u - x).abs() + (v - y).abs() == 1)
            .count()
            == 2
    });
    let center = [0, 1].map(|axis| {
        bend.map_or_else(
            || squares.iter().map(|p| f64::from(p[axis])).sum::<f64>() / squares.len() as f64,
            |p| f64::from(p[axis]),
        ) + 0.5
    });
    Some(Face::new(points, center, 1.))
}

fn square(x: usize, y: usize, side: usize) -> Face {
    let (x, y, s) = (x as f64, y as f64, side as f64);
    Face::new(
        vec![[x, y], [x + s, y], [x + s, y + s], [x, y + s]],
        [x + s / 2., y + s / 2.],
        s,
    )
}

pub(super) fn merged(size: usize) -> Diagram {
    let mut d = Diagram::new(size, size, size);
    let mut large = vec![[size - 3, 1]];
    if size >= 6 {
        large.push([1, size - 3]);
    }
    d.faces.extend(large.iter().map(|&[x, y]| square(x, y, 2)));
    for y in 0..size {
        for x in 0..size {
            if !large
                .iter()
                .any(|&[u, v]| (u..u + 2).contains(&x) && (v..v + 2).contains(&y))
            {
                d.faces.push(square(x, y, 1));
            }
        }
    }
    d
}

pub(super) fn subdivided(size: usize) -> Diagram {
    let mut d = Diagram::new(size, 2 * size, 2 * size);
    let mid = size / 2;
    let last = size - 1;
    for y in 0..size {
        for x in 0..size {
            let quarter = (x == 0 && y == 0)
                || (x == last && y == last)
                || (size >= 5 && ((x == mid + 1 && y == 1) || (x == mid - 1 && y == last - 1)));
            let parts = if x == mid && y == mid {
                3
            } else if quarter {
                2
            } else {
                1
            };
            let span = 2. / f64::from(parts);
            let along = |v: usize, k: f64| 2. * v as f64 + k * span;
            let round = |n: f64| (n * 1000.).round() / 1000.;
            let point = |i, j| [round(along(x, f64::from(i))), round(along(y, f64::from(j)))];
            for j in 0..parts {
                for i in 0..parts {
                    let center = [along(x, f64::from(i) + 0.5), along(y, f64::from(j) + 0.5)];
                    d.faces.push(Face::new(
                        vec![
                            point(i, j),
                            point(i + 1, j),
                            point(i + 1, j + 1),
                            point(i, j + 1),
                        ],
                        center,
                        span,
                    ));
                }
            }
        }
    }
    d
}

// Four grids with eight bridge connections. The turn also rotates
// each path of two segments that the editor uses to draw the bridge.
pub(super) fn strips(size: usize) -> Diagram {
    let extent = 3 * size + 2;
    let mut d = Diagram::new(size, 2 * extent, 2 * extent);
    let (middle, last) = (size / 2, size - 1);
    for turn in 0..4 {
        let point = |mut x: i32, mut y: i32| {
            for _ in 0..turn {
                (x, y) = (-y, x);
            }
            [f64::from(x + extent as i32), f64::from(y + extent as i32)]
        };
        for row in 0..size {
            for col in 0..size {
                let x = (2 * col) as i32 - size as i32;
                let y = (2 * row) as i32 - extent as i32;
                d.faces.push(Face::new(
                    vec![
                        point(x, y),
                        point(x + 2, y),
                        point(x + 2, y + 2),
                        point(x, y + 2),
                    ],
                    point(x + 1, y + 1),
                    2.,
                ));
            }
        }
        let pairs = if turn % 2 == 1 {
            [[middle, last], [last, 0]]
        } else {
            [[0, last], [last, middle]]
        };
        for [row, col] in pairs {
            let y = (2 * row + 1) as i32 - extent as i32;
            let x = (size + 3 + 2 * col) as i32;
            let from = turn * size * size + row * size + last;
            let to = (turn + 1) % 4 * size * size + (last - col) * size;
            d.bridges.push(Bridge {
                ends: [from, to],
                path: [point(size as i32, y), point(x, y), point(x, -(size as i32))],
            });
        }
    }
    d
}

// Each tab on a length-two edge is traversed in reverse by the other
// face. Work in hundredths to keep coincident vertices identical.
fn tab(points: &mut Vec<Point>, a: Key, b: Key, size: i32) {
    const PROFILE: [Key; 7] = [
        [44, 0],
        [62, 10],
        [78, 36],
        [106, 44],
        [128, 32],
        [140, 10],
        [156, 0],
    ];
    let x = a[0].min(b[0]);
    let y = a[1].min(b[1]);
    let vertical = a[0] == b[0];
    let line = if vertical { x } else { y };
    let sign = if line == 0 || line == size {
        0
    } else if (x + 3 * y + i32::from(vertical)) % 4 < 2 {
        1
    } else {
        -1
    };
    let mut vertices = PROFILE.map(|[distance, depth]| {
        let [u, v] = if vertical {
            [sign * depth, distance]
        } else {
            [distance, sign * depth]
        };
        [f64::from(200 * x + u) / 100., f64::from(200 * y + v) / 100.]
    });
    if a != [x, y] {
        vertices.reverse();
    }
    points.push(a.map(|n| f64::from(2 * n)));
    points.extend(vertices);
}

pub(super) fn irregular(size: usize) -> Diagram {
    let mut d = Diagram::new(size, 2 * size, 2 * size);
    let mut taken = BTreeSet::new();
    for y in 0..size as i32 {
        for x in 0..size as i32 {
            if x > 0 && y > 0 {
                d.markers.push([f64::from(2 * x), f64::from(2 * y)]);
            }
            if taken.contains(&[x, y]) {
                continue;
            }
            let shape = (3 * x + 7 * y) % 9;
            let wide = shape <= 1 && x + 1 < size as i32 && taken.insert([x + 1, y]);
            let tall = matches!(shape, 4 | 5) && y + 1 < size as i32 && taken.insert([x, y + 1]);
            let (w, h) = (1 + i32::from(wide), 1 + i32::from(tall));
            let corners = [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
            let mut points = Vec::new();
            for (i, &[mut a, mut b]) in corners.iter().enumerate() {
                let [u, v] = corners[(i + 1) % 4];
                while [a, b] != [u, v] {
                    let next = [a + (u - a).signum(), b + (v - b).signum()];
                    tab(&mut points, [a, b], next, size as i32);
                    [a, b] = next;
                }
            }
            d.faces.push(Face::new(
                points,
                [f64::from(2 * x + w), f64::from(2 * y + h)],
                1.4,
            ));
        }
    }
    d
}
