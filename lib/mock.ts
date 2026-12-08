import type { Timestamp } from "firebase/firestore";
import { classLevels } from "./coaching";
import type { ClassLevel } from "./types";

// Mock exam students — a separate kind of account from batch students.
//  • /mock-registration → mockRegistrations/{id} (pending; written by the server, app/mock-actions.ts)
//  • Admin → Mock registrations → Approve → mockStudents/{id} (id = registration id)
//  • They sign in on /mock-registration with their mobile number + their parent's mobile number and see
//    /mock-dashboard: mock dates (mockExams), their marks and notices for their class (mockAnnouncements).
// None of these collections can be read from a browser except by an admin (firestore.rules).

/** How many mock exams the series has (shown in the option pop-up). */
export const TOTAL_MOCKS = 14;

export type MockOption = "per-mock" | "revision" | "monthly";
export const mockOptions: MockOption[] = ["per-mock", "revision", "monthly"];

export const mockOptionInfo: Record<MockOption, { title: string; short: string; price: string; points: string[] }> = {
  "per-mock": {
    title: "Option 1 — Mock + feedback",
    short: "Option 1 · 1,000 BDT per mock",
    price: "1,000 BDT per mock",
    points: ["Sit each mock under exam conditions", "Marked script with written feedback"],
  },
  revision: {
    title: "Option 2 — Mock + feedback + revision",
    short: "Option 2 · 1,500 BDT per mock",
    price: "1,500 BDT per mock",
    points: ["Everything in Option 1", "Revision class going through each paper"],
  },
  monthly: {
    title: "Option 3 — Monthly fee",
    short: "Option 3 · monthly fee",
    price: "Monthly fee, like regular students",
    points: ["Pay monthly, the same way regular batch students do", "Mocks, feedback and revision included"],
  },
};

/** Exam sessions students can register for. Add the next series here when it opens. */
export const mockSessions = ["May/June 2027", "October/November 2027"];

export const mockClassLabels: Record<ClassLevel, string> = {
  "9": "Class 9",
  "10": "Class 10 (O Level / IGCSE)",
  "11": "Class 11 (AS Level)",
  "12": "Class 12 (A Level)",
};

export type MockRegStatus = "pending" | "approved" | "rejected";

const str = (v: unknown) => (typeof v === "string" ? v : "");
const date = (v: unknown) => ((v as Timestamp | undefined)?.toDate ? (v as Timestamp).toDate() : null);
const cls = (v: unknown): ClassLevel | "" => (classLevels.includes(v as ClassLevel) ? (v as ClassLevel) : "");
const opt = (v: unknown): MockOption => (mockOptions.includes(v as MockOption) ? (v as MockOption) : "per-mock");

/** mockRegistrations/{id} */
export type MockRegistration = {
  id: string;
  name: string;
  phone: string;
  phoneKey: string;
  parentName: string;
  parentPhone: string;
  classLevel: ClassLevel | "";
  session: string;
  option: MockOption;
  status: MockRegStatus;
  note: string;
  createdAt: Date | null;
  decidedAt: Date | null;
  /** When the admin opened the WhatsApp message with the sign-in details. */
  welcomedAt: Date | null;
};

export function normalizeMockRegistration(id: string, raw: Record<string, unknown>): MockRegistration {
  return {
    id,
    name: str(raw.name),
    phone: str(raw.phone),
    phoneKey: str(raw.phoneKey),
    parentName: str(raw.parentName),
    parentPhone: str(raw.parentPhone),
    classLevel: cls(raw.classLevel),
    session: str(raw.session),
    option: opt(raw.option),
    status: raw.status === "approved" || raw.status === "rejected" ? raw.status : "pending",
    note: str(raw.note),
    createdAt: date(raw.createdAt),
    decidedAt: date(raw.decidedAt),
    welcomedAt: date(raw.welcomedAt),
  };
}

/** mockStudents/{id} — what a signed-in mock student sees about themself (no keys). */
export type MockStudent = {
  id: string;
  name: string;
  phone: string;
  parentName: string;
  parentPhone: string;
  classLevel: ClassLevel | "";
  session: string;
  option: MockOption;
  status: "active" | "disabled";
};

export function normalizeMockStudent(id: string, raw: Record<string, unknown>): MockStudent {
  return {
    id,
    name: str(raw.name),
    phone: str(raw.phone),
    parentName: str(raw.parentName),
    parentPhone: str(raw.parentPhone),
    classLevel: cls(raw.classLevel),
    session: str(raw.session),
    option: opt(raw.option),
    status: raw.status === "disabled" ? "disabled" : "active",
  };
}

