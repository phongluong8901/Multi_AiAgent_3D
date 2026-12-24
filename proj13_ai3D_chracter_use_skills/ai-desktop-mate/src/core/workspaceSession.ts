// The assistant has one shared history. Switch it only between complete turns.
let pending: Promise<void> = Promise.resolve();
let turnPending = false;

export function queueSessionAction(action: () => Promise<void>): Promise<void> {
  const result = pending.then(action);
  pending = result.catch(() => {});
  return result;
}

export function hasPendingTurn(): boolean {
  return turnPending;
}

export async function runWorkspaceTurn(action: () => Promise<void>): Promise<void> {
  if (turnPending) return;
  turnPending = true;
  try {
    await queueSessionAction(action);
  } finally {
    turnPending = false;
  }
}
