//! Each cell touching a vertex contributes two 45° sectors. Iterate cells
//! clockwise from the one below and to the right of the vertex.
// A white arc around a lattice vertex covers two or four 45° sectors.
// Diagonally touching regions yield separate arcs. A full turn is legal.
const fn allowed() -> [bool; 256] {
    let mut valid = [false; 256];
    let mut mask = 0;
    while mask < 255 {
        let mut bits = mask as u8;
        while bits & 1 != 0 {
            bits = bits.rotate_left(1);
        }
        let mut ok = true;
        while bits != 0 {
            bits >>= bits.trailing_zeros();
            let n = bits.trailing_ones();
            if n != 2 && n != 4 {
                ok = false;
                break;
            }
            bits >>= n;
        }
        valid[mask] = ok;
        mask += 1;
    }
    valid[255] = true;
    valid
}
pub(crate) const SHAPES: [bool; 256] = allowed();

pub(crate) fn white_sectors(tile: usize, k: usize) -> usize {
    let sectors = if tile == 0 {
        3
    } else {
        [0, 2, 3, 1][(tile + 3 - k) % 4]
    };
    sectors << (2 * k)
}
