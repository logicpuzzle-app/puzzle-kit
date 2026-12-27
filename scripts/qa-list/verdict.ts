import assert from 'node:assert/strict';
import type { Page } from '@playwright/test';

export function firstChecks(language: string, undecided: boolean) {
  assert(language === 'ja' || language === 'en');
  assert.equal(typeof undecided, 'boolean');
  return language === 'ja'
    ? ['正解です！', undecided ? '未確定' : '不正解']
    : ['Correct!', undecided ? 'Undecided' : 'Incorrect'];
}

// A single status must contain the expected verdict. Counting all labels
// also catches an extra success message outside the status (including English).
export async function checkVerdict(page: Page, expected: string) {
  const result = page.getByRole('status').getByText(expected, { exact: true });
  await result.waitFor();
  const labels = page.getByText(/^(?:正解です！|正解!|不正解|未確定|Correct!|Incorrect|Undecided)$/);
  assert.deepEqual(await labels.allInnerTexts(), [expected]);
  return result.innerText();
}
