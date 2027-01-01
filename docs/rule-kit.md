# Rule database and constraint sets

Open `/rules` in the app. Pick a preset or search for a name, record ID, clue tool or condition. `/rules?rule=rule-0026` opens the Tapa preset. An unknown ID leaves the selection empty. Use **Kit gaps** (`/rules?view=changes`) to find tools missing from the Kit palette and to distinguish embedded programs from records that need manual review.

## What works in each installation

| Installation | Editor, player and validation | Solver |
| --- | --- | --- |
| Standard puzzles | 130 presets with a built-in example, editing, answer checks and board files | All 130 use the bundled solver-kit SDK |
| Full catalog with Engine and Tapa programs | Matching presets and compatible sets of constraints use the Kit board. Other programs use their own tools and answer layers in an embedded workspace. | Each installed program uses its provider for its precise constraint set. The standard puzzles remain available separately. |
| Text with no executable mapping | Open a drawing board and check off individual sentences by hand. | No automatic result |

Open the Tapa preset in a clean checkout, then repeat with the packs installed. The clue palette accepts runs of numbers. The optional Tapa program adds the variant collection. The chosen branch determines the board geometry, givens and answer layers. A missing branch never substitutes the base puzzle.

### Using an installed checker in the program editor

An embedding application can select a checker for one installed program before mounting its board. Both the editor and the binding must come from the same Kit module instance.

```ts
import { bindProgramCheck, type ProgramChecker, type RuleRuntime } from 'puzzle-kit/rule-kit'

function connect(runtime: RuleRuntime, check: ProgramChecker) {
  const program = runtime.programs[0]
  return bindProgramCheck(runtime, program, check)
}
```

Use the program selected by your verified installation. The example selects its first entry. The returned function releases that binding when the board is unmounted. A second installation and a variant with the same name keep their original worker. Saving the puzzle never serializes a checker.

The checker receives `{ program, board, op, signal }`. Use the current grid or topology to resolve the problem and answer. IDs are opaque within a board, reference mode and element kind. Keep all reads scoped to the request and honor the abort signal. Return a verdict directly or in a promise.

| Operation | Result | Meaning |
| --- | --- | --- |
| `check` | `clear`, `violation` | Inspect the current marks against the rules. A clear board can still have no solution. |
| `check` | `possible`, `impossible` | A solver has determined whether a completion exists. |
| `judge` | `correct`, `incorrect` | Grade the submitted board, including the program's treatment of blanks. |

Call `request.references()` while checking a rectangular board to read the active lattice and resolve vertices or room and link edges. These references use the current grid or topology. Treat IDs as opaque keys and use the returned incidence and position information. Check for a null result and discard references when the check ends.

If a check fails, throw or reject. Kit reports a check error for an active board and discards responses for abandoned boards. It never asks a second worker to interpret a failure. A bound checker supplies the verdict only. Worker-specific explanations, hints, editing operations and file conversion remain separate.

A host that already has the numbered example file can pass a fourth argument to `bindProgramCheck`. This function receives an abort signal and returns the complete `Uint8Array` or a promise for it. Kit checks the file against the installed digest and builds the example's board. Only that verified example can use the original binding. A copied object, a separate installation, and an imported variant do not inherit it. A missing or invalid response fails the load.

### Preparing checks for the rules view

An application that mounts the rules view from source can provide a stable `installChecks` callback to `RuleDatabaseApp`. The default application leaves it unset. The callback runs after loading a complete installation that contains the Engine manifest. It receives the runtime used by the editors, the original manifest text in `engineManifest`, and an abort signal for this installation.

Verify the manifest against the trusted release and prepare all resources before binding programs. Check the signal before installation and release any partial bindings on failure. The editor supplies a separate signal for each subsequent board check. Keep persistent resources scoped to the view.

Reopening an identical installation in the same view reuses its bindings. A changed manifest or a new view creates a new runtime. If preparation fails, the editors remain available and the next load retries. Imported files, board state, and query parameters cannot register a callback.

### Checking a built-in preset

A preset uses a schema from the installed catalog. If your application has a checker for one of these schemas, register it in the same `installChecks` callback. Use the catalog object that supplies the editor.

```ts
import { bindPresetCheck, type PresetChecker, type RuleHost, type RuleRuntime } from 'puzzle-kit/rule-kit'

function connectPreset(runtime: RuleRuntime, host: RuleHost, check: PresetChecker) {
  const schema = host.catalog.getSchema('slither')
  if (!schema) throw Error('Missing Slitherlink schema')
  return bindPresetCheck(runtime, schema, check)
}
```

The request includes the schema, the current board data, the operation, an abort signal and a function for reading references. It uses the same verdicts as the program editor. Look up references during the request. Do not retain them across edits. The binding belongs to the exact runtime and schema objects. The returned function releases it.

In play mode the rule workspace shows the two actions on that preset. Editing the answer, switching modes or leaving the board cancels a pending request. On a rejected check the editor displays an error without submitting the same board a second time. Imported boards, solver previews, custom validation overrides and presets without a binding retain the application's own check.

### Built-in solver

Choose **Standard puzzles** or open `/rules/?source=presets`. When no
catalog or pack is configured, this is the default list. Choose **Play
example**, select **Editor** and click **Solve**. The editor and `solverRegistry` use solver-kit 1.15.0
from the same origin. Only the SDK creates solver workers. It uses its own
Rust/WASM, cspuz or Numberlink backend according to the format. The puzz.link
string is an in-memory input, with no request to puzz.link. A matching
installed rule program takes precedence in the full catalog. Use **Back
to catalog** to return there. Changing views leaves the local workspaces
in the current tab. Record names and keys alone never associate an imported
constraint set with a standard solver.

A standard solve gets 30 seconds once it reaches the front of the SDK queue.
After a timeout you can choose **Retry for up to 2 minutes**. This starts
a fresh attempt on the current board. You can cancel at any time.
A timeout leaves the solution unknown. The editor shows partial marks
only when the SDK returns them. Editing the problem discards the old
request. The next ordinary **Solve** still has a 30-second limit.

The following shading presets each include one example. Try
`/rules/?source=presets&rule=rule-0030` for Creek. In the editor, pick
a number from 0 to 4 and select an intersection. Switch to **Player** to
mark cells and use **Check Answer** to test your solution.

| Clues | Puzzles |
| --- | --- |
| Cell numbers | Kurodoko, Kurotto, Cave, Canal View, Context, Minesweeper, Norinuri, Aquapelago, Archipelago, City Space, Tasquare, Chained Block, Smullyanic Dynasty |
| Room borders and numbers | Aqre, Chocona, Shimaguni, Stostone, Paintarea, Cocktail Lamp, Nuritwin, Bramble, Tile City |
| Room borders only | Inverse LITSO, [Disconnection](/rules/?source=presets&rule=rule-0821) |
| Letters | Dominion |
| Colored areas | Light and Shadow |
| Intersections | Creek |
| Circles on cells, edges and intersections | No Three, Tetrochain K |
| Arrows and numbers | Tetrochain Y, Yajisan Kazusan |
| Star and arrows | Guide Arrow |
| Pencil bodies and strokes | [Pencils](/rules/?source=presets&rule=rule-0049) |
| Pillars and pairs | [School Trip](/rules/?source=presets&rule=rule-0058) |
| Rooms, S, G, circles and triangles | [Nurimaze](/rules/?source=presets&rule=rule-0016) |
| Black and white circles | Circles and Squares, Yin-Yang, Isowatari, Snake |
| Line and room quota | Star Battle |
| Walls and outside counts | Aquarium |
| Trees and outside counts | Tents |
| Ordered runs with wildcards | Cross the Streams |
| Unordered outside runs | Coral |

In Paintarea and Tile City, numbers belong to cells. The other numbered
room puzzles above allow one total per room. Preserve room boundaries when
moving a total.

- In Dominion enter a letter from A through Z on a white cell. In Light
  and Shadow choose a cell, then set the printed color and area. A question
  mark keeps the color without fixing the area. Changing the color of a
  numbered clue preserves the number.
- In Tasquare a circle with no number requires a neighboring black square.
  A printed zero requires no adjacent black cells. The local checker accepts
  both. Solver-kit 1.15.0 represents a zero as an unnumbered circle, so
  boards with an exact zero require manual play and checking.
- The base Tile City format uses one digit per clue. Inverse LITSO and
  Disconnection use only room borders on a rectangular board.
- In Disconnection, draw rooms with **Border**. Shade exactly two separate
  groups in each room. Their sizes may differ. Across the whole board all
  black cells must connect through shared sides. Leave at least one white
  cell in every 2×2 square.

The standard presets cover the base puzzle with its own input types.
The full catalog includes additional variants and numbered examples.

### Circles and arrows

- In **No Three**, select **Circle** and click a cell, the middle of an
  interior edge or an interior intersection. Exactly one touching cell
  must be black. Three consecutive black cells on a row or column may
  not be equally spaced.
- In **Tetrochain K**, use **Black** or **White** to mark the majority
  color. Use **Gray** for a tie on an edge or intersection. Select a
  different color to change an existing mark.
- In **Tetrochain Y** and **Yajisan Kazusan**, drag from a cell in a
  cardinal direction or tap a cell and choose an arrow on the keypad.
  Enter a count from 0 to 255 or **?** to leave the count open. A digit
  on an empty cell starts a right arrow. A flick on an empty cell
  leaves the count open. The number counts black cells ahead of the
  arrow. In Tetrochain Y the clue cell must stay white. In Yajisan
  Kazusan shading the clue cell cancels its count.
- In **Pencils**, choose a triangle pointing away from the wood. Use
  **Border** between vertices for the body outline and **Line** between
  cell centers for the stroke. The base of a triangle is already a border.
  A positive number gives the length of the body, a question mark marks
  wood, and a zero only forbids a tip. Use manual checking for problems with
  a printed zero. The SDK rejects even valid examples with that mark.
- In **School Trip**, enter 0 through 4 for pillars with a pillow
  count, or ○ to leave the count open. In Player, select **Futon**
  and drag from a pillow to its neighboring foot. Drag upwards for a
  vertical futon. **Passage** replaces a futon with a black cell.
  Undo restores the complete pair. Leave space for the passage.
- In **Nurimaze**, separate rooms with borders. Place **Start** and
  **Goal**, then add circles and triangles. A room has one color and a
  2×2 square must contain both colors. Leave every clue white. The white
  cells must form a single tree. Follow the path from S to G without
  backtracking. Visit every circle and avoid every triangle.
  **Shared** puts S and G in one cell, so the path has just that cell.
  Use **Check Answer** to play this variant by hand. Automatic solving
  needs separate endpoints. Moving one endpoint away from a shared cell
  keeps the other in place.
