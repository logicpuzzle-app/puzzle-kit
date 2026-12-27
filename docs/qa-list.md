# QA list

Run the standard solver-kit examples and common UI scenarios against the same local build. The result is a Japanese, searchable HTML checklist with screenshots, downloadable inputs, expected results, observations and links to known issues. It also contains the data in `cases.json`.

## Generate a report

Use a fresh checkout of the revision under test, Node 24 and the same trusted Engine and Tapa exports as the build you want to examine. The full run checks the catalog with both packs installed. The standard puzzle tests use `?source=presets` and must not fetch either pack.

```sh
npm ci
npx playwright install chromium webkit
npm run rules:sync -- /path/to/puzzle-engine
npm run rules:tapa -- /path/to/logicpuzzle-gym/tapa
npm run qa:list -- /path/to/new-qa-directory
```

The parent of the output directory must exist. Pick a new name outside `public/`. A successful run leaves `report/index.html` with its assets. Keep the directory together when sharing. Intermediates, including the app build, the program files of the optional packs and the individual captures, are outside the report.

- The command records HEAD. It checks for tracked edits before and after the run. Use an isolated tree so that untracked files cannot affect the build.
- Set `KIT_QA_COMPARE` to a JSON file containing `revision` (the previous full commit SHA) and `records` (the list of standard record IDs in that build) to mark added puzzles.
- If the same revision is deployed, `KIT_QA_SITE` can be set to the verified HTTPS origin of that installation to add direct links. With the default empty origin the report has no links to a live app.
- A complete run can include reproducible defects. Inspect **要修正** and the related issues. A failed test harness or missing evidence prevents completion. Review the saved images for legibility and compare the files against the tested deployment separately.

## Replay an entry

Select a standard puzzle. Switch between the Japanese Chromium desktop and English WebKit phone views. Each view compares the question, solver output, saved answer, modified answer and both answer-check dialogs. Download the three JSON files and use **Open JSON** in the rule database. Run **Solve** in edit mode for the problem. Use **Check answer** in play mode for the other two files. The additional entry `check.json` records the exact SDK request URL, response metadata, affected mark and diagnostics. Interpret a position within that board only. Recreating IDs from row and column numbers is unsafe.

One known answer is checked per standard preset. Most changed answers are incorrect. Removing the only mark can restore the unstarted state and give an undecided result. Both outcomes are explicitly checked. The run measures these fixtures and makes no claim about arbitrary input puzzles or a different provider. The WebKit profile emulates touch on a phone.

Use the common features tab for the editor, grid shapes, file exchange, print, generator, player and paint tools. The attached files have different formats. The master editor opens its own board JSON. The print screen accepts settings and puzzle URLs. The paint example reuses the actual PDF created in the print run. The catalog check confirms that both packs load and the filters work. For per-program checks see the [optional pack tests](rule-kit.md). No clipboard contents, account data or cloud writes are required. Clipboard success and denial are simulated.

The Number Place cases include XML inputs, resaved files and a decoded f-puzzles payload. Open XML in NPGenerator. The rectangle-fpuzzles.json attachment is the plain SudokuPad export for inspection. It is not a native Kit board. The test decodes the local clipboard stub and never opens SudokuPad. XML checks compare all three groups of the bundled nine-by-nine file, a seed grid and a hidden digit. A separate case verifies the unjudged state before evaluation.

## Inspect or rerun individual stages

The generator retains each intermediate directory. To narrow a failure, reuse the same build and choose fresh output directories. For example, from the Kit checkout with `QA` pointing to a previous run,

```sh
node scripts/qa-preset-screens.ts "$QA/app" "$QA/boards" "$QA/pc-test" ja pc nurikabe
node scripts/qa-list/features.mjs "$QA/app" "$QA/boards" "$QA/play-test" play
node scripts/qa-list/features.mjs "$QA/app" "$QA/boards" "$QA/xml-test" npblocks npexplicit npinvalid npgroups npseed
node --test scripts/qa-list/cases.test.mjs
node scripts/qa-list/verify.mjs "$QA/report"
```

A focused run is evidence for that subset. A report requires every expected case, distinct screenshots, matching hashes, the same build index and consistent browser versions. To add a common check, extend the relevant module in `scripts/qa-list` and update the section count in `cases.mjs`. Assert a concrete effect before recording a result. Keep known failures narrow, with an issue and the observed behavior. The generated files stay outside the npm package.
