"use client";

import Link from "next/link";
import { motion } from "motion/react";
import { ArrowRight, CalendarDays, Clock, MapPin, Megaphone, Pin, TrendingUp } from "lucide-react";
import { useEffect, useState } from "react";
import type { MyMockExam } from "@/app/mock-actions";
import { StatTile } from "@/components/admin/charts";
import { EmptyState, PageHeader } from "@/components/admin/ui";
import { formatTime, formatTimeRange } from "@/lib/coaching";
import { mockClassLabels, mockOptionInfo, mockStartsAt, mockTitle, TOTAL_MOCKS, type MockAnnouncement } from "@/lib/mock";
import { countdown, dayLabel } from "@/lib/schedule";
import { cn } from "@/lib/utils";
import { isRecent, useMock } from "./mock-shell";

const longDate = (iso: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(iso)
    ? new Date(`${iso}T00:00:00`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" })
    : "Date to be announced";
const shortWhen = (d: Date | null) => (d ? d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "");
const pct = (m: number, max: number) => Math.round((m / max) * 100);

/** Mocks whose start (or, without a time, whose day) hasn't passed yet. */
function upcoming(exams: MyMockExam[], now: Date) {
  return exams.filter((e) => {
    const at = mockStartsAt(e);
    if (!at) return false;
    return e.start ? at.getTime() > now.getTime() - 3 * 3600_000 : at.getTime() + 86_400_000 > now.getTime();
  });
}

function useNow(ms = 30_000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), ms);
    return () => clearInterval(id);
  }, [ms]);
  return now;
}

// ── Overview ────────────────────────────────────────────────────────

