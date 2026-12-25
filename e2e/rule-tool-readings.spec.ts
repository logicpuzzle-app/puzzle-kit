import { expect, requireRulePack, test } from './fixtures';

requireRulePack('tapa');

for (const [id, tool, label, operator, toolLines, ruleLines] of [
  ['colors', 'ring-runs', 'Wall lengths by color', 'paired-walls'],
  ['colors', 'tapa:grey', 'Gray background for the gray wall', 'paired-walls'],
  ['colors', 'tapa:region', 'Circled lengths of the gray wall', 'paired-walls'],
  ['filler', 'ring-runs', 'Runs of matching digits', 'weighted-shades'],
  ['scrabble', 'tapa:label', 'Words to use', 'crosswords'],
  ['word', 'tapa:sym', 'Given letter', 'spell-paths'],
  ['full', 'tapa:grey', 'White cell without a letter', 'white-letters'],
  ['latin', 'tapa:ctext', 'Clockwise letter runs', 'latin-letters'],
  ['latin', 'tapa:label', 'Letters used once per row and column', 'latin-letters'],
  ['latin', 'param:letters', 'Letters in every row and column', 'latin-letters'],
  ['tapamino', 'ring-runs', 'Domino sums per run', 'domino-values'],
  ['tapamino', 'tapa:label', 'Dominoes to use', 'domino-values'],
  ['tapamino', 'param:dominoes', 'Domino list', 'domino-values'],
  ['hungarian', 'ring-runs', 'Digit sums per run', 'line-digits'],
  ['hungarian', 'tapa:label', 'Digits in each row and column', 'line-digits'],
  ['hungarian', 'param:digits', 'Highest digit in each line', 'line-digits'],
  ['star', 'param:stars', 'Stars in each row and column', 'orthogonal-stars'],
  ['blackhole', 'ring-runs', 'Run lengths including black holes', 'weighted-holes'],
  ['blackhole', 'tapa:label', 'Black hole count and weight', 'weighted-holes'],
  ['blackhole', 'param:holes', 'Count in each line and weight per hole', 'weighted-holes'],
  ['castle', 'tapa:region', 'Number on a gray cell', 'inner-and-outer'],
  ['erasing', 'tapa:panel', 'Mask and clue list', 'subset-of-wall', [1, 2, 3, 6, 7], [1, 2, 3, 6, 7]],
  ['battle', 'tapa:panel', 'Fleet', 'fleet-in-white', [8, 9], [7, 8, 9]],
  ['battle', 'tapa:grey', 'Gray cells without ships', 'fleet-in-white', [7, 8], [7, 8, 9]],
  ['pentapa', 'tapa:panel', 'Pieces to place', 'cover-pentominoes'],
  ['makeroomforpentapa', 'tapa:panel', 'Pieces to place', 'region-pentominoes'],
  ['makeroomforpentapa', 'tapa:region', 'Place one piece per room', 'region-pentominoes'],
  ['hamle', 'tapa:panel', 'Starting numbers', 'shift-hints', [6, 7], [2, 3, 6, 7]],
  ['broken', 'tapa:panel', 'Sliding pieces', 'translate-pieces', [6], [2, 3, 6]],
  ['mosaic', 'tapa:panel', 'Tiles with shaded cells and clues', 'assemble-tiles', [6], [2, 3, 6]],
  ['distiller', 'tapa:panel', 'Clues to distribute', 'distribute-hints', [3, 4, 6, 7, 8], [1, 2, 3, 4, 6, 7, 8]],
  ['distiller', 'tapa:grey', 'Required destination', 'distribute-hints', [7], [1, 2, 3, 4, 6, 7, 8]],
  ['kitkat', 'tapa:panel', 'Perforated sheets', 'overlay-perforations', [3, 4, 6, 7, 8], [1, 2, 3, 4, 6, 7, 8]],
  ['kitkat', 'tapa:label', 'Stack order', 'overlay-perforations', [7], [1, 2, 3, 4, 6, 7, 8]],
  ['braille', 'tapa:panel', 'Braille patterns', 'raised-dots', [7], [7]],
  ['braille', 'tapa:region', 'Three rows and two columns per region', 'raised-dots', [7], [7]],
  ['borderline', 'tapa:edge', 'Edge clues', 'assign-side-hints', [2, 3, 6, 7], [2, 3, 6, 7, 8]],
  ['borderline', 'tapa:node', 'Intersection clues', 'assign-side-hints', [2, 3, 6, 8], [2, 3, 6, 7, 8]],
  ['tapatapa', 'tapa:ctext', 'Stations', 'station-network', [7, 8, 9], [7, 8, 9]],
  ['tapatapa', 'tapa:label', 'Distances between cities', 'station-network', [8, 9], [7, 8, 9]],
  ['digital', 'tapa:panel', 'Original digits', 'missing-segments', [7, 8], [2, 3, 7, 8]],
  ['digital', 'param:segments', 'Visible segments', 'missing-segments', [7, 8], [2, 3, 7, 8]],
  ['combined', 'tapa:ctext', 'Arithmetic and letters', 'quadrant-hints', [2, 5, 6, 9, 10], [5, 6, 7, 8, 9, 10]],
  ['combined', 'ring-runs', 'Upper-right and lower-left digits', 'quadrant-hints', [2, 5, 7, 8, 10], [5, 6, 7, 8, 9, 10]],
  ['combined', 'tapa:region', 'Four quadrants (automatic)', 'quadrant-regions', [5, 6, 7, 8, 9, 10], [5, 6, 7, 8, 9, 10]],
  ['telescopic', 'tapa:grey', 'Gray cells to overlay', 'embed-boards', [7, 8, 9, 10], [1, 2, 7, 8, 9, 10]],
  ['telescopic', 'ring-runs', 'Digits to overlay', 'inner-board-runs', [3, 4, 5, 8, 9, 10], [3, 4, 7, 8, 9, 10]],
  ['hexa', 'ring-runs', 'Runs around six cells', 'ringRuns', [2, 3, 4], [2, 3]],
  ['irregular', 'ring-runs', 'Shaded runs around the outline', 'ringRuns', [3, 4, 5], [3, 4]],
  ['cubic', 'ring-runs', 'Shaded runs around the outline', 'ringRuns', [3, 4, 5], [3, 4]],
  ['quad', 'ring-runs', 'Shaded runs around the outline', 'ringRuns', [3, 4, 5], [3, 4]],
  ['perspective', 'ring-runs', 'Shaded runs around the outline', 'ringRuns', [3, 4, 5], [3, 4]],
  ['taparch', 'ring-runs', 'Shaded runs around the outline', 'ringRuns', [3, 4, 5], [3, 4]],
  ['taparch', 'tapa:cut', 'Connections between boards', 'tapaBoard', [2], [1, 2, 3, 4]],
  ['fractional', 'ring-runs', 'Area of each shaded run', 'subdivided-runs', [2, 5, 6], [5, 6]],
  ['fractional', 'tapa:ctext', 'Decimal clues', 'subdivided-runs', [5, 6], [5, 6]],
  ['fractional', 'tapa:label', 'Clue letters and areas', 'subdivided-cells', [5, 6], [5, 6]],
  ['3dtapa', 'ring-runs', 'Sizes of face-connected groups', 'face-components', [2, 5, 6, 7], [5, 6, 7]],
  ['ugly', 'ring-runs', 'Group sizes among touching cells', 'touching-groups', [2, 5, 6], [5, 6]],
  ['ugly', 'tapa:node', 'Vertices of the underlying grid', 'merged-cells', [5, 6], [5, 6]],
  ['rhombileloop', 'ring-runs', 'Group sizes including the clue cell', 'rhombus-contacts', [4, 5, 6], [4, 5, 6]],
  ['phototapa', 'tapa:panel', 'Four photos', 'restore-photo', [6], [2, 3, 6]],
  ['threequarters', 'tapa:panel', 'Overlapping diagrams', 'overlay-three', [6], [2, 3, 6]],
  ['manipulative', 'tapa:panel', 'Rotating pieces', 'assemble-pieces', [6], [2, 3, 6]],
  ['place', 'tapa:grey', 'Gray cells for clues', 'place-hint-sets', [6], [2, 3, 6]],
  ['place', 'tapa:label', 'Clue counts', 'place-hint-sets', [6], [2, 3, 6]],
  ['combination', 'tapa:grey', 'Gray cells for clues', 'place-combinations', [6], [2, 3, 6, 7]],
  ['combination', 'tapa:out', 'Length of the first black run', 'place-combinations', [7], [2, 3, 6, 7]],
  ['pentopool', 'tapa:grey', 'Gray cells without pieces', 'white-pentominoes', [7, 8], [1, 2, 7, 8, 9]],
  ['pentopool', 'tapa:panel', 'Pentominoes for both grids', 'white-pentominoes', [8, 9], [1, 2, 7, 8, 9]],
  ['chain', 'tapa:grey', 'Gray source', 'chain-copy', [7], [1, 2, 7]],
  ['chain', 'tapa:region', 'Matching outline (automatic)', 'chain-copy', [7], [1, 2, 7]],
  ['cyclic', 'tapa:grey', 'Gray source', 'cyclic-copy', [7], [1, 2, 7]],
  ['cyclic', 'tapa:region', 'Matching outline (automatic)', 'cyclic-copy', [7], [1, 2, 7]],
  ['mastermind', 'tapa:out', 'Columns black in both grids', 'paired-rows', [7], [1, 2, 7]],
  ['twopa', 'ring-runs', 'Shared clues', 'distinct-neighborhoods'],
  ['tapaandpata', 'ring-runs', 'Black runs on the left, white runs on the right', 'paired-inversion'],
  ['mirror', 'tapa:panel', 'Reflected clues', 'fold-board'],
  ['wordic', 'ring-runs', 'Letters in number words', 'english-length'],
  ['taca', 'tapa:out', 'Ordered runs or the first white cell', 'outside-hints'],
] as const) {
  test(id + ' ' + tool + ' links the tool and its reading in both directions without changing the rule text', async ({ page }) => {
    let installed = false;
    page.on('response', response => {
      if (new URL(response.url()).pathname === '/rule-tapa/manifest.json') installed = true;
    });
    await page.addInitScript(() => localStorage.setItem('puzzlekit-language', 'en'));
    await page.goto('/rules/?rule=tapa-' + id);
    await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
    test.skip(!installed && !process.env.RULE_KIT_FULL_QA, 'Requires the optional collection');

    const input = page.locator('[data-source="kit"] [data-tool="' + tool + '"]');
    const reading = page.locator('[data-source="program"] button').filter({ hasText: operator });
    const condition = page.locator('[data-source="program"] button').filter({ hasText: 'noSquare' });
    const lines = page.locator('.rule-lines button.is-linked');
    const all = await page.locator('.rule-lines li').allTextContents();
    await expect(input.locator('code')).toHaveText(label);
    await input.click();
    await expect(reading).toHaveClass(/is-linked/);
    const heading = page.locator('.rule-selection span');
    await expect(heading).toContainText(tool);
    expect((await heading.innerText()).split(operator)).toHaveLength(2);
    await expect(condition).not.toHaveClass(/is-linked/);
    const highlighted = await lines.allTextContents();
    expect(highlighted.length).toBeGreaterThan(0);
    await reading.click();
    await expect(input).toHaveClass(/is-linked/);
    const selected = await lines.allTextContents();
    expect(selected.length).toBeGreaterThan(0);
    if (toolLines && ruleLines) {
      // Several tools can implement a single placement. Each one should
      // highlight its own sentences, including any shared condition.
      expect(highlighted).toEqual(toolLines.map(n => all[n - 1]));
      expect(selected).toEqual(ruleLines.map(n => all[n - 1]));
      for (const n of ruleLines) {
        await page.locator('.rule-lines li').nth(n - 1).locator('button').first().click();
        await expect(reading).toHaveClass(/is-linked/);
        if (toolLines.some(line => line === n)) await expect(input).toHaveClass(/is-linked/);
        else await expect(input).not.toHaveClass(/is-linked/);
      }
      // A tool may also refer to a separate condition, such as keeping
      // clue cells white. Check those links independently of this reading.
      const readingLines = new Set<number>(ruleLines);
      let active: number | undefined = ruleLines.at(-1);
      for (const n of toolLines.filter(line => !readingLines.has(line))) {
        await page.locator('.rule-lines li').nth(n - 1).locator('button').first().click();
        await expect(input).toHaveClass(/is-linked/);
        await expect(reading).not.toHaveClass(/is-linked/);
        active = n;
      }
      const shared = toolLines.find(line => readingLines.has(line));
      expect(shared).toBeDefined();
      if (active !== shared)
        await page.locator('.rule-lines li').nth(shared! - 1).locator('button').first().click();
    } else {
      expect(highlighted).toEqual(expect.arrayContaining(selected));
      await lines.first().click();
    }
    await expect(input).toHaveClass(/is-linked/);
    await expect(reading).toHaveClass(/is-linked/);
    await expect(page.locator('.rule-lines li')).toHaveText(all);
    await condition.click();
    await expect(input).not.toHaveClass(/is-linked/);
  });
}
