//! Incidence for partitions, validation and display. Work is
//! iterative, with visit order taken from the scoped incidence lists.
use crate::regions::Pair;

pub(crate) fn groups(
    adj: &[Vec<usize>],
    order: impl IntoIterator<Item = usize>,
    linked: impl Fn(usize, usize) -> bool,
) -> Vec<Vec<usize>> {
    let order: Vec<_> = order.into_iter().collect();
    let mut remaining = vec![false; adj.len()];
    for &i in &order {
        remaining[i] = true;
    }
    let mut groups = Vec::new();
    for start in order {
        if !std::mem::take(&mut remaining[start]) {
            continue;
        }
        groups.push(visit(adj, start, &mut remaining, &linked));
    }
    groups
}

fn visit(
    adj: &[Vec<usize>],
    start: usize,
    remaining: &mut [bool],
    linked: &impl Fn(usize, usize) -> bool,
) -> Vec<usize> {
    let mut group = vec![start];
    let mut pos = 0;
    while pos < group.len() {
        let i = group[pos];
        pos += 1;
        for &j in &adj[i] {
            if remaining[j] && linked(i, j) {
                remaining[j] = false;
                group.push(j);
            }
        }
    }
    group
}

pub(crate) fn valid_graph(adj: &[Vec<usize>]) -> bool {
    // Keep the cost linear even at high-degree vertices on irregular boards.
    let mut edges = std::collections::BTreeSet::new();
    for (i, row) in adj.iter().enumerate() {
        for &j in row {
            if i == j || j >= adj.len() || !edges.insert((i, j)) {
                return false;
            }
        }
    }
    edges.iter().all(|&(i, j)| edges.contains(&(j, i)))
}

/// Counts on a supplied occupancy mask. A missing bit is not an empty cell.
pub(crate) fn neighbor_counts(adj: &[Vec<usize>], occupied: &[bool]) -> Option<Vec<usize>> {
    if occupied.len() != adj.len() || !valid_graph(adj) {
        return None;
    }
    Some(
        adj.iter()
            .map(|row| row.iter().filter(|&&j| occupied[j]).count())
            .collect(),
    )
}

/// Preserve discovery order from the requested seed, including the order
/// of its neighbors. A blocked seed has an empty component.
pub(crate) fn region(
    adj: &[Vec<usize>],
    start: usize,
    mut included: Vec<bool>,
) -> Option<Vec<usize>> {
    if adj.len() != included.len() || !valid_graph(adj) {
        return None;
    }
    if !std::mem::take(included.get_mut(start)?) {
        return Some(Vec::new());
    }
    Some(visit(adj, start, &mut included, &|_, _| true))
}

pub(crate) fn components(adj: &[Vec<usize>]) -> Option<Vec<Vec<usize>>> {
    valid_graph(adj).then(|| groups(adj, 0..adj.len(), |_, _| true))
}

/// Four distinct cells of a free tetromino. All L/I/T/S rotations and
/// reflections can be distinguished by their bounding box, degree and ends.
pub(crate) fn tetromino(points: &[[i32; 2]]) -> Option<char> {
    if points.len() != 4 {
        return None;
    }
    let mut ends = Vec::new();
    let mut total = 0;
    let mut max = 0;
    for (i, &[r, c]) in points.iter().enumerate() {
        if points[..i].contains(&[r, c]) {
            return None;
        }
        let degree = points
            .iter()
            .filter(|&&[x, y]| u64::from(r.abs_diff(x)) + u64::from(c.abs_diff(y)) == 1)
            .count();
        if degree == 0 {
            return None;
        }
        total += degree;
        max = max.max(degree);
        if degree == 1 {
            ends.push([r, c]);
        }
    }
    if total != 6 {
        return None;
    } // excludes the square
    if max == 3 {
        return Some('T');
    }
    let [a, b] = ends.as_slice() else {
        return None;
    };
    let dx = a[0].abs_diff(b[0]);
    let dy = a[1].abs_diff(b[1]);
    if dx == 0 || dy == 0 {
        return Some('I');
    }
    // L has three collinear cells. A zig-zag has at most two on each axis.
    Some(
        if points.iter().any(|[r, c]| {
            points.iter().filter(|p| p[0] == *r).count() == 3
                || points.iter().filter(|p| p[1] == *c).count() == 3
        }) {
            'L'
        } else {
            'S'
        },
    )
}

