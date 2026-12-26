use super::{Merged, Point, Span};
use std::collections::{BTreeMap, BTreeSet};

const EPS: f64 = 1e-6;

// Partition a legacy import before replay. Strokes whose projections are
// separated by a gap on either coordinate cannot meet, even transitively.
// A union only reuses extremes from the same partition, so its box stays
// inside it. Keep a generous margin for the offset test and rounding.
// Sort ephemeral slots within each partition to restore insertion order.
pub(super) fn replay_order(data: &super::Batch) -> Vec<(usize, usize)> {
    let mut order: Vec<_> = data
        .lines
        .iter()
        .enumerate()
        .filter_map(|(slot, source)| Some((source.as_ref()?.0, slot)))
        .collect();
    if order.len() >= 64 {
        let scale = data
            .points
            .iter()
            .flatten()
            .map(|v| v.abs())
            .fold(1., f64::max);
        let margin = 4. * EPS + 32. * f64::EPSILON * scale;
        for dim in 0..2 {
            let bounds = |slot: usize| {
                let [a, b] = data.lines[slot].as_ref().unwrap().1;
                let (x, y) = (data.points[a][dim], data.points[b][dim]);
                (x.min(y), x.max(y))
            };
            order.sort_unstable_by(|&(g, i), &(h, j)| {
                g.cmp(&h).then_with(|| bounds(i).0.total_cmp(&bounds(j).0))
            });
            let (mut prev, mut right, mut part) = (None, f64::NEG_INFINITY, 0);
            for (group, slot) in &mut order {
                let (lo, hi) = bounds(*slot);
                if prev != Some(*group) || lo - right > margin {
                    right = hi;
                    part += 1;
                    prev = Some(*group);
                } else {
                    right = right.max(hi);
                }
                *group = part;
            }
        }
    }
    order.sort_unstable();
    order
}

struct Axis {
    start: Point,
    dx: f64,
    dy: f64,
    length: f64,
}

impl Axis {
    fn new([x, y]: Point, [u, v]: Point) -> Option<Self> {
        let (dx, dy) = (u - x, v - y);
        let scale = dx.abs().max(dy.abs());
        if scale == 0.0 {
            return None;
        }
        let (a, b) = (dx / scale, dy / scale);
        let length = scale * (a * a + b * b).sqrt();
        (length.is_finite() && length > EPS).then_some(Self {
            start: [x, y],
            dx,
            dy,
            length,
        })
    }

    fn project(&self, [x, y]: Point) -> Option<f64> {
        let (u, v) = (x - self.start[0], y - self.start[1]);
        let offset = (u * self.dy - v * self.dx).abs() / self.length;
        let along = (u * self.dx + v * self.dy) / self.length;
        (offset < EPS && along.is_finite()).then_some(along)
    }
}

struct Interval {
    key: usize,
    line: Span,
    low: f64,
    high: f64,
    reversed: bool,
}

impl Interval {
    fn new(axis: &Axis, points: &[Point], key: usize, line: Span) -> Option<Self> {
        let [a, b] = line.1;
        let left = axis.project(points[a])?;
        let right = axis.project(points[b])?;
        let (low, high) = (left.min(right), left.max(right));
        (high - low > EPS).then_some(Self {
            key,
            line,
            low,
            high,
            reversed: left > right,
        })
    }
}

// Coordinates determine overlap, never identity. Two distinct typed points
// at a shared position make the choice of endpoint ambiguous. Preserve
// the separate records instead of silently selecting one anchor.
fn ambiguous(points: &[Point], incoming: Span, parts: &[&Interval]) -> bool {
    let mut seen = BTreeMap::new();
    let bits = |v: f64| if v == 0.0 { 0 } else { v.to_bits() };
    std::iter::once(&incoming)
        .chain(parts.iter().map(|p| &p.line))
        .any(|line| {
            line.1.iter().any(|&id| {
                let [x, y] = points[id];
                seen.insert((bits(x), bits(y)), id)
                    .is_some_and(|prev| prev != id)
            })
        })
}

pub(super) fn combine(
    points: &[Point],
    incoming: Span,
    legacy: bool,
    lines: impl Iterator<Item = (usize, Span)>,
) -> Merged {
    let unchanged = || Merged {
        line: incoming,
        removed: vec![],
    };
    let [mut from, mut to] = incoming.1;
    let Some(axis) = Axis::new(points[from], points[to]) else {
        return unchanged();
    };
    let (mut low, mut high) = (0.0, axis.length);

    // Project once. A candidate either overlaps now or becomes reachable
    // as one extreme expands. Visit ready records in cyclic insertion order
    // to preserve the previous scan's direction and history ordering.
    let mut intervals = Vec::new();
    let mut ready = BTreeSet::new();
    let mut left = Vec::new();
    let mut right = Vec::new();
    for (key, line) in lines {
        let Some(item) = Interval::new(&axis, points, key, line) else {
            continue;
        };
        let index = intervals.len();
        if item.high - low <= EPS {
            left.push(index);
        } else if high - item.low <= EPS {
            right.push(index);
        } else {
            ready.insert(index);
        }
        intervals.push(item);
    }
    if ready.is_empty() {
        return unchanged();
    }
    left.sort_unstable_by(|&a, &b| intervals[a].high.total_cmp(&intervals[b].high));
    right.sort_unstable_by(|&a, &b| intervals[b].low.total_cmp(&intervals[a].low));
    let mut order = Vec::new();
    let mut cursor = 0;
    while let Some(&i) = ready.range(cursor..).next().or_else(|| ready.first()) {
        ready.remove(&i);
        cursor = i + 1;
        order.push(i);
        let item = &intervals[i];
        let [a, b] = item.line.1;
        if item.low < low {
            low = item.low;
            from = if item.reversed { b } else { a };
            while let Some(&j) = left.last() {
                if intervals[j].high - low <= EPS {
                    break;
                }
                ready.insert(j);
                left.pop();
            }
        }
        if item.high > high {
            high = item.high;
            to = if item.reversed { a } else { b };
            while let Some(&j) = right.last() {
                if high - intervals[j].low <= EPS {
                    break;
                }
                ready.insert(j);
                right.pop();
            }
        }
    }
    let parts: Vec<_> = order.iter().map(|&i| &intervals[i]).collect();
    if ambiguous(points, incoming, &parts) {
        return unchanged();
    }
    let removed = parts.iter().map(|p| p.key).collect();
    let line = if let Some(existing) = parts
        .iter()
        .find(|p| (p.low - low).abs() < EPS && (p.high - high).abs() < EPS)
    {
        existing.line
    } else if low == 0.0 && high == axis.length {
        incoming
    } else {
        if legacy && parts[0].reversed {
            std::mem::swap(&mut from, &mut to);
        }
        Span(incoming.0, [from, to], true)
    };
    Merged { line, removed }
}
