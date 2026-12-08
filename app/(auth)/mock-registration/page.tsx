import type { Metadata } from "next";
import { Suspense } from "react";
import { MockRegistration } from "@/components/auth/mock-registration";
import { getSettings } from "@/lib/data";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "Mock Exam Registration — Computer Science",
  description:
    "Register for the CS Masterclass Computer Science mock exam series (14 mocks) for O Level / IGCSE and A Level — choose your class, exam session and package.",
  path: "/mock-registration",
});

export default function MockRegistrationPage() {
  return (
    <Suspense fallback={<div className="h-[32rem] animate-pulse rounded-3xl bg-paper-2" />}>
      <WithFees />
    </Suspense>
  );
}

async function WithFees() {
  const settings = await getSettings();
  return <MockRegistration fees={settings.fees} />;
}
