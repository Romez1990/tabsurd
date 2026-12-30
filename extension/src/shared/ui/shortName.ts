export function shortName(path: string, others: string[]) {
  const parts = path.split(/[\\/]/);
  for (let n = 1; n < parts.length; n++) {
    const name = parts.slice(-n).join('/');
    if (
      !others.some(
        (other) => other !== path && other.split(/[\\/]/).slice(-n).join('/').toLowerCase() === name.toLowerCase(),
      )
    )
      return name;
  }
  return parts.join('/');
}
