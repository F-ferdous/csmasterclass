import { MockRegistrationsManager } from "@/components/admin/mock-admin";

// Rendered only after an admin signs in (see app/admin/layout.tsx), so skip instant-navigation validation.
export const instant = false;

export default function Page() {
  return <MockRegistrationsManager />;
}
