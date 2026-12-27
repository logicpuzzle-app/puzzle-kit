//! Geometry of a single pointer movement. A path omits the start and
//! includes the destination. No board or application identifiers cross
//! this boundary, and a skipped position is never rounded to a live node.
use serde::Deserialize;
mod grid;
#[cfg(test)]
mod tests;
mod topology;

pub(crate) use grid::{GridPath, Snap};
pub(crate) use topology::{Chain, Segment};

#[derive(Deserialize, Copy, Clone)]
#[serde(deny_unknown_fields)]
struct Directions {
    orthogonal: bool,
    diagonal: bool,
    half: bool,
}
