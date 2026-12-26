//! Flat projections of the fixed three dimensional and rhombus collections.
use super::*;

// Limit a centered, axis-aligned label by each supporting line of a
// convex polygon. A bounding box would extend outside a slanted face.
fn convex(points: [Point; 4]) -> Face {
    let x = points.iter().map(|p| p[0]).sum::<f64>() / 4.;
    let y = points.iter().map(|p| p[1]).sum::<f64>() / 4.;
    let mut span = f64::INFINITY;
    for (i, &[a, b]) in points.iter().enumerate() {
        let [u, v] = points[(i + 1) % 4];
        let (dx, dy) = (u - a, v - b);
        span = span.min(2. * (dx * (y - b) - dy * (x - a)).abs() / (dx.abs() + dy.abs()));
    }
    Face::new(points.into(), [x, y], span * 1.12)
}

fn panel(diagram: &mut Diagram, point: impl Fn(f64, f64) -> Point) {
    for row in 0..diagram.size {
        for col in 0..diagram.size {
            let (x, y) = (col as f64, row as f64);
            diagram.faces.push(convex([
                point(x, y),
                point(x + 1., y),
                point(x + 1., y + 1.),
                point(x, y + 1.),
            ]));
        }
    }
}

pub(super) fn cube(size: usize) -> Diagram {
    let mut d = Diagram::new(size, 2 * size, 2 * size);
    let n = size as f64;
    panel(&mut d, |x, y| [n + x - y, (x + y) / 2.]);
    panel(&mut d, |x, y| [x, (n + x) / 2. + y]);
    panel(&mut d, |x, y| [n + x, n - x / 2. + y]);
    d
}

pub(super) fn stacked(size: usize) -> Diagram {
    let column = (4 * size).div_ceil(3) + 1;
    let row = size + 1;
    let mut d = Diagram::new(size, row * size.div_ceil(2) - 1, 2 * column - 1);
    for z in 0..size {
        let left = (z % 2 * column) as f64;
        let top = (z / 2 * row) as f64;
        let base = d.faces.len();
        panel(&mut d, |x, y| {
            [
                ((left + x + (size as f64 - y) / 3.) * 1000.).round() / 1000.,
                top + y,
            ]
        });
        for (i, face) in d.faces[base..].iter_mut().enumerate() {
            face.cube = Some(Cube {
                x: i % size,
                y: i / size,
                z,
            });
            // Matching positions on consecutive levels share a face even
            // though the drawn panels are laid out side by side.
            if z > 0 {
                d.contacts.push([base + i - size * size, base + i]);
            }
        }
    }
    d
}

pub(super) fn perspective(size: usize) -> Diagram {
    // Work in sixths until the last projection step.
    let n = size as i32;
    let scale = |depth: i32| 6 + depth * (depth + 3) / 2;
    let offset = scale(n) * n;
    let extent = (offset as usize).div_ceil(3);
    let mut d = Diagram::new(size, extent, extent);
    let round = |p: i32| (f64::from(p + offset) * 1000. / 6.).round() / 1000.;
    let point = |x: i32, y: i32| [round(x), round(y)];
    panel(&mut d, |x, y| {
        point((2 * x as i32 - n) * 6, (2 * y as i32 - n) * 6)
    });
    for depth in 0..n {
        for side in 0..4 {
            let rim = |k, level| {
                let s = scale(level);
                let (a, b) = ((2 * k - n) * s, n * s);
                match side {
                    0 => point(a, -b),
                    1 => point(b, a),
                    2 => point(-a, b),
                    _ => point(-b, -a),
                }
            };
            for k in 0..n {
                d.faces.push(convex([
                    rim(k, depth + 1),
                    rim(k + 1, depth + 1),
                    rim(k + 1, depth),
                    rim(k, depth),
                ]));
            }
        }
    }
    d
}

pub(super) fn rhombuses(size: usize) -> Diagram {
    let cols = size / 2 + 1;
    let rows = size * 2;
    let mut d = Diagram::new(size, rows + 2, cols * 3);
    let altitude = 3_f64.sqrt() / 2.;
    let mut add = |corners: [Key; 4]| {
        let points = corners.map(|[x, y]| {
            [
                f64::from(x) / 2.,
                (f64::from(y + 1) * altitude * 1000.).round() / 1000.,
            ]
        });
        d.faces.push(convex(points));
    };
    for y in 0..=rows as i32 {
        let odd = y % 2;
        for col in odd..cols as i32 {
            let x = 6 * col + 3 * (1 - odd);
            add([[x, y - 1], [x + 1, y], [x, y + 1], [x - 1, y]]);
        }
        if y == rows as i32 {
            break;
        }
        for col in 0..cols as i32 {
            let x = 6 * col;
            let left = [
                [x + odd, y],
                [x + 2 + odd, y],
                [x + 3 - odd, y + 1],
                [x + 1 - odd, y + 1],
            ];
            add(left);
            add(left.map(|[u, v]| [2 * x + 6 - u, v]));
        }
    }
    d
}
