import { expect, test } from './fixtures';

for (const [id, tool, label, operator] of [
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
  ['pentapa', 'tapa:panel', 'Pieces to place', 'cover-pentominoes'],
  ['makeroomforpentapa', 'tapa:panel', 'Pieces to place', 'region-pentominoes'],
  ['makeroomforpentapa', 'tapa:region', 'Place one piece per room', 'region-pentominoes'],
  ['mirror', 'tapa:panel', 'Reflected clues', 'fold-board'],
  ['wordic', 'ring-runs', 'Letters in number words', 'english-length'],
  ['taca', 'tapa:out', 'Ordered runs or the first white cell', 'outside-hints'],
]) {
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
    expect(highlighted).toEqual(expect.arrayContaining(selected));
    await lines.first().click();
    await expect(input).toHaveClass(/is-linked/);
    await expect(reading).toHaveClass(/is-linked/);
    await expect(page.locator('.rule-lines li')).toHaveText(all);
    await condition.click();
    await expect(input).not.toHaveClass(/is-linked/);
  });
}
