use super::Grid;

pub(super) type Shape = Vec<(usize, usize)>;

impl Grid {
    /// Translation only. Equal offsets keep the orientation of a piece.
    pub(super) fn offsets(&self, cells: &[usize]) -> Shape {
        self.oriented(cells, self.bounds(cells), 0)
    }

    /// Compare by geometry alone across rotations and reflections.
    pub(super) fn shape(&self, cells: &[usize]) -> Shape {
        let bounds = self.bounds(cells);
        (0..8)
            .map(|op| self.oriented(cells, bounds, op))
            .min()
            .unwrap_or_default()
    }

    fn oriented(&self, cells: &[usize], [top, left, bottom, right]: [usize; 4], op: u8) -> Shape {
        let mut offsets = cells
            .iter()
            .map(|&i| {
                let (r, c) = self.pos[i];
                let y = if op & 1 != 0 { bottom - r } else { r - top };
                let x = if op & 2 != 0 { right - c } else { c - left };
                if op & 4 == 0 { (x, y) } else { (y, x) }
            })
            .collect::<Shape>();
        offsets.sort_unstable();
        offsets
    }
}
