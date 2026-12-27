# Puzzle Kit algorithms

The app and library include a WebAssembly module built from `algorithms/`.
Normal builds consume a checked-in byte string. They require neither Rust nor a
network request for this module. Allow WebAssembly in the host's content
security policy, e.g. with `'wasm-unsafe-eval'` in `script-src`.

## Sudoku URL data

Rust reads and writes row-major Sudoku payloads. The standard format
uses g–z for 1–20 blanks, a–f for 10–15 and a hyphen followed by two hex
digits for larger values. Runs, digits and dimensions are bounds checked.
On boards smaller than 10 in both directions, a–f indicates the early
Kit skip alphabet. A complete legacy payload also takes precedence over
a shortened modern one. Short links can omit trailing blanks. The legacy
rectangular small-grid export keeps its original alphabet.

Kit resolves the offsets against the current grid and allocates fresh
annotations. IDs never enter the codec. The solver-kit adapter still
checks regular blocks and supported sizes before encoding the givens.

## Number Place regions

The Rust layout routines consume dimensions and a dense row-major matrix
of numeric region labels. The matrix must contain n groups of n entries
on an n×n board (2 to 25). The first horizontal run determines a possible
block width. Comparing the entire partition with the regular pattern
detects permuted labels, uneven or shifted blocks and irregular regions.
The layout returns the first-seen ordinal of each group and, for an
irregular pattern, the pairs of neighboring slots that require dividers.

- Kit resolves slots against the current board and edges by incidence,
  retaining the supplied region values. Holes in other number boards
  keep their places in the dense regular block map.
- NPGenerator uses the closest factor pair by default, including height 2
  and width 3 for an implicit 6×6 XML puzzle. Explicit rectangles must
  have the requested area. The bundled generator is unchanged.
- SudokuPad omits region numbers only for regular square blocks. A
  rectangular or irregular pattern uses explicit zero-based regions.
- The solver-kit adapter checks membership of the resolved rooms.
  Its Sudoku URL supports 4, 9, 16 and 25 with square blocks, and 6 with
  height 2 and width 3. Layout analysis never searches for a solution.

## Responsibilities

