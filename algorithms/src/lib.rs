//! Pure puzzle algorithms. All indices belong to the request. No persistent
//! identifiers, browser state, clock, host imports or global puzzle state.
mod arrows;
mod bounds;
mod cairo;
mod check;
mod clues;
mod diagnostic;
mod faces;
mod graph;
mod grid;
mod hex_points;
mod hit;
mod input_shapes;
mod inputs;
mod print;
pub use grid::grid_sample;
pub use hit::hit_test;
mod readings;
mod regions;
mod routes;
mod sections;
mod sectors;
mod segments;
mod strokes;
mod triangles;

use serde::Deserialize;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
enum Request {
    InputShapes(input_shapes::Request),
    InputFrame([usize; 2]),
    InputPanelLayout(inputs::panels::Board),
    InputPanelLayer(inputs::panels::Submission),
    InputArcLayout(inputs::arcs::Board),
    InputArcLayer(inputs::arcs::Submission),
    InputTriangleLayout(inputs::triangles::Board),
    InputTriangleLayer(inputs::triangles::Submission),
    InputTriangleHit(inputs::triangles::Hit),
    InputTriangleCursor(inputs::triangles::Cursor),
    InputHexSides([usize; 2]),
    InputHexToggle([serde_json::Value; 2]),
    InputHexLayout(inputs::hex::Board),
    InputHexLayers(inputs::hex::Submission),
    InputVertexSegments(inputs::segments::Board),
    InputSegmentLayer(inputs::segments::Submission),
    InputPointPairs(inputs::points::Board),
    InputPointLayers(inputs::points::PointLayers),
    InputMoves(inputs::moves::Moves),
    InputMoveLayer(inputs::moves::MoveLayer),
    InputCursor(inputs::Cursor),
    InputLayer(inputs::Layer),
    InputShadeLine(inputs::ShadeLine),
    InputShadeBorder(inputs::ShadeBorder),
    InputMixedEdges(inputs::MixedEdges),
    InputShadeValue(inputs::ShadeValue),
    Runs(clues::Runs),
    Stream(usize, Vec<i64>),
    Print(print::Request),
    Reading(readings::Reading),
    Ratio([u64; 2]),
    Expressions(u8),
    Guides(clues::Guides),
    Steps(clues::Steps),
    Limits(sections::Board),
    Witnesses(sections::Request),
    Partition(regions::Request),
    Layout(regions::Listed),
    Faces(faces::Format),
    Hexagons {
        rooms: bool,
        side: usize,
    },
    DistrictRank(u32),
    Bound(bounds::Bound),
    DigitLimits(bounds::Digits),
    Block([usize; 4]),
    Inspect(diagnostic::Input),
    Validate(check::Request),
    Countdown(check::paths::bombs::Countdown),
    Strokes(strokes::Strokes),
    Arrows(arrows::Request),
    Segments(segments::Request),
    GridPath(routes::GridPath),
    GridHeading(routes::GridPath),
    VertexSnap(routes::Snap),
    Collinear(routes::Segment),
    Touches(routes::Chain),
    Region {
        adj: Vec<Vec<usize>>,
        start: usize,
        included: Vec<bool>,
    },
    Slitherlink(check::paths::Slitherlink),
    Litherslink(check::paths::Slitherlink),
    NeighborCounts {
        adj: Vec<Vec<usize>>,
        occupied: Vec<bool>,
    },
    Components(Vec<Vec<usize>>),
    Tetromino(Vec<[i32; 2]>),
}

