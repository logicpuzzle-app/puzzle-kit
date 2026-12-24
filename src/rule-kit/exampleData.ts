export class ExampleFileMismatch extends Error {}

export async function verifyExampleFile(bytes: ArrayBuffer, expected: string) {
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  const hex = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
  if (hex !== expected) throw new ExampleFileMismatch('Mismatched example file');
}
