//! Local input grammar for nonstandard hints. Each request describes
//! one printed clue. There is no puzzle state or choice of an answer.
use serde::Deserialize;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) enum Reading {
    Sums { values: Vec<u8>, unit: u8 },
    Shades(Vec<u8>),
    Circles(Vec<u8>),
    Groups { values: Vec<u8>, capacity: u8 },
    Hundredths(Vec<u16>),
    WhiteSums { values: Vec<u8>, length: u32 },
    SumRuns { values: Vec<i64>, length: usize },
    Roman(String),
    Powers(Vec<u8>),
    Colors(Vec<u8>),
}

/// A question consumes one nonempty run, unlike a missing outside clue.
/// The editor accepts single digits 1..=9. Check the grammar without
/// assigning any digits or deciding whether the clues are solvable.
pub(crate) fn sum_runs(values: &[i64], length: usize) -> bool {
    !values.is_empty()
        && values.len() <= length.div_ceil(2).min(9)
        && values.iter().all(|&v| v == -1 || (1..=45).contains(&v))
}

impl Reading {
    pub(crate) fn fits(self) -> bool {
        use Reading::*;
        match self {
            Sums { values, unit } => sums(&values, unit),
            Shades(values) => shades(&values),
            Circles(values) => circles(&values),
            Groups { values, capacity } => {
                // Groups on different faces may touch each other.
                !values.is_empty()
                    && values.len() <= 8
                    && (!values.contains(&0) || values.len() == 1)
                    && total(&values) <= usize::from(capacity)
            }
            Hundredths(values) => areas(&values),
            WhiteSums { values, length } => white_sums(&values, length),
            SumRuns { values, length } => sum_runs(&values, length),
            Roman(text) => roman(&text),
            // Only zero versus positive matters for a tower of powers.
            // Adjacent zeroes are the only way to obtain a 0^0 subexpression.
            Powers(values) => {
                (2..=4).contains(&values.len())
                    && values.iter().all(|&x| x <= 9)
                    && !values.windows(2).any(|w| w == [0, 0])
            }
            Colors(values) => {
                (values == [0, 8] || values == [8, 0])
                    || (values.len() <= 8
                        && values.len().is_multiple_of(2)
                        && values.iter().all(|v| (1..=7).contains(v))
                        && total(&values) == 8)
            }
        }
    }
}

fn total(values: &[u8]) -> usize {
    values.iter().map(|&x| usize::from(x)).sum()
}

fn sums(values: &[u8], unit: u8) -> bool {
    if !matches!(unit, 3 | 5 | 32) || values.is_empty() || values.len() > 4 {
        return false;
    }
    if values == [0] {
        return true;
    }
    // Use the format maximum so the author can enter the clue before
    // choosing the actual weight. Every pair of runs needs a gap.
    let gaps = if values.len() == 1 { 0 } else { values.len() };
    values.iter().all(|&v| v > 0 && v <= 127)
        && gaps
            + values
                .iter()
                .map(|v| usize::from(v.div_ceil(unit)))
                .sum::<usize>()
            <= 8
}

fn shades(values: &[u8]) -> bool {
    if values == [0] {
        return true;
    }
    if values.is_empty() || values.len() > 8 || values.iter().any(|v| !(1..=8).contains(v)) {
        return false;
    }
    // Different groups may touch. After alternating the most common
    // digit with the others, each adjacent equal pair consumes a gap.
    let mut counts = [0_usize; 9];
    for &v in values {
        counts[v as usize] += 1;
    }
    let largest = counts.into_iter().max().unwrap_or(0);
    let gaps = if values.len() == 1 {
        0
    } else {
        (2 * largest).saturating_sub(values.len())
    };
    total(values) + gaps <= 8
}

fn circles(values: &[u8]) -> bool {
    // One pair of sites per circle, at least one pair per group.
    // A change in parity uses one additional pair in a closed ring.
    let mixed = values.contains(&0) && values.iter().any(|&v| v != 0);
    (1..=4).contains(&values.len())
        && values.iter().map(|&v| usize::from(v.max(1))).sum::<usize>() + usize::from(mixed) <= 4
}

