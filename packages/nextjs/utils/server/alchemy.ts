/** Server routes also accept the legacy browser key for configured deployments. */
export function serverAlchemyKey(): string {
  return process.env.ALCHEMY_API_KEY?.trim() || process.env.NEXT_PUBLIC_ALCHEMY_API_KEY?.trim() || "";
}
