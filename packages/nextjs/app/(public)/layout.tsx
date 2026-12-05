import { Suspense } from "react";
import { Footer } from "~~/components/Footer";
import { LandingHeader } from "~~/components/LandingHeader";
import { CaptureReferral } from "~~/components/CaptureReferral";

export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <LandingHeader />
      <main id="main-content" className="relative flex flex-1 flex-col">{children}</main>
      <Footer />
      <Suspense fallback={null}><CaptureReferral /></Suspense>
    </div>
  );
}
