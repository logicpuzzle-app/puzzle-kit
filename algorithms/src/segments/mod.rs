//! Geometry for ordinary strokes, without persistent entity or record IDs.
//! The caller resolves both the point kind and the reference mode.
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

mod overlap;
#[cfg(test)]
mod tests;

type Point = [f64; 2];
type Ends = [usize; 2];
type Segment = [Point; 2];
const MAX_SEGMENTS: usize = 262_144;

#[derive(Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub(crate) enum Request {
    Distance(Point, Segment),
    Nearest {
        point: Point,
        limit: f64,
        lines: Vec<Segment>,
    },
    Merge(Batch),
    Normalize(Batch),
}

// Projection of a record: appearance class, typed endpoint slots, legacy
// orientation flag. A missing projection is never eligible for a union.
#[derive(Deserialize)]
struct Source(usize, Ends, bool);

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct Batch {
    points: Vec<Point>,
    lines: Vec<Option<Source>>,
}

// Record to keep, current extremes, and whether its old edge is obsolete.
#[derive(Serialize, Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) struct Span(usize, Ends, bool);

#[derive(Serialize, PartialEq, Debug)]
pub(crate) struct Merged {
    line: Span,
    removed: Vec<usize>,
}

#[derive(Serialize, Debug, PartialEq)]
#[serde(untagged)]
pub(crate) enum Reply {
    Distance(f64),
    Nearest { nearest: Option<usize> },
    Merge(Merged),
    Normalize(Vec<Option<Span>>),
}

fn distance([x, y]: Point, [[a, b], [c, d]]: Segment) -> Option<f64> {
    let (dx, dy) = (c - a, d - b);
    let squared = dx * dx + dy * dy;
    let t = if squared == 0.0 {
        0.0
    } else {
        (((x - a) * dx + (y - b) * dy) / squared).clamp(0.0, 1.0)
    };
    let (u, v) = (a + t * dx - x, b + t * dy - y);
    let result = (u * u + v * v).sqrt();
    result.is_finite().then_some(result)
}

impl Request {
    pub(crate) fn evaluate(self) -> Option<Reply> {
        Some(match self {
            Self::Distance(point, line) => Reply::Distance(distance(point, line)?),
            Self::Nearest {
                point,
                mut limit,
                lines,
            } => {
                if lines.len() > MAX_SEGMENTS || limit < 0.0 || !limit.is_finite() {
                    return None;
                }
                let mut nearest = None;
                for (slot, line) in lines.into_iter().enumerate() {
                    let d = distance(point, line)?;
                    // Strict threshold and stable ties in drawing order.
                    if d < limit {
                        nearest = Some(slot);
                        limit = d;
                    }
                }
                Reply::Nearest { nearest }
            }
            Self::Merge(data) => {
                data.validate()?;
                let Source(class, ends, legacy) = *data.lines.first()?.as_ref()?;
                let others = data
                    .lines
                    .iter()
                    .enumerate()
                    .skip(1)
                    .filter_map(|(i, item)| {
                        let Source(group, pair, _) = item.as_ref()?;
                        (group == &class).then_some((i, Span(i, *pair, false)))
                    });
                Reply::Merge(overlap::combine(
                    &data.points,
                    Span(0, ends, false),
                    legacy,
                    others,
                ))
            }
            Self::Normalize(data) => Reply::Normalize(data.normalize()?),
        })
    }
}

impl Batch {
    fn validate(&self) -> Option<()> {
        (self.lines.len() <= MAX_SEGMENTS
            && self.points.len() <= MAX_SEGMENTS * 2
            && self.points.iter().flatten().all(|v| v.is_finite())
            && self
                .lines
                .iter()
                .flatten()
                .all(|Source(_, ends, _)| ends.iter().all(|&i| i < self.points.len())))
        .then_some(())
    }

    fn normalize(&self) -> Option<Vec<Option<Span>>> {
        self.validate()?;
        // Replay insertion order once, keeping separate appearance classes.
        // A contained stroke can move a retained record to a later slot.
        let mut result = vec![None; self.lines.len()];
        let order = overlap::replay_order(self);
        for part in order.chunk_by(|a, b| a.0 == b.0) {
            if let &[(_, slot)] = part {
                let ends = self.lines[slot].as_ref()?.1;
                result[slot] = Some(Span(slot, ends, false));
                continue;
            }
            let mut active = BTreeMap::new();
            for &(_, slot) in part {
                let &Source(_, ends, legacy) = self.lines[slot].as_ref()?;
                let merged = overlap::combine(
                    &self.points,
                    Span(slot, ends, false),
                    legacy,
                    active.iter().map(|(&key, &line)| (key, line)),
                );
                for id in merged.removed {
                    active.remove(&id);
                }
                active.insert(slot, merged.line);
            }
            for (key, line) in active {
                result[key] = Some(line);
            }
        }
        Some(result)
    }
}
