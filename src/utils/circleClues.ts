/** The editor, native files and the puzz.link reader use these spellings
 * for the same two clues. Never treat another symbol as a blank circle. */
export function circleClue(type: string) {
  if (type === 'circle' || type === 'circle-empty' || type === 'circle-unshade') return 'white';
  if (type === 'circle-filled' || type === 'circle-shade') return 'black';
}