/// Execute a single JSON request natively or via WebAssembly. Invalid input
/// has no result, distinct from a successful check or an empty solution.
pub fn evaluate(bytes: &[u8]) -> Option<Vec<u8>> {
    let request = serde_json::from_slice(bytes).ok()?;
    match request {
        Request::InputShapes(job) => return job.evaluate(),
        Request::Print(job) => return job.evaluate(),
        Request::Stream(length, values) => serde_json::to_vec(&clues::stream_fits(length, &values)),
        Request::InputFrame(size) => serde_json::to_vec(&inputs::frame(size)?),
        Request::InputPanelLayout(board) => serde_json::to_vec(&board.domain()?),
        Request::InputPanelLayer(input) => serde_json::to_vec(&input.project()?),
        Request::InputArcLayout(board) => serde_json::to_vec(&board.domain()?),
        Request::InputArcLayer(input) => serde_json::to_vec(&input.project()?),
        Request::InputTriangleLayout(board) => serde_json::to_vec(&board.domain()?),
        Request::InputTriangleLayer(input) => serde_json::to_vec(&input.project()?),
        Request::InputTriangleCursor(cursor) => serde_json::to_vec(&cursor.navigate()?),
        Request::InputTriangleHit(hit) => serde_json::to_vec(&hit.slot()?),
        Request::InputHexToggle(input) => serde_json::to_vec(&inputs::hex::chords::toggle(input)?),
        Request::InputHexSides(size) => serde_json::to_vec(&inputs::hex::sides(size)?),
        Request::InputHexLayout(board) => serde_json::to_vec(&board.domain()?),
        Request::InputHexLayers(input) => serde_json::to_vec(&input.project()?),
        Request::InputVertexSegments(board) => serde_json::to_vec(&board.domain()?),
        Request::InputSegmentLayer(input) => serde_json::to_vec(&input.project()?),
        Request::InputPointPairs(board) => serde_json::to_vec(&board.domain()?),
        Request::InputPointLayers(layers) => serde_json::to_vec(&layers.project()?),
        Request::InputMoves(layout) => serde_json::to_vec(&layout.pairs()?),
        Request::InputMoveLayer(move_layer) => serde_json::to_vec(&move_layer.project()?),
        Request::InputCursor(cursor) => serde_json::to_vec(&cursor.navigate()?),
        Request::InputLayer(layer) => serde_json::to_vec(&layer.project()?),
        Request::InputShadeLine(pair) => serde_json::to_vec(&pair.project()?),
        Request::InputShadeBorder(pair) => serde_json::to_vec(&pair.project()?),
        Request::InputMixedEdges(mixed) => serde_json::to_vec(&mixed.project()?),
        Request::InputShadeValue(pair) => serde_json::to_vec(&pair.project()?),
        Request::Runs(runs) => serde_json::to_vec(&clues::fits(runs)),
        Request::Reading(hint) => serde_json::to_vec(&hint.fits()),
        Request::Ratio(pair) => serde_json::to_vec(&clues::ratio(pair)?),
        Request::Expressions(n) => serde_json::to_vec(&clues::expressions(n)?),
        Request::Guides(input) => serde_json::to_vec(&clues::guides(input)?),
        Request::Steps(input) => serde_json::to_vec(&clues::steps(input)?),
        Request::Limits(board) => serde_json::to_vec(&sections::limits(board)?),
        Request::Witnesses(input) => serde_json::to_vec(&sections::witnesses(input)?),
        Request::Layout(request) => serde_json::to_vec(&regions::layout(request)?),
        Request::Hexagons { rooms, side } => serde_json::to_vec(&faces::hexagons(rooms, side)?),
        Request::Faces(format) => serde_json::to_vec(&format.diagrams()?),
        Request::DistrictRank(n) => serde_json::to_vec(&regions::rank(n)),
        Request::Bound(b) => serde_json::to_vec(&b.limit()?),
        Request::DigitLimits(d) => serde_json::to_vec(&bounds::digits(d)?),
        Request::Block(dimensions) => serde_json::to_vec(&regions::block(dimensions)?),
        Request::Partition(request) => serde_json::to_vec(&regions::partition(request)?),
        Request::Inspect(input) => serde_json::to_vec(&diagnostic::inspect(input)?),
        Request::Arrows(query) => serde_json::to_vec(&query.evaluate()?),
        Request::Segments(query) => serde_json::to_vec(&query.evaluate()?),
        Request::GridPath(path) => serde_json::to_vec(&path.interpolate()?),
        Request::GridHeading(path) => serde_json::to_vec(&path.heading()?),
        Request::VertexSnap(snap) => serde_json::to_vec(&snap.trace()?),
        Request::Collinear(segment) => serde_json::to_vec(&segment.positions()?),
        Request::Touches(chain) => serde_json::to_vec(&chain.allowed()?),
        Request::Region {
            adj,
            start,
            included,
        } => serde_json::to_vec(&graph::region(&adj, start, included)?),
        Request::Strokes(input) => serde_json::to_vec(&input.trace()?),
        Request::Litherslink(request) => serde_json::to_vec(&check::paths::litherslink(request)?),
        Request::Slitherlink(request) => serde_json::to_vec(&check::paths::slitherlink(request)?),
        Request::Countdown(request) => serde_json::to_vec(&request.edges()?),
        Request::Validate(request) => serde_json::to_vec(&check::validate(request)?),
        Request::NeighborCounts { adj, occupied } => {
            serde_json::to_vec(&graph::neighbor_counts(&adj, &occupied)?)
        }
        Request::Components(graph) => serde_json::to_vec(&graph::components(&graph)?),
        Request::Tetromino(points) => serde_json::to_vec(&graph::tetromino(&points)?),
    }
    .ok()
}