- In **Guide Arrow**, place one **Star**. Selecting a different cell
  moves the star there and keeps any arrow in either cell. An arrow on
  a white cell other than the star points along the route to the star.
  Use **?** for a white cell without a direction.

### Quotas and outside clues

| Puzzle | How to edit and play |
| --- | --- |
| Star Battle | Start with a square board. Draw rooms and select the number of stars required in every row, column and room. |
| Isowatari | Choose a black island size. Mark fixed black or white cells with circles. This preset covers rectangular boards without holes. |
| Aquarium | Draw walls and enter water counts. Water can reach other cells at or below the current surface without crossing a wall. The preset uses the ordinary water rule. |
| Snake | A black circle marks an end and a white circle marks an interior cell. Both are already part of the snake. Outside numbers count snake cells along a line. |
| [Cross the Streams](/rules/?source=presets&rule=rule-0479) | Enter comma-separated lengths in order, from the top or left. Use `?` for one run of unknown length and `*` for any number of runs, including zero. Clear the field for no restriction. | The black cells form a single connected group with no solid black 2×2. The list can have at most half the line length rounded up, including markers. |
| Coral | Select a line and enter all the lengths in any order, separated by commas. An empty field leaves the line unrestricted. The checker also accepts zero for an empty line. The public SDK cannot represent that constraint, so a printed zero requires manual checking. |
| Tents | Place trees and enter tent counts. A triangle marks a tent. The answer consists of the tent positions. The checker verifies that each tent can be paired with a different adjacent tree. |

For Aquarium, Snake and Tents, the editor retains the side of each
outside number. To change a number given at both ends, clear one of
the copies first. Conflicting values are rejected. Counts and island
sizes are part of the saved problem and can be undone.

### Dividing a board

Open [Araf](/rules/?source=presets&rule=rule-0095), choose **Play example**
and drag from one grid intersection to the next. A border may begin or end
at the outer frame. Draw over a side again to erase it. **Check Answer**
also accepts a single room with no internal walls when it satisfies every
rule. To see the solver-kit answer, choose **Editor** and **Solve**.

| Puzzle | Edit the clues | Check the rooms |
| --- | --- | --- |
| Araf | Place numbers in cells. A question mark can stand for either bound. | Each room has two clues. Its area is strictly between their values. |
| Fillmat | Enter lengths from 1 to 4. | Each straight mat has at most one clue. Equal lengths cannot touch along an edge, and borders cannot cross. |
| Four Cells and Five Cells | Enter border counts or toggle **Hole**. | Each room has four or five cells respectively. The frame and holes count towards a cell's bordered sides. |
| Heteromino | Toggle **Hole** to exclude cells. | Each room has three cells. Rooms sharing an edge must differ in shape or orientation. |
| Square Jam | Enter side lengths. | Each room is square and agrees with all its clues. Borders cannot cross. |
| [Double Choco](/rules/?source=presets&rule=rule-0065) | Switch **Gray** on or off independently of a number or question mark. | Draw borders. Each room has a connected white half and a connected gray half of the same shape, allowing turns and flips. Numbers count the cells in their own half. |
| [Sendai-Miyagi](/rules/?source=presets&rule=rule-0476) | Use **Border** to draw provinces. Place at most one clue per province. A number counts its cities. | Divide provinces into cities. Each city must share an edge with an identical city in the same orientation. The matching city may be in another province. |
| [La Paz](/rules/?source=presets&rule=rule-0484) | Place a number (including 0) or a question mark. The standard rectangular board keeps all clues white. | Use **Shade** on isolated black cells. Use **Border** around each black cell and each pair of adjacent white cells. A number counts black cells in its whole row for a horizontal pair or its whole column for a vertical pair. A question mark sets no count. |
| [Narrowfence](/rules/?source=presets&rule=narrowfence) | Choose **Sign** and enter a circle, triangle, square or diamond. Use **Hole** for unused cells. A question mark is for manual play and checking only. | Place one sign in each room. Avoid rectangles. Rooms with the same sign must differ even after rotation and reflection. No 2×2 may belong entirely to rooms with the same sign. A question mark is exempt from those two comparisons. |
| NIKOJI | Choose a letter or type one. Letter case matters. | Each room has one letter. Equal letters match by translation, including the letter position. Distinct letters have different shapes even under rotation and reflection. |
| Sashigane | Use a circle or number at the bend and arrows at the ends. | Every L is one cell wide. Its number counts all its cells and its arrows point to the bend. |
| Compass | Enter the counts above, to the right, below and to the left. A blank side has no count. The cross button places a compass with all sides blank. | Each room has one compass. Diagonal cells count in two directions. Zero is an explicit count. |
| [Tetrominous](/rules/?source=presets&rule=tetrominous) and [Pentominous](/rules/?source=presets&rule=pentominous) | Choose a piece letter, **Hole** or **Border**. Use I L O S T for four cells or F I L N P T U V W X Y Z for five. | Every letter within a piece must describe its shape. A piece can have several matching letters or none. Pieces of the same shape cannot share an edge, even after turning or flipping. |
| [Lohkous](/rules/?source=presets&rule=rule-0384) | Enter up to nine digits or question marks. Each digit is one length. For example, enter 1, 2 and ? in sequence for three lengths. Backspace removes the last entry. | Each room contains one list of all distinct lengths of its horizontal and vertical runs. Count separate strips on the same line individually. Each ? accounts for one remaining distinct length. |

In the two piece puzzles, a border drawn in **Editor** is a given.
Drawing it over a player border moves that side to the problem in one edit.
The solver-kit result must preserve it. The player cannot erase it.

Marking a hole keeps the cell in the board. It replaces the previous clue
and removes given and answer walls along that cell in one undoable edit. **Save with
rules** includes the clues, holes and any borders already drawn. Each size in the Five Cells and Pentominous example collections has its own preset and solver-kit identifier.

### Loops in rooms

Choose **Border** in **Editor** and drag from vertex to vertex. A short
border can end inside a room. Use **Number** for one count in a room.
A question mark leaves the count open. In **Player** drag between cell
centers to draw the loop. The lines you draw can cross the printed
borders. For rules that count visits, crossing a border that ends inside
a room counts as leaving it and returning.

| Puzzle | What to draw |
| --- | --- |
| [Nanameguri](/rules/?source=presets&rule=rule-0507) | Visit each region once. Turn in every cell with a diagonal without crossing it. |
| [Country Road](/rules/?source=presets&rule=rule-0052) | Visit each room once. Visit at least one cell of every pair separated by a border. Match the number of visited cells in each room. Zero leaves that count open. |
| [Detour](/rules/?source=presets&rule=rule-0219) | Visit every cell. Count the turns in each room, including those next to a border. Zero means no turns. |
| [Double Back](/rules/?source=presets&rule=rule-0181) | Mark blocked squares with **Unused cells**. Visit every other cell, crossing the boundary of each room four times. |
| [Moon or Sun](/rules/?source=presets&rule=rule-0044) | Visit each room once. Visit all its open circles (suns) or all its solid circles (moons). Visit at least one mark per room and switch types each time you change rooms. |
| [Nagenawa](/rules/?source=presets&rule=rule-0092) | Draw one or more rectangular loops. Separate rectangles may cross on straight sections. Match the number of visited cells in each room, counting crossings once. |
| [All or Nothing](/rules/?source=presets&rule=rule-0646) | In each room visit every cell in one pass or skip the entire room. Two skipped rooms cannot share an edge. |
| [Yajilin (Regions)](/rules/?source=presets&rule=rule-0064) | **Shade** the specified number of cells in each room. Numbered cells can also be shaded. Keep black cells apart and visit all white cells. |

To edit Nanameguri, draw borders between cells and choose the upward
or downward diagonal to split a cell. With no diagonals and only one
region, draw the loop in Player and use **Check Answer**. The SDK may
accept an empty drawing in that case.

These presets use the standard rules. A printed Country Road zero stays
in the saved puzzle and is passed to solver-kit as an unknown count.
An empty Nagenawa answer cannot pass the checklist even if the SDK
returns a full set of crosses. Only the SDK searches for solutions.

### Ice, terrain and cell loops

Draw lines between cell centers in **Player**. Terrain, blocked cells,
wall segments and numbers belong to the problem. They stay in place
when the answer is cleared. These presets use the standard rules.

| Puzzle | Editor and player |
| --- | --- |
| [Barns](/rules/?source=presets&rule=rule-0122) | Choose **Ice** or **Border**. Draw one loop through every cell without crossing a wall. Go straight on ice. Strands can cross only on ice. |
| [Reflect Link](/rules/?source=presets&rule=rule-0089) | Select a cell and choose a triangle or a crossing. Enter a length on a triangle if needed. Turning the triangle keeps its length. Backspace removes one digit, then the mark. Draw one loop that turns between both open sides of each triangle. Cross at every plus sign and nowhere else. Count both arms including their next corners and count the numbered cell once. Mark unused sides with **X Mark**. |
| [Ice Walk](/rules/?source=presets&rule=rule-0173) | Mark ice and enter numbers. Draw one loop through all clues, going straight on ice. A crossing on ice keeps the two strands separate. |
| [Energy Walk](/rules/?source=presets&rule=energy-walk) | Use **Energy** for yellow cells. Connect the lines into a network. A visited yellow cell connects to every neighbor. Do not return to that cell through white cells alone. |
| [Firewalk](/rules/?source=presets&rule=fire-walk) | Choose **Fire** to mark red cells. Always turn on fire. You may visit a red cell twice. Draw all four lines and close the loop to see the two turns. White cells may only be visited once. |
| [Forest Walk](/rules/?source=presets&rule=forest-walk) | Use **Forest** for green cells. Join all lines in one network. Draw three lines at each visited forest cell and two at each visited white cell. |
| [Morning Walk](/rules/?source=presets&rule=morning-walk) | Use **Tint** for purple cells. Draw a single loop. At each color change, the two sections must have different lengths. |
| [Water Walk](/rules/?source=presets&rule=water-walk) | Use **Water** for blue cells. Draw one loop that visits at most two consecutive water cells. |
| [Geradeweg](/rules/?source=presets&rule=rule-0130) | Draw one loop through every circle. Count edges along each straight section touching a circle. The two sections of a turn must have the same length, even for a question mark or zero. |
| [Koburin](/rules/?source=presets&rule=rule-0488) | Enter 0 to 4 for the number of adjacent black cells or **?** for a slash without a count. Avoid clues, keep black cells apart and connect all remaining cells in one loop. |
| [Ring-Ring](/rules/?source=presets&rule=rule-0097) | Mark blocked cells with **Unused cells**. Cover the rest with rectangular loops. Straight sides of separate rectangles may cross. |

