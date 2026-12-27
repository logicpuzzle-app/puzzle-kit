import assert from 'node:assert/strict';

const totals = { APP: 4, DB: 8, ED: 6, GRID: 8, SHAPE: 24, IO: 9, OUT: 6, NP: 12, DRAW: 9, PAINT: 15, PLAY: 8, EDIT: 8 };
const required = Object.entries(totals).flatMap(([section, count]) =>
  Array.from({ length: count }, (_, i) => section + '-' + String(i + 1).padStart(2, '0')));
export const issues = {
  'NP-07': 672, 'NP-08': 701, 'NP-09': 672, 'NP-10': 701, 'NP-11': 701, 'NP-12': 701,
  'GRID-06': 692, 'GRID-07': 692, 'GRID-08': 692, 'IO-08': 676, 'IO-09': 677, 'PLAY-05': 679, 'PAINT-10': 682, 'EDIT-08': 683, 'SHAPE-10': 684, 'SHAPE-18': 685, 'SHAPE-23': 673, 'SHAPE-24': 673 };

// A negative test passes when the UI reports the expected error. A known
// defect remains a finding until its own acceptance criteria have been met.
export function validateFeatures(rows, files) {
  const codes = new Set();
  const images = new Set();
  for (const item of rows) {
    const code = item.code;
    assert(!codes.has(code), 'Duplicate case ' + code);
    codes.add(code);
    assert(item.status === '合格' || (item.status === '要修正' && Object.hasOwn(issues, code)),
      'Unexpected status or missing issue for ' + code);
    assert([item.name, item.expected, item.actual, item.action].every(value =>
      typeof value === 'string' && value.trim()), 'Missing steps or result for ' + code);
    assert(item.image === code.toLowerCase() + '.png', 'Wrong screenshot name for ' + code);
    const key = item.path + item.image;
    assert(Object.hasOwn(files, key), 'Missing screenshot for ' + code);
    const digest = files[key];
    assert(!images.has(digest), 'Repeated screenshot for ' + code);
    images.add(digest);
    assert(item.view.width > 0 && item.view.height > 0);
    assert(/^\/(?!\/)/.test(item.route), 'Bad application route');
  }
  assert.deepEqual(codes, new Set(required), 'Incomplete or unrecognized feature runs');
}

export function siteOrigin(value) {
  if (!value) return '';
  const site = new URL(value);
  assert(site.protocol === 'https:' && !site.username && !site.password && !site.search && !site.hash &&
    site.pathname === '/', 'Use an HTTPS origin without account or path information');
  return site.origin;
}
