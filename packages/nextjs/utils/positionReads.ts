/** Every requested call must succeed before a wallet balance can be treated as complete. */
export function allReadsSucceeded(callCount: number, results?: readonly { status: string }[]) {
  return callCount === 0 || (results?.length === callCount && results.every(result => result.status === "success"));
}
