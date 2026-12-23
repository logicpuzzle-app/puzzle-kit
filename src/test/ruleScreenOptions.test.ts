// @vitest-environment node
import { expect, it } from 'vitest';
import { screenOptions } from '../../scripts/rule-screen-options';

const builds = ['old/dist', 'new/dist'];
const valid = [...builds, '--rule', 'rule-0026', '--branch', 'rv-tapa-fractional'];

it('compares the same rule and branch in the requested language, independently of the output path', () => {
  expect(screenOptions(valid)).toMatchObject({ from: 'kit', languages: ['ja', 'en'],
    route: '/rules?rule=rule-0026&branch=rv-tapa-fractional' });
  expect(screenOptions([...valid, '--language', 'ja', '--number', '100', '--from', 'embedded', '--identical']))
    .toMatchObject({ languages: ['ja'], number: '100', from: 'embedded', identical: true });
});

it('does not accept URL parameters inside keys, unknown modes or an ambiguous example number', () => {
  for (const args of [[...builds], [...builds, '--rule', 'x&branch=y'], [...builds, '--rule', 'x', '--branch', '../abc'],
    [...valid, '--from', 'manual'], [...valid, '--language', 'unknown'], [...valid, '--output', ''],
    ...['0', '01', '1.5', '1e2', '+2', '9007199254740993'].map(n => [...valid, '--number', n])])
    expect(() => screenOptions(args)).toThrow();
});
