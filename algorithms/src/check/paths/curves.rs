//! Match a submitted drawing against its numbered diagram. Lengths of
//! straight segments can change. Directions at the ends of every segment
//! and their incidences must stay the same, including inside closed faces.
use super::loops::side;
use super::*;
use crate::regions::Pair;

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(in crate::check) struct Input {
    paths: Links,
    unused: Cells,
    labels: Labels,
    borders: Vec<Pair>,
    figures: Vec<Figure>,
}

/// Edge numbers here belong only to a drawing in the reference list.
/// Horizontal segments come first, then vertical ones, both in row order.
#[derive(Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct Figure {
    w: usize,
    h: usize,
    edges: Cells,
}

#[derive(Serialize)]
pub(crate) struct Model {
    figure: Figure,
    code: String,
    strokes: Vec<Segment>,
    #[serde(skip)]
    joints: Vec<Node>,
}

// North, east, south, west. Only a straight degree-two point can be
// removed. A crossing is one four-way joint.
type Node = [Option<usize>; 4];

fn straight(node: Node) -> bool {
    matches!(
        node,
        [None, Some(_), None, Some(_)] | [Some(_), None, Some(_), None]
    )
}

fn end(lines: &[Node], start: usize, d: usize) -> Option<usize> {
    let mut v = lines[start][d]?;
    while straight(lines[v]) {
        v = lines[v][d]?;
    }
    Some(v)
}

// Return the lexicographically least cyclic shift of the compass directions.
// When a pair disagrees after k equal steps, the losing start and its
// next k successors can all be skipped.
fn least_turn(walk: &[(usize, usize)]) -> usize {
    let n = walk.len();
    let (mut a, mut b, mut k) = (0, 1, 0);
    while a < n && b < n && k < n {
        let x = walk[(a + k) % n].1;
        let y = walk[(b + k) % n].1;
        if x == y {
            k += 1;
            continue;
        }
        if x > y {
            a += k + 1;
            if a == b {
                a += 1;
            }
        } else {
            b += k + 1;
            if a == b {
                b += 1;
            }
        }
        k = 0;
    }
    a.min(b)
}

fn signature(
    lines: &[Node],
    sites: &[usize],
    pos: impl Fn(usize) -> (usize, usize),
) -> Option<Vec<Node>> {
    let mut joints = sites.iter().copied().filter(|&i| !straight(lines[i]));
    let start = joints.clone().min_by_key(|&i| pos(i))?;
    // This corner lies on the outer face. Walking with that face on
    // the left also visits both sides of branches. The first corner in
    // geometric order can move after stretching a line, so match the
    // whole contour cyclically. Its net turn is one revolution, hence
    // its absolute direction word cannot repeat a shorter period.
    let heading = if lines[start][1].is_some() { 1 } else { 2 };
    let mut walk = Vec::new();
    let (mut at, mut dir) = (start, heading);
    loop {
        walk.push((at, dir));
        at = end(lines, at, dir)?;
        dir = (3..7)
            .map(|delta| (dir + delta) % 4)
            .find(|&d| lines[at][d].is_some())?;
        if (at, dir) == (start, heading) {
            break;
        }
        if walk.len() >= 4 * sites.len() {
            return None;
        }
    }
    let root = walk[least_turn(&walk)].0;
    // Number every joint once, visiting its neighbors in compass order.
    // The contour alone would miss internal edges and changes of wiring.
    let mut pending = vec![root];
    let mut rank = BTreeMap::from([(root, 0)]);
    let mut result = Vec::new();
    while let Some(&i) = pending.get(result.len()) {
        let next = std::array::from_fn(|d| {
            end(lines, i, d).map(|j| {
                *rank.entry(j).or_insert_with(|| {
                    pending.push(j);
                    pending.len() - 1
                })
            })
        });
        result.push(next);
    }
    joints.all(|i| rank.contains_key(&i)).then_some(result)
}

type Segment = [usize; 4];

fn segment(h: usize, w: usize, e: usize) -> Option<Segment> {
    let count = (w - 1) * h;
    if e < count {
        let (y, x) = (e / (w - 1), e % (w - 1));
        Some([x, y, x + 1, y])
    } else {
        let (y, x) = ((e - count) / w, (e - count) % w);
        (y < h - 1).then(|| [x, y, x, y + 1])
    }
}