- Rust evaluates the built-in checklists, highlights, board connectivity,
  room and section membership and supplementary conflict explanations.
  The shading checks use a supplied answer to count visible cells, compare
  room shapes, check clues at grid intersections, test island connectivity
  and compute where the existing stones land in Stostone. In Chained
  Block and Inverse LITSO they compare shapes by their cell offsets across
  all rotations and reflections. Tile City checks room sizes within each
  white component. Colored clues in Light and Shadow have separate
  background and area fields. No Three and Tetrochain K receive a lattice
  of cell, edge and intersection clues. Rust checks the incident cells
  and the spacing of consecutive shaded triples in No Three. Tetrochain Y
  and Yajisan Kazusan use the same row and column counts, with different
  rules for shading an arrow cell. Guide Arrow checks the given directions
  along the submitted white tree towards its star. These checks
  never choose a value for a free cell or enumerate possible answers.
  The partition checks receive active cell pairs from the submitted
  walls. Rust uses the existing region splitter with an exclusion mask,
  rejects stray walls within a room and evaluates area, perimeter counts,
  shapes, bends, letters and compass totals. Heteromino compares translated
  offsets. NIKOJI matches those offsets and the anchor for equal letters,
  and checks all eight rotations and reflections for distinct letters.
  Tetrominous and Pentominous compare those normalized shapes with their
  printed letters and neighboring rooms. For Lohkous, the start of each
  horizontal or vertical run contributes its length to a set. The set
  must account for all explicit lengths once and exactly one additional
  length per unknown. No run is inferred across a gap.
  Printed borders have to appear as givens in solver-kit's output. Kit
  projects only the player marks back onto the board.
  Double Choco uses one traversal to count the components of each
  color in every room, then compares the halves under all eight
  rotations and reflections. Background and number are independent.
  Sendai-Miyagi counts cities inside the printed provinces and compares
  translated outlines across shared edges, including province borders.
  SDK 1.15.0 prints province borders twice. Both black strokes are
  consumed as givens. Neither is copied into the player layer.
  The SDK adapter requires a wall or a cross for every playable interior
  edge of a unique solution. Omitted, repeated and out-of-scope edges
  invalidate that result.
  For Litherslink, inspect every incident vertex including untouched
  dots and test the edge count of each connected component for cycles.
  Nurikabe Loop checks the connected regions outside the submitted loop.
  In Key West, both printed and written counts must match the submitted
  bridges. Connectivity ignores isolated islands with zero bridges.
  Disconnection counts side-connected black groups within each room and
  checks global connectivity independently. The two local groups may
  differ in size, unlike the matching groups in Nuritwin.
  For room loops, every submitted edge crossing a printed side counts
  once at each endpoint. The Rust checker keeps cuts inside rooms,
  skips blocked cells during room traversal and distinguishes missed
  turns, repeated visits and omitted symbols. At a Nagenawa crossing it
  continues straight and checks each closed strand for repeated cells
  and exactly four bends. It only follows the supplied edges.
  The solver-kit adapter requires a line or cross on every interior side
  of a unique room-loop answer. Yajilin (Regions) also reports a block or
  dot per cell and omits precisely the sides touching a black cell.
  Terrain checks use the same strand traversal to distinguish a single
  loop crossing itself on ice from two rectangular loops. Energy cells
  are junctions. The other connections form white sections. Two ends of
  a white section cannot return to the same energy cell. A row and column
  sweep measures straight spans through each Geradeweg circle in edges.
  Reflect Link reuses the spans, following each strand straight through a
  crossing. At each triangle the path must connect the two open sides.
  The two spans in edges plus one give the number of cells, counting the
  reflection once. Optional crosses on unused edges are notes in the
  answer layer. They do not serve as printed crossing clues.
  In Firewalk, sweep each row just above the centers. Every vertical
  segment going up toggles the parity. Just before a four-way cell this
  gives the inside of its upper-left quadrant. If inside, join up to right
  and down to left. Otherwise join up to left and down to right.
  The same bends drive strand traversal, display and comparison with
  solver-kit. Leave double turns open while endpoints remain unmatched.
  A partial SDK answer cannot contribute strokes via an unknown bend.
  Forest Walk requires degree three at every visited forest cell. Count
  connected sections along the submitted lines, keeping a separate size
  for each color run. Water Walk limits water runs to two cells. Morning
  Walk compares the sizes on opposite ends of each used color change.
  For full terrain answers the SDK adapter also checks the expected
  locations of omitted reports at printed walls, blocked cells and Koburin
  clues or black cells. A Koburin zero remains an exact count.
  Coffee Milk follows each submitted straight stroke out of a white circle
  up to the next circle and checks color totals per connected component.
  An isolated gray circle is valid. Mintonette checks the degree of every
  cell, requires two circles in each component, and counts changes of
  direction between the ends. Zero is an exact count. An unnumbered
  circle imposes no turn count. Both use solver-kit's explicit line and
  cross reports for each neighboring pair on a fully solved board.
  Firefly checks the submitted edges from each dot to the next firefly,
  including returns to the source. Every beam edge must be used once.
  The SDK places these edges at even/odd or odd/even wall coordinates.
  Hebi-Ichigo uses connected groups of written digits and scans straight
  lines from numbered arrows and snake heads. Only a complete arrow and
  digit form a sight clue. Full SDK results need one digit or dot per
  white cell. Both validate the proposed answer with the same WASM checks
  used in manual play. Set `RULE_KIT_EXTENDED=1` for 120-second attempts
  on Firefly and enabled large walk samples in `verify-solver-kit.ts`.
  Army Ants validates every stroke component as a simple path from
  exactly one start, with no shared squares or crossed borders. Rust
  projects the printed rank to the destination for display. An untouched
  ant stays at its start. Final groups use cell adjacency across borders.
  Check the submitted ranks as a permutation in each group and check
  adjacency of consecutive ranks. Every unnumbered ant needs an explicit
  rank. Full solver-kit results must cover all internal edges and report
  the rank of each moved ant. A missing stationary rank remains manual.
  Time Bomb uses an explicit countdown at each occupied cell returned by
  solver-kit. The SDK omits starts and rocks. On full boards each other
  cell must have one distance or a dot. Adjacent consecutive distances
  determine one edge because different paths cannot touch. On partial
  boards only explicit pairs are drawn. No search fills a missing step.
  Rust independently checks paths drawn by the player, allowing adjacent
  starts and positive moves of unspecified length. These last two cases
  are manual because the SDK and this rule differ on them.
  The perimeter checks take counts or run lengths in row order followed
  by column order. Aquarium carries the individual blocked edges so that
  a short wall can prevent equalization even within a single room.
  Cross the Streams has ordered lengths, a single unknown run (`?`) and
  zero or more unknown runs (`*`). The checker tracks which prefixes of
  the observed lengths match each clue prefix. An omitted clue leaves
  the line unrestricted. Only solver-kit fills an unsolved board.
  For Tents the marked positions are fixed. Since tents cannot touch, at
  most two of them can neighbor any tree. Counting trees and tents in
  each connected incidence component suffices to check that every tree
  can be paired.
  The number-entry checks receive given digits, player digits, inactive
  cells and optional rooms, perimeter values or edge dots. They check a
  submitted position for counts, spacing, district areas, visibility and
  local relations. The surrounding code maps a dot to an internal edge
  through the two incident cells and keeps the sides of a line distinct.
  Japanese Sums accepts rectangular boards. The Rust checker splits the
  submitted digits at explicit black cells. A missing digit defers the
  affected sum to the completion check. Each question consumes one run.
  The SDK adapter reverses and pads the clues for the wire format only.
  For Doppelblock the two explicit black blocks partition a line. The
  interior sum excludes both endpoints and may be zero. For Easy as ABC
  the projection uses the chosen one-based alphabet for both givens and
  answers. Rust counts entries, checks uniqueness and reads the first
  visible letter from each specified side. A dot marks an intentional
  blank. Blank marks never count as a letter or a Doppelblock block.
  In solver-kit 1.15.0 a Sukoro question cell has a printed question
  mark in the returned full board. For a unique answer the adapter
  requires an explicit record at every free or required position. Rust
  counts occupied neighbors on that complete mask to label the question
  cells. This projection is disabled on partial and multiple answers.
  Rust also checks runs on lines and rings, numbered block sizes, district
  ranks, step arrows, crossings of guide paths and the minimum lengths of
  arithmetic hints. The same module supplies the editor and sample readers
  with dimension-dependent numeric limits, including line quotas, position sums, sandwich
  clues and the distinction between a blocked writing site and a cell
  removed from its room. It checks whether a printed group fits its
  line or ring, including weighted groups, white digit sums and Roman
  numeral readings. Subdivided-square clues arrive as hundredths and
  are checked against exact multiples of 1/36. These operations return
  ranges or a yes/no answer about the input vocabulary.
  The editor caches the resulting arithmetic vocabulary
  by line length. It contains no board references.
