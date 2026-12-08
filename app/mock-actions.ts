"use server";

import { createHash } from "node:crypto";
import { FieldValue } from "firebase-admin/firestore";
import { after } from "next/server";
import { classLevels } from "@/lib/coaching";
import {
  byMockDate,
  byPinnedNewest,
  mockNoticeReaches,
  mockOptions,
  mockSessions,
  normalizeMockAnnouncement,
  normalizeMockExam,
  type MockAnnouncement,
  type MockMark,
  type MockOption,
  type MockStudent,
} from "@/lib/mock";
import { phoneKey } from "@/lib/phone";
import type { ClassLevel } from "@/lib/types";
import { adminDb, isCredentialError } from "@/lib/server/firebase-admin";
import { currentMockStudent, mockStudentDoc } from "@/lib/server/mock-students";
import { requireAdmin } from "@/lib/server/require-admin";
import { MOCK_PREFIX, setSession } from "@/lib/server/session";
import { notifyAdmins } from "@/lib/server/webpush";

// Mock exam registration, sign-in and the mock student's dashboard data (see lib/mock.ts).
// Every function re-checks its caller — Server Functions are reachable by direct POST.

export type MockResult = { ok: true } | { ok: false; error: string };

export type MockRegistrationInput = {
  name: string;
  phone: string;
  parentName: string;
  parentPhone: string;
  classLevel: ClassLevel | "";
  session: string;
  option: MockOption | "";
};

export type MockSignInResult =
  | { status: "ok" }
  | { status: "rejected"; note: string }
  | { status: "pending" | "invalid" | "locked" | "unavailable" };

const setupError = "The website's server isn't connected to Firebase yet. (Admin: add service-account.json — see setup notes.)";

function fail(err: unknown): { ok: false; error: string } {
  if (isCredentialError(err)) return { ok: false, error: setupError };
  console.error("[mock-actions]", err);
  return { ok: false, error: "Something went wrong. Please try again." };
}

/** Shared checks for the student's details (registration and the admin's edits). */
function detailsError(d: Omit<MockRegistrationInput, "option">): string {
  const name = String(d.name ?? "").trim();
  const parentName = String(d.parentName ?? "").trim();
  const key = phoneKey(String(d.phone ?? ""));
  const parentKey = phoneKey(String(d.parentPhone ?? ""));
  if (name.length < 2 || name.length > 100) return "Enter the student's full name.";
  if (!key) return "Enter the student's mobile number, e.g. 01712345678.";
  if (parentName.length < 2 || parentName.length > 100) return "Enter the parent's or guardian's name.";
  if (!parentKey) return "Enter the parent's or guardian's mobile number, e.g. 01712345678.";
  if (parentKey === key) return "The parent's mobile number must be different from the student's.";
  if (!classLevels.includes(d.classLevel as ClassLevel)) return "Choose the class.";
  if (!mockSessions.includes(String(d.session))) return "Choose the exam session.";
  return "";
}

// ── Brute-force protection (same scheme as student sign-in) ─────────
const MAX_FAILS = 5;
const LOCK_MS = 10 * 60 * 1000;
const attemptDoc = (id: string) => adminDb().doc(`loginAttempts/${createHash("sha256").update(`mock:${id}`).digest("hex")}`);

async function isLocked(id: string) {
  const snap = await attemptDoc(id).get();
  return snap.exists && (snap.get("until") ?? 0) > Date.now();
}

async function recordFailure(id: string) {
  const ref = attemptDoc(id);
  await adminDb().runTransaction(async (t) => {
    const snap = await t.get(ref);
    const now = Date.now();
    const until = snap.exists ? (snap.get("until") ?? 0) : 0;
    const restart = !snap.exists || (until > 0 && until <= now) || now - (snap.get("last") ?? 0) > LOCK_MS;
    const count = (restart ? 0 : (snap.get("count") ?? 0)) + 1;
    t.set(ref, { count, last: now, until: count >= MAX_FAILS ? now + LOCK_MS : 0 });
  });
}

// ── Public: registration ────────────────────────────────────────────

