//! Enumerate completed answers independently of the search propagators.
//! Check statuses, unique answers and the soundness of all partial entries.
use super::*;

fn set(bits: u32, i: usize) -> bool {
    bits & (1 << i) != 0
}
fn compare(got: ResultBoard, valid: impl Iterator<Item = (u32, u32)>, context: &str) {
    let solutions: Vec<_> = valid.collect();
    let status = match solutions.len() {
        0 => Status::Unsolvable,
        1 => Status::Solved,
        _ => Status::Multiple,
    };
    assert_eq!(got.status, status, "{context}: {solutions:?}");
    let mask = |cells: &Cells| cells.iter().fold(0, |v, &i| v | 1 << i);
    let dark = mask(&got.shaded);
    let edges = mask(&got.lines);
    for &(shading, lines) in &solutions {
        assert_eq!(dark & shading, dark, "{context}: speculative shade");
        assert_eq!(edges & lines, edges, "{context}: speculative line");
    }
    if status == Status::Solved {
        assert_eq!((dark, edges), solutions[0], "{context}");
    }
}
fn flood(graph: &[Cells], bits: u32, start: usize) -> u32 {
    let mut reached = bits & (1 << start);
    loop {
        let old = reached;
        for (i, links) in graph.iter().enumerate() {
            if set(reached, i) {
                for &j in links {
                    reached |= bits & (1 << j);
                }
            }
        }
        if reached == old {
            return reached;
        }
    }
}
fn connected(graph: &[Cells], bits: u32) -> bool {
    bits == 0 || flood(graph, bits, bits.trailing_zeros() as usize) == bits
}
fn assignments(count: usize, base: usize, start: i64) -> impl Iterator<Item = Labels> {
    (0..base.pow(count as u32)).map(move |raw| {
        (0..count)
            .filter_map(|i| {
                let n = raw / base.pow(i as u32) % base;
                (n != 0).then_some((i, n as i64 - 1 + start))
            })
            .collect()
    })
}

#[test]
fn islands_against_all_shadings() {
    let b = Rect::new(2, 3);
    let mut configurations = 0;
    for labels in assignments(6, 5, 1).filter(|a| a.len() <= 3) {
        configurations += 1;
        let valid = (0..64u32)
            .filter(|&v| {
                if !connected(&b.adj, v) || v & 27 == 27 || v & 54 == 54 {
                    return false;
                }
                let mut white = 63 ^ v;
                for &(i, n) in &labels {
                    let group = flood(&b.adj, white, i);
                    if group.count_ones() as i64 != n {
                        return false;
                    }
                    white &= !group;
                }
                white == 0
            })
            .map(|v| (v, 0));
        compare(
            shade::nurikabe(&b, labels.clone(), vec![], 1000).unwrap(),
            valid,
            &format!("islands {labels:?}"),
        );
    }
    assert_eq!(configurations, 1545);
}

#[test]
fn rooms_against_all_shadings() {
    let b = Rect::new(3, 3);
    let rooms: Vec<Cells> = (0..3).map(|c| vec![c, c + 3, c + 6]).collect();
    for labels in assignments(3, 5, 0) {
        let valid = (0..512)
            .filter(|&v| {
                connected(&b.adj, v ^ 511)
                    && (0..9).all(|i| !set(v, i) || b.adj[i].iter().all(|&j| !set(v, j)))
                    && (0..3).all(|row| v & (7 << (row * 3)) != 0)
                    && labels
                        .iter()
                        .all(|&(i, n)| rooms[i].iter().filter(|&&j| set(v, j)).count() as i64 == n)
            })
            .map(|v| (v, 0));
        compare(
            shade::heyawake(&b, rooms.clone(), labels.clone(), 1000).unwrap(),
            valid,
            &format!("rooms {labels:?}"),
        );
    }
}

#[test]
fn capes_against_all_shadings() {
    let b = Rect::new(3, 3);
    let mut possible = vec![];
    for v in 1..512u32 {
        if !connected(&b.adj, v ^ 511)
            || [27, 54, 216, 432]
                .iter()
                .any(|&mask| v & mask == 0 || v & mask == mask)
        {
            continue;
        }
        let mut caps = vec![];
        for i in 0..b.n {
            if set(v, i) || b.adj[i].iter().filter(|&&j| !set(v, j)).count() != 1 {
                continue;
            }
            let mut count = 1;
            for &j in &b.adj[i] {
                if !set(v, j) {
                    count += 1;
                    if let Some(k) = j.checked_mul(2).and_then(|p| p.checked_sub(i))
                        && b.adj[j].contains(&k)
                        && !set(v, k)
                    {
                        count += 1;
                    }
                }
            }
            caps.push((i, count));
        }
        possible.push((v, caps));
    }
    for mask in 0..512u32 {
        for n in [-1, 2, 3] {
            let labels: Labels = (0..9).filter(|&i| set(mask, i)).map(|i| (i, n)).collect();
            let valid = possible
                .iter()
                .filter(|(_, caps)| {
                    caps.len() == mask.count_ones() as usize
                        && caps
                            .iter()
                            .all(|&(i, k)| set(mask, i) && (n == -1 || k == n))
                })
                .map(|(v, _)| (*v, 0));
            compare(
                shade::nurimisaki(&b, labels, 1000).unwrap(),
                valid,
                &format!("capes {mask} {n}"),
            );
        }
    }
}

