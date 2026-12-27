use super::*;

#[derive(Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub(crate) enum Mode {
    Normalize,
    Existing,
    Endpoint,
    Midpoint,
    From,
}

#[derive(Serialize)]
pub(crate) struct Path {
    steps: Order,
    start: Point,
    end: Point,
}

#[derive(Serialize)]
pub(crate) struct Trace {
    ends: Option<[Point; 2]>,
    arrow: Option<Point>,
    path: Path,
}

impl Drawing {
    fn locate(&self, [a, b]: Ends, point: Point) -> Option<usize> {
        match (
            close(self.nodes[a].pos, point, JOIN),
            close(self.nodes[b].pos, point, JOIN),
        ) {
            (true, false) => Some(a),
            (false, true) => Some(b),
            _ => None,
        }
    }
    fn terminals(&self) -> Option<Option<Ends>> {
        let mut ends = Vec::new();
        for (i, node) in self.nodes.iter().enumerate() {
            match node.incident.len() {
                1 => ends.push(i),
                2 => (),
                _ => return None,
            }
        }
        match ends.as_slice() {
            [] => Some(None),
            &[a, b] => {
                let (p, q) = (self.nodes[a].pos, self.nodes[b].pos);
                if p == q {
                    return None;
                }
                Some(Some(if p < q { [a, b] } else { [b, a] }))
            }
            _ => None,
        }
    }
    fn order(&self, start: usize, end: usize) -> Option<Path> {
        let mut at = start;
        let mut visited = vec![false; self.edges.len()];
        let mut steps = Vec::with_capacity(self.edges.len());
        while steps.len() < self.edges.len() {
            let &i = self.nodes[at].incident.iter().find(|&&i| !visited[i])?;
            visited[i] = true;
            let [a, b] = self.edges[i].ends;
            let forward = at == a;
            steps.push((i, forward));
            at = if forward { b } else { a };
        }
        (at == end).then(|| Path {
            steps,
            start: self.nodes[start].pos,
            end: self.nodes[end].pos,
        })
    }
    pub(super) fn trace(&self, mode: Mode, point: Option<Point>) -> Option<Trace> {
        let first = self.edges.first()?;
        let [from, to] = first.ends;
        let Some(bounds) = self.terminals()? else {
            // Closed arrow groups still have a drawable stroke. A cycle
            // has no unique ends, so it cannot be normalized or split.
            let at = match mode {
                Mode::Endpoint => {
                    let last = self.edges.last()?;
                    let tip = last.ends[usize::from(last.forward.unwrap_or(true))];
                    if tip == from { to } else { from }
                }
                Mode::From => {
                    let p = point?;
                    let at = self.nodes.iter().position(|n| close(n.pos, p, JOIN))?;
                    if self
                        .nodes
                        .iter()
                        .skip(at + 1)
                        .any(|n| close(n.pos, p, JOIN))
                    {
                        return None;
                    }
                    at
                }
                _ => return None,
            };
            return Some(Trace {
                ends: None,
                arrow: None,
                path: self.order(at, at)?,
            });
        };
        let [left, right] = bounds;
        let position = |n: usize| self.nodes[n].pos;
        let opposite = |n| if n == left { right } else { left };
        let edge = &self.edges[self.nodes[left].incident[0]];
        let arrow = edge.forward.map(|f| {
            if edge.ends[usize::from(f)] == left {
                left
            } else {
                right
            }
        });
        let start = if mode == Mode::From {
            self.locate(bounds, point?)?
        } else if let Some(p) = point {
            opposite(self.locate(bounds, p)?)
        } else if self.edges.len() == 1 && mode == Mode::Normalize {
            from
        } else if let Some(tip) = arrow {
            opposite(tip)
        } else {
            match mode {
                Mode::Endpoint => {
                    if self.edges.len() == 1 {
                        from
                    } else {
                        left
                    }
                }
                Mode::Midpoint => {
                    if first.ends.contains(&left) {
                        left
                    } else {
                        right
                    }
                }
                Mode::Existing | Mode::Normalize => {
                    // Existing arrows have priority when extending a group.
                    // Otherwise retain the first drawn segment's heading.
                    let known = (mode == Mode::Existing)
                        .then(|| {
                            self.edges
                                .iter()
                                .find_map(|e| e.forward.map(|f| e.ends[usize::from(f)]))
                        })
                        .flatten();
                    if let Some(tip) = known {
                        if tip == left { right } else { left }
                    } else if bounds.contains(&from) {
                        from
                    } else if bounds.contains(&to) {
                        opposite(to)
                    } else {
                        left
                    }
                }
                Mode::From => return None,
            }
        };
        Some(Trace {
            ends: Some(bounds.map(position)),
            arrow: arrow.map(position),
            path: self.order(start, opposite(start))?,
        })
    }
    pub(super) fn split(
        &self,
        order: Order,
        bounds: [Point; 2],
        at: usize,
    ) -> Option<[Option<Path>; 2]> {
        // Validate the entire supplied order against this projection before
        // returning either side. A stale permutation must not be applied.
        let ends = self.terminals()??;
        let start = self.locate(ends, bounds[0])?;
        let end = self.locate(ends, bounds[1])?;
        if start == end {
            return None;
        }
        let mut path = self.order(start, end)?;
        if path.steps != order {
            return None;
        }
        let index = order.iter().position(|&(id, _)| id == at)?;
        let pivot = self.edges.get(at)?.ends[usize::from(!order[index].1)];
        let point = self.nodes[pivot].pos;
        let tail = Path {
            steps: path.steps.split_off(index),
            start: point,
            end: path.end,
        };
        path.end = point;
        Some([(index > 0).then_some(path), Some(tail)])
    }
}
