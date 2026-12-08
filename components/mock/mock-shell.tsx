"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { CalendarDays, LayoutDashboard, Megaphone, TrendingUp } from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { getMyMockData, type MyMockData } from "@/app/mock-actions";
import { DashboardFrame, FullScreenSpinner, type NavGroup } from "@/components/dashboard/frame";

export const mockNav: NavGroup[] = [
  {
    group: "Mock exams",
    items: [
      { label: "Overview", href: "/mock-dashboard", icon: LayoutDashboard, description: "Your next mock, latest marks and notices." },
      { label: "Mock dates", href: "/mock-dashboard/schedule", icon: CalendarDays, description: "Dates, times and venues for every mock exam." },
      { label: "My marks", href: "/mock-dashboard/marks", icon: TrendingUp, description: "Your mock results, compared with the class." },
      { label: "Notices", href: "/mock-dashboard/notices", icon: Megaphone, description: "Announcements for mock students in your class." },
    ],
  },
];

const Ctx = createContext<MyMockData | null>(null);

/** The signed-in mock student's data (inside the mock dashboard only). */
export const useMock = () => useContext(Ctx)!;

/** Mock students only: loads their data, redirects visitors to sign in, and draws the dashboard frame. */
export function MockShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [data, setData] = useState<MyMockData | null | undefined>(undefined);

  const load = useCallback(() => {
    getMyMockData().then(setData, () => setData((d) => d ?? null));
  }, []);

  useEffect(() => {
    load();
    const onFocus = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", onFocus);
    const id = setInterval(load, 120_000);
    return () => {
      document.removeEventListener("visibilitychange", onFocus);
      clearInterval(id);
    };
  }, [load]);

  useEffect(() => {
    if (data === null) router.replace("/mock-registration?tab=signin");
  }, [data, router]);

  if (!data) return <FullScreenSpinner />;

  const badges = { "/mock-dashboard/notices": pathname === "/mock-dashboard/notices" ? 0 : data.notices.filter((n) => isRecent(n.createdAt)).length };

  return (
    <Ctx.Provider value={data}>
      <DashboardFrame
        nav={mockNav}
        badges={badges}
        subtitle="Mock exam dashboard"
        name={data.me.name || "Student"}
        email={data.me.phone}
        actions={
          <Link href="/" className="inline-flex max-sm:hidden rounded-full border border-line px-4 py-2 text-sm hover:border-ink">
            Website
          </Link>
        }
      >
        {children}
      </DashboardFrame>
    </Ctx.Provider>
  );
}

/** Notices from the last 7 days count as new. */
export const isRecent = (d: Date | null) => Boolean(d) && Date.now() - d!.getTime() < 7 * 86_400_000;
