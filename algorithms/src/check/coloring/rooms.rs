use super::*;
use std::{cmp::Reverse, collections::BinaryHeap};

impl Colors<'_> {
    pub(super) fn rooms(&self, r: &mut Checks, rooms: &[Cells]) -> Option<()> {
        let owner = self.g.owners(rooms)?;
        let mut counts = vec![0; rooms.len()];
        let mut pieces = vec![vec![]; rooms.len()];
        for piece in groups(
            &self.g.adj,
            self.g.all().filter(|&i| self.dark[i]),
            |i, j| owner[i] == owner[j],
        ) {
            let k = owner[piece[0]];
            counts[k] += piece.len();
            pieces[k].push(piece.len());
        }
        let total = |factor: usize| {
            rooms.iter().enumerate().find_map(|(k, cells)| {
                let mut numbers = cells.iter().filter_map(|&i| self.labels[i]);
                let n = numbers.next()?;
                (numbers.next().is_some()
                    || n != UNKNOWN && n.checked_mul(factor as i64) != Some(counts[k] as i64))
                .then(|| cells.clone())
            })
        };
        let boundary = |test: &dyn Fn(usize, usize) -> bool| {
            self.g.all().find_map(|i| {
                self.g.adj[i]
                    .iter()
                    .find_map(|&j| (owner[i] != owner[j] && test(i, j)).then_some(vec![i, j]))
            })
        };
        r.check("fillTotal", || total(1));
        r.check("fillTwice", || total(2));
        r.check("fillRoomColor", || {
            rooms.iter().enumerate().find_map(|(k, cells)| {
                (counts[k] != 0 && counts[k] != cells.len()).then(|| cells.clone())
            })
        });
        r.check("fillRoomSome", || {
            counts
                .iter()
                .position(|&n| n == 0)
                .map(|k| rooms[k].clone())
        });
        r.check("fillOnePiece", || {
            pieces
                .iter()
                .position(|p| p.len() > 1)
                .map(|k| rooms[k].clone())
        });
        r.check("fillTwoPieces", || {
            pieces
                .iter()
                .position(|p| p.len() != 2)
                .map(|k| rooms[k].clone())
        });
        r.check("fillTwins", || {
            pieces
                .iter()
                .position(|p| p.len() != 2 || p[0] != p[1])
                .map(|k| rooms[k].clone())
        });
        r.check("fillNoContact", || {
            boundary(&|i, j| self.dark[i] && self.dark[j])
        });
        r.check("fillDifferent", || {
            boundary(&|i, j| counts[owner[i]] == counts[owner[j]])
        });
        self.room_shapes(r, rooms, &owner);
        r.check("fillGravity", || self.gravity(&owner, rooms.len()));
        Some(())
    }

    // Every stone falls as a rigid body. If A lies above B with k free
    // spaces between them, drop(A) <= drop(B) + k. Shortest distances
    // from the floor give the simultaneous settling distances, including
    // for interlocking stones. Only the supplied shading is evaluated.
    fn gravity(&self, owner: &[usize], n: usize) -> Violation {
        let g = self.g;
        if !g.h.is_multiple_of(2) || self.dark.iter().filter(|&&v| v).count() != g.len() / 2 {
            return Some(g.all().filter(|&i| self.dark[i]).collect());
        }
        let mut above = vec![vec![]; n + 1];
        for col in &g.cols {
            let (mut below, mut level) = (n, g.h);
            for &i in col.iter().rev() {
                if !self.dark[i] {
                    continue;
                }
                let k = owner[i];
                let row = g.pos[i].0;
                if k != below {
                    above[below].push((k, level - row - 1));
                }
                below = k;
                level = row;
            }
        }
        let mut drop = vec![g.h; n + 1];
        drop[n] = 0;
        let mut queue = BinaryHeap::from([Reverse((0, n))]);
        while let Some(Reverse((shift, k))) = queue.pop() {
            if shift != drop[k] {
                continue;
            }
            for &(j, gap) in &above[k] {
                if shift + gap < drop[j] {
                    drop[j] = shift + gap;
                    queue.push(Reverse((drop[j], j)));
                }
            }
        }
        let high = g
            .all()
            .filter(|&i| self.dark[i] && g.pos[i].0 + drop[owner[i]] < g.h / 2)
            .collect::<Cells>();
        (!high.is_empty()).then_some(high)
    }
}
