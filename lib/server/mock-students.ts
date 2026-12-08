import { cache } from "react";
import { normalizeMockStudent, type MockStudent } from "@/lib/mock";
import { adminDb } from "./firebase-admin";
import { MOCK_PREFIX, sessionFromCookies } from "./session";

// Mock exam students sign in on /mock-registration (app/mock-actions.ts). Their session cookie id is
// "mock:<mockStudents id>"; browsers can't read mockStudents (firestore.rules) — only this server.

export const mockStudentDoc = (id: string) => adminDb().doc(`mockStudents/${id}`);

/** The mock student signed in on this request, or null. */
export const currentMockStudent = cache(async (): Promise<MockStudent | null> => {
  const session = await sessionFromCookies();
  if (!session || !session.id.startsWith(MOCK_PREFIX)) return null;
  const id = session.id.slice(MOCK_PREFIX.length);
  if (!id) return null;
  const snap = await mockStudentDoc(id).get();
  if (!snap.exists) return null;
  const data = snap.data()!;
  if ((data.sessionVersion ?? 1) !== session.version || data.status === "disabled") return null;
  return normalizeMockStudent(snap.id, data);
});

export async function requireMockStudent() {
  const me = await currentMockStudent();
  if (!me) throw new Error("signed-out");
  return me;
}
