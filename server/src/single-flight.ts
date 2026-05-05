export function createSingleFlightRunner(
  name: string,
  task: () => Promise<void>,
  logger: Pick<Console, "warn"> = console
): () => Promise<void> {
  let running = false;

  return async () => {
    if (running) {
      logger.warn(`${name} skipped because a previous run is still in flight`);
      return;
    }

    running = true;
    try {
      await task();
    } finally {
      running = false;
    }
  };
}
