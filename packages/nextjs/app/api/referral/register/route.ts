import { registerReferral } from "~~/lib/referral/records";
import { referralClaim, verifyReferralConsent } from "~~/lib/referral/verifyConsent";

export async function POST(request: Request) {
  const input = referralClaim.safeParse(await request.json().catch(() => null));
  if (!input.success)
    return Response.json({ error: "Invalid referral registration or missing signature." }, { status: 400 });

  const claim = input.data;
  try {
    if (!(await verifyReferralConsent(claim))) {
      return Response.json(
        {
          error: "The referral signature is invalid or expired. Smart wallets must sign on Ethereum mainnet.",
        },
        { status: 401 },
      );
    }
  } catch {
    return Response.json({ error: "Wallet verification is temporarily unavailable. Try again." }, { status: 503 });
  }

  try {
    const result = await registerReferral(claim.refereeWallet, claim.referralCode);
    switch (result.kind) {
      case "created":
        return Response.json(
          { registered: true, referrerAddress: result.referrerAddress, createdAt: result.createdAt },
          { status: 201 },
        );
      case "existing":
        if (result.existingCode !== claim.referralCode) {
          return Response.json(
            {
              registered: false,
              error: "This wallet already has a different referral.",
              existingCode: result.existingCode,
            },
            { status: 409 },
          );
        }
        return Response.json({
          registered: false,
          reason: "Already registered with this referral code",
          referrerAddress: result.referrerAddress,
          existingCode: result.existingCode,
        });
      case "missing":
        return Response.json({ error: "Referral code not found." }, { status: 404 });
      case "self":
        return Response.json({ error: "You cannot use your own referral code." }, { status: 400 });
    }
  } catch {
    return Response.json({ error: "Could not save your referral. Try again." }, { status: 503 });
  }
}
