import { MockOverview } from "@/components/mock/mock-views";

// Rendered only after sign-in (see app/mock-dashboard/layout.tsx), so skip instant-navigation validation.
export const instant = false;

export default function Page() {
  return <MockOverview />;
}
