import { colorings } from '../../constraints/schemas/coloring.js';

type Messages = Record<string, [title: string, description: string]>;

// Use the same rule text in the constraint list and the answer check.
export function coloringMessages(copy: Messages) {
  const keys: Record<string, string> = {};
  for (const [key, [title, description]] of Object.entries(copy)) {
    keys['constraint.fill.' + key + '.title'] = title;
    keys['constraint.fill.' + key + '.description'] = description;
  }
  for (const { pid, checks } of colorings) {
    for (const check of checks) keys['validation.' + pid + '.' + check] = copy[check][1];
  }
  return keys;
}
