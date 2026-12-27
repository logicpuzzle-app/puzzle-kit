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

## Include installed packs

After the same setup, run the extended list in a different output directory.

```sh
npm run qa:list -- --packs /path/to/new-qa-directory
```

The optional check uses the local Engine and Tapa programs and the installed WebAssembly files. The test reads the manifests, numbered samples, individual inline samples and branch fixtures. Use only trusted local exports. Set `RULE_KIT_TEST_ENGINE` or `RULE_KIT_TEST_TAPA` to a matching CLI executable to also compare responses, as described in [the pack checks](rule-kit.md). The report records each comparison. Leave catalog overrides unset. The inventory uses the installed packs and the local presets, without a snapshot from the external database, personal drafts or text from a private catalog.

- **追加例題** shows the first example from each eligible program and every tested branch example. The pack checks also exercise the last numbered example. Those additional end cases contribute to the program report without adding duplicate screenshot rows.
- Each photographed example has a problem, an accepted answer and a changed submission that fails the full check. The Japanese desktop test reopens each file with **JSON を開く** on the combined rules menu, saves it again and compares the board, settings and branch. The two play files are also submitted with **解答判定**. Click **正答と変更例** to compare results.
- **対応表** lists the combined menu. It links the standard fixtures and optional examples to the relevant entries. An embedded editor, a manual review or a matching standard puzzle does not count as a successful optional board test. A branch can be tested separately from its base program. The menu is an inventory and adds no test cases to the pass count.
- The generator checks matching build and pack hashes, distinct series, preconditions and results. `packs/*.json` records the pack checks. Each test folder contains the three replay files, three screenshots and an execution record. A saved board requires a compatible pack to reopen. Generated reports and intermediates can be large. Keep them separate from the app distribution.

## Inspect or rerun individual stages

The generator retains each intermediate directory. To narrow a failure, reuse the same build and choose fresh output directories. For example, from the Kit checkout with `QA` pointing to a previous run,

```sh
node scripts/qa-preset-screens.ts "$QA/app" "$QA/boards" "$QA/pc-test" ja pc nurikabe
node scripts/qa-list/features.mjs "$QA/app" "$QA/boards" "$QA/play-test" play
node --test scripts/qa-list/*.test.mjs
node scripts/qa-list/verify.mjs "$QA/report"
```

A focused run is evidence for that subset. A report requires every expected case, distinct screenshots, matching hashes, the same build index and consistent browser versions. To add a common check, extend the relevant module in `scripts/qa-list` and update the section count in `cases.mjs`. Assert a concrete effect before recording a result. Keep known failures narrow, with an issue and the observed behavior. The generated files stay outside the npm package.
