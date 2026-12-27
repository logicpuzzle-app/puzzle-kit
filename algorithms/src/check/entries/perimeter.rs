//! Clues tied to a whole row or column on a square number-entry board.
use super::*;
use crate::bounds::{alphabet_limit, block_digits, block_sum};

#[derive(Deserialize, Default, Clone, Copy)]
#[serde(rename_all = "camelCase")]
pub(super) enum Rim {
    #[default]
    Heights,
    Blocks,
    Letters(usize),
}

impl Numbers<'_> {
    pub(super) fn perimeter(
        &self,
        checks: &mut Checks<'_>,
        rule: Rim,
        outside: &[Option<usize>],
    ) -> Option<()> {
        let g = self.g;
        let n = g.w;
        if n != g.h || outside.len() != 4 * n {
            return None;
        }
        let (min, max) = match rule {
            Rim::Heights => (1, n),
            Rim::Blocks => {
                // Doppelblock has clues on top and left only. Black cells
                // are explicit answers. A missing number is not a block.
                let k = block_digits(n);
                if k == 0
                    || outside[n..3 * n].iter().any(Option::is_some)
                    || self.values.iter().flatten().any(|&v| v as usize > k)
                {
                    return None;
                }
                checks.check("valueTwoBlocks", || {
                    g.lines()
                        .find(|line| line.iter().filter(|&&i| self.blocked[i]).count() != 2)
                        .cloned()
                });
                (0, block_sum(n)?)
            }
            Rim::Letters(count) => {
                if !(1..=alphabet_limit(n)).contains(&count)
                    || self.blocked.contains(&true)
                    || self.values.iter().flatten().any(|&v| v as usize > count)
                {
                    return None;
                }
                // Unmarked cells are intentional blanks. The separate
                // uniqueness check catches a repeated letter.
                checks.check("valueLetterCount", || {
                    g.lines()
                        .find(|line| {
                            line.iter().filter(|&&i| self.values[i].is_some()).count() != count
                        })
                        .cloned()
                });
                (1, count)
            }
        };
        if outside.iter().flatten().any(|v| !(min..=max).contains(v)) {
            return None;
        }
        let name = match rule {
            Rim::Heights => "valueSkyline",
            Rim::Blocks => "valueBetweenBlocks",
            Rim::Letters(_) => "valueFirstLetter",
        };
        checks.check(name, || {
            for (side, lines) in [&g.cols, &g.rows, &g.cols, &g.rows].into_iter().enumerate() {
                for (index, line) in lines.iter().enumerate() {
                    let Some(expected) = outside[side * n + index] else {
                        continue;
                    };
                    if self
                        .read_line(line, side, rule)
                        .is_some_and(|actual| actual != expected)
                    {
                        return Some(line.clone());
                    }
                }
            }
            None
        });
        Some(())
    }

    // A missing value in a sum or skyline is handled by the completion
    // check. Never project an additional entry from a printed hint.
    fn read_line(&self, line: &[usize], side: usize, rule: Rim) -> Option<usize> {
        let n = line.len();
        let mut cells = (0..n).map(|i| line[if side == 0 || side == 3 { i } else { n - 1 - i }]);
        match rule {
            Rim::Heights => {
                let (mut high, mut count) = (0, 0);
                for i in cells {
                    let value = self.values[i]?;
                    if value > high {
                        high = value;
                        count += 1;
                    }
                }
                Some(count)
            }
            Rim::Blocks => {
                cells.find(|&i| self.blocked[i])?;
                let mut sum = 0;
                for i in cells {
                    if self.blocked[i] {
                        return Some(sum);
                    }
                    sum += self.values[i]? as usize;
                }
                None
            }
            Rim::Letters(_) => cells.find_map(|i| self.values[i].map(|n| n as usize)),
        }
    }
}
