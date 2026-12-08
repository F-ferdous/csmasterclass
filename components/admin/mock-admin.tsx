"use client";

import { addDoc, collection, deleteDoc, doc, onSnapshot, serverTimestamp, updateDoc, writeBatch } from "firebase/firestore";
import { BellRing, CalendarCheck, Check, ClipboardPen, MessageCircle, Pencil, Plus, Search, Trash2, X } from "lucide-react";
import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { decideMockRegistration, updateMockStudent, type MockEdits } from "@/app/mock-actions";
import { NoticeCard } from "@/components/mock/mock-views";
import { classLevels, formatTime, formatTimeRange } from "@/lib/coaching";
import { db } from "@/lib/firebase";
import { auth } from "@/lib/firebase-client";
import {
  byMockDate,
  byPinnedNewest,
  mockClassLabels,
  mockOptionInfo,
  mockOptions,
  mockSessions,
  mockTitle,
  mockWelcomeMessage,
  normalizeMockAnnouncement,
  normalizeMockExam,
  normalizeMockRegistration,
  normalizeMockStudent,
  TOTAL_MOCKS,
  type MockAnnouncement,
  type MockExam,
  type MockMark,
  type MockOption,
  type MockRegistration,
  type MockStudent,
} from "@/lib/mock";
import { waLink } from "@/lib/phone";
import { site } from "@/lib/site";
import type { ClassLevel } from "@/lib/types";
import { cn } from "@/lib/utils";
import { adminInput, Drawer, DrawerBody, DrawerFooter, drawerFormClass, EmptyState, ErrorText, Field, GhostButton, PageHeader, PrimaryButton, Segmented, Spinner } from "./ui";

// Admin → Mock exams: registrations (approve → mock account), mock dates & marks, notices. See lib/mock.ts.