- Rust interpolates pointer samples, including half steps on the
  doubled square lattice. For a diagonal-only drag between legacy grid
  vertices, each step preserves parity and reduces the remaining maximum
  coordinate distance by one. The tie order matches the original shortest
  path. The algorithm uses space proportional to the stroke.
  Topology mode uses actual cell, edge and vertex incidence. To fill in
  missed samples, the kernel projects positions along the pointer segment,
  rejects tied points and checks the whole chain against live connections.
  Grid snapping is never applied to a topology stroke. The connected-region
  query takes a seed and a mask from a pure cell predicate. Its traversal
  shares the Rust component visitor and preserves discovery order.
- For submitted diagonals and triangles, Rust checks complete Slant cells,
  vertex degrees and loops. For Shakashaka it counts adjacent triangles
  and tests the white sectors around each lattice vertex. The allowed
  turns include rotated right angles and separate regions touching at
  a point. For Slash Pack it splits each diagonal cell in two, connects
  pieces across shared sides and checks the numbered and wildcard cells
  in each component. All three use solver-kit for automatic solving.
- Pointer queries pass the centers and complete outlines of current
  Topology cells, or the current positions of vertices or edge midpoints.
  Rust tests polygon containment with a half-open horizontal ray before
  comparing center distances. The fallback radius excludes its boundary.
  Tied nearest positions, overlapping interiors and invalid geometry
  yield no selection. A local list maps one result back to the original
  entity. No board or identifiers are cached. Split and merge operations
  also use this containment test and stop on an unavailable result.
- The `segments` request measures point-to-segment distances, finds the
  first nearest stroke strictly within the hit radius and merges ordinary
  snapped strokes with positive overlap. Appearance and typed endpoints
  are projected by the host. Rust projects candidates onto the incoming
  axis once and expands both ends in drawing order. For legacy imports it
  partitions separated coordinate ranges before replaying insertions.
  Distinct typed anchors at coincident endpoints make a union ambiguous,
  so it keeps the original records. A contained redraw reuses the existing
  record, including its edge. A longer replacement drops its obsolete
  edge reference. The host owns annotation identity and undo/redo.
  At most 262,144 segments are accepted per batch. Invalid projections and
  unavailable geometry never cause a guessed merge or selection.
- The `arrows` request groups existing strokes by incidence or by
  collinearity at a shared endpoint. The host resolves each reference on
  the active layer and supplies temporary slots for typed anchors and
  separate slots for annotations. Even coincident positions do not join
  different board points. Only coordinate-only strokes use a spatial
  tolerance. Rust returns connected components in input order, directed
  traversals, and validated splits. The host retains styles, original
  midpoints, history and SVG rendering. Dense custom predicates are passed
  in batches. Built-in grouping only visits incident strokes. JSON numbers
  round-trip at full double precision to preserve subpixel coordinates.
- Rust also computes the editable paths shared by SVG and PDF. The
  importer assigns local slots by endpoint and segment identity. Coincident
  points remain separate, parallel strokes remain independent, and only
  degree-two endpoints join. The print grid uses its own Penpa+ cell slots.
  Erased sides open to the exterior or to existing cutouts remove cells
  unless a problem border restores the side. Rust traces inner and outer
  frames, clips strokes on the rim and computes offset directions and
  compass gaps. The renderer places them on the page, expanding grid runs
  into individual editable strokes. An unavailable calculation blocks both
  downloads.
- Rust splits straight cell paths and long vertex strokes into their
  constituent edges in drawing order. The input carries explicit positions,
  actual edge endpoints and, for rectangular walls, the incident cells.
  Reversing a stroke reverses its edge order. Missing or ambiguous positions
  on the stroke invalidate the request. The module reports directions and
  turns for cell paths and rejects overlapping center strokes. A double
  bridge is one weighted line. Each request can expand up to 1,048,576
  segments, including repeated walls. The caller resolves a single declared
  vertex edge by incidence alone, including on non-square boards.