Firewalk uses the fifteenth generated example to show a double turn.
Draw the four ordinary lines meeting at the fire cell. The loop must
surround its center, so each closed drawing determines the two turns.
Opening the loop removes the pairing until it closes again. Saving the
board stores the strokes and terrain. No extra symbol is required.

In these Walk puzzles, visit every digit and question mark. A
number on white counts the white cells in its section, including itself.
A number on color caps the size of its connected section of that color.
It gives the exact size when no cell in the section branches or crosses.
A question mark only requires a visit. The SDK supplies proposed answers.
A full answer must also pass the checks on the board that requested it.

### Lines with circles and numbers

| Puzzle | Editor | Player |
| --- | --- | --- |
| [Building Walk](/rules/?source=presets&rule=rule-0385) | Set S and G. Enter a floor on either or both. Place numbers and lifts. The highest printed number limits the floor unless you check the box. | Draw one path from S to G through all numbers and lifts. Change floors at every lift. |
| [Herugolf](/rules/?source=presets&rule=rule-0015) | Place numbered or blank balls, water and holes (H). | Join each ball to a different hole. Shorten each stroke by one cell. Fly over water, never land on it. |
| [Castle Wall](/rules/?source=presets&rule=rule-0119) | Select a white, gray or black wall. Add a direction and an optional count. | Draw one loop around white walls, outside black walls and through no wall. Count parallel unit segments in the arrow direction to the edge, including beyond walls. |
| [Loop Special](/rules/?source=presets&rule=rule-0091) | Pick one of seven pipes, a blank circle or a number, including zero. | Follow all pipes and pass through every cell. Go straight at crossings. Each loop visits at least one circle. Keep equal numbers together and different numbers apart. |
| [Firefly](/rules/?source=presets&rule=rule-0081) | Choose a direction to put a dot on a firefly. Enter the number of turns or **?** to leave it open. Use **No dot** for a receiver. | Draw one beam per dot to an unmarked side of a firefly. A beam may return to its source. All beams must connect. |
| [Hebi-Ichigo](/rules/?source=presets&rule=rule-0025) | Set an arrow and a digit from 0 to 5 on a black cell. **No arrow** and **?** omit the direction and the digit independently. | Write 1 through 5 in order for each snake. Separate snakes cannot touch along an edge. Leave unused squares empty. |
| [Army Ants](/rules/?source=presets&rule=rule-0163) | Draw borders. Enter each ant’s number or **?** for an unnumbered ant. | Draw a path from each moving ant, without sharing squares or crossing a border. You may leave ants in place. Numbers follow their paths. Use **Number** to assign a rank to each unnumbered ant at its final position. |
| [Time Bomb](/rules/?source=presets&rule=rule-0281) | Use **0** for a rock and a positive number for the number of steps. **?** allows any positive distance. | Draw separate paths from the bombs. Paths may touch along a shared side only at two starts. Each rock needs a stop in one of its eight neighboring cells. |
| [Coffee Milk](/rules/?source=presets&rule=rule-0401) | Place white, black and gray circles. | Connect visible circles with straight strokes. Never directly connect black to white, or cross or turn between circles. Each group needs one gray and equal numbers of black and white circles. Gray may stand alone. |
| [Mintonette](/rules/?source=presets&rule=mintonette) | Enter a turn count or **?** for an open circle. Zero requires a straight path. | Pair circles using all cells exactly once. Do not branch or cross. Count each change of direction between the two endpoints. |
| [Litherslink](/rules/?source=presets&rule=rule-0413) | Give the number of sides to use, or use **?** for an open count. | Draw on grid edges, including the rim. Use one, three or four lines at every dot. Make at least two separate groups and no cycle. |
| [Nurikabe Loop](/rules/?source=presets&rule=rule-0355) | Place one size or **?** in each region the loop will leave unused. | Join cell centers to make one loop avoiding all clues. Count the clue itself when measuring the region. |
| [Key West](/rules/?source=presets&rule=rule-0341) | Give any bridge counts from 0 to 4. Clear a count to leave an island open. | Connect neighboring islands with a single bridge and enter the missing counts. Adjacent counts differ, including across a gap. All islands with bridges form one network. |

Use manual play and **Check Answer** for Building Walk without a printed
floor limit and for blank balls in Herugolf. The editor uses one mark per
cell in Herugolf. A second clue at the same position in an imported board
is ambiguous and prevents loading.

For Castle Wall, automatic solving requires at least one white wall or
a positive count to rule out the empty drawing accepted by the SDK.
All boards can still be played and checked. Loop Special keeps zero as
a number on the board, using a free positive label only in the SDK request.

In Firefly a receiver need not be hit and its number does not count turns.
Use manual play and **Check Answer** when any firefly lacks a dot.
In Hebi-Ichigo a numbered arrow sees the first digit before the next black
cell or the edge. Zero means no digit. A snake looking from 2 past 1 cannot
see another snake before a black cell or its own body. There must be at
least one digit on the board, printed or entered. Without a printed digit
use the manual checker. The SDK can otherwise accept an empty board.

In Army Ants each group of ants touching along cell edges must use the
numbers 1 to the group size exactly once. Consecutive numbers must touch.
Borders restrict movement only. If solver-kit leaves a stationary
unnumbered ant without a rank, use **Player** to assign ranks and check
your answer.

Time Bomb supports manual play and checking with adjacent starts and **?**.
The public SDK treats both cases differently. Automatic solving is available
for numbered, nonadjacent starts. The SDK reports the remaining distance at
each visited cell. The display joins consecutive counts without filling gaps.

Key West uses an empty island to represent an unknown count. A printed
zero is a fixed count. The period marker in solver-kit 1.15.0 does not
represent an unspecified island. The standard Nurikabe Loop preset
uses a complete rectangle, with no excluded cells.

### Diagonals and triangles

Each example uses the local solver-kit SDK. Switch to **Player** to
select a shape and tap a cell. Pick a different shape to replace a mark.
One **Undo** restores the previous one. Dots record cells you intend
to leave white. You can also leave those cells unmarked.

| Example | Editing and checking |
| --- | --- |
| [Slant](/rules/?source=presets&rule=rule-0113) | Enter 0–4 at a grid vertex. Place a diagonal in each cell, meet the vertex counts and avoid closed chains. |
| [Shakashaka](/rules/?source=presets&rule=rule-0013) | Enter 0–4 in black cells, or use **?** for a black cell without a number. Choose the corner to shade. Each connected white area must be a rectangle, possibly tilted by 45 degrees. |
| [Slash Pack](/rules/?source=presets&rule=rule-0517) | Leave the printed cells intact. Divide the board into regions containing each number from 1 up to the largest clue exactly once. A **?** supplies one missing number. A diagonal may end alone only on the outside boundary. |

The Shakashaka rule here requires at least one triangle. Even if the
SDK reports an all-black board as solved, the Kit check rejects it.

### Entering numbers, letters, signs and arrows

These ten entry presets also work without a collection. Try
`/rules/?source=presets&rule=rule-0059`. Use **Editor** to place clues
and **Player** to fill cells. A tap selects a cell for multi-digit input.
For single-digit ranges it also cycles the value. The keypad below the
board and the keyboard both respect givens. Save the puzzle together
with its rules to continue in another tab.

| Puzzle | Editor and player |
| --- | --- |
| [Doppelblock](/rules/?source=presets&rule=rule-0167) | Use a square board of side N ≥ 3. Set sums at the top and left. Enter two black blocks and each number from 1 to N−2 once per line. Adjacent blocks give a sum of zero. |
| [Easy as ABC](/rules/?source=presets&rule=rule-0090) | Choose **Letters** and place the first visible letter on any side of a square grid. Enter each chosen letter once per row and column. You can leave the other cells empty or mark them with dots. |
| [Roma](/rules/?source=presets&rule=rule-0100) | Draw room borders. Use **Arrow** to place fixed arrows (1–4 for up, down, left and right), goals (5) and optional **?** marks. Fill every empty or **?** cell with an arrow. Directions in a room must be distinct. Following any arrow must lead to a goal. |
| [Tontonbeya](/rules/?source=presets&rule=rule-0502) | Draw room borders and choose **Sign**. Use the buttons or keys 1–3 for circle, triangle and square. A fixed question mark is for manual play and checking. | Fill every empty cell. In each room, each shape forms a connected group. The groups present have equal sizes. Each group touches exactly one matching group across a border, possibly via multiple edges. Each connected group of question marks must touch question marks in exactly one other room. Omit question marks when comparing sizes. |
| Sukoro | Give numbers from 1 to 4. Use **Required** to specify a cell that must contain a number. |
| Ripple Effect | Draw room borders and give some numbers. Every cell is playable. |
| Number City | Draw rooms and give some district ranks. The largest district in each room has rank 1. |
| Putteria | Place numbers or crosses in rooms. Each room gets one number equal to its area. Crosses stay empty. |
| Skyscrapers | Use a square board. Choose the side and row or column for each visibility count. Interior height clues are optional. |
| Bosanowa | Add circles or printed numbers. The remaining gray cells stay inactive. The editor accepts positive values through 999. |
| Kropki | Place white or black dots on internal edges. A missing dot excludes both relations. There are no given digits. |

In Easy as ABC, **Letter** selects a cell for the keypad or keyboard.
The editor disables alphabet choices that would remove a given, a clue
or a player entry. In both puzzles the printed entries stay fixed and
undo restores the previous number, letter, block or dot.

In Sukoro and Putteria the player may mark blank cells with **Blank**.
A solver-kit dot confirms an empty cell. It remains visible even when
all the solution's digits were given. The SDK leaves a question mark at a required Sukoro cell. For a unique
solution Kit labels this cell from its occupied neighbors. A missing or
partial result stays undecided.
The editor rejects extra clue types and unsupported variants before
calling the SDK. Use the relevant collection for its own variants.

Automatic solving covers the standard rectangular examples. Use regular
4×4, 6×6 (2×3 blocks), 9×9, 16×16 or 25×25 Sudoku, paired positive Numberlink
labels, numbered Hitori clues from 1 to 35 and concrete Nonogram runs.
Blank Nonogram lines mean no shaded cells. Kakuro accepts both triangles and
top/left sums. Tapa accepts compact numbers and separate ring runs. The
adapter rejects unsupported geometry, missing references and clues it
cannot preserve. An unsupported input is distinct from a proven contradiction.