fn areas(values: &[u16]) -> bool {
    if values.is_empty() || values.len() > 8 || values.len() > 1 && values.contains(&0) {
        return false;
    }
    // Convert each printed hundredth to the unique nearest multiple of
    // 1/36. Reject numbers that cannot be printed from quarters and ninths.
    let mut used = 0;
    for &value in values {
        let value = u32::from(value);
        let units = (value * 36 + 50) / 100;
        if (units * 100 + 18) / 36 != value
            || !(0..9).any(|n| units >= 4 * n && (units - 4 * n).is_multiple_of(9))
        {
            return false;
        }
        used += units;
    }
    used <= 8 * 36
}

/// The vocabulary contains sums of disjoint subsets of the five digits.
/// Each bit of `reachable` identifies a used subset, with the empty set
/// at bit zero. Only the boolean validity of the printed hint is returned.
fn white_sums(values: &[u8], length: u32) -> bool {
    if values == [0] {
        return true;
    }
    if !(1..=5).contains(&values.len()) || total(values) > 15 || values.contains(&0) {
        return false;
    }
    let gaps = values.len() as u32 - 1;
    let mut reachable = 1_u32;
    for &target in values {
        let mut next = 0;
        for mask in 1_u32..32 {
            let sum: u8 = (1..=5).filter(|digit| mask & (1 << (digit - 1)) != 0).sum();
            if sum != target {
                continue;
            }
            let mut candidates = reachable;
            while candidates != 0 {
                let prior = candidates.trailing_zeros();
                if mask & prior == 0 && (prior | mask).count_ones() + gaps <= length {
                    next |= 1 << (prior | mask);
                }
                candidates &= candidates - 1;
            }
        }
        reachable = next;
    }
    reachable != 0
}

/// Roman numerals have no printed separators. A single token may fill
/// the ring. For multiple tokens keep the shortest length of each prefix
/// including the trailing gap that closes the ring.
fn roman(text: &str) -> bool {
    const TOKENS: [&str; 8] = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII"];
    if !(1..=6).contains(&text.len()) || !text.is_ascii() {
        return false;
    }
    if TOKENS.contains(&text) {
        return true;
    }
    let mut cost = [9; 7];
    cost[0] = 0;
    for i in 0..text.len() {
        for (k, token) in TOKENS.iter().enumerate() {
            if text[i..].starts_with(token) {
                let end = i + token.len();
                cost[end] = cost[end].min(cost[i] + k + 2);
            }
        }
    }
    cost[text.len()] <= 8
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn weighted_rings_include_the_final_gap() {
        assert!(sums(&[8, 9], 3));
        assert!(!sums(&[9, 10], 3));
        assert!(!sums(&[9, 11], 3));
        assert!(sums(&[127], 32));
        assert!(!sums(&[128], 32));
        assert!(!sums(&[1], 0));
        assert!(shades(&[2, 2, 1, 1]));
        assert!(!shades(&[2, 2, 2, 2]));
        assert!(shades(&[0]));
        assert!(!shades(&[1, 0]));
        assert!(circles(&[2, 0]));
        assert!(!circles(&[3, 0]));
        assert!(circles(&[0, 0, 0, 0]));
    }

    #[test]
    fn exact_fractional_areas() {
        assert!(areas(&[11, 789]));
        assert!(areas(&[25, 775]));
        assert!(!areas(&[11, 800]));
        assert!(!areas(&[3]));
        assert!(!areas(&[12]));
        assert!(!areas(&[0, 25]));
        assert!(areas(&[0]));
    }

    #[test]
    fn disjoint_white_digit_sets_and_gaps() {
        assert!(white_sums(&[1, 2, 3, 4, 5], 9));
        assert!(!white_sums(&[1, 2, 3, 4, 5], 8));
        assert!(!white_sums(&[1, 1], 10));
        assert!(white_sums(&[3, 3], 4));
        assert!(!white_sums(&[3, 3], 3));
        assert!(!white_sums(&[0, 1], 10));
        assert!(white_sums(&[15], 5));
        assert!(!white_sums(&[15], 4));
        assert!(!white_sums(&[], 6));
    }

    #[test]
    fn textual_hints_use_full_tokens() {
        assert!(roman("VIII"));
        assert!(roman("IIIV"));
        assert!(!roman("VV"));
        assert!(!roman("Ⅳ"));
        assert!(Reading::Powers(vec![0, 2, 0]).fits());
        assert!(!Reading::Powers(vec![2, 0, 0]).fits());
        assert!(Reading::Colors(vec![1, 2, 2, 3]).fits());
        assert!(!Reading::Colors(vec![3, 4]).fits());
    }
}
