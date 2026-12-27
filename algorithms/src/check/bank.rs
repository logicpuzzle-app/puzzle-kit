//! Piece lists have their own local coordinates. A submitted component
//! consumes exactly one copy of a listed shape, up to rotation or reflection.
use super::shape::Shape;
use super::*;

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(super) struct Input {
    black: Cells,
    bank: Vec<String>,
}

#[derive(Serialize)]
pub(crate) struct Piece {
    picture: String,
    code: String,
    area: usize,
}

/// The public SDK uses one base-36 digit per dimension. Blank margins
/// are trimmed in the editor before committing the immutable picture.
fn piece(source: &str) -> Option<(Piece, Shape)> {
    if source.is_empty() || source.len() > 35 * 36 - 1 {
        return None;
    }
    let rows = source.split('/').map(str::as_bytes).collect::<Vec<_>>();
    let h = rows.len();
    let w = rows.first()?.len();
    if h > 35 || !(1..=35).contains(&w) || rows.iter().any(|row| row.len() != w) {
        return None;
    }
    let mut slots = vec![None; h * w];
    let mut positions = vec![];
    for (y, row) in rows.iter().enumerate() {
        for (x, &c) in row.iter().enumerate() {
            match c {
                b'#' => {
                    slots[y * w + x] = Some(positions.len());
                    positions.push((y, x));
                }
                b'.' => (),
                _ => return None,
            }
        }
    }
    let cells = positions
        .iter()
        .map(|&(y, x)| {
            let adj = DIRS
                .iter()
                .filter_map(|&(dy, dx)| {
                    let ny = y.checked_add_signed(dy)?;
                    let nx = x.checked_add_signed(dx)?;
                    if ny < h && nx < w {
                        slots[ny * w + nx]
                    } else {
                        None
                    }
                })
                .collect();
            (y, x, adj)
        })
        .collect();
    let g = Grid::new(Board {
        height: h,
        width: w,
        cells,
    })?;
    if g.components(g.all()).len() != 1 {
        return None;
    }
    let all = g.all().collect::<Vec<_>>();
    let [top, left, bottom, right] = g.bounds(&all);
    let mut picture = String::new();
    let mut code = String::new();
    for n in [right - left + 1, bottom - top + 1] {
        code.push(char::from_digit(n as u32, 36)?);
    }
    let mut bits = 0;
    let mut len = 0;
    for (i, row) in rows[top..=bottom].iter().enumerate() {
        if i > 0 {
            picture.push('/');
        }
        for &c in &row[left..=right] {
            picture.push(c as char);
            bits = (bits << 1) | u32::from(c == b'#');
            len += 1;
            if len == 5 {
                code.push(char::from_digit(bits, 36)?);
                bits = 0;
                len = 0;
            }
        }
    }
    if len > 0 {
        code.push(char::from_digit(bits << (5 - len), 36)?);
    }
    code.truncate(code.trim_end_matches('0').len());
    Some((
        Piece {
            picture,
            code,
            area: g.len(),
        },
        g.shape(&all),
    ))
}

pub(crate) fn describe(bank: Vec<String>) -> Option<Vec<Piece>> {
    bank.iter()
        .map(|s| piece(s).map(|(info, _)| info))
        .collect()
}

fn pieces(g: &Grid, r: &mut Report, bank: &[String], groups: &[Cells]) -> Option<()> {
    let mut counts = BTreeMap::<Shape, usize>::new();
    for source in bank {
        let (info, key) = piece(source)?;
        if info.picture != *source {
            return None;
        }
        *counts.entry(key).or_default() += 1;
    }
    let mut extra = None;
    for group in groups {
        let id = g.shape(group);
        if let Some(n) = counts.get_mut(&id)
            && *n != 0
        {
            *n -= 1;
        } else {
            extra = Some(group.clone());
            break;
        }
    }
    r.test("bankSet", !bank.is_empty());
    r.add(
        "bankMatch",
        extra.or_else(|| counts.values().any(|n| *n != 0).then(Vec::new)),
    );
    Some(())
}

