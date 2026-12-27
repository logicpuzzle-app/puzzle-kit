//! Read a submitted Japanese Sums board in physical order, including
//! printed digits. No value is inferred from a clue or a missing answer.
use super::*;

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(super) struct Clues {
    pub(super) max: i64,
    pub(super) top: Vec<Option<Vec<i64>>>,
    pub(super) left: Vec<Option<Vec<i64>>>,
}

impl Numbers<'_> {
    pub(super) fn run_sums(&self, checks: &mut Checks<'_>, clues: Clues) -> Option<()> {
        let g = self.g;
        if !(1..=9).contains(&clues.max)
            || self.values.iter().flatten().any(|&v| v > clues.max)
            || clues.top.len() != g.w
            || clues.left.len() != g.h
        {
            return None;
        }
        let readings = g
            .cols
            .iter()
            .zip(clues.top)
            .chain(g.rows.iter().zip(clues.left));
        let mut bad = None;
        for (line, clue) in readings {
            let Some(expected) = clue else { continue };
            if !crate::readings::sum_runs(&expected, line.len()) {
                return None;
            }
            // An unanswered square could be either a separator or a digit.
            // Only the separate completion check should report that line.
            if bad.is_some()
                || line
                    .iter()
                    .any(|&i| !self.blocked[i] && self.values[i].is_none())
            {
                continue;
            }
            let mut actual = line
                .split(|&i| self.blocked[i])
                .filter(|run| !run.is_empty())
                .map(|run| run.iter().filter_map(|&i| self.values[i]).sum::<i64>());
            if !expected
                .iter()
                .all(|&n| actual.next().is_some_and(|sum| n == UNKNOWN || sum == n))
                || actual.next().is_some()
            {
                bad = Some(line.clone());
            }
        }
        checks.check("valueRunSums", || bad);
        Some(())
    }
}