fn slot(h: usize, w: usize, y: usize, x: usize, d: usize) -> usize {
    if d == 1 {
        y * (w - 1) + x
    } else {
        (w - 1) * h + y * w + x
    }
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct Canvas {
    figure: Figure,
    size: usize,
}

#[derive(Serialize)]
pub(crate) struct Frame {
    figure: Figure,
    sites: Vec<Segment>,
}

/// Accept disconnected strokes while drawing. Resizing only moves them
/// to the center of the larger dot grid and never edits the source.
pub(crate) fn frame(canvas: Canvas) -> Option<Frame> {
    let Canvas {
        figure: Figure { h, w, edges },
        size,
    } = canvas;
    if h == 0 || w == 0 || size > 200 || size < h.max(w) {
        return None;
    }
    let mut selected = vec![false; 2 * size * (size - 1)];
    let mut moved = vec![];
    for e in edges {
        let [x, y, r, _] = segment(h, w, e)?;
        let s = slot(
            size,
            size,
            y + (size - h) / 2,
            x + (size - w) / 2,
            if x == r { 2 } else { 1 },
        );
        if std::mem::replace(&mut selected[s], true) {
            return None;
        }
        moved.push(s);
    }
    let sites = (0..selected.len())
        .map(|e| segment(size, size, e))
        .collect::<Option<Vec<_>>>()?;
    Some(Frame {
        figure: Figure {
            h: size,
            w: size,
            edges: moved,
        },
        sites,
    })
}

fn model(source: Figure, trim: bool) -> Option<Model> {
    let Figure { w, h, edges } = source;
    if !(1..=200).contains(&w) || !(1..=200).contains(&h) || edges.is_empty() {
        return None;
    }
    let mut lines = vec![[None; 4]; w * h];
    for e in edges {
        let [x, y, u, v] = segment(h, w, e)?;
        let (from, dir, to) = (y * w + x, if u == x { 2 } else { 1 }, v * w + u);
        if lines[from][dir].replace(to).is_some() {
            return None;
        }
        lines[to][(dir + 2) % 4] = Some(from);
    }
    let sites: Cells = (0..w * h).filter(|&i| lines[i] != [None; 4]).collect();
    let pos = |i: usize| (i / w, i % w);
    let joints = signature(&lines, &sites, pos)?;
    let top = sites.first()? / w;
    let left = sites.iter().map(|i| i % w).min()?;
    let width = sites.iter().map(|i| i % w).max()? + 1 - left;
    let height = sites.last()? / w + 1 - top;
    if !trim && (w != width || h != height) {
        return None;
    }
    let mut bits = vec![0; width * height / 2];
    let mut edges = vec![];
    let mut strokes = vec![];
    for d in [1, 2] {
        for &i in &sites {
            if lines[i][d].is_none() {
                continue;
            }
            let (y, x) = (i / w - top, i % w - left);
            let j = y * width + x;
            let e = slot(height, width, y, x, d);
            edges.push(e);
            strokes.push(segment(height, width, e)?);
            // The public SDK packs right and down for two sites per hex
            // digit. The last site has no outgoing bits in an odd area.
            bits[j / 2] |= 1 << (2 * (j % 2) + d - 1);
        }
    }
    let code = bits
        .into_iter()
        .map(|n| char::from_digit(n, 16))
        .collect::<Option<String>>()?;
    Some(Model {
        figure: Figure {
            w: width,
            h: height,
            edges,
        },
        code,
        strokes,
        joints,
    })
}

fn list(figures: Vec<Figure>, trim: bool) -> Option<Vec<Model>> {
    let mut budget = 1_048_576usize;
    if figures.len() > 4096 {
        return None;
    }
    figures
        .into_iter()
        .map(|f| {
            budget = budget.checked_sub(f.w.checked_mul(f.h)?)?;
            model(f, trim)
        })
        .collect()
}

pub(crate) fn preview(figures: Vec<Figure>) -> Option<Vec<Model>> {
    list(figures, true)
}

pub(in crate::check) fn evaluate(g: &Grid, r: &mut Report, input: Input) -> Option<()> {
    let Input {
        paths,
        unused,
        labels,
        borders,
        figures,
    } = input;
    if g.len() != g.h * g.w {
        return None;
    }
    let diagrams = list(figures, false)?;
    let off = g.marked(&unused)?;
    let printed = g.lookup(&labels)?;
    if labels
        .iter()
        .any(|&(i, n)| off[i] || (n != UNKNOWN && !(1..=diagrams.len() as i64).contains(&n)))
    {
        return None;
    }
    let lines = Lines::new(g, paths, false)?;
    let mut walls = BTreeSet::new();
    for [i, j] in borders {
        if !g.adj.get(i)?.contains(&j) || !walls.insert(side(i, j)) {
            return None;
        }
    }
    let mut neighbors = vec![[None; 4]; g.len()];
    for (i, adj) in lines.links.iter().enumerate() {
        for &(j, _) in adj {
            let (y, x) = g.pos[i];
            let (v, u) = g.pos[j];
            let d = if v < y {
                0
            } else if u > x {
                1
            } else if v > y {
                2
            } else {
                3
            };
            neighbors[i][d] = Some(j);
        }
    }
    r.add("curveAvailable", lines.first(|i, n| off[i] && n != 0));
    r.add("curveCover", lines.first(|i, n| !off[i] && n == 0));
    r.add(
        "curveWall",
        walls
            .iter()
            .find_map(|&[i, j]| neighbors[i].contains(&Some(j)).then(|| vec![i, j])),
    );
    let (mut count, mut mismatch) = (None, None);
    for sites in &lines.groups {
        let mut clues = sites.iter().filter_map(|&i| printed[i]);
        let Some(n) = clues.next().filter(|_| clues.next().is_none()) else {
            count.get_or_insert_with(|| sites.clone());
            continue;
        };
        if n != UNKNOWN
            && mismatch.is_none()
            && signature(&neighbors, sites, |i| g.pos[i])? != diagrams[n as usize - 1].joints
        {
            mismatch = Some(sites.clone());
        }
    }
    r.add("curveClue", count);
    r.add("curveMatch", mismatch);
    Some(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn figure(h: usize, w: usize, edges: &[usize]) -> Figure {
        Figure {
            h,
            w,
            edges: edges.to_vec(),
        }
    }

    fn sample(h: usize, w: usize, edges: &[usize]) -> Model {
        model(figure(h, w, edges), false).unwrap()
    }

    #[test]
    fn the_drawing_grid_keeps_its_strokes_when_expanded() {
        let d = frame(Canvas {
            figure: figure(2, 2, &[0, 2]),
            size: 4,
        })
        .unwrap();
        assert_eq!(d.sites.len(), 24);
        assert_eq!(d.sites[d.figure.edges[0]], [1, 1, 2, 1]);
        assert_eq!(d.sites[d.figure.edges[1]], [1, 1, 1, 2]);
        let normal = model(d.figure, true).unwrap();
        assert_eq!(normal.strokes, vec![[0, 0, 1, 0], [0, 0, 0, 1]]);
        assert_eq!(normal.code, "30");
        let canvas = |s| {
            frame(Canvas {
                figure: figure(2, 2, &[0, 1]),
                size: s,
            })
        };
        assert!(canvas(5).is_some());
        assert!(canvas(1).is_none());
        assert!(canvas(201).is_none());
        assert!(
            frame(Canvas {
                figure: figure(1, 2, &[0, 0]),
                size: 2
            })
            .is_none()
        );
    }

    #[test]
    fn models_trim_only_drawings_and_pack_horizontal_then_vertical_pairs() {
        assert_eq!(sample(2, 4, &[0, 3, 4, 5, 6, 7]).code, "b051");
        assert_eq!(sample(4, 2, &[1, 5, 6, 8]).code, "8320");
        assert_eq!(sample(1, 2, &[0]).code, "1");
        assert_eq!(sample(3, 1, &[0, 1]).code, "a");
        assert_eq!(sample(2, 3, &[0, 1, 4, 6]).code, "720");
        let padded = || figure(3, 3, &[3, 10]);
        let trimmed = model(padded(), true).unwrap();
        assert_eq!(
            (trimmed.figure.h, trimmed.figure.w, trimmed.code),
            (2, 2, "30".to_owned())
        );
        assert_eq!(trimmed.figure.edges, vec![0, 2]);
        assert!(model(padded(), false).is_none());
        for edges in [&[][..], &[0, 1], &[0, 0], &[4], &[usize::MAX]] {
            assert!(model(figure(2, 2, edges), true).is_none());
        }
        for f in [
            figure(0, 1, &[0]),
            figure(2, usize::MAX, &[0]),
            figure(1, 1, &[0]),
        ] {
            assert!(model(f, true).is_none());
        }
    }

    #[test]
    fn compare_stretched_arms_even_when_the_top_left_end_changes() {
        let a = sample(3, 3, &[4, 5, 6, 9, 11]);
        let b = sample(3, 3, &[4, 5, 8, 9, 11]);
        assert_eq!(a.joints, b.joints);
        assert_eq!(a.joints, sample(2, 2, &[1, 2, 3]).joints);
        assert_ne!(a.joints, sample(2, 2, &[0, 2, 3]).joints);
        assert_ne!(sample(2, 2, &[0, 2]).joints, sample(2, 2, &[0, 3]).joints);
        assert_eq!(sample(1, 4, &[0, 1, 2]).joints, sample(1, 2, &[0]).joints);
        assert_ne!(sample(1, 2, &[0]).joints, sample(2, 1, &[0]).joints);
    }

    #[test]
    fn closed_faces_keep_their_internal_branches_and_four_way_joints() {
        let h = sample(3, 3, &[0, 1, 2, 3, 4, 5, 6, 8, 9, 11]);
        let v = sample(3, 3, &[0, 1, 4, 5, 6, 7, 8, 9, 10, 11]);
        let both = sample(3, 3, &(0..12).collect::<Vec<_>>());
        assert_ne!(h.joints, v.joints);
        assert_ne!(h.joints, both.joints);
        assert_eq!(both.joints.len(), 9);
        assert_eq!(
            both.joints
                .iter()
                .filter(|row| row.iter().all(Option::is_some))
                .count(),
            1
        );
        assert_eq!(h.joints, sample(3, 2, &[0, 1, 2, 3, 4, 5, 6]).joints);
    }

    #[test]
    fn all_three_by_three_drawings_survive_independent_stretching_of_the_axes() {
        let mut valid = 0;
        for mask in 1..4096usize {
            let mut small = vec![];
            let mut large = vec![];
            let ys = [0, 2, 3];
            let xs = [0, 1, 4];
            for edge in 0..12 {
                if mask & (1 << edge) == 0 {
                    continue;
                }
                small.push(edge);
                if edge < 6 {
                    let x = edge % 2;
                    let y = ys[edge / 2];
                    for c in xs[x]..xs[x + 1] {
                        large.push(y * 4 + c);
                    }
                } else {
                    let y = (edge - 6) / 3;
                    let x = xs[(edge - 6) % 3];
                    for r in ys[y]..ys[y + 1] {
                        large.push(16 + r * 5 + x);
                    }
                }
            }
            let sig = |f| model(f, true).map(|p| p.joints);
            let a = sig(figure(3, 3, &small));
            let b = sig(figure(4, 5, &large));
            assert_eq!(a, b, "edges {small:?}");
            if a.is_some() {
                valid += 1;
            }
        }
        assert!(valid > 1000);
    }

    fn run(
        edges: &[Pair],
        unused: &[usize],
        labels: &[(usize, i64)],
        walls: &[Pair],
    ) -> Option<Report> {
        let g = grid(2, 3);
        let mut paths = vec![vec![]; 6];
        for &[i, j] in edges {
            paths[i].push((j, 1));
            paths[j].push((i, 1));
        }
        let mut r = Report::default();
        evaluate(
            &g,
            &mut r,
            Input {
                paths,
                unused: unused.to_vec(),
                labels: labels.to_vec(),
                borders: walls.to_vec(),
                figures: vec![figure(1, 4, &[0, 1, 2]), figure(2, 1, &[0])],
            },
        )?;
        Some(r)
    }

    #[test]
    fn each_group_uses_one_clue_and_one_number_can_appear_more_than_once() {
        let e = [[0, 1], [1, 2], [3, 4]];
        let good = run(&e, &[5], &[(2, 1), (3, 1)], &[[2, 5]]).unwrap();
        assert!(good.checks.values().all(|c| c.ok));
        let free = run(&e, &[5], &[(0, UNKNOWN), (4, 1)], &[]).unwrap();
        assert!(free.checks.values().all(|c| c.ok));
        let wrong = run(&e, &[5], &[(1, 2), (3, 1)], &[]).unwrap();
        assert!(!wrong.checks["curveMatch"].ok);
        for values in [vec![(0, 1)], vec![(0, 1), (2, 1), (3, 1)]] {
            assert!(!run(&e, &[5], &values, &[]).unwrap().checks["curveClue"].ok);
        }
    }

    #[test]
    fn report_walls_missing_sites_and_blocked_cells_separately() {
        let e = [[0, 1], [1, 2], [3, 4]];
        let r = run(&e, &[2], &[(1, 1), (3, UNKNOWN)], &[[1, 0]]).unwrap();
        assert_eq!(r.checks["curveWall"].elements, Some(vec![0, 1]));
        assert_eq!(r.checks["curveAvailable"].elements, Some(vec![2]));
        assert_eq!(r.checks["curveCover"].elements, Some(vec![5]));
        for values in [
            vec![(2, 1)],
            vec![(1, 0)],
            vec![(1, 3)],
            vec![(1, -2)],
            vec![(0, 1), (0, 1)],
        ] {
            assert!(run(&e, &[2], &values, &[]).is_none());
        }
        assert!(run(&e, &[5], &[], &[[0, 1], [1, 0]]).is_none());
        assert!(run(&e, &[5], &[], &[[0, 2]]).is_none());
    }
}
