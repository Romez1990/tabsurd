/** Different entry points (menu, keyboard, button) can start the same HTTP operation. */
export function singleFlight<Args extends readonly unknown[], Result>(send: (...args: Args) => Promise<Result>) {
  const pending = new Map<string, Promise<Result>>();
  return (...args: Args) => {
    const key = JSON.stringify(args);
    const current = pending.get(key);
    if (current) return current;
    const task = send(...args).finally(() => pending.delete(key));
    pending.set(key, task);
    return task;
  };
}