export async function registerMockStudent(input: MockRegistrationInput): Promise<MockResult> {
  const problem = detailsError(input);
  if (problem) return { ok: false, error: problem };
  if (!mockOptions.includes(input.option as MockOption)) return { ok: false, error: "Choose one of the three options." };

  const name = String(input.name).trim();
  const phone = String(input.phone).trim();
  const parentName = String(input.parentName).trim();
  const parentPhone = String(input.parentPhone).trim();
  const key = phoneKey(phone);

  try {
    const db = adminDb();
    const [account, open] = await Promise.all([
      db.collection("mockStudents").where("phoneKey", "==", key).limit(1).get(),
      db.collection("mockRegistrations").where("phoneKey", "==", key).get(),
    ]);
    if (!account.empty) return { ok: false, error: "This mobile number is already registered for the mocks — please sign in." };
    if (open.docs.some((d) => d.get("status") === "pending")) {
      return { ok: false, error: "You've already registered with this number — the admin will confirm your registration soon." };
    }

    await db.collection("mockRegistrations").add({
      name,
      phone,
      phoneKey: key,
      parentName,
      parentPhone,
      parentPhoneKey: phoneKey(parentPhone),
      classLevel: input.classLevel,
      session: input.session,
      option: input.option,
      status: "pending",
      note: "",
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });
    after(() =>
      notifyAdmins({
        title: `Mock registration from ${name.split(" ")[0]}`,
        body: `${name} · Class ${input.classLevel} · ${input.session}. Tap to approve.`,
        url: "/admin/mock-registrations",
        tag: "mock-registration",
      }),
    );
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}

// ── Public: sign in ─────────────────────────────────────────────────

/** Username = the student's mobile number, password = the parent's mobile number. */
export async function signInMockStudent(phoneInput: string, parentPhoneInput: string): Promise<MockSignInResult> {
  const key = phoneKey(String(phoneInput ?? ""));
  const parentKey = phoneKey(String(parentPhoneInput ?? ""));
  if (!key || !parentKey) return { status: "invalid" };

  try {
    const db = adminDb();
    if (await isLocked(key)) return { status: "locked" };
    const accounts = await db.collection("mockStudents").where("phoneKey", "==", key).limit(3).get();
    const match = accounts.docs.find((d) => d.get("parentPhoneKey") === parentKey);
    if (match) {
      if (match.get("status") === "disabled") return { status: "invalid" };
      await setSession(`${MOCK_PREFIX}${match.id}`, match.get("sessionVersion") ?? 1);
      await attemptDoc(key).delete().catch(() => {});
      return { status: "ok" };
    }
    if (accounts.empty) {
      const regs = await db.collection("mockRegistrations").where("phoneKey", "==", key).get();
      const reg = regs.docs
        .filter((d) => d.get("parentPhoneKey") === parentKey)
        .sort((a, b) => (b.get("createdAt")?.toMillis?.() ?? 0) - (a.get("createdAt")?.toMillis?.() ?? 0))[0];
      if (reg?.get("status") === "pending") return { status: "pending" };
      if (reg?.get("status") === "rejected") return { status: "rejected", note: String(reg.get("note") ?? "") };
    }
    await recordFailure(key);
    return { status: "invalid" };
  } catch (err) {
    if (isCredentialError(err)) return { status: "unavailable" };
    console.error("[mock-actions] signInMockStudent", err);
    return { status: "invalid" };
  }
}

/** Who is signed in as a mock student on this browser (null if nobody). */
export async function getSignedInMockStudent(): Promise<MockStudent | null> {
  try {
    return await currentMockStudent();
  } catch (err) {
    if (!isCredentialError(err)) console.error("[mock-actions] getSignedInMockStudent", err);
    return null;
  }
}

// ── Mock student: dashboard data ────────────────────────────────────

/** One mock as the student sees it: their own mark only, plus class average and highest once published. */
export type MyMockExam = {
  id: string;
  number: number;
  title: string;
  paper: string;
  date: string;
  start: string;
  end: string;
  venue: string;
  notes: string;
  maxMarks: number;
  published: boolean;
  /** null = not marked yet (or not published). */
  mark: MockMark | null;
  average: number | null;
  highest: number | null;
  sat: number;
};

export type MyMockData = { me: MockStudent; exams: MyMockExam[]; notices: MockAnnouncement[] };

export async function getMyMockData(): Promise<MyMockData | null> {
  const me = await currentMockStudent().catch(() => null);
  if (!me) return null;
  const db = adminDb();
  const [examSnap, noticeSnap] = await Promise.all([
    me.classLevel ? db.collection("mockExams").where("classLevel", "==", me.classLevel).get() : Promise.resolve(null),
    db.collection("mockAnnouncements").where("published", "==", true).get(),
  ]);
  const exams = (examSnap?.docs ?? [])
    .map((d) => normalizeMockExam(d.id, d.data()))
    .filter((e) => !e.session || e.session === me.session)
    .sort(byMockDate)
    .map((e): MyMockExam => {
      const scores = Object.values(e.marks).filter((m): m is number => typeof m === "number");
      const pub = e.published;
      return {
        id: e.id,
        number: e.number,
        title: e.title,
        paper: e.paper,
        date: e.date,
        start: e.start,
        end: e.end,
        venue: e.venue,
        notes: e.notes,
        maxMarks: e.maxMarks,
        published: pub,
        mark: pub ? (e.marks[me.id] ?? null) : null,
        average: pub && scores.length ? Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 10) / 10 : null,
        highest: pub && scores.length ? Math.max(...scores) : null,
        sat: pub ? scores.length : 0,
      };
    });
  const notices = noticeSnap.docs
    .map((d) => normalizeMockAnnouncement(d.id, d.data()))
    .filter((a) => mockNoticeReaches(a, me))
    .sort(byPinnedNewest);
  return { me, exams, notices };
}