struct Cycle {
    bits: u32,
    active: u32,
    straight: u32,
    neighbors: Vec<Cells>,
}
fn cycles() -> Vec<Cycle> {
    let mut result = vec![];
    let endpoints = [
        (0, 1),
        (1, 2),
        (3, 4),
        (4, 5),
        (6, 7),
        (7, 8),
        (0, 3),
        (1, 4),
        (2, 5),
        (3, 6),
        (4, 7),
        (5, 8),
    ];
    for bits in 1..4096 {
        let mut neighbors = vec![vec![]; 9];
        for (e, &(i, j)) in endpoints.iter().enumerate() {
            if set(bits, e) {
                neighbors[i].push(j);
                neighbors[j].push(i);
            }
        }
        if neighbors.iter().any(|v| !matches!(v.len(), 0 | 2)) {
            continue;
        }
        let mut active = 0;
        let mut straight = 0;
        for (i, links) in neighbors.iter().enumerate() {
            if let &[a, b] = links.as_slice() {
                active |= 1 << i;
                if a + b == 2 * i {
                    straight |= 1 << i;
                }
            }
        }
        if connected(&neighbors, active) {
            result.push(Cycle {
                bits,
                active,
                straight,
                neighbors,
            });
        }
    }
    result
}

#[test]
fn slither_and_pearls_against_every_cycle() {
    let cycles = cycles();
    assert_eq!(cycles.len(), 13);
    let b = Rect::new(2, 2);
    let sides = [[0, 2, 6, 7], [1, 3, 7, 8], [2, 4, 9, 10], [3, 5, 10, 11]];
    for labels in assignments(4, 5, 0) {
        let valid = cycles
            .iter()
            .filter(|c| {
                labels
                    .iter()
                    .all(|&(i, n)| sides[i].iter().filter(|&&e| set(c.bits, e)).count() as i64 == n)
            })
            .map(|c| (0, c.bits));
        compare(
            loops::slither(&b, labels.clone(), 1000).unwrap(),
            valid,
            &format!("slither {labels:?}"),
        );
    }
    let b = Rect::new(3, 3);
    for pearls in assignments(9, 3, 1).filter(|a| a.len() <= 3) {
        let valid = cycles
            .iter()
            .filter(|c| {
                pearls.iter().all(|&(i, n)| {
                    set(c.active, i)
                        && if n == 1 {
                            set(c.straight, i)
                                && c.neighbors[i].iter().any(|&j| !set(c.straight, j))
                        } else {
                            !set(c.straight, i)
                                && c.neighbors[i].iter().all(|&j| set(c.straight, j))
                        }
                })
            })
            .map(|c| (0, c.bits));
        compare(
            loops::mashu(&b, pearls.clone(), 1000).unwrap(),
            valid,
            &format!("pearls {pearls:?}"),
        );
    }
}

#[test]
fn arrows_against_every_cycle() {
    let b = Rect::new(3, 3);
    let cycles = cycles();
    for i in 0..9 {
        for k in 0..9 {
            if i == k {
                continue;
            }
            for dir in DIRS {
                for n in [0, 1, 2] {
                    let blocked = (1 << i) | (1 << k);
                    let valid = cycles.iter().filter_map(|c| {
                        if c.active & blocked != 0 {
                            return None;
                        }
                        let black = 511 ^ (blocked | c.active);
                        if (0..9).any(|a| set(black, a) && b.adj[a].iter().any(|&j| set(black, j)))
                        {
                            return None;
                        }
                        (b.ray(i, dir).filter(|&a| set(black, a)).count() as i64 == n)
                            .then_some((black, c.bits))
                    });
                    let got =
                        loops::yajilin(&b, vec![(i, n, dir.0, dir.1)], vec![k], 1000).unwrap();
                    compare(got, valid, &format!("arrows {i} {k} {dir:?} {n}"));
                }
            }
        }
    }
}