export type MockMark = number | "absent";

/** mockExams/{id} */
export type MockExam = {
  id: string;
  /** 1–14 */
  number: number;
  title: string;
  /** e.g. "Paper 1 — Computer systems" */
  paper: string;
  classLevel: ClassLevel | "";
  session: string;
  /** YYYY-MM-DD */
  date: string;
  /** HH:MM, 24-hour */
  start: string;
  end: string;
  venue: string;
  maxMarks: number;
  notes: string;
  /** Marks by mock student id. */
  marks: Record<string, MockMark>;
  /** Marks visible to students. */
  published: boolean;
};

export function normalizeMockExam(id: string, raw: Record<string, unknown>): MockExam {
  const marks: Record<string, MockMark> = {};
  if (raw.marks && typeof raw.marks === "object") {
    for (const [k, v] of Object.entries(raw.marks as Record<string, unknown>)) {
      if (v === "absent" || (typeof v === "number" && Number.isFinite(v))) marks[k] = v;
    }
  }
  const n = Number(raw.number);
  const max = Number(raw.maxMarks);
  return {
    id,
    number: Number.isInteger(n) && n > 0 ? n : 0,
    title: str(raw.title),
    paper: str(raw.paper),
    classLevel: cls(raw.classLevel),
    session: str(raw.session),
    date: str(raw.date),
    start: str(raw.start),
    end: str(raw.end),
    venue: str(raw.venue),
    maxMarks: Number.isFinite(max) && max > 0 ? max : 100,
    notes: str(raw.notes),
    marks,
    published: Boolean(raw.published),
  };
}

export const mockTitle = (e: Pick<MockExam, "number" | "title">) => e.title || `Mock ${e.number}`;

/** Earliest first; undated mocks last, by number. */
export const byMockDate = (a: MockExam, b: MockExam) =>
  (a.date || "9999").localeCompare(b.date || "9999") || a.start.localeCompare(b.start) || a.number - b.number;

/** The exam's start as a Date in the visitor's time zone (Dhaka), or null without a date. */
export function mockStartsAt(e: Pick<MockExam, "date" | "start">) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(e.date)) return null;
  const [y, m, d] = e.date.split("-").map(Number);
  const [h, min] = /^\d{2}:\d{2}$/.test(e.start) ? e.start.split(":").map(Number) : [0, 0];
  return new Date(y, m - 1, d, h, min);
}

/** mockAnnouncements/{id} */
export type MockAnnouncement = {
  id: string;
  title: string;
  body: string;
  /** Classes that see it — empty = every mock student. */
  classLevels: ClassLevel[];
  /** Exam session that sees it — "" = every session. */
  session: string;
  pinned: boolean;
  published: boolean;
  createdAt: Date | null;
};

export function normalizeMockAnnouncement(id: string, raw: Record<string, unknown>): MockAnnouncement {
  return {
    id,
    title: str(raw.title),
    body: str(raw.body),
    classLevels: Array.isArray(raw.classLevels) ? (raw.classLevels as unknown[]).filter((c): c is ClassLevel => classLevels.includes(c as ClassLevel)) : [],
    session: str(raw.session),
    pinned: Boolean(raw.pinned),
    published: Boolean(raw.published),
    createdAt: date(raw.createdAt),
  };
}

export const mockNoticeReaches = (a: MockAnnouncement, s: Pick<MockStudent, "classLevel" | "session">) =>
  a.published &&
  (a.classLevels.length === 0 || (s.classLevel !== "" && a.classLevels.includes(s.classLevel))) &&
  (!a.session || a.session === s.session);

export const byPinnedNewest = (a: MockAnnouncement, b: MockAnnouncement) =>
  Number(b.pinned) - Number(a.pinned) || (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0);

/** The WhatsApp message an admin sends after approving — how to sign in. */
export function mockWelcomeMessage(r: Pick<MockRegistration, "name" | "phone" | "parentPhone" | "classLevel" | "session" | "option">, siteUrl: string) {
  const first = r.name.split(" ")[0] || "there";
  return [
    `Hi ${first}, your mock exam registration with CS Masterclass is confirmed ✅`,
    "",
    `${r.classLevel ? mockClassLabels[r.classLevel] : ""}${r.session ? ` · ${r.session}` : ""}`,
    mockOptionInfo[r.option].short,
    "",
    `Sign in at ${siteUrl}/mock-registration (choose "Sign in"):`,
    `Mobile number: ${r.phone}`,
    `Password: your parent's mobile number (${r.parentPhone})`,
    "",
    "Your dashboard shows mock dates, notices and your marks.",
  ].join("\n");
}