Puzzle Kit checks a full answer against the preset before showing it.
For multiple answers only confirmed marks can appear. An example solution
does not establish uniqueness. A solve times out after 30 seconds of active
work. Editing or cancelling one board invalidates its request, including
while it waits for another board to finish.

Use `npm run check:solver-sdk` to verify the pinned upstream files. With
Playwright Chromium installed, `npm run check:solver-presets` needs only
the Kit checkout. It solves each built-in example offline, checks the
restored answer in both solver and manual modes, and submits a changed
answer. Fillomino accepts either digits or borders, so its edit contradicts
a region size. CI runs this check in the production smoke job.

With Engine examples synced, `npm run check:solver-examples` runs the
preset checks and the larger fixture suite. Each SDK provider must be
listed exactly once across the Engine, custom and Tapa sources. Shared
genres can have multiple providers. Ayeheya uses the manifest record
`rule-0071` and its verified custom example file. The Tapa fixture suite
runs only when that pack is installed. Preset log rows use `preset`,
while fixture rows use `version` and `pid`. Count the two sets separately.
The check also changes one answer in each shading, number-entry and
partition and line example, including a confirmed blank when there are no free digits.
It asks the SDK to solve each piece puzzle again with one border printed.
It requires a failed rule for each edit. It runs without the pack workers.

Larger Firewalk, Forest Walk, Morning Walk and Water Walk examples can exceed the
30-second limit. The default check builds their SDK input for every size
and solves examples up to 6 × 6. Run
`RULE_KIT_SLOW_WALKS=1 npm run check:solver-examples` to attempt the
remaining examples as well. The JSON log gives the one-based example
numbers for deferred cases and timeouts separately. Neither counts
as a solution. A timeout leaves the puzzle open for manual play.

### Tapa examples

In the Tapa tree, open **Tapa Islands** and choose **Open in Kit** to play a numbered example. During editing, select a cell, enter runs such as `1,2` and apply the clue. A white clue cannot be shaded. The original embedded editor and player are also available.

On square boards with a single `ring-runs` input and a shade output, Kit can handle `whiteClues` with either `ringRuns` or one `readClue` operator directly. The ordinary run editor accepts `11` as two runs. The custom reading editor keeps `11` as a single number. Enter `1,1` to supply two entries, and use `?` or `+` when the rule calls for a symbol. The custom input checks the collection format (one to eight entries from 0 to 127 or either symbol). The installed solver checks each reading's meaning.

A `readClue` set without `whiteClues` allows the player to shade a clue. Try **Twilight Tapa**. A shaded clue counts white groups and an unshaded clue counts black groups. Editing the clue preserves the player's mark. Kit verifies the collection's shading flag against the constraints before showing the example.

Kit asks the local collection worker for a matching definition and reads examples only from that collection. Partial checks leave unmarked cells undecided. Submission treats them as white. Analysis uses every predicate in the set, including extra placement rules. The provider's editor and player remain available for other combinations of tools, shapes and answer layers.

### Opening examples and editing faces

Select an **Example number** and choose **Play example** on the Kit board or **Open in Kit** in the variant tree. **Cancel loading** stops a pending request. Changing the number or opening a different board also cancels it. If loading takes more than 30 seconds, retry the selected number. A failed load leaves the current session intact.

For **Hexa Tapa** and the polygon boards, select the visible face with the pointer or use the arrow keys. On stacked cubes, Page Up and Page Down change the level. Enter or Space applies the current tool. Check the guide for the clue reading. For example, **Fractional Tapa** supports area clues on subdivided cells. In **Rhombile Transparent Tapa Loop**, a clue can also take an answer mark.

Kit checks the example against a finite set of layouts. These are the collection's `size` values. The storage grid can be larger than the visible board.

| Collection geometry | Supported sizes |
| --- | --- |
| Hexagons | 4, 5 |
| Outlined cells | 6, 8, 10 |
| Cube faces, perspective projection, arched strips, stacked cubes | 3, 4 |
| Merged squares, irregular tiling | 5, 7 |
| Subdivided squares | 4, 5, 7 |
| Rhombuses | 2, 3 |

Changing size keeps marks on surviving faces. Splitting a face or joining it to another can remove its clues and marks. Use **Undo** to return to the previous board. For worked examples of how the references survive a resize, see the [board migration notes](board-id-migration.md).

The report is calculated from the active catalog. An embedded puzzle can have several clues with no equivalent Kit input. Searching by tool shows the affected puzzles. Text-only entries are counted separately because the text alone does not identify a reliable input profile. The report also checks restrictions on clues and solver support for mapped boards.

## Opening a saved constraint set

Kit also builds a local index of the presets described by separate elements.
The same action-to-layer mapping checks imported programs and constructs the
preset index. A copy keeps its board and checker after the title, catalog keys
and member order change. Clauses refer to the copy's own sentences. A file
with the complete elements but no separate program can use the same index.

For example, the standard Tapa and Ayeheya records both use the genre
`custom`. Their predicates identify distinct presets even when the Engine
pack is absent. The preset supplies only the tools and solvers available
locally. The optional Tapa collection still provides its own variants.

For a saved native program, Kit compares every tool, output layer and
relation operator with the reviewed preset definitions, even without the
Engine pack. Labels and member order can change. A missing tool, another
operator or an added condition prevents the preset from supplying an
example or checking the answer. Without a matching installed program, the
file still opens for manual review. Older native files that omit the whole
constraint program retain their reviewed record, genre and interface check.

When the Engine replaces a single operator with a set of rules, its installed
manifest can retain the old operator as `legacyOperator` on the new record.
The old form consists of that single relation and exactly the current tools
and output layers. The operator must have a single owner. Reordering the set
or changing a title preserves the match. Extra predicates, missing tools or
a different output layer prevent it.

Opening an older JSON file then keeps its rule text, links and original
constraint editor. Examples come from the installed program. The catalog
lists the new definition once. Importing a file cannot register an operator,
select a solver by puzzle name or install executable code.

## Using a constraint set on the Kit board

Open a rule and look for **Open in Puzzle Kit**. Use **Editor** to select a cell and enter a number or an allowed mark. For a partition, choose **Region borders** and drag from one grid vertex to the next. Drag again to remove the segment. The same border edits are used by the player and solver, including after Undo and Redo. **Play example** opens a separate board when the installed pack contains a compatible example. **Check progress** asks if the marks still admit a solution. Mark white cells explicitly with **White** to include them in this check. **Submit answer** counts untouched shading cells as white. An edit clears the previous check. To inspect a solution without replacing your marks, switch to the editor and choose **Solve**.

With `whiteClues` in a shading set, number cells (including 0, `?` and `1+` when available) must remain white. **Black** and **White** skip them. Placing a clue on a marked cell in **Editor** removes the answer mark in the same edit. Undoing the placement restores the mark. Entering a new value on the keypad is a separate edit. Other shading rules can allow players to shade a number.

For installed shading relations the meaning of a circle is part of the board
profile. In **Nondango**, fill the printed circles. In **Scrin** their cells
are already black. Both kinds of circle in **Snake** mark black cells. A
white circle there marks a body cell. **Tents** uses tree clues and tent
answers. In **Light and Shadow** combine a color with a number to specify
the area. **Guide Arrow** allows a star on an arrow. Moving the star leaves
the arrow in place. In **Nuri-Maze** either endpoint can be moved away
from a shared start and goal. Undo restores the full edit.

For **Box** enter the sums at the top and left. The circled numbers at the
bottom and right show position weights. An empty sum means zero. Other
profiles retain their own limits, allowed sides, and meaning of a blank or
a question mark. Only the actual clues go into the rule file. The editor
uses the installed checks and analysis for these boards.

The local board uses the complete installed set. The shading palette supports a `shade` layer with a `shade` or `star` action, a numeric tool (`number`, `number-zero`, `neighbor-count` or `side-count`), and optional `question` and `one-plus` clues on a rectangular board. A `region` tool allows an additional `area-total` option for the numeric tool. A region can also stand alone as the only problem input. The same constraints supply the worker with rules for solving, checking and submission. The entry needs no global preset or per-puzzle switch. Renaming or reordering a set preserves its behavior. An unsupported tool or extra layer keeps the embedded workspace available.

Some clue palettes fix a cell's answer. With `givenColors`, a `white` or `black` circle sets that color. With `whiteClues`, a `gray` cell is fixed white. With white `islands`, a `sea` cell is fixed black. In the editor choose the clue and tap a cell to place or remove it. Replacing a number, circle or fixed color on these boards counts as one edit. Undo restores the earlier clue and any player shading it covered. The player cannot recolor a given. Partial checks and final submissions include the given colors, and a solution overlay leaves the original symbols visible.

**Number keys.** In the set editor, select the number tool and a cell. The keys under the board share the floating pad's selection and editing logic. Enter digits, remove one digit with Backspace, or clear the whole entry. The set supplies its other buttons, such as `?` and `1+`. These marks are replaced as a whole. The keys disappear when leaving numeric input or switching to the player.

**Numeric bounds.** The set defines the minimum and any fixed maximum. A regular number has a minimum of one. A zero-based number or a region total has a minimum of zero. Their upper bound follows the current board size. Side counts stop at four and counts of the eight neighbors stop at eight. An additional tap at the maximum clears the cell. A digit extends the current number when the result is in range, otherwise a valid single digit starts a replacement. The on-screen keys and keyboard share these rules. Only special marks present in the set can replace a number.

**Arrows and group size.** A region with `clonePair` and the `clone-arrow` tool uses a directional number in a white clue cell. Select the cell and choose the arrow and area, or drag from its center. An arrow with `?` still points to a black cell. Use the no-arrow button for a white cell alone. A hint replaces any shading in that cell in one undoable edit. The worker accepts direction names and a question mark or a decimal from 0 to 4095. Its rules determine whether that area is possible. On a small screen these controls replace the floating number pad.

**Rooms and tiles.** The tools `edge-room-wall` and `edge-tile-seam` with `region / oneTile` provide two distinct clues. Drag between vertices inside the grid. A solid wall separates both rooms and tiles. A dashed seam separates tiles within a room. Draw again with the other tool to replace a boundary, or with the same tool to remove it. The `boundaryClue` field carries the meaning through Undo, Redo, save and load. Styling alone never sets it. A typed clue must occupy one shared edge. The worker receives `edgeClues` in its horizontal-then-vertical order of adjacent cell pairs. The editor resolves those pairs against the current board on every request. Ordinary region sets continue to use binary `borders`.

**Room dividers.** Start a drag on a grid intersection, including either side of the outer frame stroke. A divider needs two playable cells, so dragging along the frame adds no wall. Undo and redo apply to the drag, including all segments of a stroke.

