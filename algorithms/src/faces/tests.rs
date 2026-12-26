use super::*;

#[test]
fn sizes_and_incidence_match_the_complete_collection() {
    use Format::*;
    let formats = [
        OutlinedCells,
        CubeFaces,
        PerspectiveProjection,
        MergedSquares,
        ArchedStrips,
        SubdividedSquares,
        StackedCubes,
        IrregularTiling,
        Rhombuses,
    ];
    let mut counts = [0; 4];
    for format in formats {
        let mut previous = BTreeMap::new();
        for d in format.diagrams().unwrap() {
            counts[0] += 1;
            counts[1] += d.faces.len();
            assert_eq!(d.faces.len(), d.adj.len());
            for (i, f) in d.faces.iter().enumerate() {
                counts[2] += f.points.len();
                counts[3] += d.adj[i].len();
                assert!(f.row < d.side && f.col < d.side);
                assert!(d.adj[i].iter().all(|&j| i != j && d.adj[j].contains(&i)));
                let site = (f.row, f.col);
                let polygon = (f.cube, f.points.clone());
                if let Some(old) = previous.insert(site, polygon.clone()) {
                    assert!(old == polygon);
                }
            }
        }
    }
    assert_eq!(counts, [20, 883, 5452, 3238]);
}

#[test]
fn long_edges_are_split_at_exact_corners_but_single_points_do_not_join() {
    let faces = vec![
        vec![[0, 0], [2, 0], [2, 2], [0, 2]],
        vec![[2, 0], [3, 0], [3, 1], [2, 1]],
        vec![[2, 1], [2, 2], [3, 2], [3, 1]],
        vec![[3, 2], [4, 2], [4, 3], [3, 3]],
    ];
    let links = adjacency(&faces, std::iter::empty()).unwrap();
    assert_eq!(links[0], BTreeSet::from([1, 2]));
    assert!(links[3].is_empty());
    assert!(adjacency(&faces, [[3, 4]].into_iter()).is_none());
    assert!(adjacency(&faces, [[0, 0]].into_iter()).is_none());
    assert!(
        adjacency(
            &[faces[0].clone(), faces[1].clone(), faces[1].clone()],
            std::iter::empty()
        )
        .is_none()
    );
    assert!(adjacency(&[vec![[0, 0], [1, 0], [2, 0]]], std::iter::empty()).is_none());
    assert!(key([0.0001, 0.]).is_none());
}

#[test]
fn bridges_and_hidden_stack_contacts_are_not_lost() {
    let strips = Format::ArchedStrips.diagrams().unwrap();
    for d in strips {
        assert_eq!(d.bridges.len(), 8);
        for b in d.bridges {
            assert!(d.adj[b.ends[0]].contains(&b.ends[1]));
        }
    }
    for d in Format::StackedCubes.diagrams().unwrap() {
        let step = d.size * d.size;
        assert_eq!(d.faces.len(), step * d.size);
        for i in step..d.faces.len() {
            assert!(d.adj[i].contains(&(i - step)));
        }
    }
}

#[test]
fn the_wire_format_is_closed() {
    for bytes in [
        r#"{"faces":"unknown"}"#,
        r#"{"faces":{"cube-faces":100}}"#,
        r#"{"faces":null}"#,
    ] {
        assert!(crate::evaluate(bytes.as_bytes()).is_none());
    }
    assert!(crate::evaluate(br#"{"faces":"cube-faces"}"#).is_some());
}
