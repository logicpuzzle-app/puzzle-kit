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

## Record a manual recheck

Use **再確認を記録** on a test to set the verdict or leave a note. The next button follows the current filtered list. **再確認** at the top counts passes and items needing a fix, separately from the automatic results. It opens a list of pending tests, passes, holds, findings or notes across all test types. The catalog only links to tests and never adds a second score.

**Export the recheck JSON before closing, reloading or leaving the page.** These notes stay in memory until you download a file. Check that the download finished. To continue, open the same report and use **再確認 → 読み込む**. Keep this file separate from the evidence and any board inputs. Neither the report nor the original automatic verdicts are edited. The report uses no server or shared storage for these records.

The import identifies the captured cases and attachments by their combined digest. Another run, even on the same commit, is a separate report. Duplicate keys, conflicting entries or invalid data leave existing notes unchanged. To inspect a conflicting file, open the report in a separate tab. An import can add new entries or repeat identical entries.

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

## Include dedicated editors

```sh
npm run qa:list -- --dedicated /path/to/new-qa-directory
```

This includes the `--packs` stages. The additional **専用画面** tab exercises every remaining installed Engine editor in the inventory. Open the named rule and select **例題**. On the indicated example use **解答チェック** before adding marks, then **チェック** and **解析**. The viewer includes the initial board, the initial verdict and the analysis. It links each record to the corresponding catalog row. A rule with two tests still has a single row in the catalog.

Each editor starts in an isolated Japanese Chromium context. The test checks the first numbered example against the provider data, including its type and constraints. Narrowfence example 1 passes with the fixed borders alone, so the test also covers example 2. Five examples flag a violation before input, including the missing path in Nikakoku. The run checks the actual initial state, analyzes the board, then submits the returned facts to the provider for grading and a consistency check. Setting `RULE_KIT_TEST_ENGINE` also checks all four responses against the CLI. The checks use the installed editor and its normal API. Automatic solving of the standard examples uses solver-kit.

**These JSON files use the Engine API format.** Reopen the numbered example in its editor to replay the test. The input JSON stores constraints, the puzzle and the fixed initial state. The answer JSON contains the facts from the analysis. The result JSON adds the verdicts, source and runtime digests, browser version and screenshot hashes. Kit's **JSON を開く** accepts the regular board files from the standard and additional examples only.

For a focused rerun, use a new output path and exact rule keys from that run's menu.

```sh
node scripts/qa-list/workbench.mjs "$QA/app" "$QA/packs/menu.json" "$QA/editor-test" narrowfence
```

## Inspect or rerun individual stages

The generator retains each intermediate directory. To narrow a failure, reuse the same build and choose fresh output directories. For example, from the Kit checkout with `QA` pointing to a previous run,

```sh
node scripts/qa-preset-screens.ts "$QA/app" "$QA/boards" "$QA/pc-test" ja pc nurikabe
node scripts/qa-list/features.mjs "$QA/app" "$QA/boards" "$QA/play-test" play
node --test scripts/qa-list/*.test.mjs
node scripts/qa-list/verify.mjs "$QA/report"
```

A focused run is evidence for that subset. A report requires every expected case, distinct screenshots, matching hashes, the same build index and consistent browser versions. To add a common check, extend the relevant module in `scripts/qa-list` and update the section count in `cases.mjs`. Assert a concrete effect before recording a result. Keep known failures narrow, with an issue and the observed behavior. The generated files stay outside the npm package.