**Number answers.** A `number` action and `value` output use a number pad for the player. The `numberRange` rule can give a fixed maximum, the length of the longer side (`longSide`) or the size of the current room (`roomSize`). On each edit the room is resolved from the selected cell and current partitions. A new given replaces the answer in that cell. Undo restores the original entry. The player cannot change a given. Progress checks leave empty cells open. Submission requires a number in every cell. The solver receives the given values too, and only fills the open cells in the preview.

**Stars.** A `star` action uses stars and crosses for the two values of the shading layer. Placing one replaces the other in one edit. A cross counts as an explicit exclusion. A blank stays undecided during a progress check and counts as empty on submission. For a `quota` with a `clusterSize` parameter, the editor reads that number from the installed example or defaults to one. Choose **Stars per group** to change it. The value belongs to the current puzzle, follows Undo and Redo, and is included in native exports. The player and solver use the same groups and quota. A constraint set must specify any additional restrictions on touching stars.

**Vertex clues.** The set can offer counts from 0 to 4 (`vertexCount`), white and black circles (`cornerColors`), or a checkerboard mark (`checkerMarks`). Choose a value and then a vertex. Choosing another value replaces the first, and tapping the same mark again removes it. Counts and circles can sit on the frame. Checkerboards require four surrounding cells. For `outsideShadeCount`, select a side, a row or column number, and a count. Use **Blank** to remove the clue. A count of zero requires every cell in that line to be white.

**Player input.** The palette and the checker use the same fields from `answerInputs`. A star and a cross occupy one symbol slot. A black mark and a white dot use a surface slot. Both pairs produce `shade` values, so check the field and its answer layer before sending any data. A cell loop can also have its own `line` entries alongside the surface marks. **Check progress** sends `null` for each undecided slot. **Submit answer** converts only those open slots to zero. Fixed clues, digits, crosses and white dots retain their values in both modes.

**Actions and layers.** Each element names an action. In a direct editor it must have one matching output in the set. Order is immaterial, and extra or repeated outputs invalidate the plan. A layer alone cannot select the operation. For instance, both `cellLine` and `cellLoop` write to `line`, but the loop controls also require a supported visit or island rule. The `pathActions` definitions provide the tool, endpoint kind and frame policy used by the palette, the checker and the solver preview.

**Reading and restoring lines.** The request's `lineLayout` supplies the order for checking strokes and restoring solver facts. A `line` slot joins two neighboring cells. A `border` slot refers to their shared edge. A `vertexLine` slot joins two grid intersections and includes the outside frame. Each order runs horizontally, then vertically, across the playable rectangle. Resolve the endpoints with the current board's incidence tables. Given dividers stay in the problem layer. With bridge clues a single fact can draw several segments. Rebuild the mapping on the next request, including after edits or a reference-mode change.

**Solver responses.** The worker must return one field for each declared output. Check every field before creating any marks. A unique solution must supply all values. A partial solution may leave an undecided slot as `null`. A puzzle with no solution returns `none` and an empty `facts` object. The Kit rejects contradictory fixed colors, out-of-range digits and incompatible output shapes. An invalid reply leaves the problem and player answer unchanged. Retry with **Solve**. These checks do not repeat the worker's proof of uniqueness.

**Wire format.** Vertex marks use the worker's row-major (height + 1) × (width + 1) array. Rebuild its correspondence from the current board for each request. When a board has margins, start at the first playable intersection. Counts above the grid occupy the first part of the perimeter, followed by empty right and bottom sections and then the counts to the left. Outside clue entries are indexed by the row or column they describe. Their storage keys have no positional meaning.

The installer can copy the dimensions and clues of a matching example into the local manifest. A preview from an imported catalog is ignored. Missing or invalid previews leave the blank editor available. Cell references use the active board and reference mode. Solver positions exist only during a request. For region samples, the first block of border flags corresponds to horizontally adjacent cells and the second to vertically adjacent cells, each in row-major order. Resolve the shared edge of the pair on this board. The two endpoints, when present, must match that edge in either order. An unresolved, duplicate or ambiguous placement fails the request.

### Numbered clues in installed relations

For a native relation, Kit matches the installed operator, editor tools and profile, constraints and output layer. The [input profiles](../src/rule-kit/relationProfiles.json) determine the tools, valid numbers and clue appearance. Two programs can share all three and give different answers. The worker still evaluates the complete installed relation.

**Cojun**, **Meandering Numbers** and **Ripple Effect** use the `value` layer. Mark an unused cell to exclude it from the room. A room consists of cells connected by unblocked sides, so an exclusion can split one room into two. Each room takes the digits 1 through its current size. Printed digits stay fixed. An unused cell always sends zero to the worker and receives no digit on the board. A missing digit in an active cell remains open during **Check progress** and counts as zero on **Submit answer**.

**Country Road**, **Nagenawa** and **Detour** use the `line` layer. In the editor, draw room borders and enter a number (including zero) or a question mark. The small clue in the upper left belongs to the entire cell. In the player, drag between cell centers or choose **No line** and tap a shared edge. Replacing a line with a cross or drawing over a cross takes one undo. A room border stays in place even when a line crosses it.

A blank edge stays open during a progress check and counts as absent on submission. A cross explicitly excludes the edge in both operations. An analysis can return a line, a cross or an undecided slot. The relation evaluates the rule for each genre, including crossings between rectangular loops in Nagenawa and turns inside a room in Detour.

**Ring Ring**, **Coffee Milk** and other cell paths use **Cell lines**. Drag between neighboring cell centers. In Coffee Milk, white, gray and black are distinct circles. A line can end at a circle. An excluded cell cannot take a line. When you exclude a cell in the editor, Undo brings back the previous clue and its incident strokes.

In **Balance Loop** and **Chainlink**, a number and a circle can be added or removed separately. Digits inside black circles appear in white. In **Elastic Link**, an excluded cell replaces both the circle and its number. A question mark may also appear inside a circle in Elastic Link.

**Litherslink**, **Touch Slitherlink** and **Vertex Slitherlink** use **Vertex lines**. Draw between neighboring grid intersections, including the outside frame. Select **No line** and tap the middle of a segment to rule it out. A single Undo reverses a replacement.

**Uso-Tatami**, **Family Photo** and **Double Choco** use the `border` layer. In the player, draw or erase a divider along a shared edge. Use **No border** to keep two cells together. The outer frame belongs to the board. The same cross and undo rules apply as for cell lines.

**Sendai-Miyagi** and **Rectyard** include printed dividers in the submitted answer. These dividers belong to the problem layer. The player can add more boundaries or place a cross on a remaining internal edge. A cross and a printed divider cannot share an edge.

In Family Photo, **Circle** and the number or question mark in the same cell are independent. In Double Choco, use **Gray cell** to toggle the background without losing the digit. A Family Photo count can be zero. A Double Choco size must be positive. When reading or writing a provider example, Kit combines the two parts only for the declared input pair, such as `circle:0` or `gray:?`.

**Toichika** uses a room border and a four-way arrow palette for the problem. A question mark leaves a printed direction unfinished. In the player, place arrows on empty cells. **No arrow** rules out a cell even during a progress check. An empty cell remains open until submission. Printed arrows stay fixed. Use the arrow keys to move, Shift plus an arrow key to set a direction, and X for **No arrow**.

**Makaro** combines room borders and digits with solid black cells. A direction replaces a plain black cell and points to a neighboring digit. In the player, select an empty white cell to enter a digit from 1 through the size of its room. Both kinds of black cells are excluded.

**Sashigane** accepts arrows, circles and circled numbers. To work on **L-Route**, replace or remove all circled numbers and enable **L-Route (no numbers)**. Saving and undoing edits preserve this setting. In both modes, draw interior borders to divide the board into L shapes.

**NIKOJI** uses case-sensitive letters. Choose one of the 52 letters, or select a cell with the arrow keys and type A–Z or a–z. Use **Excluded cell** for cells outside the puzzle. The player draws borders.

**Slant** uses the numbers 0–4 on vertices, including the outside frame. Choose **Downward diagonal** or **Upward diagonal**, then tap a cell to draw that diagonal. Tap it again to remove it. Every cell needs one diagonal on submission.

**Shakashaka** uses plain or numbered black cells in the editor. In the player, choose a corner for the triangle's right angle. **White cell** puts a dot in the cell. It stays white during a progress check, while a blank allows any triangle or no triangle. Both count as white on submission. Neither kind of black cell accepts a triangle.

**Angle Loop** uses triangles, squares, pentagons and question marks on vertices. In the player, tap two marks or drag between them to draw a single segment at any slope. Connect them again in either order to erase it. Keyboard users can tab to a mark and press Enter or Space. Press Escape on a mark to cancel a selection. Removing an endpoint also removes incident segments. Undo restores them together.

The worker uses `shade` for diagonal and triangle choices and `vertexLine` for all unordered pairs of marked vertices, including pairs that skip an intervening mark. Kit derives that order from the current board. The segment retains its typed endpoints and has no grid-edge ID.

The following profiles use the `shade` layer.

| Clue behavior | Examples | Player input |
| --- | --- | --- |
| White clue or white circle | Kuromenbun, Kurotto | A clue fixes the cell to white. In Kuromenbun the editor also sets region borders. |
| Black number | Chained Block, Aquapelago, Archipelago | A numbered cell stays black. Aquapelago and Archipelago also accept a **Given black cell** without a number. |
| Room totals from zero, including `?` | Cocktail Lamp, Tetro Chain-CTB | Shade a clue or place a white dot below the text. |
| Positive room clues or `?` | Nuritwin | A number gives the size of each of two equal black groups. A question mark leaves the size open. Either clue may be shaded. |
| Positive room clues | Firewall, Stostone | The clue may be black or white. The installed rule determines what the number counts. |

**Check progress** includes the givens. **Submit answer** can accept a solution consisting entirely of given black cells. Saving and reopening such a board leaves the player's answer layer empty.

### Using the shared input palette

In **Open in Puzzle Kit**, choose **Edit** for an empty board. To play
an example, select its number and choose **Play example**. The palette
under the board shows the tools for the active layer. The position label
tells you where to place each clue.

| Position | Examples | Try this |
| --- | --- | --- |
| Cell | Compass, Heterocut | Leave an arm empty for an unknown, type 0 for zero, or place several directions on the same cell. |
| Edge and vertex | Tentaisho | Choose a cell, edge or vertex symbol before placing the star. |
| Room boundary | Pentominous | Draw a run of dividers in a single gesture. Change the piece size to expose the matching letter tools. |
| Outside | Easy as ABC, X-Sums | Set the alphabet before entering letters. For a ray, choose its direction and a frame position, including an allowed corner. |
| Frame edge | Icebarn | Place entrances and exits in the editor. Lines crossing the frame belong to the answer. |

