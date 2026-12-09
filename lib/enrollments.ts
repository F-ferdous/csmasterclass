import {
  addDoc,
  collection,
  doc,
  getDocs,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
  type Timestamp,
} from "firebase/firestore";
import { db } from "./firebase";
import type { ClassLevel } from "./types";

/** Shown in the pop-up when a new student registers for a batch (they press "I Agree"). */
export const REGISTRATION_FEE = 1000;
export const BOOK_FEE = 2000;

export type EnrollmentStatus = "pending" | "confirmed" | "waitlisted" | "rejected" | "cancelled";
export type EnrollmentSource = "signup" | "profile" | "admin" | "sync";

/** enrollments/{id} — one request for a seat in a batch. */
export type EnrollmentRecord = {
  id: string;
  /** "" for a new student's registration — their login is created when it's confirmed. */
  uid: string;
  name: string;
  email: string;
  phone: string;
  parentPhone: string;
  classLevel: ClassLevel | "";
  locationId: string;
  batchId: string;
  status: EnrollmentStatus;
  source: EnrollmentSource;
  note: string;
  createdAt: Date | null;
  decidedAt: Date | null;
  /** When the WhatsApp welcome was opened for the student / parent (Admin → Enrollments). */
  welcomedStudentAt: Date | null;
  welcomedParentAt: Date | null;
};

/** Statuses that still hold (or wait for) a seat. */
export const activeStatuses: EnrollmentStatus[] = ["pending", "confirmed", "waitlisted"];

export const enrollmentStatusLabels: Record<EnrollmentStatus, string> = {
  pending: "Awaiting confirmation",
  confirmed: "Confirmed",
  waitlisted: "Waitlisted",
  rejected: "Not accepted",
  cancelled: "Cancelled",
};

export const enrollmentStatusStyles: Record<EnrollmentStatus, string> = {
  pending: "bg-gold/20 text-gold",
  confirmed: "bg-forest/15 text-forest",
  waitlisted: "bg-ink/10 text-ink",
  rejected: "bg-ember/15 text-ember",
  cancelled: "bg-paper-2 text-ink-soft",
};

const str = (v: unknown) => (typeof v === "string" ? v : "");
const date = (v: unknown) => ((v as Timestamp | undefined)?.toDate ? (v as Timestamp).toDate() : null);

export function normalizeEnrollment(id: string, raw: Record<string, unknown>): EnrollmentRecord {
  const statuses: EnrollmentStatus[] = ["pending", "confirmed", "waitlisted", "rejected", "cancelled"];
  const sources: EnrollmentSource[] = ["signup", "profile", "admin", "sync"];
  return {
    id,
    uid: str(raw.uid),
    name: str(raw.name),
    email: str(raw.email),
    phone: str(raw.phone),
    parentPhone: str(raw.parentPhone),
    classLevel: ["9", "10", "11", "12"].includes(raw.classLevel as string) ? (raw.classLevel as ClassLevel) : "",
    locationId: str(raw.locationId),
    batchId: str(raw.batchId),
    status: statuses.includes(raw.status as EnrollmentStatus) ? (raw.status as EnrollmentStatus) : "pending",
    source: sources.includes(raw.source as EnrollmentSource) ? (raw.source as EnrollmentSource) : "signup",
    note: str(raw.note),
    createdAt: date(raw.createdAt),
    decidedAt: date(raw.decidedAt),
    welcomedStudentAt: date(raw.welcomedStudentAt),
    welcomedParentAt: date(raw.welcomedParentAt),
  };
}

/** A new student's registration (no login yet) rather than an existing student's request. */
export const isRegistration = (r: Pick<EnrollmentRecord, "uid">) => !r.uid;

/** Newest first. */
export const byNewest = (a: EnrollmentRecord, b: EnrollmentRecord) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0);

export type Applicant = {
  uid: string;
  name: string;
  email: string;
  phone: string;
  classLevel: ClassLevel | "";
  locationId: string;
  batchId: string;
};

/** Cancels this student's records in the given statuses (all open ones by default), except `keepId`. */
async function cancelActive(uid: string, statuses: EnrollmentStatus[] = activeStatuses, keepId = "") {
  const snap = await getDocs(query(collection(db(), "enrollments"), where("uid", "==", uid)));
  const open = snap.docs.filter((d) => d.id !== keepId && statuses.includes(d.data().status));
  if (!open.length) return;
  const wb = writeBatch(db());
  for (const d of open) wb.update(d.ref, { status: "cancelled", updatedAt: serverTimestamp() });
  await wb.commit();
}

/** Admin side: place a student in a batch directly (recorded as confirmed). */
export async function placeStudent(applicant: Applicant, source: "admin" | "sync" = "admin") {
  if (source === "admin") await cancelActive(applicant.uid);
  await addDoc(collection(db(), "enrollments"), {
    ...applicant,
    status: "confirmed",
    source,
    note: "",
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    decidedAt: serverTimestamp(),
  });
}

/**
 * Admin decision on an existing student's request. Confirming (optionally into a different batch)
 * moves the student and closes their old seat; declining leaves their current batch as it is.
 * New students' registrations go through decideRegistration (app/student-actions.ts) instead.
 */
export async function decideEnrollment(
  record: EnrollmentRecord,
  status: Extract<EnrollmentStatus, "confirmed" | "waitlisted" | "rejected">,
  options: { note?: string; batchId?: string; locationId?: string; classLevel?: ClassLevel | "" } = {},
) {
  if (isRegistration(record)) throw new Error("Registrations are decided on the server.");
  const batchId = options.batchId ?? record.batchId;
  const locationId = options.locationId ?? record.locationId;
  const classLevel = options.classLevel ?? record.classLevel;
  if (status === "confirmed") await cancelActive(record.uid, ["confirmed"], record.id);
  const wb = writeBatch(db());
  wb.update(doc(db(), "enrollments", record.id), {
    status,
    batchId,
    locationId,
    classLevel,
    note: options.note ?? record.note,
    updatedAt: serverTimestamp(),
    decidedAt: serverTimestamp(),
  });
  if (status === "confirmed") wb.update(doc(db(), "students", record.uid), { batchId, locationId, classLevel, updatedAt: serverTimestamp() });
  await wb.commit();
}

/** A confirmed new student — gets the WhatsApp welcome. */
export const isNewStudent = (r: Pick<EnrollmentRecord, "source" | "status">) => r.source === "signup" && r.status === "confirmed";

/** Remembers that the welcome message was opened in WhatsApp for the student or the parent. */
export function markWelcomed(id: string, who: "student" | "parent") {
  return updateDoc(doc(db(), "enrollments", id), { [who === "student" ? "welcomedStudentAt" : "welcomedParentAt"]: serverTimestamp() });
}

export function markBatchFull(batchId: string) {
  return updateDoc(doc(db(), "batches", batchId), { status: "full", updatedAt: serverTimestamp() });
}
