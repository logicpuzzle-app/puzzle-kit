//! Clue arithmetic and geometry on a single request's ordered slots.
//! No answers or puzzle instances are enumerated here.
use serde::Deserialize;
use std::collections::{BTreeMap, BTreeSet};

/// Reduce a positive fraction expressed using exact JS integers.
pub(crate) fn ratio([a, b]: [u64; 2]) -> Option<String> {
    if [a, b].iter().any(|&n| n == 0 || n >= (1 << 53)) {
        return None;
    }
    Some(fraction_text(reduced(a, b)))
}

fn reduced(a: u64, b: u64) -> (u64, u64) {
    let (mut x, mut y) = (a, b);
    while y != 0 {
        (x, y) = (y, x % y);
    }
    (a / x, b / x)
}

fn fraction_text((a, b): (u64, u64)) -> String {
    if b == 1 {
        a.to_string()
    } else {
        format!("{a}/{b}")
    }
}

/// Minimum line lengths for the arithmetic clue palette. Runs are positive,
/// separated by one space, in nondecreasing order. For subtraction and
/// division the final run is the largest. The line bound also bounds the
/// product (each integer k costs k+1 cells except the last separator).
pub(crate) fn expressions(length: u8) -> Option<Vec<(String, u8)>> {
    // Most combinations yield the same value. Aggregate on integers and
    // format each distinct expression only once at the UI boundary.
    #[derive(Eq, PartialEq, Ord, PartialOrd)]
    enum Expr {
        Plus(u8),
        Minus(i16),
        Times(u64),
        Divide((u64, u64)),
    }
    if !(3..=50).contains(&length) {
        return None;
    }
    fn visit(
        table: &mut BTreeMap<Expr, u8>,
        length: u8,
        start: u8,
        used: u8,
        sum: u8,
        product: u64,
    ) -> Option<()> {
        for n in start..=length - used {
            let size = used + n;
            let new_product = product.checked_mul(u64::from(n))?;
            if sum != 0 {
                for expr in [
                    Expr::Plus(sum + n),
                    Expr::Minus(i16::from(n) - i16::from(sum)),
                    Expr::Times(new_product),
                    Expr::Divide(reduced(n.into(), product)),
                ] {
                    let min = table.entry(expr).or_insert(size);
                    *min = size.min(*min);
                }
            }
            if size + 1 + n <= length {
                visit(table, length, n, size + 1, sum + n, new_product)?;
            }
        }
        Some(())
    }
    let mut table = BTreeMap::new();
    visit(&mut table, length, 1, 0, 0, 1)?;
    Some(
        table
            .into_iter()
            .map(|(expr, size)| {
                let text = match expr {
                    Expr::Plus(n) => format!("+{n}"),
                    Expr::Minus(n) if n < 0 => format!("−({n})"),
                    Expr::Minus(n) => format!("−{n}"),
                    Expr::Times(n) => format!("×{n}"),
                    Expr::Divide(pair) => format!("÷{}", fraction_text(pair)),
                };
                (text, size)
            })
            .collect(),
    )
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct Runs {
    length: u32,
    ring: bool,
    // Unknown runs occupy at least one cell. A single zero means no runs.
    values: Vec<Option<u32>>,
}

/// Validate a printed Cross the Streams sequence. The public SDK allocates
/// ceil(length / 2) slots. -1 is one unknown run, -2 can consume no runs.
/// Only mandatory runs and their separating blanks set a minimum length.
pub(crate) fn stream_fits(length: usize, values: &[i64]) -> bool {
    if values.is_empty() || values.len() > length.div_ceil(2) {
        return false;
    }
    let mut remaining = length;
    let mut separator = 0;
    for &n in values {
        let size = match n {
            -2 => continue,
            -1 => 1,
            1..=4095 => n as usize,
            _ => return false,
        };
        let Some(rest) = remaining.checked_sub(size + separator) else {
            return false;
        };
        remaining = rest;
        separator = 1;
    }
    true
}

pub(crate) fn fits(runs: Runs) -> bool {
    let Runs {
        length,
        ring,
        values,
    } = runs;
    if values.is_empty() || (!ring && values.contains(&None)) {
        return false;
    }
    if values.contains(&Some(0)) {
        return values.len() == 1;
    }
    let spaces = if values.len() == 1 {
        0
    } else {
        values.len() - usize::from(!ring)
    };
    let used = values
        .iter()
        .fold(spaces as u64, |sum, &v| sum + u64::from(v.unwrap_or(1)));
    used <= u64::from(length)
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
enum Shape {
    Thermo,
    Path,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct Guides {
    h: usize,
    w: usize,
    kind: Shape,
    paths: Vec<Vec<usize>>,
}

fn area(h: usize, w: usize) -> Option<usize> {
    let n = h.checked_mul(w)?;
    (1..=1_048_576).contains(&n).then_some(n)
}

pub(crate) fn guides(input: Guides) -> Option<bool> {
    let Guides { h, w, kind, paths } = input;
    let n = area(h, w)?;
    let mut seen = vec![false; n];
    let mut midpoints = BTreeSet::new();
    for path in paths {
        if !(2..=n).contains(&path.len()) {
            return Some(false);
        }
        for &slot in &path {
            if slot >= n || seen[slot] {
                return Some(false);
            }
            seen[slot] = true;
        }
        for pair in path.windows(2) {
            let (x, y) = (pair[0] % w, pair[0] / w);
            let (u, v) = (pair[1] % w, pair[1] / w);
            let (dx, dy) = (x.abs_diff(u), y.abs_diff(v));
            let distance = match kind {
                Shape::Thermo => dx + dy,
                Shape::Path => dx.max(dy),
            };
            // Diagonals can cross without sharing a cell.
            if distance != 1 || !midpoints.insert((x + u, y + v)) {
                return Some(false);
            }
        }
    }
    Some(true)
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct Steps {
    h: usize,
    w: usize,
    // Four arrow bits, clockwise from up. The separate value 16 is a goal.
    flags: Vec<u8>,
}

pub(crate) fn steps(input: Steps) -> Option<bool> {
    let Steps { h, w, flags } = input;
    if area(h, w)? != flags.len() {
        return None;
    }
    let (mut goal, mut arrows) = (false, false);
    for (i, mask) in flags.into_iter().enumerate() {
        match mask {
            0 => continue,
            16 if goal => return Some(false),
            16 => goal = true,
            1..=15 => {
                arrows = true;
                let (x, y) = (i % w, i / w);
                if mask & 1 != 0 && y == 0
                    || mask & 2 != 0 && x + 1 == w
                    || mask & 4 != 0 && y + 1 == h
                    || mask & 8 != 0 && x == 0
                {
                    return Some(false);
                }
            }
            _ => return None,
        }
    }
    Some(!arrows || goal)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn expressions_use_exact_products_and_reduced_ratios() {
        let list: BTreeMap<_, _> = expressions(50).unwrap().into_iter().collect();
        assert_eq!(list["÷1"], 3);
        assert_eq!(list["×12"], 8);
        assert_eq!(list["−(-1)"], 5);
        assert!(list.contains_key("×1327104"));
        assert_eq!(ratio([8, 12]).unwrap(), "2/3");
        assert!(ratio([2, 0]).is_none());
        assert!(ratio([1 << 53, 5]).is_none());
        assert!(expressions(51).is_none());
    }
    #[test]
    fn separators_differ_on_rings_and_lines() {
        let run = |ring, values| {
            fits(Runs {
                length: 5,
                ring,
                values,
            })
        };
        assert!(run(false, vec![Some(2), Some(2)]));
        assert!(!run(true, vec![Some(2), Some(2)]));
        assert!(run(true, vec![Some(2), None]));
        assert!(!run(false, vec![Some(2), None]));
        assert!(!run(false, vec![Some(0), Some(1)]));
        assert!(!run(true, vec![Some(u32::MAX), None]));
    }
    #[test]
    fn guide_connectivity_and_distinct_endpoints_are_both_required() {
        let test = |kind, paths| {
            guides(Guides {
                h: 2,
                w: 2,
                kind,
                paths,
            })
        };
        assert_eq!(test(Shape::Thermo, vec![vec![0, 3]]), Some(false));
        assert_eq!(test(Shape::Path, vec![vec![0, 3]]), Some(true));
        assert_eq!(test(Shape::Path, vec![vec![0, 3], vec![2, 1]]), Some(false));
        assert_eq!(test(Shape::Path, vec![vec![0, 1], vec![1, 2]]), Some(false));
        assert_eq!(test(Shape::Path, vec![vec![0, 4]]), Some(false));
    }
    #[test]
    fn arrows_must_stay_on_the_board() {
        let test = |flags| steps(Steps { h: 2, w: 2, flags });
        assert_eq!(test(vec![6, 16, 0, 9]), Some(true));
        assert_eq!(test(vec![7, 16, 0, 9]), Some(false));
        assert_eq!(test(vec![6, 0, 0, 9]), Some(false));
        assert_eq!(test(vec![16, 16, 0, 9]), Some(false));
        assert_eq!(test(vec![0; 3]), None);
    }
}