// One synchronous exchange per instance. The host copies bytes between the
// calls, never during Rust execution. Rust owns the only allocation and never
// dereferences a host-supplied pointer. A failed request clears the response.
#[cfg(target_arch = "wasm32")]
mod wasm {
    use std::cell::RefCell;
    const MAX_BYTES: usize = 16 * 1024 * 1024;
    thread_local! {
        static BUFFER: RefCell<Vec<u8>> = const { RefCell::new(Vec::new()) };
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn reserve(len: usize) -> *mut u8 {
        BUFFER.with_borrow_mut(|buffer| {
            buffer.clear();
            if !(1..=MAX_BYTES).contains(&len) {
                return std::ptr::null_mut();
            }
            buffer.resize(len, 0);
            buffer.as_mut_ptr()
        })
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn run() -> *const u8 {
        BUFFER.with_borrow_mut(|buffer| {
            let result = super::evaluate(buffer);
            buffer.clear();
            match result {
                Some(bytes) if bytes.len() <= MAX_BYTES => {
                    *buffer = bytes;
                    buffer.as_ptr()
                }
                _ => std::ptr::null(),
            }
        })
    }

    // Pointer samples use little-endian doubles in the same owned buffer.
    // A slot is valid only in the host's current list for this one call.
    #[unsafe(no_mangle)]
    pub extern "C" fn hit(kind: u32, x: f64, y: f64, radius: f64) -> i32 {
        BUFFER.with_borrow_mut(|buffer| {
            let result = super::hit_test(kind, [x, y], radius, buffer);
            buffer.clear();
            result.unwrap_or(-2)
        })
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn grid(kind: u32, x: f64, y: f64, radius: f64) -> *const u8 {
        BUFFER.with_borrow_mut(|buffer| {
            let result = super::grid_sample(kind, [x, y], radius, buffer);
            buffer.clear();
            let Some(values) = result else {
                return std::ptr::null();
            };
            for v in values {
                buffer.extend_from_slice(&v.to_le_bytes());
            }
            buffer.as_ptr()
        })
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn result_len() -> usize {
        BUFFER.with_borrow(Vec::len)
    }
}

#[cfg(test)]
mod tests {
    use super::evaluate;
    #[test]
    fn rejects_malformed_requests() {
        for bad in [
            "",
            "null",
            "{}",
            r#"{"components":[[1]]}"#,
            r#"{"components":[[1],[]]}"#,
        ] {
            assert_eq!(evaluate(bad.as_bytes()), None);
        }
        assert_eq!(
            evaluate(br#"{"components":[[2],[],[0]]}"#).unwrap(),
            b"[[0,2],[1]]"
        );
    }
}