Click or tap to place a mark. Drag to apply one choice to several positions.
**Undo** reverses that gesture in one step. Right-click or select **Erase**
to remove marks. With the board focused, use the arrow keys to move, Space
or Enter to apply the current choice, and Delete or Backspace to erase.
Above 100% zoom, select **Pan board** to drag the viewport. Press it again
to resume drawing.

Some rules have additional settings. Apply a list by pressing **Apply**.
For a piece bank, enter one piece per line. Use `#` for a filled square,
`.` for a gap and `/` for a new row within that piece. If a change would
make an existing clue invalid, the previous board stays intact. A new
given can lock an answer position. Undoing that edit restores the previous
answer there. **Check progress** leaves unmarked positions open. **Submit
answer** fills the remaining positions according to the layer's convention.

### Combining cell marks and lines

In R・B Loop, mark a cell with **Shade** or **White dot**. Switch to **Red
line** or **Blue line** to draw between cell centers. The blue line is
dashed. Each group has its own **Erase** button. Erasing a line leaves the
cell marks in place. A white dot and a cross explicitly rule out a shaded
cell and a line respectively. Erasing either mark leaves that choice open.

Check progress after entering just the cells or just the lines. Submit
the complete answer to check both together. The order of the groups
depends on the rule. Skating uses directions instead of colors. In
Cross Border Parity Loop, enter the light and dark cells separately.
Use **Save with rules** to reopen the clues and both parts of the answer.

### Combining cell marks and borders

In Patchwork, La Paz, Trizone, Gravel and Tetritory, use **Borders** to draw
between vertices. A cross rules out a border. Erasing the cross leaves the
edge undecided. Switch to **Cells** to mark a cell without changing its
borders. In Tetritory, choose **Base** or **No base**. A blocked corner
fixes both adjacent borders.

In La Paz, select **Clue cells may be shaded** to allow shading on a clue.
A shaded number is ignored. Clearing this option locks the clue cells again.
In Gravel, the board is tilted. Arrow keys move along its logical rows and
columns. Click inside a diamond to edit it, including near its tips.

### Combining room counts, symbols and paths

- In Heyajirimisaki, place the room count in the corner and the circle
  or arrow in the center of the same cell. Reapply either stamp to
  remove that part while keeping the other. A question mark in the corner
  leaves the room count open.
- In Bonsai Gardening, draw branches with the line tools. Choose **Root**
  in the bottom row to mark where the trunk enters. **No root** adds a
  dot. All cells above the bottom row are locked for these two tools.
- In LIX Loop, choose a direction and the most frequent type or tied types.
  Use the separate question mark for a clue without an arrow. **Gray clue
  cells** changes the background and hides question marks. **All shaded
  cells outside the loop** changes the rule used for checking.
- In Magic Shape, use `#` for a piece cell, `.` for a gap and `/` between
  rows. Preview the piece before choosing **Apply**. For example, `##/#.`
  makes a three-cell L. The rows must have equal width and the filled
  cells must connect by their sides in a grid up to 12 by 12. Connections
  between cells require a line. Boundaries rule it out.

### Opening a variant example

Select a branch in the variant tree, choose its example number, then use **Open in Kit**. The player and editor share that example's board. **Check progress**, **Submit answer** and **Solve** use its extra condition even after clue edits. Switching to another example, another branch or the standard puzzle keeps the boards separate while the catalog stays open. Use **Save with rules** to keep the branch and its condition. Ordinary board files omit the variant selection.

The local installer can supply `variantSamples` for a branch when the provider confirms its example numbers, condition and description. Each entry has a `nodeId`, public example `number`, one `condition` and a clue-only `sample`. The runtime checks the node, membership, complete constraint set, clue layout and rule references. Public example numbers are independent of record IDs. The display name never selects a solver.

- For number answers with eight-neighbor exclusion, the rule sentence changes to knight moves or edge adjacency. It replaces only a sentence dedicated to that rule.
- For a loop with turn counts, the guide adds either a visit to every grid point or unequal straight lengths on the two sides of each turn.
- For Kurotto, **Count groups** counts each adjacent black group once. **Area or group count** lets each number use either reading. The Kurodoko combination also has an upper-right number that measures white cells in sight. This corner clue and the center circle remain separate when edited or saved.
- For LOTS, one square-grid branch allows empty rooms and requires a shaded cell in every 2×2 block. The other requires two separate pieces per room. Each guide gives the complete room rule so that the base quota cannot contradict the branch.
- The hexagonal LOTS branch has 19 playable cells. In the editor, select a shared side to toggle a room border. Keyboard users can focus a side and press Space or Enter. The player draws only cell marks. Changing layers, checking and saving retain the selected shape.

**Play example** still opens the provider workspace. Use it for other conditions or older packs. A file import, local tree draft or unverified example cannot enable the extra board button.

### Saving and reopening a board with rules

On a direct rule board, choose **Save with rules** to download `rule-board.json`. Kit checks that the file can be reopened with the same puzzle and player marks. Exit the solver preview before saving. The file keeps the board and current mode. Undo history and the preview stay in the current tab. The file size limit is 16 MiB.

Use **Open JSON** in the rule database. A rule board opens a separate workspace with the saved givens, player marks and mode. **Resume imported board** returns to the most recently imported workspace in that tab. Opening a rule catalog still loads a list of rules. Ordinary editor files still open in the editor.

A standard preset saves five fields. The file contains no solver, external
path or executable definition. Open it from **Standard puzzles** to use
solver-kit on a machine without packs.

| Field | Value |
| --- | --- |
| `format` | `"puzzle-kit/preset-board"` |
| `version` | `1` |
| `mode` | `"edit"` or `"play"` |
| `set` | The exact constraint set of the registered preset selected in `board.constraintSettings.currentSchemaId`. |
| `board` | The native editor document with its original reference mode, topology, identifiers, tool settings, givens and player marks. |

The reader rejects unknown definitions, mismatched settings and unresolved
references. A wrong answer can still be saved and repaired. The editor and
player keep their separate tools. Undo history starts empty on a fresh import.

An installed program's board uses six fields. The following table describes version 1.

| Field | Value |
| --- | --- |
| `format` | `"puzzle-kit/rule-board"` |
| `version` | `1` |
| `mode` | `"edit"` or `"play"` |
| `constraints` | The complete, duplicate-free constraints in any order. Kit matches an installed program with a direct board. |
| `branch` | `null` for the base set, or `{ "condition": "adjacent-knight", "number": 61 }` for an installed example with that condition and external number. |
| `board` | A native Kit puzzle export with both layers, board references, topology settings and a null schema ID. This version supports square grids up to 50 rows and 50 columns. |

The program and translated guide come from the installation. The example number selects the extra condition within its set. Edits to the puzzle are retained. Kit verifies the file in a separate store, checks both layers against the current board and refuses unknown versions or unresolved references. A failed import leaves the previous workspace available.

## Local data

Start with `npm ci` and `npm run dev`. To use an existing export, open the catalog JSON file from the database screen. A malformed file leaves the current catalog intact. This imports data only. The compiler and worker must come from a trusted build.

Optional packs are separate. Prepare the source projects with their sample data, exporters and WebAssembly builds. Run either or both commands in the Kit checkout **before** starting Vite.

```sh
npm run rules:sync -- /path/to/puzzle-engine
npm run rules:tapa -- /path/to/logicpuzzle-gym/tapa
```

The sync script checks the bundle in a staging directory and replaces the matching local pack in `public/rule-engine` or `public/rule-tapa`. Restart Vite when changing the installed packs. The directories are ignored by Git. Static builds copy files under `public`, so use a clean checkout without packs for the standalone distribution.

To read a local catalog, configure both origins. For example, run the first command in the Engine checkout with a local database snapshot and the second in Kit.

```sh
RULE_KIT_DIR=/path/to/puzzle-kit RULE_KIT_ORIGIN=http://127.0.0.1:5038 node scripts/dev.mjs 5036
VITE_RULE_ENGINE_ORIGIN=http://127.0.0.1:5036 npm run dev -- --host 127.0.0.1 --port 5038 --strictPort
```

Use `http://127.0.0.1:5038/rules`. Kit requests `GET /api/rules?view=catalog` from the configured loopback server without credentials. Origin mismatches, unavailable servers and invalid records do not grant solver support. Keep database credentials and the source snapshot outside the app.

For the variant editor preview, also set `VITE_RULE_DATABASE_ORIGIN` to the exact origin of the database UI when starting Kit. Configure that UI to open the Kit origin. A preview accepts a tree only from its opener at the expected origin and with a matching token. Open `/rules?rule=rule-0026&branch=rv-tapa-double` with the collection installed to check a direct branch link. Saving a set in Kit stores it on this device. Updating a shared tree is a separate operation in the database UI.

Kit checks saved drafts one tree at a time. If a draft has an unsupported format, Kit shows the original tree as read-only and leaves the stored data untouched. Other drafts can still be opened, edited and saved. An export from the read-only tree contains the visible original tree. A valid draft with conflicting links can still be exported using **Export draft**. The save operation also checks for changes made in another tab, including changes to the stored format.

## Publishing the catalog on Firebase Hosting

The hosted app loads `/rule-catalog.json` on the same origin. The file contains the approved text and its mappings at build time. Use **Reload** to retry a failed request or return from an imported file. If the initial request fails, installed programs still open. Rebuilding updates the snapshot. Editing a puzzle or importing a local file leaves the shared database unchanged.

Use clean checkouts of Kit, Engine and Gym with Node.js 24. Prepare the published inputs outside Kit.

1. In Engine, run `RULES_ROOT=/path/to/rules node scripts/rule-database.mjs`. This reads the published corpus and prepares an ignored local snapshot. Keep the credentials and `data/rules/active.json` in the source environment.
2. In Gym, prepare `tapa/public/data` following its README. The Tapa exporter takes the public examples and omits the generation pool and solutions. Both providers need their WebAssembly builds.
3. From Kit, install locked dependencies with `npm ci --ignore-scripts`. Run the following commands with the **root** of each provider repository. These commands refresh the two ignored packs in Kit.

```sh
npm run build:hosting -- /path/to/puzzle-engine /path/to/logicpuzzle-gym
node --test scripts/hosting.test.mjs
npm run preview -- --host 127.0.0.1 --port 4173 --strictPort
```

In another terminal, test the built files. The catalog tests simulate a failed request inside the test browser.

