//! Check an existing loop. The course is in geometric row-major order,
//! independent of the arbitrary slot order used for paths and diagnostics.
use super::*;

#[derive(Clone, Copy, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
enum Mark {
    Start,
    Wall,
    Horizontal(Option<usize>),
    Vertical(Option<usize>),
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct Course {
    width: usize,
    height: usize,
    cells: Vec<Option<Mark>>,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(in crate::check) struct Input {
    course: Course,
    paths: Links,
}

struct Gate {
    across: bool,
    cells: Cells,
    order: Option<usize>,
}

impl Course {
    fn gates(&self) -> Option<Vec<Gate>> {
        let w = self.width;
        let area = self.height.checked_mul(w)?;
        if area == 0 || area > 1_048_576 || self.cells.len() != area {
            return None;
        }
        let mut gates = Vec::new();
        for (i, &mark) in self.cells.iter().enumerate() {
            let (across, mut order) = match mark {
                Some(Mark::Horizontal(n)) => (true, n),
                Some(Mark::Vertical(n)) => (false, n),
                _ => continue,
            };
            let step = if across { 1 } else { w };
            let same = |j: usize| match (self.cells[j], across) {
                (Some(Mark::Horizontal(n)), true) | (Some(Mark::Vertical(n)), false) => Some(n),
                _ => None,
            };
            if i >= step && (!across || !i.is_multiple_of(w)) && same(i - step).is_some() {
                continue;
            }
            let mut cells = vec![i];
            let mut j = i + step;
            while j < area && (!across || !j.is_multiple_of(w)) {
                let Some(label) = same(j) else { break };
                if let Some(n) = label
                    && order.replace(n).is_some_and(|old| old != n)
                {
                    return None;
                }
                cells.push(j);
                j += step;
            }
            if order == Some(0) {
                return None;
            }
            gates.push(Gate {
                across,
                cells,
                order,
            });
        }
        Some(gates)
    }
}

pub(in crate::check) fn evaluate(g: &Grid, report: &mut Report, input: Input) -> Option<()> {
    let Input { course, paths } = input;
    if g.h != course.height || g.w != course.width || g.len() != g.by_pos.len() {
        return None;
    }
    let gates = course.gates()?;
    let p = Lines::new(g, paths, false)?;
    let slots: Cells = g.by_pos.iter().copied().collect::<Option<_>>()?;
    let mut starts = Vec::new();
    let mut walls = Vec::new();
    for (&slot, mark) in slots.iter().zip(course.cells) {
        match mark {
            Some(Mark::Start) => starts.push(slot),
            Some(Mark::Wall) if !p.links[slot].is_empty() => walls.push(slot),
            _ => (),
        }
    }
    let started = starts.len() == 1 && p.links[starts[0]].len() == 2;
    let broken = p
        .first(|_, n| n != 0 && n != 2)
        .or_else(|| p.groups.get(1).cloned())
        .or_else(|| p.active.is_empty().then(Vec::new));
    let cycle = broken.is_none();
    report.add("slalomStart", (!started).then(|| starts.clone()));
    report.add("slalomLoop", broken);
    report.add("slalomWall", (!walls.is_empty()).then_some(walls));

    let mut orders = vec![None; g.len()];
    let mut wrong = Vec::new();
    let mut missing = Vec::new();
    for gate in &gates {
        let mut count = 0;
        for &pos in &gate.cells {
            let i = slots[pos];
            let Some(&(next, _)) = p.links[i].first() else {
                continue;
            };
            count += 1;
            if !p.straight(g, i) || (g.pos[next].0 == g.pos[i].0) == gate.across {
                wrong.push(i);
            }
            orders[i] = Some(gate.order);
        }
        if count != 1 {
            missing.extend(gate.cells.iter().map(|&j| slots[j]));
        }
    }
    let ordered = cycle && started && missing.is_empty() && wrong.is_empty();
    report.add("slalomStraight", (!wrong.is_empty()).then_some(wrong));
    report.add("slalomOnce", (!missing.is_empty()).then_some(missing));
    // Trace one supplied cycle. The same orientation must agree with every
    // label, including when there are unlabeled gates between them.
    let mut forward = None;
    let mut reverse = None;
    if ordered {
        let start = starts[0];
        let (mut prev, mut at) = (start, p.links[start][0].0);
        let mut seen = 0;
        while at != start {
            if let Some(label) = orders[at] {
                seen += 1;
                if let Some(n) = label {
                    if n != seen {
                        forward = Some(at);
                    }
                    if n != gates.len() + 1 - seen {
                        reverse = Some(at);
                    }
                }
            }
            let next = p.links[at].iter().find(|link| link.0 != prev)?.0;
            (prev, at) = (at, next);
        }
    }
    report.add(
        "slalomOrder",
        forward
            .zip(reverse)
            .map(|(i, j)| if i == j { vec![i] } else { vec![i, j] }),
    );
    Some(())
}

#[derive(Serialize)]
pub(crate) struct Posts {
    terrain: Vec<u8>,
    labels: Vec<Option<(u8, usize)>>,
    start: usize,
}

impl Course {
    // The SDK writes gate numbers on black posts, with one arrow per
    // black square. A one-cell closed frame supplies posts at the edges
    // without adding traversable squares. No solution data is involved.
    pub(crate) fn posts(self) -> Option<Posts> {
        let gates = self.gates()?;
        let stride = self.width + 2;
        let project = |i: usize| (i / self.width + 1) * stride + i % self.width + 1;
        let mut terrain = vec![1; stride * (self.height + 2)];
        let mut start = None;
        for (i, mark) in self.cells.into_iter().enumerate() {
            let pos = project(i);
            terrain[pos] = match mark {
                None => 0,
                Some(Mark::Wall) => 1,
                Some(Mark::Vertical(_)) => 2,
                Some(Mark::Horizontal(_)) => 3,
                Some(Mark::Start) => {
                    if start.replace(pos).is_some() {
                        return None;
                    }
                    0
                }
            };
        }
        let start = start?;
        let mut ends = Vec::new();
        let mut poles: BTreeMap<usize, Vec<(usize, u8)>> = BTreeMap::new();
        for gate in &gates {
            let Some(n) = gate.order else { continue };
            if n > gates.len() || n > 255 {
                return None;
            }
            let (step, back) = if gate.across { (1, 3) } else { (stride, 1) };
            let a = project(gate.cells[0]) - step;
            let b = project(*gate.cells.last()?) + step;
            for (pos, dir) in [(a, back + 1), (b, back)] {
                if terrain[pos] == 1 {
                    poles.entry(pos).or_default().push((ends.len(), dir));
                }
            }
            ends.push((a, b, n));
        }
        // Peel posts belonging to a single numbered gate first. If the
        // remaining component fits and has no leaves, it is a cycle, so
        // either endpoint works. Do not discard unrepresentable labels.
        let mut sizes: BTreeSet<_> = poles.iter().map(|(&pos, v)| (v.len(), pos)).collect();
        let mut labels = BTreeMap::new();
        while let Some((count, pos)) = sizes.pop_first() {
            if count == 0 {
                continue;
            }
            let (index, dir) = poles.remove(&pos)?.pop()?;
            let (a, b, n) = ends[index];
            labels.insert(pos, (dir, n));
            let other = if pos == a { b } else { a };
            if let Some(v) = poles.get_mut(&other) {
                sizes.remove(&(v.len(), other));
                v.retain(|(id, _)| *id != index);
                sizes.insert((v.len(), other));
            }
        }
        if labels.len() != ends.len() {
            return None;
        }
        let labels = terrain
            .iter()
            .enumerate()
            .filter(|(_, item)| **item == 1)
            .map(|(i, _)| labels.get(&i).copied())
            .collect();
        Some(Posts {
            terrain,
            labels,
            start,
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use Mark::*;

    fn track() -> Input {
        let mut paths = vec![vec![]; 9];
        for pair in [0, 1, 2, 5, 8, 7, 6, 3, 0].windows(2) {
            let (a, b) = (pair[0], pair[1]);
            paths[a].push((b, 1));
            paths[b].push((a, 1));
        }
        let mut cells = vec![None; 9];
        for (i, k) in [
            (0, Start),
            (1, Vertical(Some(1))),
            (5, Horizontal(None)),
            (7, Vertical(Some(3))),
            (3, Horizontal(Some(4))),
            (4, Wall),
        ] {
            cells[i] = Some(k);
        }
        Input {
            paths,
            course: Course {
                width: 3,
                height: 3,
                cells,
            },
        }
    }
    fn checked(input: Input) -> Report {
        let mut report = Report::default();
        evaluate(&grid(3, 3), &mut report, input).unwrap();
        report
    }

    #[test]
    fn one_orientation_for_the_whole_cycle() {
        assert!(checked(track()).checks.values().all(|c| c.ok));
        let mut t = track();
        t.course.cells[1] = Some(Vertical(Some(4)));
        assert!(!checked(t).checks["slalomOrder"].ok);
        let mut t = track();
        t.course.cells[1] = Some(Vertical(Some(4)));
        t.course.cells[7] = Some(Vertical(Some(2)));
        t.course.cells[3] = Some(Horizontal(Some(1)));
        assert!(checked(t).checks.values().all(|c| c.ok));
    }

    #[test]
    fn joined_gate_counts_once_and_requires_straight_passage() {
        let mut t = track();
        t.course.cells[4] = Some(Vertical(None));
        t.course.cells[7] = Some(Vertical(None));
        assert!(!checked(t).checks["slalomOnce"].ok);
        let mut t = track();
        t.course.cells[7] = Some(Vertical(Some(1)));
        t.course.cells[4] = Some(Vertical(None));
        assert!(!checked(t).checks["slalomOnce"].ok);
        let mut t = track();
        t.course.cells[1] = Some(Horizontal(None));
        t.course.cells[8] = Some(Vertical(None));
        let v = checked(t);
        assert_eq!(v.checks["slalomStraight"].elements, Some(vec![1, 8]));
    }

    #[test]
    fn missing_start_walls_and_incomplete_tracks() {
        let mut t = track();
        t.course.cells[0] = Some(Wall);
        t.paths[2].retain(|x| x.0 != 5);
        t.paths[5].retain(|x| x.0 != 2);
        let v = checked(t);
        for name in ["slalomLoop", "slalomWall", "slalomStart"] {
            assert!(!v.checks[name].ok);
        }
        let mut t = track();
        t.course.cells[4] = Some(Horizontal(None));
        t.course.cells[3] = Some(Wall);
        t.course.cells[5] = None;
        assert_eq!(checked(t).checks["slalomOnce"].elements, Some(vec![4]));
    }

    #[test]
    fn outer_frame_and_shared_poles() {
        let posts = track().course.posts().unwrap();
        assert_eq!(posts.start, 6);
        assert_eq!(posts.terrain.len(), 25);
        assert_eq!(posts.labels.iter().flatten().count(), 3);
        let mut t = track();
        // Two isolated numbered runs on either side of one black pole.
        t.course.width = 5;
        t.course.height = 1;
        t.course.cells = vec![
            Some(Start),
            Some(Horizontal(Some(1))),
            Some(Wall),
            Some(Horizontal(Some(2))),
            None,
        ];
        assert!(t.course.posts().is_none());
        let mut t = track();
        t.course.cells[4] = Some(Vertical(None));
        assert!(t.course.posts().is_none());
    }

    #[test]
    fn malformed_course_and_illegal_edges_are_not_accepted() {
        let mut t = track();
        t.course.cells.pop();
        assert!(t.course.posts().is_none());
        let mut t = track();
        t.paths[1].push((11, 1));
        assert!(evaluate(&grid(3, 3), &mut Report::default(), t).is_none());
    }
}