pub(super) fn evaluate(g: &Grid, r: &mut Report, input: Input) -> Option<()> {
    if g.len() != g.h * g.w {
        return None;
    }
    let dark = g.marked(&input.black)?;
    pieces(g, r, &input.bank, &g.components(input.black))?;
    r.add(
        "parkWhite",
        g.components(g.all().filter(|&i| !dark[i])).get(1).cloned(),
    );
    Some(())
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(super) struct Fleet {
    black: Cells,
    labels: Labels,
    bank: Vec<String>,
    totals: Vec<Option<usize>>,
}

// The SDK names the exposed end of a ship. Bits here describe the
// neighbors occupied by the ship, clockwise starting from north.
fn fits(mask: u8, clue: i64) -> bool {
    match clue {
        -1 => true,
        1 => mask == 4,
        2 => mask == 1,
        3 => mask == 2,
        4 => mask == 8,
        5 => mask & 5 == 5 || mask & 10 == 10,
        6 => mask == 0,
        7 => mask == 6,
        8 => mask == 12,
        9 => mask == 3,
        10 => mask == 9,
        _ => false,
    }
}

pub(super) fn fleet(g: &Grid, r: &mut Report, input: Fleet) -> Option<()> {
    if g.len() != g.h * g.w || input.labels.iter().any(|&(_, n)| !(-1..=10).contains(&n)) {
        return None;
    }
    let dark = g.marked(&input.black)?;
    let labels = g.lookup(&input.labels)?;
    let groups = g.components(input.black);
    pieces(g, r, &input.bank, &groups)?;
    r.add("fillLineCount", g.line_totals(&dark, &input.totals)?);
    r.add(
        "shipPart",
        g.all().find_map(|i| {
            let n = labels[i]?;
            if n == 0 {
                return dark[i].then(|| vec![i]);
            }
            let mut mask = 0;
            for (bit, delta) in [(-1, 0), (0, 1), (1, 0), (0, -1)].into_iter().enumerate() {
                if g.step(i, delta).is_some_and(|j| dark[j]) {
                    mask |= 1 << bit;
                }
            }
            (!dark[i] || !fits(mask, n)).then(|| vec![i])
        }),
    );
    let mut owners = vec![None; g.len()];
    for (id, group) in groups.iter().enumerate() {
        for &i in group {
            owners[i] = Some(id);
        }
    }
    r.add(
        "shipCorner",
        g.all().filter(|&i| dark[i]).find_map(|i| {
            [(1, -1), (1, 1)].into_iter().find_map(|d| {
                let j = g.step(i, d)?;
                (dark[j] && owners[i] != owners[j]).then(|| vec![i, j])
            })
        }),
    );
    Some(())
}

#[cfg(test)]
mod tests {
    use super::*;
    fn check_fleet(
        g: &Grid,
        black: &[usize],
        labels: &[(usize, i64)],
        bank: &[&str],
        totals: &[Option<usize>],
    ) -> Option<Report> {
        let mut r = Report::default();
        fleet(
            g,
            &mut r,
            Fleet {
                black: black.to_vec(),
                labels: labels.to_vec(),
                bank: bank.iter().map(|s| s.to_string()).collect(),
                totals: totals.to_vec(),
            },
        )?;
        Some(r)
    }

    #[test]
    fn recognizes_all_ship_parts_including_junctions() {
        for (clue, exact) in [
            (1, 4),
            (2, 1),
            (3, 2),
            (4, 8),
            (6, 0),
            (7, 6),
            (8, 12),
            (9, 3),
            (10, 9),
        ] {
            for m in 0..16 {
                assert_eq!(fits(m, clue), m == exact);
            }
        }
        for m in 0..16 {
            assert!(fits(m, -1));
            assert_eq!(fits(m, 5), [5, 7, 10, 11, 13, 14, 15].contains(&m));
        }
    }

    #[test]
    fn separates_adjacent_ships_but_not_diagonals_inside_one_ship() {
        let g = grid(2, 2);
        let c = |b: &[usize], bank: &[&str]| check_fleet(&g, b, &[], bank, &[None; 4]).unwrap();
        let r = c(&[0, 3], &["#", "#"]);
        assert!(r.checks["bankMatch"].ok);
        assert_eq!(r.checks["shipCorner"].elements, Some(vec![0, 3]));
        assert!(!c(&[1, 2], &["#", "#"]).checks["shipCorner"].ok);
        assert!(c(&[0, 1, 2], &["##/#."]).checks.values().all(|c| c.ok));
        assert!(c(&[0, 1, 2, 3], &["##/##"]).checks.values().all(|c| c.ok));
        assert!(!c(&[0, 1], &["#", "#"]).checks["bankMatch"].ok);
    }

    #[test]
    fn fleet_observes_water_any_hull_and_partial_perimeter_totals() {
        let g = grid(2, 3);
        let c = |labels: &[(usize, i64)], totals: &[Option<usize>]| {
            check_fleet(&g, &[0, 1, 2], labels, &["###"], totals)
        };
        let t = [Some(3), Some(0), None, Some(1), None];
        assert!(
            c(&[(0, 3), (1, 5), (2, -1), (4, 0)], &t)
                .unwrap()
                .checks
                .values()
                .all(|v| v.ok)
        );
        for clue in [(3, -1), (1, 0), (0, 4), (1, 6), (2, 5)] {
            assert_eq!(
                c(&[clue], &t).unwrap().checks["shipPart"].elements,
                Some(vec![clue.0])
            );
        }
        let mut t = t;
        t[4] = Some(0);
        assert_eq!(
            c(&[], &t).unwrap().checks["fillLineCount"].elements,
            Some(vec![2, 5])
        );
        t[4] = Some(3);
        assert!(c(&[], &t).is_none());
        for labels in [&[(0, 0), (0, 1)][..], &[(0, -2)], &[(1, 11)], &[(6, 1)]] {
            assert!(c(labels, &[None; 5]).is_none());
        }
        assert!(c(&[], &[None; 4]).is_none());
    }

    #[test]
    fn arbitrary_ship_shapes_and_rectangular_total_order() {
        let g = grid(5, 5);
        let filled = [4, 6, 7, 9, 11, 12, 19, 21, 22, 23, 24];
        let totals = [1, 3, 2, 1, 4, 0, 3, 3, 1, 4].map(Some);
        let r = check_fleet(
            &g,
            &filled,
            &[(0, 0), (7, 8), (11, 9), (19, 1), (22, 5), (23, 5)],
            &["##/##", "...#/####", "#/#"],
            &totals,
        )
        .unwrap();
        assert!(r.checks.values().all(|c| c.ok));
    }

    fn check(g: &Grid, black: &[usize], bank: &[&str]) -> Option<Report> {
        let mut r = Report::default();
        evaluate(
            g,
            &mut r,
            Input {
                black: black.to_vec(),
                bank: bank.iter().map(|s| s.to_string()).collect(),
            },
        )?;
        Some(r)
    }

    #[test]
    fn canonical_masks_keep_the_supplied_orientation_and_drop_only_whole_zero_groups() {
        for (raw, expected, code) in [
            (".../.#./...", "#", "11g"),
            ("###/.#.", "###/.#.", "32t"),
            ("#./##/.#", "#./##/.#", "23mg"),
            ("##/##", "##/##", "22u"),
            ("...#/####", "...#/####", "423s"),
        ] {
            let (info, _) = piece(raw).unwrap();
            assert_eq!(info.picture, expected);
            assert_eq!(info.code, code);
            assert_eq!(info.area, expected.matches('#').count());
        }
        assert_eq!(piece(&"#".repeat(35)).unwrap().0.code, "z1vvvvvvv");
        assert!(piece(&"#".repeat(36)).is_none());
    }

    #[test]
    fn rejects_disconnected_empty_ragged_and_padded_records() {
        for s in [
            "", "/", "./.", "...", "#/#.", "#./.#", "#.#", "#//#", "# /#.", "#?/..", "■",
        ] {
            assert!(piece(s).is_none(), "{s:?}");
        }
        let g = grid(1, 2);
        assert!(check(&g, &[0], &[".#"]).is_none());
        assert!(check(&g, &[0, 0], &["#"]).is_none());
        assert!(check(&g, &[2], &["#"]).is_none());
        assert!(!check(&g, &[], &[]).unwrap().checks["bankSet"].ok);
    }

    #[test]
    fn one_component_consumes_one_copy_even_when_rotated() {
        let g = grid(3, 4);
        let filled = [0, 1, 7, 11];
        assert!(
            check(&g, &filled, &["##", "##"])
                .unwrap()
                .checks
                .values()
                .all(|c| c.ok)
        );
        assert!(check(&g, &filled, &["#/#", "##"]).unwrap().checks["bankMatch"].ok);
        for bank in [
            &["##"][..],
            &["##", "##", "#"],
            &["##", "###"],
            &["##", "#", "#"],
        ] {
            assert!(!check(&g, &filled, bank).unwrap().checks["bankMatch"].ok);
        }
        assert_eq!(piece("#./##/.#").unwrap().1, piece(".#/##/#.").unwrap().1);
        assert_ne!(piece("###/.#.").unwrap().1, piece("#./##/.#").unwrap().1);
    }

    #[test]
    fn diagonally_touching_statues_can_separate_white_cells() {
        let g = grid(2, 2);
        let r = check(&g, &[0, 3], &["#", "#"]).unwrap();
        assert!(r.checks["bankMatch"].ok);
        assert!(!r.checks["parkWhite"].ok);
        let r = check(&g, &[0, 1], &["#", "#"]).unwrap();
        assert!(!r.checks["bankMatch"].ok);
        assert!(r.checks["parkWhite"].ok);
    }

    #[test]
    fn checks_a_whole_board_with_printed_squares_included_once() {
        let g = grid(5, 5);
        let filled = [0, 1, 2, 4, 6, 13, 15, 16, 18, 19, 20, 21, 24];
        let r = check(&g, &filled, &["###/.#.", "#./##/.#", "##/##", "#"]).unwrap();
        assert!(r.checks.values().all(|c| c.ok));
    }
}
