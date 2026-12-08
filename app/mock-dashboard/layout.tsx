import type { Metadata } from "next";
import type { ReactNode } from "react";
import { MockShell } from "@/components/mock/mock-shell";

/** Rendered only after a mock student signs in, so skip instant-navigation validation. */
export const instant = false;

export const metadata: Metadata = {
  title: "Mock exam dashboard",
  robots: { index: false, follow: false },
};

export default function MockDashboardLayout({ children }: { children: ReactNode }) {
  return <MockShell>{children}</MockShell>;
}
