export type Log = (message: string) => void;

const logEvery = 30_000;

// Reports on a timer, so the log keeps moving even when the task is stuck.
export async function withProgress<T>(
  log: Log,
  message: () => string,
  task: () => Promise<T>,
): Promise<T> {
  const timer = setInterval(() => log(message()), logEvery);
  try {
    return await task();
  } finally {
    clearInterval(timer);
  }
}

export function step<T>(log: Log, name: string, task: () => Promise<T>) {
  const started = Date.now();
  log(name);
  return withProgress(
    log,
    () =>
      `${name}, still running after ${Math.round((Date.now() - started) / 1000)} s`,
    task,
  );
}