```sh
QA_EXTERNAL_BASE_URL=http://127.0.0.1:4173 RULE_KIT_HOSTING=1 RULE_KIT_REQUIRE_DB=1 RULE_KIT_FULL_QA=1 \
  npx playwright test e2e/rule-database.spec.ts e2e/rule-board-file.spec.ts
```

Check `/rules/` and `/rules/?rule=rule-0026&branch=rv-tapa-islands`. Compare `/release.json` with the three Git revisions and `catalog.sha256` with the SHA-256 of `/rule-catalog.json`. The ordinary `npm run build` leaves out the database snapshot. The library stays in `dist-lib/`.

For a live release, record the existing Hosting release ID and version. After the approved release PR merges into `main`, fetch all three repositories and check out their current `origin/main` commits. Provide the Firebase browser settings from `.env.example` in an ignored `.env.local` and authenticate the Firebase CLI. The following command rebuilds the app, checks all three clean checkouts against their tracking and remote branches before and after building, and deploys only Hosting.

```sh
npm run deploy -- /path/to/puzzle-engine /path/to/logicpuzzle-gym
```

Verify the public release metadata, asset hashes and direct links on the production domain and the Hosting domain. Check the usual URLs and fresh requests. Keep the preceding Hosting version available for rollback. The configuration in `firebase.hosting.json` covers only the web app.

## Library

Build with `npm run build:lib`. The module and its declarations live in `dist-lib/`. The web application and its optional packs have a separate output in `dist/`. Run `npm run check:rule-kit` to test the generated module and its declarations through the package export. The example below runs directly in Node.js 24 as an ES module. It does not require a DOM, a worker, an installed puzzle pack or a bundler.

Catalog loading uses the declared number ranges, directions and allowed clue slots. Looking up a mark on a live board is a separate step. The application uses the same declarations when it projects a board for a worker.

```js
import assert from 'node:assert/strict'
import { ConstraintIndex, addCondition, namedSet } from 'puzzle-kit/rule-kit'

const set = namedSet('One black cell', [
  { type: 'action', action: 'shade' },
  { type: 'output', layer: 'shade' },
  { type: 'count', layer: 'shade', min: 1, max: 1 },
])
const index = new ConstraintIndex().register(set.constraints, 'shade with one cell')
const alias = namedSet('Another label', [...set.constraints].reverse())
assert.equal(index.resolve(alias.constraints), 'shade with one cell')

const extended = addCondition(set.constraints,
  { type: 'rule', rule: { type: 'connected', color: 'white', nonempty: true } })
assert.equal(index.resolve(extended), undefined)
```

A name is a label. The index compares the entire set of constraints, ignoring member order and object property order. Values inside an ordered parameter keep their order. `namedSet` validates the data format, duplicate members and layer dependencies. `joinCandidates` and `joinSets` compare input tools, output layers, runtime family and board requirements. The runtime compiler checks allowed operations and their compatibility before creating a board. A structurally valid set can still be unsatisfiable.

| Data | Purpose |
| --- | --- |
| `tool` | Clues and problem inputs |
| `output` and `action` | Answer layers and available operations |
| `rule`, `count`, `distinct` and `shading` | Reusable validation conditions |
| `relation` | A registered predicate whose internal conditions are still coupled |
| `schemaSet` and `ConstraintLibrary` | Kit's existing board profiles, constraint IDs and highlights |

`parseRuleCatalog` checks source documents. `resolveRule` uses a record, the host and its registered adapters to select a Kit implementation. The database record ID, catalog entry and Kit preset ID have separate namespaces. Source sentences link to element references in each language. A UI name or translated sentence cannot select an implementation. On the board, IDs identify objects. Resolve geometry through the current board topology before converting to ordered solver inputs.

## Verification

Run `npm run test:run` and `npm run build:lib`. Use `npx playwright test e2e/rule-database.spec.ts` without packs to check the fallback path. With both packs installed, run `RULE_KIT_FULL_QA=1 npx playwright test e2e/rule-database.spec.ts e2e/rule-shading-rooms.spec.ts --project=chromium --project=mobile-chrome` to exercise the native examples, workers and navigation. Set `RULE_KIT_REQUIRE_DB=1` when testing a connected Engine to assert the source of the catalog. `RULE_KIT_TEST_ENGINE` can point to a local `kgen` binary for the optional native parity tests.

### Counting Kit menu entries

Run `npm run check:catalog` with both trusted packs installed. With no database snapshot it uses the same local presets as the offline menu. To include accepted records, supply a local copy of the catalog JSON returned by the Rules export.

```sh
RULE_KIT_CATALOG_FILE=/path/to/rule-catalog.json \
RULE_KIT_CATALOG_REPORT=menu-counts.json npm run check:catalog
```

The command reads local files without starting a server or reading browser drafts. The optional report contains counts and input hashes only. It refuses to overwrite an existing file. To pin a comparison, set `RULE_KIT_ENGINE_SHA256` and `RULE_KIT_TAPA_SHA256` to the SHA-256 values of each manifest and `RULE_KIT_CATALOG_SHA256` to that of the snapshot. The same `RULE_KIT_ENGINE_DIR` and `RULE_KIT_TAPA_DIR` overrides work for the example checks below.

- `menu` separates direct Kit boards (including presets), embedded programs and manual review. Their counts add up to the number of menu rows. A single embedded program may contribute to several `embeddedNeeds` categories.
- `manualReferences` counts accepted lines matching the same text in the same language and corpus. Different readings are flagged for review. A match never supplies an executable rule.
- `numbered` counts selectable base examples with file verification available. The `engineWithoutDigest` and `tapaWithoutDigest` counts show which series remain selectable without browser digest support. Single previews and presets are excluded.
- `branches` counts installed Engine branch examples separately from active links to individual examples. A record can replace its default tree.
- `tapaBranches` counts links to whole Tapa series. Its `series` and `examples` totals count each linked series once, including when several nodes point to it. The base puzzle can be in the menu without appearing as a branch. Run the browser and solver checks separately to exercise the actual files.

### Checking the shared input palette

Run these checks with Node 24 and trusted local packs. The browser checks
use a static build with both Engine and Tapa installed.

```sh
npm run rules:sync -- /path/to/puzzle-engine
npm run check:inputs
npm run build
npm run test:rules:offline -- e2e/rule-shared-inputs.spec.ts
```

The sync step creates a local `/rule-engine/kit/inputs.js`. It supplies
the mark vocabulary, allowed values, geometry and drawing functions for
the installed rules. Its revision must match the manifest. Imported JSON
cannot provide a script path. The package includes the compatibility
table in `rule-kit/shared/profiles.json`. The optional module, examples
and Engine worker stay in the installation.

A matching operator, tool set, output layers, editor profile and readable
sample are required. A missing or incompatible module keeps the original
workspace available. Kit owns pointer and keyboard input, undo, reload
and answer checking through the existing worker. The mark types and
optional board fields survive a round trip. Slots are local to one projection. A saved clue refers to a typed entity on the
saved board, and an unresolved or ambiguous reference rejects the import.

`check:inputs` compares the same Engine catalog with and without the
optional vocabulary. It verifies that existing boards remain available
and checks the previous gaps for each group of new boards. It requires
the declared order, compatible initial values and separate cell and edge
tables for a paired answer. The Rust/WASM projection checks both arrays
in one call. A change to the output layers or tool set, an unrecognized
operator, or an incompatible field keeps the dedicated workspace. It checks the
declared tools, answer choices, drawings, hit positions and history on
each supported program. It also replays every
printed clue in the digest-checked example files with the same value-building
functions used by the palette. The replay counts repeated marks, distinct
patterns and patterns requiring multiple actions separately. Run the
numbered check below to compare the solver requests and results with the
native executable. See the checks for [158 input profiles](qa/rule-inputs-20261228/README.md),
[48 additional rule mappings](qa/rule-mapping-20261228/README.md),
[15 rules with cell marks and lines](qa/shade-line-20261228/README.md),
[five rules with cell marks and borders](qa/shade-border-20261228/README.md),
and [four rules with combined clues](qa/mixed-clues-20261228/README.md).

In Curve Data, draw a connected figure using the horizontal and vertical
segments in the figure editor. A referenced figure cannot be deleted.
Deleting an unused figure also updates higher clue numbers in the same undo
step. Figure coordinates are local to the miniature.

In Evolmino, drag along adjacent cells or press Enter, follow the path
with the arrow keys and press Enter again. Escape cancels the pending path.
Each arrow stores the ordered cell references on the active board. The
Engine receives numbered slots only when projecting the board. Paths that
overlap, repeat cells or jump across nonadjacent cells are rejected.

In Scrabble, edit the alphabet and word list together and select **Apply**.
Only letters in the active alphabet can be entered as answers. The Convoy
also checks the number and size of the ships when the settings change.

### Checking numbered Engine examples

Use Node 24 and a trusted local Engine export. Run `npm run rules:sync -- /path/to/puzzle-engine` after updating Kit. The sync step records the digest of each supported example file after matching its full constraints, preview and base count. Older installations can still open the original preview. Installing the pack and running the checks execute local provider code.

```sh
npm run check:engine
RULE_KIT_ENGINE_DIR=/path/to/rule-engine RULE_KIT_TEST_ENGINE=/path/to/kgen npm run check:engine -- -t '^nura-knight$'
RULE_KIT_ENGINE_CASES=all RULE_KIT_TEST_ENGINE=/path/to/kgen npm run check:engine
```

This command checks base series opened on Kit's constraint boards. It excludes built-in presets, single previews and variant branches. The default checks the first and last example of each eligible set. `RULE_KIT_ENGINE_CASES=all` checks every base example. Use `RULE_KIT_ENGINE_SHA256` to pin the manifest and `RULE_KIT_TEST_ENGINE` for a trusted native build of the same version. The default pack location is `public/rule-engine`.

For every Engine request to solve, check or judge an example, the verifier compares the puzzle with the selected entry in the provider file before running Wasm. This catches a different valid board even if Wasm and the native CLI agree on its solution. The comparison includes all puzzle fields except the provider metadata `genre`, `n` and `hash`. It checks the genre and the base example number separately.

Several collections share the provider ID `custom`. The sync step matches the source record and the full constraint set, verifies each item's rules and writes a data-only series under `data/kit/`. The loader checks the installed digest, source record, solver description and rule set before it uses the clues. Run `npm run check:engine -- -t '^rule-'` to check these combinations by record key.

