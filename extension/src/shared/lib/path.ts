/** A path for the screen: always with forward slashes, whatever separator Windows gave it. */
export function displayPath(path: string): string {
  return path.replaceAll('\\', '/');
}
