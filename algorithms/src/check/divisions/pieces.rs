//! Checks for the shapes and runs of *submitted* rooms. The indices follow
//! solver-kit's alphabets. Reflections and rotations use Grid::shape throughout.
use super::*;

type Outline = &'static [(usize, usize)];

const TETROMINOES: &[Outline] = &[
    &[(0, 0), (0, 1), (0, 2), (0, 3)], // I
    &[(0, 0), (0, 1), (0, 2), (1, 0)], // L
    &[(0, 0), (0, 1), (1, 0), (1, 1)], // O
    &[(0, 0), (0, 1), (1, 1), (1, 2)], // S
    &[(0, 0), (0, 1), (0, 2), (1, 1)], // T
];
const PENTOMINOES: &[Outline] = &[
    &[(0, 0), (0, 1), (1, 1), (1, 2), (2, 1)], // F
    &[(0, 0), (0, 1), (0, 2), (0, 3), (0, 4)], // I
    &[(0, 0), (0, 1), (0, 2), (0, 3), (1, 0)], // L
    &[(0, 0), (0, 1), (0, 2), (1, 2), (1, 3)], // N
    &[(0, 0), (0, 1), (0, 2), (1, 0), (1, 1)], // P
    &[(0, 0), (0, 1), (0, 2), (1, 1), (2, 1)], // T
    &[(0, 0), (0, 1), (0, 2), (1, 0), (1, 2)], // U
    &[(0, 0), (0, 1), (0, 2), (1, 0), (2, 0)], // V
    &[(0, 0), (0, 1), (1, 1), (1, 2), (2, 2)], // W
    &[(0, 1), (1, 0), (1, 1), (1, 2), (2, 1)], // X
    &[(0, 0), (0, 1), (0, 2), (0, 3), (1, 1)], // Y
    &[(0, 0), (0, 1), (1, 1), (2, 1), (2, 2)], // Z
];

impl BoardParts<'_> {
    pub(super) fn check_pieces(&self, c: &mut Checks, lengths: &[Option<&[i64]>]) {
        for (key, forms) in [
            ("divideTetromino", TETROMINOES),
            ("dividePentomino", PENTOMINOES),
        ] {
            c.check(key, || {
                self.first(|room| {
                    let mut marks = room.iter().filter_map(|&i| self.values[i]).peekable();
                    if marks.peek().is_none() {
                        return false;
                    }
                    if room.len() != forms[0].len() {
                        return true;
                    }
                    let actual = self.g.shape(room);
                    marks.any(|n| {
                        usize::try_from(n).ok().and_then(|k| forms.get(k)).copied()
                            != Some(actual.as_slice())
                    })
                })
            });
        }
        c.check("divideDistinct", || {
            let shapes: Vec<_> = self
                .rooms
                .iter()
                .map(|room| matches!(room.len(), 4 | 5).then(|| self.g.shape(room)))
                .collect();
            self.touching(|a, b| shapes[a].is_some() && shapes[a] == shapes[b])
        });
        c.check("divideRuns", || {
            self.first(|room| {
                let mut clues = room.iter().filter_map(|&i| lengths[i]);
                let (Some(list), None) = (clues.next(), clues.next()) else {
                    return true;
                };
                let mut runs = self.runs(room);
                // Each '?' takes one remaining distinct length. A repeated
                // explicit number cannot claim the same length twice.
                runs.len() != list.len() || list.iter().any(|&n| n != UNKNOWN && !runs.remove(&n))
            })
        });
    }

    fn runs(&self, room: &[usize]) -> BTreeSet<i64> {
        let mut runs = BTreeSet::new();
        for &i in room {
            let inside = |j: &usize| self.owner[*j] == self.owner[i];
            for (dy, dx) in [(1, 0), (0, 1)] {
                // Count every maximal run once, including disjoint strips
                // along the same row or column and isolated single cells.
                if self.g.step(i, (-dy, -dx)).filter(inside).is_some() {
                    continue;
                }
                let mut n = 1;
                let mut at = i;
                while let Some(j) = self.g.step(at, (dy, dx)).filter(inside) {
                    at = j;
                    n += 1;
                }
                runs.insert(n);
            }
        }
        runs
    }
}
