//! Numeric input ranges. A position in an external sample is local to
//! that rectangular sample. Nothing in this module accepts entity IDs.
use crate::regions;
use serde::Deserialize;

#[derive(Deserialize, Copy, Clone)]
#[serde(rename_all = "camelCase")]
pub(crate) enum Measure {
    Fixed(u32),
    Area,
    ActiveCells,
    HalfSide,
    PathDistance,
    Distance,
    VisibleCells,
    CornerSpan,
    LongSide,
    PositionSum,
    BlockDigits,
    BlockSum,
    AlphabetLimit,
    Sandwich,
    LineStars,
    LineHoles,
    LineDigits,
}

// Halve one factor before multiplying, so native and wasm32 agree.
fn triangular(n: usize) -> Option<usize> {
    if n.is_multiple_of(2) {
        (n / 2).checked_mul(n + 1)
    } else {
        n.checked_mul(n.div_ceil(2))
    }
}

pub(crate) fn block_digits(n: usize) -> usize {
    n.saturating_sub(2)
}
pub(crate) fn block_sum(n: usize) -> Option<usize> {
    triangular(block_digits(n))
}
pub(crate) fn alphabet_limit(n: usize) -> usize {
    n.min(26)
}

fn area(h: usize, w: usize) -> Option<usize> {
    let size = h.checked_mul(w)?;
    (1..=1_048_576).contains(&size).then_some(size)
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct Bound {
    h: usize,
    w: usize,
    kind: Measure,
    #[serde(default)]
    blocked: usize,
}

impl Bound {
    pub(crate) fn limit(self) -> Option<u32> {
        use Measure::*;
        let Bound {
            h,
            w,
            kind,
            blocked,
        } = self;
        let n = area(h, w)?;
        if blocked > n || blocked > 0 && !matches!(kind, ActiveCells) {
            return None;
        }
        let value = match kind {
            Fixed(value) => return Some(value),
            Area => n,
            ActiveCells => n - blocked,
            HalfSide => w / 2,
            PathDistance => n - 1,
            Distance => h.max(w).saturating_sub(2),
            VisibleCells => h + w - 2,
            CornerSpan => h + w - 1,
            LongSide => h.max(w),
            PositionSum => triangular(w)?,
            BlockDigits => block_digits(w),
            BlockSum => block_sum(w)?,
            AlphabetLimit => alphabet_limit(w),
            // The interval omits the two matching ones.
            Sandwich => {
                let half = w / 2;
                half.checked_mul(half + 1)?.saturating_sub(2)
            }
            // ceil(sqrt(n) / 2), including just above an even square.
            LineStars => (n - 1).isqrt() / 2 + 1,
            LineHoles => n.isqrt(),
            LineDigits => n.isqrt().min(5),
        };
        value.try_into().ok()
    }
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
enum Domain {
    Uniform(Measure),
    RoomSize,
    ActiveRoomSize,
    DistrictRank,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct Digits {
    h: usize,
    w: usize,
    domain: Domain,
    unused: Vec<usize>,
    borders: Option<Vec<u8>>,
}

/// A printed cross may still occupy space inside a room. Only the
/// active-room profile removes it before computing connectivity.
pub(crate) fn digits(request: Digits) -> Option<Vec<u32>> {
    use Domain::*;
    let Digits {
        h,
        w,
        domain,
        unused,
        borders,
    } = request;
    let n = area(h, w)?;
    let mut skip = vec![false; n];
    for &i in &unused {
        if std::mem::replace(skip.get_mut(i)?, true) {
            return None;
        }
    }
    let mut limits = match domain {
        Uniform(kind) => {
            if borders.is_some() {
                return None;
            }
            let blocked = if matches!(kind, Measure::ActiveCells) {
                unused.len()
            } else {
                0
            };
            vec![
                Bound {
                    h,
                    w,
                    kind,
                    blocked
                }
                .limit()?;
                n
            ]
        }
        RoomSize | ActiveRoomSize | DistrictRank => {
            let excluded = if matches!(domain, ActiveRoomSize) {
                unused
            } else {
                vec![]
            };
            regions::digit_limits(
                regions::Request {
                    h,
                    w,
                    borders: borders?,
                    excluded,
                },
                matches!(domain, DistrictRank),
            )?
        }
    };
    for (limit, blocked) in limits.iter_mut().zip(skip) {
        if blocked {
            *limit = 0;
        }
    }
    Some(limits)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn dimensions_and_line_quotas() {
        use Measure::*;
        let measure = |kind, h, w| {
            Bound {
                h,
                w,
                kind,
                blocked: 0,
            }
            .limit()
        };
        assert_eq!(measure(Area, 0, 1), None);
        assert_eq!(measure(Area, usize::MAX, 2), None);
        assert_eq!(measure(Sandwich, 1, 1_048_576), None);
        assert_eq!(measure(Sandwich, 5, 9), Some(18));
        assert_eq!(measure(BlockSum, 7, 7), Some(15));
        assert_eq!(measure(BlockDigits, 9, 9), Some(7));
        assert_eq!(measure(AlphabetLimit, 40, 40), Some(26));
        assert_eq!(measure(PositionSum, 9, 4), Some(10));
        assert_eq!(measure(PositionSum, 4, 9), Some(45));
        assert_eq!(measure(PositionSum, 1, 92_681), Some(4_294_930_221));
        assert_eq!(measure(PositionSum, 1, 92_682), None);
        assert_eq!(measure(HalfSide, 5, 9), Some(4));
        assert_eq!(measure(PathDistance, 2, 5), Some(9));
        assert_eq!(measure(VisibleCells, 2, 5), Some(5));
        assert_eq!(measure(CornerSpan, 2, 5), Some(6));
        assert_eq!(measure(Distance, 1, 1), Some(0));
        assert_eq!(measure(Distance, 4, 3), Some(2));
        assert_eq!(measure(LongSide, 8, 4), Some(8));
        for k in 1..=64 {
            let square = 4 * k * k;
            assert_eq!(measure(LineStars, 1, square), Some(k as u32));
            assert_eq!(measure(LineStars, 1, square + 1), Some(k as u32 + 1));
            assert_eq!(measure(LineHoles, 1, square - 1), Some(2 * k as u32 - 1));
            assert_eq!(measure(LineDigits, 1, square), Some((2 * k as u32).min(5)));
        }
    }

    #[test]
    fn excluded_cell_and_inactive_site_differ() {
        use Domain::*;
        let room = |domain| {
            digits(Digits {
                h: 1,
                w: 5,
                domain,
                unused: vec![1],
                borders: Some(vec![0; 4]),
            })
        };
        assert_eq!(room(RoomSize).unwrap(), [5, 0, 5, 5, 5]);
        assert_eq!(room(ActiveRoomSize).unwrap(), [1, 0, 3, 3, 3]);
        assert_eq!(room(DistrictRank).unwrap(), [2, 0, 2, 2, 2]);
        let line = |unused| {
            digits(Digits {
                h: 1,
                w: 5,
                domain: Uniform(Measure::ActiveCells),
                unused,
                borders: None,
            })
        };
        assert_eq!(line(vec![1]).unwrap(), [4, 0, 4, 4, 4]);
        assert_eq!(line(vec![0, 1, 2, 3, 4]).unwrap(), [0; 5]);
        assert!(line(vec![1, 1]).is_none());
        assert!(line(vec![5]).is_none());
    }
}