pub(crate) fn path(links: &[Vec<usize>], a: usize, b: usize) -> Option<Vec<usize>> {
    let mut parent = vec![usize::MAX; links.len()];
    let mut queue = vec![a];
    parent[a] = a;
    let mut k = 0;
    while k < queue.len() {
        let i = queue[k];
        k += 1;
        if i == b {
            let mut steps = vec![b];
            let mut cur = b;
            while cur != a {
                cur = parent[cur];
                steps.push(cur);
            }
            steps.reverse();
            return Some(steps);
        }
        for &j in &links[i] {
            if parent[j] == usize::MAX {
                parent[j] = i;
                queue.push(j);
            }
        }
    }
    None
}

/// Return the first closed chain in an already validated incidence list.
pub(crate) fn cycle(count: usize, lines: Vec<Pair>) -> Option<Vec<Pair>> {
    let mut parent: Vec<_> = (0..count).collect();
    let mut adj = vec![vec![]; count];
    fn root(parent: &mut [usize], mut i: usize) -> usize {
        while i != parent[i] {
            parent[i] = parent[parent[i]];
            i = parent[i];
        }
        i
    }
    for [a, b] in lines {
        let x = root(&mut parent, a);
        let y = root(&mut parent, b);
        if x == y {
            let route = path(&adj, b, a)?;
            let mut segments = vec![[a, b]];
            segments.extend(route.windows(2).map(|p| [p[0], p[1]]));
            return Some(segments);
        }
        parent[x] = y;
        adj[a].push(b);
        adj[b].push(a);
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn neighbor_counts_require_a_complete_mask_and_reciprocal_links() {
        let adj = [vec![2], vec![2], vec![0, 1], vec![]];
        assert_eq!(
            neighbor_counts(&adj, &[true, true, false, false]),
            Some(vec![0, 0, 2, 0])
        );
        assert_eq!(
            neighbor_counts(&adj, &[false, false, true, true]),
            Some(vec![1, 1, 0, 0])
        );
        assert_eq!(neighbor_counts(&adj, &[true; 3]), None);
        assert_eq!(neighbor_counts(&[vec![1], vec![]], &[true, true]), None);
        assert_eq!(neighbor_counts(&[vec![1, 1], vec![0]], &[true, true]), None);
    }
    #[test]
    fn rejects_bad_graphs() {
        assert!(components(&[vec![0]]).is_none());
        assert!(components(&[vec![1, 1], vec![0]]).is_none());
    }
    #[test]
    fn free_tetrominoes() {
        for (points, shape) in [
            ([[0, 0], [1, 0], [2, 0], [3, 0]], Some('I')),
            ([[0, 0], [1, 0], [2, 0], [2, 1]], Some('L')),
            ([[0, 0], [1, 0], [2, 0], [1, 1]], Some('T')),
            ([[0, 0], [1, 0], [1, 1], [2, 1]], Some('S')),
            ([[0, 0], [1, 0], [1, 1], [0, 1]], None),
            ([[0, 0], [1, 0], [1, 0], [2, 0]], None),
            ([[0, 0], [1, 0], [3, 0], [4, 0]], None),
        ] {
            for flip in [-1, 1] {
                let mut next = points.map(|[r, c]| [r, flip * c]);
                for _ in 0..4 {
                    assert_eq!(tetromino(&next), shape);
                    next = next.map(|[r, c]| [c, -r]);
                }
            }
        }
    }
}
