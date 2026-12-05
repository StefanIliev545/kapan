"use client";

import { Suspense, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { redactAnalyticsUrl } from "~~/utils/analytics";
import { rememberCampaign } from "~~/utils/campaign";

function CampaignAttribution() {
  const params = useSearchParams();
  useEffect(() => rememberCampaign(params.toString()), [params]);
  return null;
}

export function RedactedAnalytics() {
  return (
    <>
      <Analytics beforeSend={redactAnalyticsUrl} />
      <SpeedInsights beforeSend={redactAnalyticsUrl} />
      <Suspense fallback={null}>
        <CampaignAttribution />
      </Suspense>
    </>
  );
}
