use super::*;

#[derive(Serialize)]
pub(crate) struct Board {
    size: usize,
    faces: Vec<Face>,
    edges: Vec<Divider>,
}

#[derive(Serialize)]
struct Divider {
    first: usize,
    second: usize,
    points: [Point; 2],
}

// Room boards keep a padded rectangle. Resizable rings reserve a pair of
// sites per new radius and leave every existing coordinate in place.
fn axis(v: i32, radius: i32, rooms: bool) -> usize {
    if rooms {
        (v + radius) as usize
    } else if v < 0 {
        (-2 * v - 1) as usize
    } else {
        (2 * v) as usize
    }
}

pub(crate) fn hexagons(rooms: bool, side: usize) -> Option<Board> {
    if !matches!((rooms, side), (true, 5) | (false, 7 | 9)) {
        return None;
    }
    let radius = (side / 2) as i32;
    let r = 1. / 3_f64.sqrt();
    let mut faces = Vec::new();
    let mut sites = BTreeMap::new();
    for y in -radius..=radius {
        for x in -radius..=radius {
            if (x + y).abs() > radius {
                continue;
            }
            let u = f64::from(x) + f64::from(y) / 2.;
            let v = 1.5 * r * f64::from(y);
            let points = vec![
                [u, v - r],
                [u + 0.5, v - r / 2.],
                [u + 0.5, v + r / 2.],
                [u, v + r],
                [u - 0.5, v + r / 2.],
                [u - 0.5, v - r / 2.],
            ];
            sites.insert([x, y], faces.len());
            faces.push(Face {
                row: axis(y, radius, rooms),
                col: axis(x, radius, rooms),
                ..Face::new(points, [u, v], 1.)
            });
        }
    }
    let mut edges = Vec::new();
    if rooms {
        // In face order, visit the right, lower left and lower right sides.
        // Adjacency is axial, independent of the projected coordinates.
        for (first, face) in faces.iter().enumerate() {
            let (x, y) = (face.col as i32 - radius, face.row as i32 - radius);
            for (other, k) in [([x + 1, y], 1), ([x - 1, y + 1], 3), ([x, y + 1], 2)] {
                if let Some(&second) = sites.get(&other) {
                    edges.push(Divider {
                        first,
                        second,
                        points: [face.points[k], face.points[k + 1]],
                    });
                }
            }
        }
    }
    Some(Board {
        size: radius as usize + 1,
        faces,
        edges,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rings_grow_without_moving_surviving_cells() {
        let small = hexagons(false, 7).unwrap();
        let large = hexagons(false, 9).unwrap();
        assert_eq!((small.faces.len(), large.faces.len()), (37, 61));
        for f in small.faces {
            let survivor = large.faces.iter().find(|p| p.center == f.center).unwrap();
            assert_eq!((survivor.row, survivor.col), (f.row, f.col));
        }
        assert!(hexagons(true, 7).is_none());
        assert!(hexagons(false, 5).is_none());
        assert!(hexagons(false, usize::MAX).is_none());
    }

    #[test]
    fn room_sides_have_unique_ordered_pairs() {
        let b = hexagons(true, 5).unwrap();
        assert_eq!((b.faces.len(), b.edges.len()), (19, 42));
        let pairs: Vec<_> = b.edges.iter().map(|e| (e.first, e.second)).collect();
        assert_eq!(pairs[..3], [(0, 1), (0, 3), (0, 4)]);
        assert_eq!(pairs.iter().collect::<BTreeSet<_>>().len(), 42);
        assert!(pairs.iter().all(|&(a, b)| a < b));
    }
}
