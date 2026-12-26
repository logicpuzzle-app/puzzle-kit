//! Finite domains and deterministic bounded search, shared by the built-ins.
//! Branches own their domains. Only the root's deductions are exposed when
//! there is more than one solution or the search is cut short.
use super::Status;

pub(super) const NO: u64 = 1;
pub(super) const YES: u64 = 2;
pub(super) const BOTH: u64 = NO | YES;
pub(super) type Valid = Result<(), Conflict>;
#[derive(Debug)]
pub(super) struct Conflict;

#[derive(Clone)]
pub(super) struct State {
    pub(super) vars: Vec<u64>,
    changed: bool,
}
impl State {
    pub(super) fn retain(&mut self, i: usize, allowed: u64) -> Valid {
        let next = self.vars[i] & allowed;
        if next == 0 {
            return Err(Conflict);
        }
        if self.vars[i] != next {
            self.vars[i] = next;
            self.changed = true;
        }
        Ok(())
    }
}

enum Rule {
    Count(Vec<usize>, usize, usize),
    Table(Vec<usize>, Vec<u16>),
    Either(Vec<(usize, u64)>),
    Even(Vec<usize>),
}

impl Rule {
    fn apply(&self, s: &mut State) -> Valid {
        match self {
            Self::Count(vars, min, max) => {
                let mut yes = 0;
                let mut possible = 0;
                for &i in vars {
                    yes += usize::from(s.vars[i] == YES);
                    possible += usize::from(s.vars[i] != NO);
                }
                if yes > *max || possible < *min {
                    return Err(Conflict);
                }
                if yes == *max || possible == *min {
                    let value = if yes == *max { NO } else { YES };
                    for &i in vars {
                        if s.vars[i] == BOTH {
                            s.retain(i, value)?;
                        }
                    }
                }
            }
            Self::Table(vars, choices) => {
                let (mut yes, mut no) = (0, 0);
                for (j, &i) in vars.iter().enumerate() {
                    if s.vars[i] == YES {
                        yes |= 1 << j;
                    }
                    if s.vars[i] == NO {
                        no |= 1 << j;
                    }
                }
                let (mut can, mut must, mut any) = (0, u16::MAX, false);
                for &mask in choices {
                    if mask & yes == yes && mask & no == 0 {
                        any = true;
                        can |= mask;
                        must &= mask;
                    }
                }
                if !any {
                    return Err(Conflict);
                }
                for (j, &i) in vars.iter().enumerate() {
                    if can & (1 << j) == 0 {
                        s.retain(i, NO)?;
                    } else if must & (1 << j) != 0 {
                        s.retain(i, YES)?;
                    }
                }
            }
            Self::Either(terms) => {
                let mut single = None;
                for &(i, mask) in terms {
                    if s.vars[i] & mask == 0 {
                        continue;
                    }
                    if s.vars[i] & !mask == 0 || single.is_some() {
                        return Ok(());
                    }
                    single = Some((i, mask));
                }
                let (i, mask) = single.ok_or(Conflict)?;
                s.retain(i, mask)?;
            }
            Self::Even(vars) => {
                let mut odd = false;
                let mut single = None;
                for &i in vars {
                    if s.vars[i] == YES {
                        odd = !odd;
                    }
                    if s.vars[i] == BOTH && single.replace(i).is_some() {
                        return Ok(());
                    }
                }
                if let Some(i) = single {
                    s.retain(i, if odd { YES } else { NO })?;
                } else if odd {
                    return Err(Conflict);
                }
            }
        }
        Ok(())
    }
}