// ── Admin: decide a registration ────────────────────────────────────

export type MockEdits = Partial<Omit<MockRegistrationInput, "option">> & { option?: MockOption; note?: string };

export async function decideMockRegistration(
  idToken: string,
  registrationId: string,
  decision: "approved" | "rejected" | "pending",
  edits: MockEdits = {},
): Promise<MockResult> {
  try {
    await requireAdmin(idToken);
  } catch (err) {
    return isCredentialError(err) ? { ok: false, error: setupError } : { ok: false, error: "Only admins can do this." };
  }

  try {
    const db = adminDb();
    const ref = db.doc(`mockRegistrations/${String(registrationId)}`);
    const snap = await ref.get();
    if (!snap.exists) return { ok: false, error: "This registration no longer exists." };
    const reg = snap.data()!;
    if (reg.status === "approved") return { ok: false, error: "This registration is already approved — edit the student in the Approved tab." };

    const merged = {
      name: String(edits.name ?? reg.name ?? "").trim(),
      phone: String(edits.phone ?? reg.phone ?? "").trim(),
      parentName: String(edits.parentName ?? reg.parentName ?? "").trim(),
      parentPhone: String(edits.parentPhone ?? reg.parentPhone ?? "").trim(),
      classLevel: (edits.classLevel ?? reg.classLevel ?? "") as ClassLevel | "",
      session: String(edits.session ?? reg.session ?? ""),
    };
    const option = mockOptions.includes(edits.option as MockOption) ? (edits.option as MockOption) : (reg.option as MockOption);
    const note = String(edits.note ?? reg.note ?? "").slice(0, 500);
    const problem = detailsError(merged);
    if (problem) return { ok: false, error: problem };

    const fields = {
      ...merged,
      phoneKey: phoneKey(merged.phone),
      parentPhoneKey: phoneKey(merged.parentPhone),
      option,
      note,
      updatedAt: FieldValue.serverTimestamp(),
    };

    if (decision !== "approved") {
      await ref.update({ ...fields, status: decision, decidedAt: decision === "pending" ? null : FieldValue.serverTimestamp() });
      return { ok: true };
    }

    const taken = await db.collection("mockStudents").where("phoneKey", "==", fields.phoneKey).limit(1).get();
    if (!taken.empty) return { ok: false, error: `${merged.phone} already belongs to a mock student account.` };

    const wb = db.batch();
    wb.set(mockStudentDoc(snap.id), {
      ...fields,
      status: "active",
      sessionVersion: 1,
      registrationId: snap.id,
      createdAt: FieldValue.serverTimestamp(),
    });
    wb.update(ref, { ...fields, status: "approved", decidedAt: FieldValue.serverTimestamp() });
    await wb.commit();
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}

/** Admin edits an approved mock student's details (keeps the keys used for sign-in in step). */
export async function updateMockStudent(idToken: string, studentId: string, edits: MockEdits & { status?: "active" | "disabled" }): Promise<MockResult> {
  try {
    await requireAdmin(idToken);
  } catch (err) {
    return isCredentialError(err) ? { ok: false, error: setupError } : { ok: false, error: "Only admins can do this." };
  }
  try {
    const db = adminDb();
    const ref = mockStudentDoc(String(studentId));
    const snap = await ref.get();
    if (!snap.exists) return { ok: false, error: "This student no longer exists." };
    const cur = snap.data()!;
    const merged = {
      name: String(edits.name ?? cur.name ?? "").trim(),
      phone: String(edits.phone ?? cur.phone ?? "").trim(),
      parentName: String(edits.parentName ?? cur.parentName ?? "").trim(),
      parentPhone: String(edits.parentPhone ?? cur.parentPhone ?? "").trim(),
      classLevel: (edits.classLevel ?? cur.classLevel ?? "") as ClassLevel | "",
      session: String(edits.session ?? cur.session ?? ""),
    };
    const problem = detailsError(merged);
    if (problem) return { ok: false, error: problem };
    const key = phoneKey(merged.phone);
    if (key !== cur.phoneKey) {
      const taken = await db.collection("mockStudents").where("phoneKey", "==", key).limit(1).get();
      if (!taken.empty) return { ok: false, error: `${merged.phone} already belongs to another mock student.` };
    }
    const option = mockOptions.includes(edits.option as MockOption) ? edits.option : cur.option;
    const status = edits.status === "disabled" || edits.status === "active" ? edits.status : cur.status;
    const parentKey = phoneKey(merged.parentPhone);
    // Changing the sign-in numbers or disabling signs the student out everywhere.
    const signOut = key !== cur.phoneKey || parentKey !== cur.parentPhoneKey || (status === "disabled" && cur.status !== "disabled");
    await ref.update({
      ...merged,
      phoneKey: key,
      parentPhoneKey: parentKey,
      option,
      status,
      ...(signOut ? { sessionVersion: FieldValue.increment(1) } : {}),
      updatedAt: FieldValue.serverTimestamp(),
    });
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}