Run `RULE_KIT_TEST_ENGINE=/path/to/kgen npm run check:branches` to check every branch example offered in Kit by the installed Engine pack. The verifier compares the full request puzzle, including the condition, against its original entry in `data/variants/`. It then checks editing and undo for room borders, numbered shading clues and corner sight counts where present. It also checks solving, saving with rules, reopening and answer validation. The number follows the catalog order after the base examples. A provider's serial number is independent of this order.

For each number the loader checks the installed file, the program returned by the solver and the requested position in the series. It rejects mismatched bytes, reordered numbers and unrepresentable fields. The check solves the board, checks empty progress, tests undo and redo of a room divider when present, then saves, reopens and submits the answer. It checks an incorrect submission and compares the previous operator's responses when the installation advertises one. The optional native CLI receives the same requests as Wasm. The summary records one description per program, the number of puzzles and the number of responses compared.

### Checking rule feedback

After **Check progress** or **Submit answer**, select the underlined explanation to open the matching rule. The numbers beside **View rules** refer to the displayed language. Press Escape in the guide or choose **Dismiss explanation and highlights** beside the verdict to remove the marks and keep playing. Editing, undoing, changing examples and leaving the player clear the verdict. It stays out of history and saved files.

Kit links only the installed text with its original constraint references. If a relation applies to the entire document, the link also requires a unique matching sentence in the current language. A translated sentence may have a different number. A missing or ambiguous link leaves the explanation as plain text.

The installed Engine decides whether a board passes. A negative verdict can have one of the following explanations.

- **Star Battle and One Up** use a separate, complete Engine report. That request preserves blanks even on submission to distinguish an empty cell from a cross. Kit verifies the reported places against the same star group or section. An invalid place discards the whole report.
- **Country Road, Nagenawa and Detour** can show a broken or branching path, a closed loop that leaves a required cell out, or a room count that cannot be met.
- **Uso-Tatami, Family Photo, Double Choco, Sashigane and NIKOJI** can mark a divider, an invalid shape or conflicting clues. During a progress check, two cells are joined only across an explicit **No border** mark. If both sides of a divider are connected, Kit highlights the divider and one shortest route between them. The route skips unused cells. Blank sides can complete a route only on submission. Kit compares completed outlines only after every possible exit has been decided. Equal letters use translation from the letter position. Different letters and the two colors of Double Choco also use rotations and reflections.
- **Makaro and Toichika** can show repeated numbers, an incorrect maximum, an extra arrow or an arrow that cannot pair.
- **Slant, Shakashaka and Angle Loop** can mark a vertex count, a cycle of diagonals, an impossible corner of a white rectangle, a skipped mark, a crossing or the wrong angle.

For these additional relations, Kit examines the exact slots sent for the failed check. Cell and vertex references come from the corresponding board and reference mode before dispatch. Marks and line endpoints keep their entity kind even when their IDs are identical. Late results from a different board or edit are ignored. A shortage with no specific location can point to just the rule. If the local evidence does not explain a conflict, Kit keeps the verdict alone.

Use the same trusted local Engine export as above. The default checks exercise the first and last puzzle of each series in Wasm. Set `RULE_KIT_TEST_ENGINE` to compare every response with the matching native build. Use `RULE_KIT_ENGINE_SHA256` to require a specific manifest digest.

```sh
npm run check:violations
npm run check:relation-feedback
RULE_KIT_ENGINE_DIR=/path/to/rule-engine RULE_KIT_ENGINE_CASES=all RULE_KIT_TEST_ENGINE=/path/to/kgen npm run check:violations
RULE_KIT_ENGINE_DIR=/path/to/rule-engine RULE_KIT_ENGINE_CASES=all RULE_KIT_TEST_ENGINE=/path/to/kgen npm run check:relation-feedback
```

The `check:violations` verifier checks blanks, complete solutions, single omissions, repeated digits, touching stars, excess stars and blocked placements during progress checks and submission. It sends an out-of-range digit directly to the provider because the player prevents that input. Each result line reports the number of diagnostic requests separately from the total, which also includes one description per series and one solve per puzzle.

The `check:relation-feedback` verifier checks both languages for every supported reason. It submits a small test board for each relation and reason to the installed provider and expects a negative verdict. The report counts these fixtures separately from distributed examples.

For the distributed examples it checks the solution, the initial board and three subsets of each solution for false positives. It submits the initial board and tries the first alternative in an editable slot of each unique solution. The report gives separate counts for explanations on submission, verified changes and the total provider responses. Local subset checks do not add provider requests.

Set `RULE_KIT_FEEDBACK_CHANGES=all` to try every other permitted mark at each editable position of the selected examples. This includes each digit up to that cell's limit, four directions plus the empty mark for arrows and triangles, both Slant diagonals and both choices for line and border slots. The check fails on an accepted change or a missing explanation. It also checks two valid partial boards for every editable position, one omitting just that mark and one keeping only that mark alongside the givens. The exhaustive run can take considerably longer. Its coverage is limited to single edits of known unique solutions and the valid subsets described here.

```sh
RULE_KIT_ENGINE_CASES=all RULE_KIT_FEEDBACK_CHANGES=all RULE_KIT_TEST_ENGINE=/path/to/kgen npm run check:relation-feedback
```

### Checking an installed Tapa collection

Use Node 24 and a trusted local export. The check executes the pack's JavaScript and Wasm. An optional native `tapagen` executable must come from a trusted build of the same provider. No browser, hosted catalog or database connection is needed.

```sh
npm run check:tapa
RULE_KIT_TAPA_DIR=/path/to/rule-tapa RULE_KIT_TEST_TAPA=/path/to/tapagen npm run check:tapa -- -t '^tapa-fractional$'
RULE_KIT_TAPA_CASES=all RULE_KIT_TEST_TAPA=/path/to/tapagen npm run check:tapa
```

The default directory is `public/rule-tapa`. The first and last example of each installed program run by default. Use `RULE_KIT_TAPA_CASES=all` to check every base example. A missing board, unknown example format or unrecognized selection fails the command. The regular unit suite remains independent of these optional files.

Run `npm run rules:tapa -- /path/to/logicpuzzle-gym/tapa` to record the file key and SHA-256 digest for each set. The sync step joins the two catalogs by the provider's variant number, checks the document and example count, and fingerprints the exported bytes. During play the worker must supply the same file key. Kit checks the bytes before selecting a puzzle by number. Use HTTPS or localhost so Web Crypto is available. Existing installations without file metadata still check the worker description, board shape and example count, but cannot detect reordering within a file. An incomplete file index is rejected.

The check opens each selected example through Kit, solves it, checks the empty board, removes and undoes a number clue when present, and saves and reopens the answer. It verifies the restored submission and an incorrect answer. For shaded answers it also checks that a contradictory dot fails partial checking. The optional CLI receives the same description and solver queries as Wasm, grouped by program.

The log includes SHA-256 hashes for the manifest, Wasm, optional CLI, each example file and each group of responses. Set `RULE_KIT_TAPA_SHA256` to the expected manifest digest to reject a different catalog before loading its modules. The final count covers the selected programs and includes one description per program. This check exercises Kit's request conversion in process. Browser tests cover the actual worker transport and controls.

### Comparing local pack checks

With Node 24, set `RULE_KIT_PACK_REPORT` to a new file in an existing directory when running `check:engine`, `check:branches` or `check:tapa`. For example, run the first command before a change and the second after it.

```sh
RULE_KIT_PACK_REPORT=before.json RULE_KIT_TAPA_CASES=all RULE_KIT_TEST_TAPA=/path/to/tapagen npm run check:tapa
RULE_KIT_PACK_REPORT=after.json RULE_KIT_TAPA_CASES=all RULE_KIT_TEST_TAPA=/path/to/tapagen npm run check:tapa
npm run compare:packs -- before.json after.json
```

Check the exit code of each run. The report records program IDs, counts and hashes. Its `selection` distinguishes the first and last examples (`sample`), every base example (`all`) and the Engine variants (`branches`). The `status` is `complete` when every eligible program passed for that selection. Running only some programs produces `partial`, and a failed program produces `failed` with its ID. A failure during setup can leave no report. Existing files are never overwritten.

The comparison requires two complete checks with the same provider, selection and native CLI coverage. It matches programs by key and compares example and response counts, file bytes (`data`), ordered numbered requests (`requests`) and ordered replies (`results`). A changed or missing series makes the command exit with a failure. New series and changes to the manifest or solver binaries appear separately in `added` and `inputsChanged`. Review those fields when comparing exports.

### Running browser checks against a local build

Install both rule packs and the Playwright Chromium and WebKit browsers first. From the repository root, build the QA client and run the rule tests.

```sh
npx vite build --config vite.qa.config.ts
npm run test:rules:offline
npm run test:rules:offline -- --project=mobile-webkit -g 'a short canvas'
```

Use `QA_STATIC_DIR` to select an existing build instead of `dist`. If it was built with a static catalog, `RULE_KIT_HOSTING=1` also checks reloads and failures of the local `rule-catalog.json`. These tests never require a live database. Unset `QA_EXTERNAL_BASE_URL` and `RULE_KIT_REQUIRE_DB`.

The rule suite uses `./fixtures`, a separate browser context for each test, and the reserved origin `https://puzzle-kit.invalid`. The context serves local client files, blocks service workers and rejects unexpected requests and WebSockets. Chromium also runs in offline mode. WebKit needs the context routes alone because its offline mode rejects local navigations. Use `route.fallback()` for a request that a test observes and wants to pass on to the local handler. Use `route.fulfill()` to provide a test response.

### Comparing two local rule builds

Use Node 24, Playwright Chromium and two trusted QA builds with both packs. Run the command from the newer checkout. The first two arguments select the earlier and later build directories.

```sh
npm run qa:rules -- ../before/dist dist --rule rule-0031 --number 50 --identical
npm run qa:rules -- ../before/dist dist --rule rule-0026 --branch rv-tapa-fractional --number 100 --from embedded
```

By default both sides open a numbered example in Kit. `--from embedded` uses the earlier build's embedded player on the left. For an earlier tree without an example selector the command changes the number in the player's own form. The command checks the requested route and example and uses fresh offline contexts. It cannot establish that different versions of a pack carry identical clues at a given number. Check the input hashes and use the example verification commands above for that comparison.

The default run captures Japanese and English at 390 × 855 and 1220 × 920. Use `--language ja` or `--language en` for one language. The report goes into a new directory under `artifacts/qa`, or use `--output` for a new directory elsewhere. Open `index.html` to compare the before and after screens with their pixel differences. Each changed pixel counts once. Darker red indicates a larger channel difference. `comparison.json` records the build index, manifest and image hashes, the selected example, board area and pixel counts. The optional `--identical` check fails on any changed pixel after writing the report.