export function MockOverview() {
  const { me, exams, notices } = useMock();
  const now = useNow();
  const next = upcoming(exams, now)[0];
  const marked = exams.filter((e) => e.published && e.mark !== null);
  const latest = [...marked].sort((a, b) => b.date.localeCompare(a.date))[0];
  const first = me.name.split(" ")[0] || "there";

  return (
    <div className="space-y-6">
      <PageHeader title={`Hi, ${first}`} description={`${me.classLevel ? mockClassLabels[me.classLevel] : ""} · ${me.session} · ${mockOptionInfo[me.option].short}`} />

      <div className="grid gap-4 lg:grid-cols-[1.3fr_1fr]">
        <NextMockCard exam={next} now={now} />
        <div className="grid grid-cols-2 gap-3">
          <StatTile label="Mocks scheduled" value={`${exams.length} / ${TOTAL_MOCKS}`} />
          <StatTile label="Results out" value={String(marked.length)} />
          <StatTile
            label="Latest result"
            value={latest && typeof latest.mark === "number" ? `${pct(latest.mark, latest.maxMarks)}%` : latest?.mark === "absent" ? "Absent" : "—"}
          />
          <StatTile label="Average" value={averageText(marked)} />
        </div>
      </div>

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-3xl border border-line p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-xl">Coming up</h2>
            <Link href="/mock-dashboard/schedule" className="inline-flex items-center gap-1 text-sm text-ink-soft hover:text-ink">
              All dates <ArrowRight className="size-3.5" />
            </Link>
          </div>
          <ul className="mt-4 divide-y divide-line">
            {upcoming(exams, now)
              .slice(0, 4)
              .map((e) => (
                <li key={e.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{mockTitle(e)}</span>
                    {e.paper && <span className="block truncate text-ink-soft">{e.paper}</span>}
                  </span>
                  <span className="shrink-0 text-right text-ink-soft">{longDate(e.date)}</span>
                </li>
              ))}
            {upcoming(exams, now).length === 0 && <li className="py-3 text-sm text-ink-soft">No upcoming mocks have dates yet.</li>}
          </ul>
        </div>
        <div className="rounded-3xl border border-line p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-xl">Latest notices</h2>
            <Link href="/mock-dashboard/notices" className="inline-flex items-center gap-1 text-sm text-ink-soft hover:text-ink">
              All notices <ArrowRight className="size-3.5" />
            </Link>
          </div>
          <div className="mt-4 space-y-3">
            {notices.slice(0, 3).map((n) => (
              <NoticeCard key={n.id} notice={n} compact />
            ))}
            {notices.length === 0 && <p className="text-sm text-ink-soft">No notices yet.</p>}
          </div>
        </div>
      </section>
    </div>
  );
}

function averageText(marked: MyMockExam[]) {
  const sat = marked.filter((e): e is MyMockExam & { mark: number } => typeof e.mark === "number");
  if (!sat.length) return "—";
  return `${Math.round(sat.reduce((s, e) => s + pct(e.mark, e.maxMarks), 0) / sat.length)}%`;
}

function NextMockCard({ exam, now }: { exam: MyMockExam | undefined; now: Date }) {
  const at = exam ? mockStartsAt(exam) : null;
  return (
    <div className="relative overflow-hidden rounded-3xl bg-band p-6 text-band-ink sm:p-8">
      <motion.div
        aria-hidden
        className="absolute -right-16 -top-16 size-56 rounded-full bg-band-accent/20 blur-3xl"
        animate={{ scale: [1, 1.2, 1] }}
        transition={{ duration: 8, repeat: Infinity, ease: "easeInOut" }}
      />
      <div className="relative">
        <p className="text-xs uppercase tracking-[0.18em] opacity-70">Next mock</p>
        {!exam || !at ? (
          <>
            <p className="mt-3 font-display text-2xl">No dates yet</p>
            <p className="mt-2 text-sm opacity-75">Mock dates appear here as soon as they&apos;re announced.</p>
          </>
        ) : (
          <>
            <p className="mt-3 font-display text-3xl leading-tight sm:text-4xl">{mockTitle(exam)}</p>
            {exam.paper && <p className="mt-1 opacity-80">{exam.paper}</p>}
            <p className="mt-4 flex items-center gap-2">
              <CalendarDays className="size-4 text-band-accent" aria-hidden />
              {dayLabel(at, now) === "Today" || dayLabel(at, now) === "Tomorrow" ? `${dayLabel(at, now)} · ` : ""}
              {longDate(exam.date)}
            </p>
            {exam.start && (
              <p className="mt-1.5 flex items-center gap-2">
                <Clock className="size-4 text-band-accent" aria-hidden /> {exam.end ? formatTimeRange(exam.start, exam.end) : formatTime(exam.start)}
              </p>
            )}
            {exam.venue && (
              <p className="mt-1.5 flex items-center gap-2 text-sm opacity-80">
                <MapPin className="size-4 text-band-accent" aria-hidden /> {exam.venue}
              </p>
            )}
            {at.getTime() > now.getTime() && (
              <p className="mt-6 inline-flex items-baseline gap-2 rounded-2xl bg-band-ink/10 px-4 py-3">
                <span className="text-sm opacity-75">Starts in</span>
                <span className="font-display text-2xl">{countdown(at, now)}</span>
              </p>
            )}
          </>
        )}
      </div>
    </div>
  );
}

// ── Mock dates ──────────────────────────────────────────────────────

export function MockSchedule() {
  const { exams, me } = useMock();
  const now = useNow();
  const next = upcoming(exams, now)[0];

  return (
    <div className="space-y-6">
      <PageHeader title="Mock dates" description={`Every mock for ${me.classLevel ? mockClassLabels[me.classLevel] : "your class"} · ${me.session}. Arrive 15 minutes early.`} />
      {exams.length === 0 ? (
        <EmptyState icon={<CalendarDays className="size-6" />} title="No mock dates yet" body="Your teacher will add the mock exam dates soon — they'll appear here." />
      ) : (
        <ol className="grid gap-3">
          {exams.map((e) => {
            const at = mockStartsAt(e);
            const past = at ? at.getTime() + (e.start ? 3 * 3600_000 : 86_400_000) < now.getTime() : false;
            return (
              <li
                key={e.id}
                className={cn(
                  "flex flex-col gap-3 rounded-3xl border p-5 sm:flex-row sm:items-center",
                  next?.id === e.id ? "border-forest bg-forest/[0.05]" : "border-line",
                  past && "opacity-70",
                )}
              >
                <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-paper-2 font-display text-lg">{e.number || "–"}</span>
                <div className="min-w-0 flex-1">
                  <p className="font-medium">
                    {mockTitle(e)}
                    {next?.id === e.id && <span className="ml-2 rounded-full bg-forest px-2 py-0.5 text-xs font-semibold text-forest-ink">Next</span>}
                    {past && <span className="ml-2 text-xs text-ink-soft">Done</span>}
                  </p>
                  {e.paper && <p className="text-sm text-ink-soft">{e.paper}</p>}
                  {e.notes && <p className="mt-1 whitespace-pre-line text-sm text-ink-soft">{e.notes}</p>}
                </div>
                <div className="shrink-0 space-y-1 text-sm sm:text-right">
                  <p className="flex items-center gap-2 sm:justify-end">
                    <CalendarDays className="size-4 text-ink-soft" aria-hidden /> {longDate(e.date)}
                  </p>
                  {e.start && (
                    <p className="flex items-center gap-2 text-ink-soft sm:justify-end">
                      <Clock className="size-4" aria-hidden /> {e.end ? formatTimeRange(e.start, e.end) : formatTime(e.start)}
                    </p>
                  )}
                  {e.venue && (
                    <p className="flex items-center gap-2 text-ink-soft sm:justify-end">
                      <MapPin className="size-4" aria-hidden /> {e.venue}
                    </p>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}

// ── Marks ───────────────────────────────────────────────────────────

export function MockMarks() {
  const { exams } = useMock();
  const results = exams.filter((e) => e.published).sort((a, b) => a.date.localeCompare(b.date) || a.number - b.number);
  const sat = results.filter((e): e is MyMockExam & { mark: number } => typeof e.mark === "number");
  const best = sat.length ? Math.max(...sat.map((e) => pct(e.mark, e.maxMarks))) : null;

  return (
    <div className="space-y-6">
      <PageHeader title="My marks" description="Results appear once your teacher publishes each mock's marks." />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatTile label="Mocks marked" value={String(results.length)} />
        <StatTile label="Sat" value={String(sat.length)} />
        <StatTile label="Average" value={averageText(results)} />
        <StatTile label="Best" value={best === null ? "—" : `${best}%`} />
      </div>
      {results.length === 0 ? (
        <EmptyState icon={<TrendingUp className="size-6" />} title="No results yet" body="When a mock has been marked and the results are published, your mark shows up here." />
      ) : (
        <div className="overflow-x-auto rounded-3xl border border-line">
          <table className="w-full min-w-[34rem] text-sm">
            <thead className="bg-paper-2 text-left text-xs text-ink-soft">
              <tr>
                <th className="px-4 py-3 font-medium">Mock</th>
                <th className="px-4 py-3 font-medium">Date</th>
                <th className="px-4 py-3 text-right font-medium">Your mark</th>
                <th className="px-4 py-3 text-right font-medium">%</th>
                <th className="px-4 py-3 text-right font-medium">Class average</th>
                <th className="px-4 py-3 text-right font-medium">Highest</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {results.map((e) => (
                <tr key={e.id}>
                  <td className="px-4 py-3">
                    <span className="font-medium">{mockTitle(e)}</span>
                    {e.paper && <span className="block text-xs text-ink-soft">{e.paper}</span>}
                  </td>
                  <td className="px-4 py-3 text-ink-soft">{e.date ? longDate(e.date) : "—"}</td>
                  <td className="px-4 py-3 text-right font-medium tabular-nums">
                    {e.mark === null ? <span className="text-ink-soft">Not marked</span> : e.mark === "absent" ? <span className="text-ember">Absent</span> : `${e.mark} / ${e.maxMarks}`}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">{typeof e.mark === "number" ? `${pct(e.mark, e.maxMarks)}%` : "—"}</td>
                  <td className="px-4 py-3 text-right tabular-nums text-ink-soft">{e.average === null ? "—" : e.average}</td>
                  <td className="px-4 py-3 text-right tabular-nums text-ink-soft">{e.highest === null ? "—" : e.highest}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ── Notices ─────────────────────────────────────────────────────────

export function MockNotices() {
  const { notices } = useMock();
  return (
    <div className="space-y-6">
      <PageHeader title="Notices" description="Announcements for mock exam students in your class." />
      {notices.length === 0 ? (
        <EmptyState icon={<Megaphone className="size-6" />} title="No notices" body="When your teacher posts a notice for mock students in your class, it'll appear here." />
      ) : (
        <div className="grid gap-4">
          {notices.map((n) => (
            <NoticeCard key={n.id} notice={n} />
          ))}
        </div>
      )}
    </div>
  );
}

export function NoticeCard({ notice: n, compact = false, audience }: { notice: Pick<MockAnnouncement, "title" | "body" | "pinned" | "createdAt">; compact?: boolean; audience?: string }) {
  return (
    <article className="rounded-3xl border border-line bg-paper p-5 sm:p-6">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        {n.pinned && (
          <span className="inline-flex items-center gap-1 text-ink-soft">
            <Pin className="size-3.5" aria-hidden /> Pinned
          </span>
        )}
        {isRecent(n.createdAt) && <span className="rounded-full bg-ember px-2 py-0.5 font-semibold text-white">New</span>}
        <span className="ml-auto text-ink-faint">{shortWhen(n.createdAt)}</span>
      </div>
      <h3 className={cn("mt-2 font-display leading-snug", compact ? "text-lg" : "text-xl sm:text-2xl")}>{n.title || "Untitled notice"}</h3>
      {n.body && <p className={cn("mt-2 whitespace-pre-line text-sm leading-relaxed text-ink-soft", compact && "line-clamp-2")}>{n.body}</p>}
      {audience && <p className="mt-3 text-xs text-ink-faint">For: {audience}</p>}
    </article>
  );
}