pub(super) struct Model {
    initial: State,
    rules: Vec<Rule>,
    priority: Vec<usize>,
    cost: usize,
}
impl Model {
    pub(super) fn new(vars: Vec<u64>) -> Self {
        let n = vars.len();
        Self {
            initial: State {
                vars,
                changed: true,
            },
            rules: vec![],
            priority: vec![0; n],
            cost: n.max(1),
        }
    }
    pub(super) fn set(&mut self, i: usize, mask: u64) {
        self.initial.vars[i] &= mask;
    }
    pub(super) fn count(&mut self, vars: Vec<usize>, min: usize, max: usize) {
        self.cost += vars.len() + 1;
        for &i in &vars {
            self.priority[i] += if min == max { 8 } else { 1 };
        }
        self.rules.push(Rule::Count(vars, min, max));
    }
    pub(super) fn table(&mut self, vars: Vec<usize>, accept: impl Fn(u16) -> bool) {
        debug_assert!(vars.len() < 16);
        let choices: Vec<_> = (0..1u16 << vars.len()).filter(|&m| accept(m)).collect();
        self.cost += choices.len() + vars.len() + 1;
        for &i in &vars {
            self.priority[i] += 16 / (choices.len() + 1) + 1;
        }
        self.rules.push(Rule::Table(vars, choices));
    }
    pub(super) fn either(&mut self, terms: Vec<(usize, u64)>) {
        self.cost += terms.len() + 1;
        for &(i, _) in &terms {
            self.priority[i] += 1;
        }
        self.rules.push(Rule::Either(terms));
    }
    pub(super) fn even(&mut self, vars: Vec<usize>) {
        self.cost += vars.len() + 1;
        self.rules.push(Rule::Even(vars));
    }
    fn pivot(&self, s: &State) -> Option<usize> {
        // A variable next to an already chosen segment usually propagates
        // farther than an arbitrary decision in an empty region.
        let mut score = self.priority.clone();
        for rule in &self.rules {
            let vars = match rule {
                Rule::Table(vars, _) | Rule::Count(vars, _, _) if vars.len() <= 12 => vars,
                _ => continue,
            };
            let free = vars.iter().filter(|&&i| s.vars[i] == BOTH).count();
            if let Some(bonus) = ((vars.len() - free) * 16).checked_div(free) {
                for &i in vars {
                    score[i] += bonus;
                }
            }
        }
        s.vars
            .iter()
            .enumerate()
            .filter(|(_, v)| v.count_ones() > 1)
            .min_by_key(|(i, v)| (v.count_ones(), std::cmp::Reverse(score[*i])))
            .map(|(i, _)| i)
    }
    pub(super) fn search(
        self,
        limit: usize,
        global: impl Fn(&mut State) -> Valid,
    ) -> (Status, Vec<u64>) {
        let mut root = self.initial.vars.clone();
        if root.contains(&0) {
            return (Status::Unsolvable, vec![]);
        }
        let mut stack = vec![self.initial.clone()];
        let mut nodes = 0;
        let mut work = 0usize;
        let mut first = None;
        'branch: while let Some(mut s) = stack.pop() {
            nodes += 1;
            if nodes > limit || stack.len().saturating_mul(s.vars.len()) > 4_000_000 {
                return (Status::Timeout, root);
            }
            loop {
                s.changed = false;
                work = work.saturating_add(self.cost);
                if work > 160_000_000 {
                    return (Status::Timeout, root);
                }
                for rule in &self.rules {
                    if rule.apply(&mut s).is_err() {
                        continue 'branch;
                    }
                }
                if s.changed {
                    continue;
                }
                if global(&mut s).is_err() {
                    continue 'branch;
                }
                if !s.changed {
                    break;
                }
            }
            if nodes == 1 {
                root.clone_from(&s.vars);
            }
            if let Some(i) = self.pivot(&s) {
                let bit = 1u64 << s.vars[i].trailing_zeros();
                let mut other = s.clone();
                other.vars[i] = bit;
                s.vars[i] &= !bit;
                stack.push(other);
                stack.push(s);
            } else if first.replace(s.vars).is_some() {
                return (Status::Multiple, root);
            }
        }
        match first {
            Some(vars) => (Status::Solved, vars),
            None => (Status::Unsolvable, vec![]),
        }
    }
}

/// Connectivity in a graph of possible members. A cut vertex separating
/// required members is forced. The iterative DFS uses no WASM call stack
/// proportional to board size, even on a very long one-cell-wide path.
pub(super) fn connect(s: &mut State, graph: &[Vec<usize>], value: u64) -> Valid {
    let n = graph.len();
    let Some(root) = (0..n).find(|&i| s.vars[i] == value) else {
        return Ok(());
    };
    let mut number = vec![0; n];
    let mut low = vec![0; n];
    let mut required = vec![false; n];
    let mut stack = vec![(root, 0usize)];
    number[root] = 1;
    low[root] = 1;
    let mut clock = 1;
    while let Some(&mut (i, k)) = stack.last_mut() {
        if let Some(&j) = graph[i].get(k) {
            stack.last_mut().unwrap().1 += 1;
            if s.vars[j] & value == 0 {
                continue;
            }
            if number[j] == 0 {
                clock += 1;
                number[j] = clock;
                low[j] = clock;
                required[j] = s.vars[j] == value;
                stack.push((j, 0));
            } else if stack.len() < 2 || j != stack[stack.len() - 2].0 {
                low[i] = low[i].min(number[j]);
            }
        } else {
            stack.pop();
            if let Some(&(parent, _)) = stack.last() {
                low[parent] = low[parent].min(low[i]);
                if required[i] {
                    required[parent] = true;
                    if low[i] >= number[parent] {
                        s.retain(parent, value)?;
                    }
                }
            }
        }
    }
    for (i, &visit) in number.iter().enumerate() {
        if visit == 0 {
            s.retain(i, !value)?;
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn partial_results_never_include_an_arbitrary_branch() {
        for (limit, status) in [(1, Status::Timeout), (100, Status::Multiple)] {
            let mut m = Model::new(vec![BOTH; 3]);
            m.count(vec![0], 1, 1);
            m.count(vec![1, 2], 1, 1);
            let (got, v) = m.search(limit, |_| Ok(()));
            assert_eq!(got, status);
            assert_eq!(v, [YES, BOTH, BOTH]);
        }
    }
    #[test]
    fn connect_forces_cuts_and_drops_unreachable_cells() {
        let graph = vec![vec![1], vec![0, 2, 3], vec![1, 3], vec![1, 2], vec![]];
        let mut s = State {
            vars: vec![NO, BOTH, NO, BOTH, BOTH],
            changed: false,
        };
        connect(&mut s, &graph, NO).unwrap();
        assert_eq!(s.vars, [NO, NO, NO, BOTH, YES]);
        s.vars[1] = YES;
        assert!(connect(&mut s, &graph, NO).is_err());
    }
}
