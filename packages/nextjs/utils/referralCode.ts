export const REFERRAL_CODE_STORAGE_KEY = "kapan_referral_code";

/**
 * Validates that a referral code matches the expected format: KAP-XXXX-XXXX
 * where X is an uppercase alphanumeric character.
 */
export function isValidReferralCode(code: string): boolean {
  if (!code || typeof code !== "string") {
    return false;
  }

  // Check format: KAP-XXXX-XXXX (exact pattern)
  const pattern = /^KAP-[A-Z2-9]{4}-[A-Z2-9]{4}$/;
  return pattern.test(code.toUpperCase());
}

/**
 * Formats a referral code to uppercase for consistency.
 */
export function formatReferralCode(code: string): string {
  return code.toUpperCase().trim();
}
