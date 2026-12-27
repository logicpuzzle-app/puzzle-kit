//! Nanameguri. The two triangular faces of a printed diagonal meet
//! different sides of a cell. A path visits only one of those faces.
use super::*;

pub(super) fn check(
    g: &Grid,
    p: &Lines,
    c: &mut Checks<'_>,
    marks: &[Option<i64>],
    walls: &BTreeSet<Pair>,
) -> Option<()> {
    // Each whole cell (or upper triangle) occupies its existing slot.
    // Extra face slots are local to this check and never leave it.
    let mut cell: Cells = g.all().collect();
    let mut lower = cell.clone();
    for (i, value) in marks.iter().enumerate() {
        if let Some(n) = value {
            if !matches!(n, 1 | 2) {
                return None;
            }
            lower[i] = cell.len();
            cell.push(i);
        }
    }
    let face = |i: usize, j: usize| {
        let (y, x) = g.pos[i];
        let (r, s) = g.pos[j];
        // backslash (1) puts left and down together, slash (2)
        // puts right and down together. A whole cell uses one slot.
        if r > y || (s < x && marks[i] == Some(1)) || (s > x && marks[i] == Some(2)) {
            lower[i]
        } else {
            i
        }
    };
    let bad_turn = p.first(|i, n| {
        marks[i].is_some() && (n != 2 || face(i, p.links[i][0].0) != face(i, p.links[i][1].0))
    });
    c.check("diagonalTurn", || bad_turn);
    // Report only turns on the allowed side, also for a partial drawing.
    // Never smooth over a wrong turn, straight segment or branch.
    for i in g.all() {
        if marks[i].is_some()
            && let &[(a, _), (b, _)] = p.links[i].as_slice()
            && face(i, a) == face(i, b)
        {
            c.report.bends.push((i, terrain::Bend::corner(g, i, a, b)?));
        }
    }
    let mut adj = vec![vec![]; cell.len()];
    let mut visited = vec![false; cell.len()];
    let mut crossings = vec![0usize; cell.len()];
    for i in g.all() {
        for &j in &g.adj[i] {
            if !walls.contains(&side(i, j)) {
                adj[face(i, j)].push(face(j, i));
            }
        }
        for &(j, _) in &p.links[i] {
            let k = face(i, j);
            visited[k] = true;
            crossings[k] += usize::from(walls.contains(&side(i, j)));
        }
    }
    c.check("diagonalRooms", || {
        let rooms = groups(&adj, 0..cell.len(), |_, _| true);
        // On a single cycle, one continuous visit has an entry and an
        // exit. With one region the entire loop may also stay inside.
        rooms
            .iter()
            .find(|room| {
                !room.iter().any(|&k| visited[k])
                    || room.iter().map(|&k| crossings[k]).sum::<usize>() > 2
            })
            .map(|room| {
                let mut seen = vec![false; g.len()];
                room.iter()
                    .map(|&k| cell[k])
                    .filter(|&i| !std::mem::replace(&mut seen[i], true))
                    .collect()
            })
    });
    Some(())
}