- Rust builds the outlines, label centers, shared sides, bridges, cube
  contacts and stable storage positions of all nine polygon collections.
  It splits long sides at exact corners for adjacency and preserves the
  original vertices for export. Two axial hexagon layouts use distinct
  storage orders. The fixed room layout includes all 42 divider positions.
  Only immutable geometry is cached. The adapter looks up a face on the
  current Kit board before each edit.
- TypeScript selects the applicable constraints and provider, projects the
  editor state, performs format checks and restores the result for display.
  It handles plugin registration, editing, history, persistence, cancellation
  and rendering. The solver-kit adapters delegate search to the
  [solver-kit](https://github.com/logicpuzzle-app/solver-kit) distribution
  documented in the [SDK integration guide](../README.md#solver-backend). Puzzle Kit has no local search engine.
- An installed rule program remains authoritative for a verdict. Optional
  Rust explanations may identify a conflict on that same input. Other
  standard presets use the public solver-kit SDK with its own workers and
  WebAssembly providers, including cspuz. The archived files under `solver/`
  do not participate in the build.

## Boundary and failures

A JSON request contains a single operation. All positions come from an explicit
lookup for one board, kind and call. A projected index has no meaning on
another board or after an edit. Puzzle Kit resolves Grid and Topology IDs
through their own lookups. It uses the original projection to restore results
and drops stale Worker results. It never stores solver indices as board IDs.

The module has no host imports. It exports `memory`, `reserve`, `run`, `hit`, `grid` and
`result_len`. Allocation and ownership stay with Rust. The host copies UTF-8
bytes in and decodes the response before the next synchronous request. A
malformed request, a blocked module or a trap returns no result. Validators
then report an unavailable check. A missing explanation preserves the verdict.

Frequent pointer queries use `hit(kind, x, y, radius)` after `reserve`
to avoid encoding the whole board as JSON on every movement. The same
buffer holds little-endian float64 pairs (kind 0), groups of a center pair,
a corner count and the corner pairs (1), one ring of corner pairs (2),
or a list of marked positions (3). Mode 3 requires exactly one mark
within or on the release circle, even when one mark is closer.
The call clears the buffer and returns a zero-based candidate slot,
−1 for no unique hit or −2 for invalid data. A polygon has one slot.

For regular lattice kinds 0–18, `grid(kind, x, y, radius)` reads eight little-endian
doubles from the reserved buffer, in the order rows, columns, cell size,
outer padding, top, right, bottom and left margins. It returns a pointer
to up to eight doubles. Read `result_len()` bytes before the next call.
A null pointer means invalid input or no unique target.

- Kinds 0 and 1 return the logical row and column of a half-open cell,
  excluding or including the margins. Margin cells can have negative indices.
- Kind 2 returns a vertex row and column. Kind 3 appends the edge axis
  (0 horizontal, 1 vertical). Both include the frame and accept points at
  exactly the specified radius. An equal-distance tie has no target.
- Kind 4 returns 1 anywhere inside or on the frame, including margins.
- Kinds 5–8 snap a free coordinate to a cell, vertex, horizontal or vertical
  edge. These positions may be outside the board. A half step rounds in the
  positive direction. The freehand tool never calls these operations.
- Kinds 9 and 10 take the logical column as x and row as y. They return
  row and column pairs for orthogonal and diagonal neighbours respectively.
- Kinds 11–15 pick a hexagonal cell (row offsets 0 or 1), triangle (phases
  0 or 1) or pyramid cell. Pass the actual number of triangle columns,
  expanding the legacy pair unit at the adapter. Pyramids use one more
  cell on each row and no margins. Up to nine centres are compared within
  half a cell size. A tie, including rounding error at a bisector, has no hit.
- Kinds 16–18 return the rendered width and height with padding, followed
  by 1 if the point lies within the hexagon, triangle or pyramid grid frame
  excluding outer padding, otherwise 0. The SVG uses the same dimensions.
  A frame hit alone does not imply that a cell exists.
- Kind 19 compares up to three already resolved candidates on any board.
  Its eight fields are a count, a policy and three coordinate pairs
  (unused pairs are zero). The result is the winning slot and its pixel
  distance. Policy 0 includes the radius and 1 excludes it. Policies
  2–4 use a strict radius of 0.70, 0.55 or 0.40 times the supplied cell
  size for single cell or vertex input, half lines and ordinary lines.
  The first candidate wins an exact tie across kinds. Tools supply
  their target order and lines supply cells, vertices and then edges.
  The host keeps the kind with each ID and discards the slots after
  that one pointer event. No candidate can resolve an ambiguous hit
  within its own kind.

### Roma

In a room the submitted arrows and fixed arrows must use distinct
directions. The Rust checker follows those arrows, stopping at a goal or
an unfilled cell. Each visited route is marked once. A cycle or an arrow
off the board fails, and a separate completeness check requires all
non-goal cells to be filled. A printed question mark stays in the
problem layer and accepts an answer. The solver-kit request encodes it
as a blank, with the same four possible directions. Only the SDK may
supply arrows, and only on the current board's writable cells.

### Nurimaze

The submitted coloring already defines the white graph. Require uniform
rooms, no monochrome 2×2 square and one connected acyclic white component.
Check the printed start and goal, then orient the existing tree toward G
and follow the parent links from S. Every circle must lie on this chain
and every triangle must lie outside it. A shared S/G is a chain of length
zero. The SDK URL can only encode distinct endpoints. Its white reports
cover the printed cells too, so count them but keep the answer layer clear
at those positions.

### Public triangles and packed pyramids

The public point helpers retain their original layout and coordinate
order. A pyramid row r has 2r + 1 cells and starts at offset r². Offsets
refer to a newly generated point list. The editor's kind 15 uses a
different grid. It has r + 1 cells on row r.

For operations 20–32 the radius argument carries a positive side length
(use 1 for dimensionless queries). The eight fields are the pyramid flag,
rectangular width, height, border, an operation-specific flag, a second
x and y, and a reserved zero. Coordinates are x/y or column/row.

- 20 returns the column within one row. Pass row parity as the flag.
  A shared diagonal belongs to the strip on its right, allowing a
  dimensionless tolerance of 1e-10.
- 21 returns column, row and upward flag. Only the packed pyramid clips
  the result to the board. 22 returns the corresponding center. 23 takes
  a center and an upward flag and returns the tip and two base corners
  in left-to-right order.
- 24 gives neighboring coordinate pairs in left, right, vertical order.
  25 preserves the public distance estimate. 26 returns the orientation.
  27 gives the row length and the linear offset of the requested column.
  28 inverts that offset within a pyramid of the given height.
- 29 returns width, height, padded width and height, generated row count,
  then cell, vertex and edge counts. 30–32 take the row in y and emit
  records for one row per call, bounded by 16 MiB. Cell records have
  center x/y, downward flag, logical row and column, three adjacent slots
  and three surrounding vertex slots. Use −1 for unused neighbor slots
  or a missing logical index. Vertex and edge records have x/y, an inside
  flag and either degree or edge type.

The adapter copies and validates the records before returning a point
list. A failed cell lookup that allows a miss returns null. A failed
list or required geometry operation raises RangeError. No row is
reused across calls.

### Public hex points

Operations 33–39 use the circumradius, equal to half the editor's
hexagonal cell size. Use 1 for dimensionless queries. The eight fields
are width, height, border, a second column and row, and three zeros.

- 33 selects a column and row in rectangular strips with odd rows shifted
  half a width. The public helper does not clip to a board. Kinds 11 and
  12 serve the editor's nearest-cell operation. 34 gives the center.
- 35 returns six pixel pairs clockwise from the top of a hexagon.
  36 returns the in-bounds neighbors in NW, NE, W, E, SW, SE order.
  37 gives the distance between two offset positions in hex steps.
- 38 gives the padded width and height, cell count, first edge slot and
  total point count. 39 takes the padded row in y. It emits one row per
  call with a maximum of 16 MiB. The 22 values for each cell are its
  center x/y, logical row/column, six adjacent slots, six corner slots and
  three edge x/y pairs. Use −1 for missing indices or neighbors. The
  remaining records contain each new vertex slot, x/y and inside flag.
  A vertex is inside if any incident cell is inside. Integer half-width
  and half-radius steps identify shared corners, even at fractional sizes.

All slots belong to the returned point list. The legacy edge block
retains its offset. On a nonempty grid the last padded width minus one
vertices follow the edges. Invalid dimensions, excessive rows and
nonfinite coordinates raise RangeError before a point list is returned.

### Original editor shapes

Operations 41–45 take a starting column, row and strip length (1 to 64)
with the rectangular grid fields. They return the center and vertices
of each consecutive cell in SVG order. 41 and 42 use hexagonal rows
with phase 0 and 1. 43 and 44 use triangular rows with the corresponding
phase and the number of actual triangle columns. 45 uses the editor's
pyramid layout, with a half-height center and no margins. Signed drawing
positions confer no access to a cell. A single numeric strip may be reused
when all layout values still match. Each call returns fresh point objects.

46 returns the altitude, side and upward flag for the given size, column
and row. 47 takes a nonnegative row n and returns the number of cells in
that row and the total in the preceding n rows. Both use zero-filled fields.
48–52 take the same rectangular fields as 41–45 with zero scalar arguments
and return the visible frame as a rectangle (x, y, width, height) or the
three pyramid corners. The first two rows account for both stagger offsets.
Checking the last row as well covers every extreme, without expanding
the board into a list of vertices.

### Square editor positions

Operation 53 takes a signed first position, a logical-origin flag (0 or 1)
and zero to 256 slots. The fields are the axis length in cells, cell size,
outer padding, two margins, two export paddings and a reserved zero.
It returns the output dimension and one triple (near, middle, far) per slot.
The far edge uses the same rounding as adding one side to the near edge.
Only logical cell positions include the leading margin. The full list of
grid points, vertices and edge midpoints retains the physical origin.
Export padding changes the output size only. The adapter reuses bounded
numeric axis data, never Point objects, annotation keys or board IDs.

### Stacked square pyramid

Operations 58 and 59 refer to the square cells of the editor pyramid.
They use the height in rows, square size, outer padding and five reserved
zeros. Operation 58 takes a first local column, row and length up to 256.
It returns the row width and a record per square containing the physical
column, centre and four bounds. Operation 59 takes a physical column, row
and zero. It returns the row and local column only for an existing slot.

A Grid-format annotation starts at column zero on each row. The retained
graph centres each row, so physical columns may be half-integers. The
editor resolves the current graph slot in the declared mode for hits,
polygons, numbers and visibility. The graph's cell and vertex keys stay in
the graph. A missing or ambiguous slot cannot fall back to a different
cell. Loading a saved Grid exclusion mask migrates only a confirmed legacy
projection on a complete matching pyramid. An already correct mask or an
unrelated custom selection is left alone. Standalone triangular-pitch Grid coordinates without a retained
graph and the packed triangle pyramid used by Penpa keep their own layout.

## Cairo pentagons

Grid operation 40 takes the cell size and the fields
`[columns, rows, padding, 0, 0, 0, 0, 0]`. Each period contributes four
clockwise pentagons. Rust reuses six anchors per period and keeps the
current and next strips of the lattice for shared corners. This removes
the pairwise search for duplicate points. For small scales above 0.2,
preserve the two nearby edge midpoints selected by the old 0.1 distance
threshold. At 0.2 and below the old lookup could lose entire sides.
Use the actual anchors and reject a face if the topology builder merges
two of its five corners.

Each returned record contains a logical row and column and five x/y pairs.
Centers are sorted by y then x after translation to the requested padding.
Apply disabled cells after sorting so their removal does not move other
cells. The 16 MiB limit applies to all faces together. Only the new-board
generator allocates initial keys. Loading a saved topology resolves cells,
vertices and edges in their respective maps. No local lattice index is
written to a file as an entity reference.

## Castle Wall and Loop Special

The `castle` report reads a list of `[slot, [color, direction, count]]`
walls. Zero, one and two select a neutral, inside and outside wall.
Directions are none, north, south, west and east. A missing count is −1.
Rust scans each row and column for parallel unit segments. Other walls
do not stop a count. Classify the inside only for a single valid cycle
by counting northward edges up to each wall. The SDK omits edges touching
a wall. Require a line or cross on every other edge in a full answer.
The public SDK can accept an empty drawing when there is no white wall
or positive count. Offer manual play and checking on those boards.

The `loopsp` report reads circle labels and pipe masks separately.
Pipes are the arms north, south, west and east in bits 0 through 3.
At a crossing follow each submitted line straight through as in the
existing loop checker. Each cycle must have a circle, with −1 for a
blank circle. Each distinct number belongs to exactly one cycle and
each cycle has at most one distinct number. The SDK accepts only positive
numbers. When zero is present, encode it as the first unused positive
label up to 4095 for this request only. Reject an exhausted label space.
Keep the original labels on the board and in its file. A printed pipe
is never evidence of a submitted line. Read only confirmed green SDK
segments and require coverage of every internal edge for a full answer.

## Rebuild and test

The release compiler runs on Apple Silicon macOS (aarch64-apple-darwin).
Use Rust 1.99.0, its standard library sources and the locked dependency graph.
Run these commands from the repository root with Node 24.

```sh
rustup toolchain install 1.99.0 --profile minimal --component rust-src,rustfmt,clippy --target wasm32-unknown-unknown
export RUSTUP_TOOLCHAIN=1.99.0
cargo fmt --manifest-path algorithms/Cargo.toml --check
cargo clippy --manifest-path algorithms/Cargo.toml --locked --all-targets -- -D warnings
cargo clippy --manifest-path algorithms/Cargo.toml --locked --target wasm32-unknown-unknown -- -D warnings
cargo test --manifest-path algorithms/Cargo.toml --locked
# On both Linux and macOS, compare execution with the shipped module
node scripts/build-algorithms.mjs --compare
# Regenerate the embedded file on the release host after a Rust change
npm run build:algorithms
npm run check:algorithms
npm run test:unit
npm run build:lib
npm run check:rule-kit
npm run check:package
```

Commit the regenerated `src/algorithms/bytes.ts` with each Rust change.
The build script remaps local paths, checks the ABI and embeds a SHA-256
digest. CI compares the complete generated file on the release host. Linux
and macOS also compare computed results with the shipped module, as LLVM
can produce different instruction streams by host. A mismatch requires reviewing
the compiler revision, lockfile and source before updating the artifact.

## Building Walk and Herugolf

Both reports read only the cell strokes in the supplied answer. The
TypeScript boundary resolves the current lattice, the centers of printed
clues and current line endpoints. The SDK boundary uses that same order
for `bdwalk/m` start and goal positions and for the `herugolf` water bits.
The editor's cell and annotation keys never enter the SDK query. Keeping
a floor on S or G changes the value of that one annotation.

In `bdwalk` the start and goal must be distinct. Rust checks degrees,
connectivity and coverage before following the drawn route. At any point
the possible floors are an interval with at most one excluded value.
A lift without an arrow excludes a floor only if it was the sole possible
floor before the lift. In unlimited mode, one extra floor for each lift
suffices above the highest printed number, since comparisons only require
strict changes of floor. The bundled SDK accepts a printed ceiling.

In `herugolf` each nonempty component must link one ball and one hole.
Rust walks it in that order and checks that every turn is a landing,
each stroke loses one cell and no landing is on water. A straight run
can contain several strokes. For a blank ball, the length L of the
submitted path and the number k of strokes have to satisfy
`2L = k(2d - k + 1)` for a positive initial distance d with d ≥ k.
This bounds k by the triangular sum and fixes d for each k. The checker
never adds a segment or tries a different path. The SDK requires numbered
balls. Manual play and board files support both kinds.

## Nanameguri

The `diagonal` room-loop profile sends the same current cell slots,
drawn lines and wall pairs as the other room loops. Each marked cell has
one additional, temporary face in Rust. Its top side belongs to one
triangle and its bottom side to the other. The slope decides which of
these touches the left side. Flooding across unblocked sides includes
isolated half-cells and allows both faces to join again elsewhere.

Every marked cell needs exactly two strokes on the same face. Each
region must be visited by the submitted cycle in one continuous section.
Diagnostics map the affected faces back to their cells. In an unfinished
drawing a valid turn still reports a bend for the SVG overlay. The bend
uses the same Rust corner calculation as Firewalk. It never changes the
answer strokes, hit targets, undo history or saved puzzle.

The SDK query uses border bits followed by base-three groups of whole
cells, backslashes and slashes. It needs a diagonal or more than one
region to rule out the empty drawing. The manual checker always requires
a nonempty cycle.

## School Trip

The `pencils` query checks submitted strokes, body outlines and tips.
Each stroke must have one tip at an end, with a straight body of equal length
behind that tip. An outline may share a side with another body. The base
of a tip is implicit. Directions 1–4 point up, down, left and right. The
SDK adapter reverses them for its body-side notation. A printed 0 forbids
a tip without requiring wood. Only the SDK performs automatic solving.

The `shugaku` query represents a pillar with a digit from 0 to 4 or
a blank pillar with 5. In a public solver-kit `school_trip` reply the
square and dot identify the pillow and foot, and the cross between them
explicitly joins the two cells. A thick border keeps adjacent futons
apart. A full reply must cover every free cell and every side incident
to a futon. Partial results show a passage or a futon only where the
corresponding marks are present. An isolated pillow does not establish
the orientation or the position of a second cell.

The editor stores one ordered cell stroke for a futon, starting at the
pillow. The same stroke drives display and validation. The stroke and
any optional side reference must agree on the current board. The Rust
check uses the submitted pairs, the pillars and the passage to verify
coverage, orientation, pillow counts, access, connectivity and the 2×2
restriction. A passage needs at least one cell. A pillar cannot also be
a bed or a passage. Overlapping pairs are ambiguous and fail validation.

## Slalom

A course contains cell marks in geometric row order for this request.
The WASM check uses validated incidence to project these marks onto
path slots. It groups consecutive horizontal or vertical dashes and
requires one perpendicular, straight crossing per gate. Starting at S,
it walks the supplied cycle once. Forward and reverse numbering each
have to hold for the entire cycle in the chosen direction.

The public solver-kit format stores each crossing number on a black
square at a gate end. WASM adds a closed one-cell frame and assigns
each numbered gate a distinct arrow post. It processes posts that
belong to just one gate first. A component with only degree-two posts
and two ends per gate can be labeled in either direction around the
cycle. An assignment that loses a label, conflicting orders on one
gate, or a number outside the external format produces no SDK input.

The temporary posts exist only in the SDK request. No board entities
are allocated. The adapter translates the returned green items by
one square and checks coverage of every non-wall interior side.
It rejects unexpected sides and rechecks a full answer on the original
course. Puzzle Kit does not choose any of the loop edges.

## Yajisan-Sokoban

WASM checks every drawn component for one origin at an endpoint,
one destination, a straight track and no forbidden squares. Isolated
boxes stay at their origins. Only complete paths contribute to the
destination overlay. Row and column prefix counts include stationary
boxes. They skip the clue square itself. A box at the end of a path
covers any clue there. A path passing over an arrow leaves it visible.

For solver-kit, a question mark uses the unspecified count direction.
An infinity sign requires a box on its square. To encode that condition,
the adapter uses a count equal to the longer board dimension. That
many boxes can never be ahead of an uncovered arrow. Larger printed
counts have the same meaning. A forbidden square cannot be represented
in this SDK, so the adapter stops before sending a query in that case.
The adapter checks every returned interior side before revalidating
the answer on the original board.

## Curve Data

The diagram editor uses its own dot grid. Horizontal slots are followed
by vertical slots, each in row order. Rust centers a draft on expansion,
trims it on commit and packs the right and down bits of two sites per
hex digit. Files retain the committed dimensions. Each diagram has one
connected set of segments. A reference is a one-based list number on
the board and a zero-based number in the SDK. References can repeat.
Deleting a diagram in use is blocked. Deleting a lower, unused number
updates later references in the same undo step.

The checker resolves every wall and center stroke on the current board.
Each connected drawing must cover only available cells, avoid walls and
contain one number or question mark. A question mark allows any shape.
For a number, Rust skips only straight, degree-two points. It walks the
outside of the drawing and uses the least cyclic rotation of its compass
directions to pick a starting joint. The topmost point alone could change
when a segment stretches. From that joint it numbers the neighbors in
compass order and compares every connection, including interior edges.
Only the submitted lines are visited. The public solver-kit SDK supplies
automatic answers.

## Lists of pieces

Each entry in `problem.ruleParameters.shapeBank` describes one local
rectangle, using `#` for occupied cells, `.` for empty cells and `/` between
rows. Repeated entries represent separate copies. Coordinates inside
these rectangles have no relationship to cell IDs on the puzzle board.
The editor trims blank margins on save. Rust rejects malformed, empty
or disconnected figures and packs each drawing in its supplied orientation
for solver-kit. The SDK dimensions use one base-36 digit per axis.

For Battleship, the same multiset includes each printed ship part.
Rust checks the four neighbors of each part, rejects diagonal contact
between different ships and counts the occupied cells on every marked
row and column. A middle needs a pair of opposite neighbors, even if
the ship branches. An unspecified hull can have any neighbors. Printed
water and ship cells stay in the problem. The SDK takes top counts
before left counts, returns a board with a top and left margin and
reports only cells without a printed symbol.

For Statue Park, Rust compares the multiset of shapes with the connected
components of black cells, including printed black circles. It uses the
same eight orientations for both sets. Touching at a corner is allowed
only if the remaining white cells stay connected. The SDK omits both
colors of printed circle. Extra reports there and missing reports at
other sites invalidate a complete answer. Printed statues or Evolmino
squares can already satisfy the puzzle. Manual validation accepts that
case only with the full checklist enabled.

## Evolmino

Each submitted segment is a directed step between neighboring cells.
Its position in the file does not specify its place in the arrow.
The editor resolves both typed endpoints and checks any accompanying
edge on the current board. Rust rejects forks, merges, cycles and
steps through blocked cells. Each segment keeps its annotation ID.
The solver-kit adapter records the negative and positive directions
in separate streams of slots and omits fixed cells from answer coverage.

Rust groups the submitted and printed squares by side adjacency and
checks for one arrow contact per group and at least two per arrow.
Consecutive groups must differ in size by one. A translation preserves
row-major order, so the first square can only map to the first or
second square in the next group. Testing these two offsets against
the component labels takes linear time. The order here is determined
by positions on the board, independently of any cell ID.

## Kurarin and Sansa Road

The editor resolves each dot against the current cells, inner sides or
interior intersections. Each kind has a separate lookup. The SDK adapter
records these sites on a doubled lattice and reserves Sansa Road cell
centers for triangles. Rust counts the adjacent colors at each site
using the same majority test as Tetrochain K.

For Kurarin, Rust checks that each white cell has two incident strokes,
that black cells have none and that all strokes form one nonempty loop.
In SDK 1.15.0 an all-black grid can count as a solution without a loop.
A white or gray dot rules that out. Other boards still support manual
checking. The SDK reports a cell color at each site and a line or cross
only between two white cells. On a complete answer the adapter verifies
that all these reports are present exactly once.

For Sansa Road the grid of white cells defines the road directly. Rust
checks connectivity, degrees and the absence of white 2×2 blocks. A
triangle forces a white cell of degree three. The SDK omits that cell
from its answer. When the clues allow all black, the empty road has no
disconnected white groups, matching the installed rule and the SDK.

## Balloon Box

The Rust checker groups gray cells along sides without borders. Each
group must fill its bounding rectangle, and every internal side with
different owners must be outlined. A side can hold both an outline and a
string. Components of the drawn strings must each join one printed clue
to one gray cell. The checker counts ties and compares areas, ignoring
the area of a question mark. With the optional separation rule it also
checks adjacent non-gray cells on the same string for a direct link.

## Kouchoku

The checker receives the grid dimensions, the printed marks in row-major
vertex order, and only the submitted pairs. Each pair must join two distinct
marks exactly once. A segment steps through its interior lattice points by
the greatest common divisor of its offsets. Orientation tests use exact
integer cross products even when the intersection is between grid points.
Two segments crossing strictly inside both must have zero dot product.
Once degree two is known, traversing the submitted edges checks for one loop.
On that loop a group of a letter must have exactly two links to plain dots.
No list of candidate segments is built.

## Rail Pool

Rust scans the cells in each row and column in geometric order. For
every maximal straight section of the drawn loop it records the number
of edges against every clued room the section touches, including at
the two ends. A room border does not interrupt a straight section.
Walls define rooms independently of the holes that limit the path.

Lists from different cells in one room are combined. The actual set
must contain every printed length and one further distinct length per
question mark. The room projection and solver-kit adapter both resolve
the current cell, border and path references before reading the lists.
A question mark is zero only in the public SDK format. Each reported
non-hole side needs an explicit line or cross in a full answer.