const shortDate = (d: Date | null) => (d ? d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "");
const isoDate = (iso: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(iso) ? new Date(`${iso}T00:00:00`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" }) : "No date yet";

function useCollection<T>(path: string, normalize: (id: string, raw: Record<string, unknown>) => T) {
  const [list, setList] = useState<T[] | null>(null);
  const [error, setError] = useState("");
  useEffect(
    () =>
      onSnapshot(
        collection(db(), path),
        (snap) => setList(snap.docs.map((d) => normalize(d.id, d.data()))),
        (err) => {
          console.error(`[mock-admin] ${path}`, err);
          setError("Couldn't load — check that the Firestore rules are deployed.");
          setList([]);
        },
      ),
    [path, normalize],
  );
  return { list, error };
}

async function idToken() {
  const token = await auth().currentUser?.getIdToken();
  if (!token) throw new Error("Please sign in again.");
  return token;
}

const classOptions = ["all", ...classLevels] as const;
type ClassFilter = (typeof classOptions)[number];
const sessionOptions = ["all", ...mockSessions];

function Badge({ children, tone = "soft" }: { children: ReactNode; tone?: "soft" | "green" | "ember" | "gold" }) {
  const tones = { soft: "bg-paper-2 text-ink-soft", green: "bg-forest/15 text-forest", ember: "bg-ember/15 text-ember", gold: "bg-gold/20 text-gold" };
  return <span className={cn("inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium", tones[tone])}>{children}</span>;
}

// ═════════════════════════════════════════════════════════════════════
// Registrations
// ═════════════════════════════════════════════════════════════════════

type RegTab = "pending" | "approved" | "rejected" | "all";

export function MockRegistrationsManager() {
  const regs = useCollection("mockRegistrations", normalizeMockRegistration);
  const students = useCollection("mockStudents", normalizeMockStudent);
  const [tab, setTab] = useState<RegTab>("pending");
  const [cls, setCls] = useState<ClassFilter>("all");
  const [session, setSession] = useState("all");
  const [search, setSearch] = useState("");
  const [reviewing, setReviewing] = useState<MockRegistration | null>(null);
  const [editing, setEditing] = useState<MockStudent | null>(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  const regById = useMemo(() => new Map((regs.list ?? []).map((r) => [r.id, r])), [regs.list]);
  const match = (r: { name: string; phone: string; parentName: string; parentPhone: string; classLevel: string; session: string }) => {
    const q = search.trim().toLowerCase();
    return (
      (cls === "all" || r.classLevel === cls) &&
      (session === "all" || r.session === session) &&
      (!q || [r.name, r.phone, r.parentName, r.parentPhone].some((v) => v.toLowerCase().includes(q)))
    );
  };

  if (!regs.list || !students.list) return <Spinner />;

  const counts = {
    pending: regs.list.filter((r) => r.status === "pending").length,
    approved: students.list.length,
    rejected: regs.list.filter((r) => r.status === "rejected").length,
    all: regs.list.length,
  };
  const shownRegs = regs.list
    .filter((r) => (tab === "all" ? true : r.status === tab) && match(r))
    .sort((a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0));
  const shownStudents = students.list.filter(match).sort((a, b) => a.name.localeCompare(b.name));

  async function decide(r: MockRegistration, decision: "approved" | "rejected" | "pending", edits: MockEdits = {}) {
    setBusy(r.id);
    setError("");
    try {
      const res = await decideMockRegistration(await idToken(), r.id, decision, edits);
      return res.ok ? "" : res.error;
    } catch (err) {
      return (err as Error).message || "Couldn't save — please try again.";
    } finally {
      setBusy("");
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Mock registrations"
        description={`Students who registered on /mock-registration for the ${TOTAL_MOCKS} mock exams. Approving creates their mock account — they sign in with their mobile number and their parent's mobile number.`}
      />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {mockOptions.map((o) => (
          <div key={o} className="rounded-2xl border border-line p-4">
            <p className="text-xs text-ink-soft">{mockOptionInfo[o].short}</p>
            <p className="mt-1 text-2xl font-semibold">{students.list!.filter((s) => s.option === o).length}</p>
          </div>
        ))}
        <div className="rounded-2xl border border-line p-4">
          <p className="text-xs text-ink-soft">Waiting for approval</p>
          <p className={cn("mt-1 text-2xl font-semibold", counts.pending > 0 && "text-ember")}>{counts.pending}</p>
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {(["pending", "approved", "rejected", "all"] as RegTab[]).map((t) => (
          <button
            key={t}
            type="button"
            aria-pressed={tab === t}
            onClick={() => setTab(t)}
            className={cn("rounded-full border px-3.5 py-2 text-sm capitalize transition-colors", tab === t ? "border-ink bg-ink text-paper" : "border-line hover:border-ink")}
          >
            {t === "approved" ? "Approved students" : t === "all" ? "All registrations" : t} <span className="opacity-60">{counts[t]}</span>
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        <label className="relative block w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-faint" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name or phone" className={cn(adminInput, "pl-10")} />
        </label>
        <Segmented options={classOptions} value={cls} onChange={setCls} render={(c) => (c === "all" ? "All classes" : `Class ${c}`)} />
        <Segmented options={sessionOptions} value={session} onChange={setSession} render={(s) => (s === "all" ? "All sessions" : s)} />
      </div>

      <ErrorText message={error || regs.error || students.error} />

      {tab === "approved" ? (
        shownStudents.length === 0 ? (
          <EmptyState icon={<ClipboardPen className="size-6" />} title="No mock students yet" body="Approve a registration and the student shows up here." />
        ) : (
          <div className="grid gap-3">
            {shownStudents.map((s) => {
              const reg = regById.get(s.id);
              const text = mockWelcomeMessage(s, site.url);
              return (
                <Card key={s.id} person={s} extra={s.status === "disabled" ? <Badge tone="ember">Disabled</Badge> : <Badge tone="green">Active</Badge>}>
                  <a
                    href={waLink(s.phone, text)}
                    target="_blank"
                    rel="noreferrer"
                    onClick={() => reg && updateDoc(doc(db(), "mockRegistrations", s.id), { welcomedAt: serverTimestamp() }).catch(() => {})}
                    className="inline-flex items-center gap-1.5 rounded-full border border-line px-3.5 py-2 text-sm hover:border-ink"
                  >
                    <MessageCircle className="size-4" /> {reg?.welcomedAt ? "Sent ✓ — again" : "Send sign-in details"}
                  </a>
                  <a href={waLink(s.parentPhone, text)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-full border border-line px-3.5 py-2 text-sm hover:border-ink">
                    <MessageCircle className="size-4" /> Parent
                  </a>
                  <GhostButton onClick={() => setEditing(s)} className="py-2">
                    <Pencil className="size-4" /> Edit
                  </GhostButton>
                </Card>
              );
            })}
          </div>
        )
      ) : shownRegs.length === 0 ? (
        <EmptyState icon={<ClipboardPen className="size-6" />} title={tab === "pending" ? "Nothing waiting" : "No registrations"} body="New mock exam registrations from the website appear here." />
      ) : (
        <div className="grid gap-3">
          {shownRegs.map((r) => (
            <Card
              key={r.id}
              person={r}
              extra={
                <>
                  <Badge tone={r.status === "approved" ? "green" : r.status === "rejected" ? "ember" : "gold"}>{r.status === "pending" ? "Pending" : r.status === "approved" ? "Approved" : "Rejected"}</Badge>
                  <span className="text-xs text-ink-faint">Registered {shortDate(r.createdAt)}</span>
                </>
              }
              note={r.note}
            >
              {r.status === "pending" && (
                <>
                  <PrimaryButton onClick={() => decide(r, "approved").then(setError)} loading={busy === r.id} className="py-2">
                    <Check className="size-4" /> Approve
                  </PrimaryButton>
                  <GhostButton onClick={() => setReviewing(r)} className="py-2">
                    <Pencil className="size-4" /> Review
                  </GhostButton>
                </>
              )}
              {r.status === "rejected" && (
                <GhostButton onClick={() => setReviewing(r)} className="py-2">
                  Review
                </GhostButton>
              )}
              <a href={waLink(r.phone)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-full border border-line px-3.5 py-2 text-sm hover:border-ink">
                <MessageCircle className="size-4" /> WhatsApp
              </a>
            </Card>
          ))}
        </div>
      )}

      <PersonDrawer
        key={reviewing?.id ?? editing?.id ?? "none"}
        open={Boolean(reviewing || editing)}
        title={reviewing ? "Review registration" : "Edit mock student"}
        person={reviewing ?? editing}
        isStudent={Boolean(editing)}
        onClose={() => {
          setReviewing(null);
          setEditing(null);
        }}
        onSave={async (edits, action) => {
          if (reviewing) return decide(reviewing, action === "approve" ? "approved" : action === "reject" ? "rejected" : "pending", edits);
          if (editing) {
            const res = await updateMockStudent(await idToken(), editing.id, edits);
            return res.ok ? "" : res.error;
          }
          return "";
        }}
      />
    </div>
  );
}

type Person = Pick<MockStudent, "name" | "phone" | "parentName" | "parentPhone" | "classLevel" | "session" | "option">;

function Card({ person: p, extra, note, children }: { person: Person; extra?: ReactNode; note?: string; children?: ReactNode }) {
  return (
    <article className="flex flex-col gap-4 rounded-3xl border border-line p-5 lg:flex-row lg:items-center">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="font-display text-xl">{p.name}</h3>
          {extra}
        </div>
        <p className="mt-1 text-sm text-ink-soft">
          {p.classLevel ? `Class ${p.classLevel}` : "No class"} · {p.session || "No session"} · <span className="text-ink">{mockOptionInfo[p.option].short}</span>
        </p>
        <p className="mt-1 text-sm text-ink-soft">
          Student <span className="tabular-nums text-ink">{p.phone}</span> · Parent {p.parentName} <span className="tabular-nums text-ink">{p.parentPhone}</span>
        </p>
        {note && <p className="mt-1 text-sm text-ember">Note: {note}</p>}
      </div>
      {children && <div className="flex shrink-0 flex-wrap gap-2">{children}</div>}
    </article>
  );
}

function PersonDrawer({
  open,
  title,
  person,
  isStudent,
  onClose,
  onSave,
}: {
  open: boolean;
  title: string;
  person: (Person & { note?: string; status?: string }) | null;
  isStudent: boolean;
  onClose: () => void;
  /** Returns "" on success, else the error to show. */
  onSave: (edits: MockEdits & { status?: "active" | "disabled" }, action: "approve" | "reject" | "save") => Promise<string>;
}) {
  const [f, setF] = useState(() => ({
    name: person?.name ?? "",
    phone: person?.phone ?? "",
    parentName: person?.parentName ?? "",
    parentPhone: person?.parentPhone ?? "",
    classLevel: (person?.classLevel ?? "") as ClassLevel | "",
    session: person?.session ?? "",
    option: (person?.option ?? "per-mock") as MockOption,
    note: person?.note ?? "",
    status: (person?.status === "disabled" ? "disabled" : "active") as "active" | "disabled",
  }));
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));

  async function run(action: "approve" | "reject" | "save") {
    setBusy(action);
    setError("");
    const { status, ...rest } = f;
    const err = await onSave(isStudent ? { ...rest, status } : rest, action).catch((e: Error) => e.message || "Couldn't save.");
    setBusy("");
    if (err) return setError(err);
    onClose();
  }

  const submit = (e: FormEvent) => {
    e.preventDefault();
    run(isStudent ? "save" : "approve");
  };

  return (
    <Drawer open={open} title={title} onClose={onClose}>
      <form onSubmit={submit} className={drawerFormClass}>
        <DrawerBody>
          <Field label="Student's name">
            <input value={f.name} onChange={(e) => set("name", e.target.value)} className={adminInput} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Student's mobile" hint="Username">
              <input value={f.phone} onChange={(e) => set("phone", e.target.value)} className={adminInput} inputMode="tel" />
            </Field>
            <Field label="Parent's mobile" hint="Password">
              <input value={f.parentPhone} onChange={(e) => set("parentPhone", e.target.value)} className={adminInput} inputMode="tel" />
            </Field>
          </div>
          <Field label="Parent's / guardian's name">
            <input value={f.parentName} onChange={(e) => set("parentName", e.target.value)} className={adminInput} />
          </Field>
          <Field label="Class">
            <Segmented options={classLevels} value={f.classLevel as ClassLevel} onChange={(v) => set("classLevel", v)} render={(c) => `Class ${c}`} />
          </Field>
          <Field label="Exam session">
            <Segmented options={mockSessions} value={f.session} onChange={(v) => set("session", v)} />
          </Field>
          <Field label="Package">
            <Segmented options={mockOptions} value={f.option} onChange={(v) => set("option", v)} render={(o) => mockOptionInfo[o].short} />
          </Field>
          {isStudent ? (
            <Field label="Account" hint="Disabled students can't sign in">
              <Segmented options={["active", "disabled"] as const} value={f.status} onChange={(v) => set("status", v)} render={(s) => (s === "active" ? "Active" : "Disabled")} />
            </Field>
          ) : (
            <Field label="Note" hint="Shown to the student if you reject">
              <textarea value={f.note} onChange={(e) => set("note", e.target.value)} rows={3} className={adminInput} />
            </Field>
          )}
          {isStudent && <p className="text-xs text-ink-soft">Changing either mobile number or disabling the account signs the student out everywhere.</p>}
          <ErrorText message={error} />
        </DrawerBody>
        <DrawerFooter>
          {isStudent ? (
            <PrimaryButton type="submit" loading={busy === "save"}>
              Save
            </PrimaryButton>
          ) : (
            <>
              {person?.status !== "rejected" && (
                <GhostButton onClick={() => run("reject")} className="text-ember">
                  <X className="size-4" /> Reject
                </GhostButton>
              )}
              {person?.status === "rejected" && <GhostButton onClick={() => run("save")}>Move back to pending</GhostButton>}
              <PrimaryButton type="submit" loading={busy === "approve"}>
                <Check className="size-4" /> Approve
              </PrimaryButton>
            </>
          )}
        </DrawerFooter>
      </form>
    </Drawer>
  );
}

// ═════════════════════════════════════════════════════════════════════
// Mock dates & marks
// ═════════════════════════════════════════════════════════════════════

type ExamForm = { number: string; title: string; paper: string; date: string; start: string; end: string; venue: string; maxMarks: string; notes: string };

export function MockExamsManager() {
  const exams = useCollection("mockExams", normalizeMockExam);
  const students = useCollection("mockStudents", normalizeMockStudent);
  const [cls, setCls] = useState<ClassLevel>("10");
  const [session, setSession] = useState(mockSessions[0]);
  const [editing, setEditing] = useState<MockExam | "new" | null>(null);
  const [marking, setMarking] = useState<MockExam | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  if (!exams.list || !students.list) return <Spinner />;

  const list = exams.list.filter((e) => e.classLevel === cls && e.session === session).sort(byMockDate);
  const roster = students.list.filter((s) => s.classLevel === cls && s.session === session && s.status === "active").sort((a, b) => a.name.localeCompare(b.name));

  async function createSeries() {
    setBusy(true);
    setError("");
    try {
      const wb = writeBatch(db());
      const have = new Set(list.map((e) => e.number));
      for (let n = 1; n <= TOTAL_MOCKS; n++) {
        if (have.has(n)) continue;
        wb.set(doc(collection(db(), "mockExams")), {
          number: n, title: `Mock ${n}`, paper: "", classLevel: cls, session, date: "", start: "", end: "", venue: "", maxMarks: 100, notes: "",
          marks: {}, published: false, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
        });
      }
      await wb.commit();
    } catch (err) {
      console.error(err);
      setError("Couldn't create the mocks — please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function togglePublish(e: MockExam) {
    setError("");
    await updateDoc(doc(db(), "mockExams", e.id), { published: !e.published, updatedAt: serverTimestamp() }).catch(() => setError("Couldn't save — please try again."));
  }

  async function remove(e: MockExam) {
    if (!window.confirm(`Delete ${mockTitle(e)} and any marks entered for it? This can't be undone.`)) return;
    await deleteDoc(doc(db(), "mockExams", e.id)).catch(() => setError("Couldn't delete — please try again."));
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Mock dates & marks"
        description="Set the date, time and venue of each mock for a class and session, enter marks, then publish the results to those students' mock dashboards."
        actions={
          <PrimaryButton onClick={() => setEditing("new")}>
            <Plus className="size-4" /> Add mock
          </PrimaryButton>
        }
      />
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <Segmented options={classLevels} value={cls} onChange={setCls} render={(c) => `Class ${c}`} />
        <Segmented options={mockSessions} value={session} onChange={setSession} />
      </div>
      <p className="text-sm text-ink-soft">
        {mockClassLabels[cls]} · {session}: <strong className="font-medium text-ink">{list.length}</strong> of {TOTAL_MOCKS} mocks set up ·{" "}
        <strong className="font-medium text-ink">{roster.length}</strong> active mock student{roster.length === 1 ? "" : "s"}
      </p>
      <ErrorText message={error || exams.error || students.error} />

      {list.length === 0 ? (
        <EmptyState
          icon={<CalendarCheck className="size-6" />}
          title="No mocks for this class and session yet"
          body={`Create all ${TOTAL_MOCKS} mocks at once and fill in the dates as you fix them, or add them one at a time.`}
          action={
            <PrimaryButton onClick={createSeries} loading={busy}>
              Create Mock 1–{TOTAL_MOCKS}
            </PrimaryButton>
          }
        />
      ) : (
        <div className="grid gap-3">
          {list.map((e) => {
            const entered = roster.filter((s) => e.marks[s.id] !== undefined).length;
            return (
              <article key={e.id} className="flex flex-col gap-4 rounded-3xl border border-line p-5 lg:flex-row lg:items-center">
                <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-paper-2 font-display text-lg">{e.number || "–"}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-display text-xl">{mockTitle(e)}</h3>
                    {e.published ? <Badge tone="green">Results published</Badge> : <Badge>Results hidden</Badge>}
                  </div>
                  <p className="mt-1 text-sm text-ink-soft">
                    {[e.paper, isoDate(e.date), e.start ? (e.end ? formatTimeRange(e.start, e.end) : formatTime(e.start)) : "", e.venue].filter(Boolean).join(" · ")}
                  </p>
                  <p className="mt-1 text-xs text-ink-faint">
                    Marks entered for {entered} / {roster.length} · out of {e.maxMarks}
                  </p>
                </div>
                <div className="flex shrink-0 flex-wrap gap-2">
                  <PrimaryButton onClick={() => setMarking(e)} className="py-2">
                    Marks
                  </PrimaryButton>
                  <GhostButton onClick={() => togglePublish(e)} className="py-2">
                    {e.published ? "Unpublish" : "Publish results"}
                  </GhostButton>
                  <GhostButton onClick={() => setEditing(e)} className="py-2">
                    <Pencil className="size-4" /> Edit
                  </GhostButton>
                  <button type="button" onClick={() => remove(e)} aria-label={`Delete ${mockTitle(e)}`} className="grid size-10 place-items-center rounded-full border border-line text-ink-soft hover:border-ember hover:text-ember">
                    <Trash2 className="size-4" />
                  </button>
                </div>
              </article>
            );
          })}
          {list.length < TOTAL_MOCKS && (
            <div className="flex justify-center">
              <GhostButton onClick={createSeries}>Add the missing mocks (up to {TOTAL_MOCKS})</GhostButton>
            </div>
          )}
        </div>
      )}

      <ExamDrawer
        key={editing === "new" ? "new" : editing?.id ?? "none"}
        exam={editing}
        nextNumber={Math.max(0, ...list.map((e) => e.number)) + 1}
        classLevel={cls}
        session={session}
        onClose={() => setEditing(null)}
      />
      <MarksDrawer key={marking?.id ?? "none"} exam={marking ? (exams.list.find((e) => e.id === marking.id) ?? marking) : null} roster={roster} onClose={() => setMarking(null)} />
    </div>
  );
}

function ExamDrawer({ exam, nextNumber, classLevel, session, onClose }: { exam: MockExam | "new" | null; nextNumber: number; classLevel: ClassLevel; session: string; onClose: () => void }) {
  const e = exam && exam !== "new" ? exam : null;
  const [f, setF] = useState<ExamForm>(() => ({
    number: String(e?.number ?? nextNumber),
    title: e?.title ?? `Mock ${nextNumber}`,
    paper: e?.paper ?? "",
    date: e?.date ?? "",
    start: e?.start ?? "",
    end: e?.end ?? "",
    venue: e?.venue ?? "",
    maxMarks: String(e?.maxMarks ?? 100),
    notes: e?.notes ?? "",
  }));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const set = (k: keyof ExamForm) => (ev: { target: { value: string } }) => setF((x) => ({ ...x, [k]: ev.target.value }));

  async function save(ev: FormEvent) {
    ev.preventDefault();
    const number = Number(f.number);
    const maxMarks = Number(f.maxMarks);
    if (!Number.isInteger(number) || number < 1 || number > 99) return setError("Mock number should be 1–99.");
    if (!Number.isFinite(maxMarks) || maxMarks <= 0 || maxMarks > 500) return setError("Total marks should be between 1 and 500.");
    if (f.start && f.end && f.end <= f.start) return setError("The end time should be after the start time.");
    setBusy(true);
    setError("");
    const data = {
      number, title: f.title.trim() || `Mock ${number}`, paper: f.paper.trim(), date: f.date, start: f.start, end: f.end,
      venue: f.venue.trim(), maxMarks, notes: f.notes.trim(), updatedAt: serverTimestamp(),
    };
    try {
      if (e) await updateDoc(doc(db(), "mockExams", e.id), data);
      else await addDoc(collection(db(), "mockExams"), { ...data, classLevel, session, marks: {}, published: false, createdAt: serverTimestamp() });
      onClose();
    } catch (err) {
      console.error(err);
      setError("Couldn't save — please try again.");
      setBusy(false);
    }
  }

  return (
    <Drawer open={Boolean(exam)} title={e ? `Edit ${mockTitle(e)}` : "Add a mock"} onClose={onClose}>
      <form onSubmit={save} className={drawerFormClass}>
        <DrawerBody>
          <p className="text-sm text-ink-soft">
            For {mockClassLabels[e?.classLevel || classLevel]} · {e?.session || session}
          </p>
          <div className="grid gap-4 sm:grid-cols-[6rem_1fr]">
            <Field label="No.">
              <input value={f.number} onChange={set("number")} inputMode="numeric" className={adminInput} />
            </Field>
            <Field label="Title">
              <input value={f.title} onChange={set("title")} className={adminInput} placeholder="Mock 1" />
            </Field>
          </div>
          <Field label="Paper" hint="Optional">
            <input value={f.paper} onChange={set("paper")} className={adminInput} placeholder="Paper 1 — Computer systems" />
          </Field>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Date">
              <input type="date" value={f.date} onChange={set("date")} className={adminInput} />
            </Field>
            <Field label="Starts">
              <input type="time" value={f.start} onChange={set("start")} className={adminInput} />
            </Field>
            <Field label="Ends">
              <input type="time" value={f.end} onChange={set("end")} className={adminInput} />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-[1fr_8rem]">
            <Field label="Venue">
              <input value={f.venue} onChange={set("venue")} className={adminInput} placeholder="Mirpur Academia" />
            </Field>
            <Field label="Total marks">
              <input value={f.maxMarks} onChange={set("maxMarks")} inputMode="numeric" className={adminInput} />
            </Field>
          </div>
          <Field label="Notes for students" hint="Optional">
            <textarea value={f.notes} onChange={set("notes")} rows={3} className={adminInput} placeholder="Bring a calculator and black pen." />
          </Field>
          <ErrorText message={error} />
        </DrawerBody>
        <DrawerFooter>
          <GhostButton onClick={onClose}>Cancel</GhostButton>
          <PrimaryButton type="submit" loading={busy}>
            Save
          </PrimaryButton>
        </DrawerFooter>
      </form>
    </Drawer>
  );
}

function MarksDrawer({ exam, roster, onClose }: { exam: MockExam | null; roster: MockStudent[]; onClose: () => void }) {
  const [marks, setMarks] = useState<Record<string, string>>(() =>
    Object.fromEntries(roster.map((s) => [s.id, exam?.marks[s.id] === undefined ? "" : String(exam.marks[s.id])])),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save(publish: boolean | null) {
    if (!exam) return;
    const out: Record<string, MockMark> = { ...exam.marks };
    for (const s of roster) {
      const v = (marks[s.id] ?? "").trim();
      if (!v) delete out[s.id];
      else if (v === "absent") out[s.id] = "absent";
      else {
        const n = Number(v);
        if (!Number.isFinite(n) || n < 0 || n > exam.maxMarks) return setError(`${s.name}: the mark should be between 0 and ${exam.maxMarks}.`);
        out[s.id] = n;
      }
    }
    setBusy(true);
    setError("");
    try {
      await updateDoc(doc(db(), "mockExams", exam.id), { marks: out, ...(publish === null ? {} : { published: publish }), updatedAt: serverTimestamp() });
      onClose();
    } catch (err) {
      console.error(err);
      setError("Couldn't save — please try again.");
      setBusy(false);
    }
  }

  return (
    <Drawer open={Boolean(exam)} title={exam ? `Marks — ${mockTitle(exam)}` : "Marks"} onClose={onClose}>
      <div className={drawerFormClass}>
        <DrawerBody>
          <p className="text-sm text-ink-soft">
            Out of {exam?.maxMarks}. Leave blank if not marked yet. {exam?.published ? "Results are published — students see changes straight away." : "Students see marks only after you publish."}
          </p>
          {roster.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-line p-5 text-sm text-ink-soft">No approved mock students in this class and session yet.</p>
          ) : (
            <ul className="divide-y divide-line">
              {roster.map((s) => {
                const v = marks[s.id] ?? "";
                const absent = v === "absent";
                return (
                  <li key={s.id} className="flex items-center gap-3 py-2.5">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{s.name}</span>
                      <span className="block text-xs text-ink-faint">{s.phone}</span>
                    </span>
                    <input
                      aria-label={`Mark for ${s.name}`}
                      value={absent ? "" : v}
                      disabled={absent}
                      onChange={(e) => setMarks((m) => ({ ...m, [s.id]: e.target.value }))}
                      inputMode="decimal"
                      placeholder={absent ? "Absent" : "—"}
                      className={cn(adminInput, "w-24 text-right tabular-nums")}
                    />
                    <button
                      type="button"
                      aria-pressed={absent}
                      onClick={() => setMarks((m) => ({ ...m, [s.id]: absent ? "" : "absent" }))}
                      className={cn("rounded-full border px-3 py-2 text-xs", absent ? "border-ember bg-ember/10 text-ember" : "border-line text-ink-soft hover:border-ink")}
                    >
                      Absent
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          <ErrorText message={error} />
        </DrawerBody>
        <DrawerFooter>
          <GhostButton onClick={() => save(null)}>Save</GhostButton>
          {!exam?.published && (
            <PrimaryButton onClick={() => save(true)} loading={busy}>
              Save & publish
            </PrimaryButton>
          )}
          {exam?.published && (
            <PrimaryButton onClick={() => save(null)} loading={busy}>
              Save
            </PrimaryButton>
          )}
        </DrawerFooter>
      </div>
    </Drawer>
  );
}

// ═════════════════════════════════════════════════════════════════════
// Notices
// ═════════════════════════════════════════════════════════════════════

const audienceText = (a: Pick<MockAnnouncement, "classLevels" | "session">) =>
  `${a.classLevels.length ? a.classLevels.map((c) => `Class ${c}`).join(", ") : "All classes"} · ${a.session || "All sessions"}`;

export function MockNoticesManager() {
  const notices = useCollection("mockAnnouncements", normalizeMockAnnouncement);
  const [editing, setEditing] = useState<MockAnnouncement | "new" | null>(null);
  const [error, setError] = useState("");

  if (!notices.list) return <Spinner />;
  const list = [...notices.list].sort(byPinnedNewest);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Mock notices"
        description="Announcements that only mock exam students see, on their mock dashboard. Pick the classes (none = every class) and the session."
        actions={
          <PrimaryButton onClick={() => setEditing("new")}>
            <Plus className="size-4" /> New notice
          </PrimaryButton>
        }
      />
      <ErrorText message={error || notices.error} />
      {list.length === 0 ? (
        <EmptyState icon={<BellRing className="size-6" />} title="No notices yet" body="Post a notice — exam rules, a changed date, when results come out." />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {list.map((n) => (
            <div key={n.id} className="space-y-2">
              <NoticeCard notice={n} audience={audienceText(n)} />
              <div className="flex flex-wrap items-center gap-2 px-1">
                {n.published ? <Badge tone="green">Published</Badge> : <Badge>Draft</Badge>}
                <span className="flex-1" />
                <GhostButton onClick={() => setEditing(n)} className="py-1.5">
                  <Pencil className="size-3.5" /> Edit
                </GhostButton>
                <GhostButton
                  onClick={() => {
                    if (window.confirm(`Delete “${n.title}”?`)) deleteDoc(doc(db(), "mockAnnouncements", n.id)).catch(() => setError("Couldn't delete — please try again."));
                  }}
                  className="py-1.5 hover:border-ember hover:text-ember"
                >
                  <Trash2 className="size-3.5" /> Delete
                </GhostButton>
              </div>
            </div>
          ))}
        </div>
      )}
      <NoticeDrawer key={editing === "new" ? "new" : editing?.id ?? "none"} notice={editing} onClose={() => setEditing(null)} />
    </div>
  );
}

function NoticeDrawer({ notice, onClose }: { notice: MockAnnouncement | "new" | null; onClose: () => void }) {
  const n = notice && notice !== "new" ? notice : null;
  const [f, setF] = useState(() => ({
    title: n?.title ?? "",
    body: n?.body ?? "",
    classLevels: n?.classLevels ?? ([] as ClassLevel[]),
    session: n?.session ?? "",
    pinned: n?.pinned ?? false,
  }));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save(published: boolean) {
    if (f.title.trim().length < 2) return setError("Add a title.");
    setBusy(true);
    setError("");
    const data = { title: f.title.trim(), body: f.body.trim(), classLevels: f.classLevels, session: f.session, pinned: f.pinned, published, updatedAt: serverTimestamp() };
    try {
      if (n) await updateDoc(doc(db(), "mockAnnouncements", n.id), { ...data, ...(published && !n.published ? { createdAt: serverTimestamp() } : {}) });
      else await addDoc(collection(db(), "mockAnnouncements"), { ...data, createdAt: serverTimestamp() });
      onClose();
    } catch (err) {
      console.error(err);
      setError("Couldn't save — please try again.");
      setBusy(false);
    }
  }

  const toggleClass = (c: ClassLevel) =>
    setF((x) => ({ ...x, classLevels: x.classLevels.includes(c) ? x.classLevels.filter((v) => v !== c) : [...x.classLevels, c].sort() }));

  return (
    <Drawer open={Boolean(notice)} title={n ? "Edit notice" : "New notice"} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save(true);
        }}
        className={drawerFormClass}
      >
        <DrawerBody>
          <Field label="Title">
            <input value={f.title} onChange={(e) => setF((x) => ({ ...x, title: e.target.value }))} className={adminInput} placeholder="Mock 3 moved to Saturday" />
          </Field>
          <Field label="Message">
            <textarea value={f.body} onChange={(e) => setF((x) => ({ ...x, body: e.target.value }))} rows={6} className={adminInput} />
          </Field>
          <div>
            <p className="mb-1.5 text-sm font-medium">Classes <span className="font-normal text-ink-faint">— none ticked = all classes</span></p>
            <div className="flex flex-wrap gap-1.5">
              {classLevels.map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-pressed={f.classLevels.includes(c)}
                  onClick={() => toggleClass(c)}
                  className={cn("rounded-full border px-3.5 py-2 text-sm", f.classLevels.includes(c) ? "border-ink bg-ink text-paper" : "border-line hover:border-ink")}
                >
                  Class {c}
                </button>
              ))}
            </div>
          </div>
          <Field label="Exam session">
            <Segmented options={["", ...mockSessions]} value={f.session} onChange={(v) => setF((x) => ({ ...x, session: v }))} render={(s) => s || "All sessions"} />
          </Field>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={f.pinned} onChange={(e) => setF((x) => ({ ...x, pinned: e.target.checked }))} className="size-4 accent-[var(--color-forest)]" />
            Pin to the top
          </label>
          <div>
            <p className="mb-2 text-sm font-medium">Preview</p>
            <NoticeCard notice={{ title: f.title, body: f.body, pinned: f.pinned, createdAt: n?.createdAt ?? new Date() }} audience={audienceText(f)} />
          </div>
          <ErrorText message={error} />
        </DrawerBody>
        <DrawerFooter>
          <GhostButton onClick={() => save(false)}>Save as draft</GhostButton>
          <PrimaryButton type="submit" loading={busy}>
            Publish
          </PrimaryButton>
        </DrawerFooter>
      </form>
    </Drawer>
  );
}
