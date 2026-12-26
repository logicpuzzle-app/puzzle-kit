use super::*;

impl Colors<'_> {
    pub(super) fn diagonal_groups(&self, sides: bool) -> Vec<Cells> {
        let adj = self
            .g
            .all()
            .map(|i| self.neighbors(i, sides, true))
            .collect::<Vec<_>>();
        groups(&adj, self.g.all().filter(|&i| self.dark[i]), |_, _| true)
    }

    fn wrong_area(&self, cells: &[usize]) -> bool {
        cells
            .iter()
            .any(|&i| self.labels[i].is_some_and(|n| n != UNKNOWN && n != cells.len() as i64))
    }

    fn chain(&self) -> Violation {
        // Partition each eight-connected chain into its four-connected
        // islands. The sizes must be a permutation of 1..=island_count.
        let mut owner = vec![None; self.g.len()];
        for (k, island) in self.black.iter().enumerate() {
            for &i in island {
                owner[i] = Some(k);
            }
        }
        self.diagonal_groups(true).into_iter().find(|chain| {
            let members = chain
                .iter()
                .filter_map(|&i| owner[i])
                .collect::<BTreeSet<_>>();
            let sizes = members
                .iter()
                .map(|&i| self.black[i].len())
                .collect::<BTreeSet<_>>();
            members.len() < 2
                || sizes.len() != members.len()
                || sizes.last() != Some(&members.len())
        })
    }

    pub(super) fn islands(&self, r: &mut Checks) {
        r.check("fillCornerNetwork", || {
            self.diagonal_groups(true).into_iter().nth(1)
        });
        r.check("fillCornerArea", || {
            self.diagonal_groups(false)
                .into_iter()
                .find(|cells| self.wrong_area(cells))
        });
        r.check("fillIslandArea", || {
            self.black
                .iter()
                .find(|cells| self.wrong_area(cells))
                .cloned()
        });
        r.check("fillChain", || self.chain());
    }
}
