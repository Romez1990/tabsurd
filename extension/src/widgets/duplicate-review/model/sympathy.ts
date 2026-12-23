/** Only selected ratings make the manual override applicable. */
export function mergeSympathy(chosen: readonly { sympathy: number | null }[], rating: number | null, manual?: string) {
  const visible = chosen.some((file) => file.sympathy !== null);
  if (!visible) return { visible, value: null, invalid: false };

  const value = manual === undefined ? rating : Number(manual);
  const invalid = manual === '' || (value !== null && (value < 0 || value > 10));
  return { visible, value, invalid };
}
