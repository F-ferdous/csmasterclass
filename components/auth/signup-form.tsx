"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { CheckCircle2, Loader2, ReceiptText } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { registerStudent } from "@/app/student-actions";
import type { Enrollment } from "@/lib/auth";
import { classLevels, FLEXIBLE_BATCH } from "@/lib/coaching";
import { BOOK_FEE, REGISTRATION_FEE } from "@/lib/enrollments";
import { phoneKey } from "@/lib/phone";
import { checkForUpdate } from "@/components/layout/update-watcher";
import type { ClassLevel } from "@/lib/types";
import { useAuth } from "./auth-provider";
import { useStudentSession } from "./student-session";
import { ErrorNote, Field, inputClass, NotConfiguredNote, SubmitButton } from "./auth-ui";
import { EnrollmentPicker } from "./enrollment-picker";
import { useCoaching } from "./use-locations";

/**
 * Registration for a batch. Nothing is created in Firebase Auth here — the request waits in
 * Admin → Enrollments. Once an admin confirms the seat, the student signs in with this email
 * (username) and mobile number (password).
 */
export function SignupForm() {
  const router = useRouter();
  const params = useSearchParams();
  const { user, loading: authLoading, configured, isAdmin } = useAuth();
  const { student } = useStudentSession();
  const coaching = useCoaching();

  // Pre-filled when arriving from a batch's "Join this batch" button.
  const initialClass = params.get("class");
  const [enrollment, setEnrollment] = useState<Enrollment>({
    classLevel: classLevels.includes(initialClass as ClassLevel) ? (initialClass as ClassLevel) : "",
    locationId: params.get("location") ?? "",
    batchId: params.get("batch") ?? "",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState<{ name: string; email: string; phone: string } | null>(null);
  /** Details waiting for "I Agree" in the fee pop-up. */
  const [pendingFees, setPendingFees] = useState<{ name: string; email: string; phone: string; parentPhone: string } | null>(null);
  const errorRef = useRef<HTMLDivElement>(null);

  // Already signed in → this page isn't for you.
  useEffect(() => {
    if (student) router.replace("/dashboard");
    else if (!authLoading && user) router.replace(isAdmin ? "/admin" : "/");
  }, [authLoading, user, isAdmin, student, router]);

  // Make sure the message is seen.
  useEffect(() => {
    if (error) errorRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [error]);

  /** Class, centre and batch are required for every new student. */
  function enrollmentError() {
    if (!enrollment.classLevel) return "Choose your class.";
    if (!enrollment.locationId) return "Choose your centre.";
    if (!enrollment.batchId) return "Choose a batch.";
    if (enrollment.batchId === FLEXIBLE_BATCH) return "";
    const batch = coaching.batches.find((b) => b.id === enrollment.batchId);
    if (!batch || batch.classLevel !== enrollment.classLevel || batch.locationId !== enrollment.locationId) return "Choose a batch for your class and centre.";
    if (batch.status === "full") return "That batch is full — please choose another.";
    return "";
  }

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const missing = enrollmentError();
    if (missing) return setError(missing);
    const data = new FormData(e.currentTarget);

    const name = String(data.get("name") ?? "").trim();
    const email = String(data.get("email") ?? "").trim();
    const phone = String(data.get("phone") ?? "").trim();
    const parentPhone = String(data.get("parentPhone") ?? "");
    if (!phoneKey(phone)) return setError("Enter your mobile number, e.g. 01712345678.");
    if (!phoneKey(parentPhone)) return setError("Enter your parent's or guardian's mobile number, e.g. 01712345678.");
    if (phoneKey(parentPhone) === phoneKey(phone)) return setError("Your parent's or guardian's mobile number must be different from yours.");
    setError("");
    setPendingFees({ name, email, phone, parentPhone });
  }

  /** "I Agree" in the fee pop-up → send the registration. */
  async function agreeAndSend() {
    if (!pendingFees) return;
    const { name, email, phone, parentPhone } = pendingFees;
    setBusy(true);
    const result = await registerStudent({ name, email, phone, parentPhone, ...enrollment, agreedToFees: true }).catch(() => {
      checkForUpdate();
      return { ok: false as const, error: "Couldn't send — check your connection and try again. If this page was open for a while, refresh it first." };
    });
    setBusy(false);
    setPendingFees(null);
    if (!result.ok) return setError(result.error);
    setDone({ name: name.split(" ")[0], email: email.toLowerCase(), phone });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  if (done) {
    return (
      <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}>
        <span className="grid size-14 place-items-center rounded-2xl bg-forest/15 text-forest">
          <CheckCircle2 className="size-7" aria-hidden />
        </span>
        <h1 className="mt-6 font-display text-4xl sm:text-5xl">Submitted for approval{done.name ? `, ${done.name}` : ""}!</h1>
        <p className="mt-4 leading-relaxed text-ink-soft">
          Your teacher will review your registration and confirm your seat{enrollment.batchId === FLEXIBLE_BATCH ? " — and contact you to fix your class times" : " in the batch"}. Once it&apos;s confirmed, sign in with your email{" "}
          <strong className="font-medium text-ink">{done.email}</strong> and your mobile number{" "}
          <strong className="font-medium text-ink">{done.phone}</strong> as the password.
        </p>
        <p className="mt-3 text-sm text-ink-soft">If you try to sign in before then, we&apos;ll tell you it&apos;s still waiting for confirmation.</p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link href="/login" className="rounded-full bg-forest px-6 py-3.5 text-sm font-semibold text-forest-ink hover:bg-ink hover:text-paper">
            Go to sign in
          </Link>
          <Link href="/teaching" className="rounded-full border border-line px-6 py-3.5 text-sm hover:border-ink">
            See the timetable
          </Link>
        </div>
      </motion.div>
    );
  }

  const ready = !enrollmentError();

  return (
    <div>
      <p className="eyebrow">Join CS Masterclass</p>
      <h1 className="mt-3 font-display text-4xl sm:text-5xl">Register for a batch</h1>
      <p className="mt-3 text-ink-soft">
        Already confirmed?{" "}
        <Link href="/login" className="font-medium text-ink underline underline-offset-4 hover:text-ember">
          Sign in
        </Link>
      </p>

      <div className="mt-8">
        {!configured ? (
          <NotConfiguredNote />
        ) : (
          <form onSubmit={onSubmit} className="space-y-8">
            <EnrollmentPicker
              value={enrollment}
              onChange={(v) => {
                setEnrollment(v);
                setError("");
              }}
              {...coaching}
              allowFlexible
            />

            <fieldset className="space-y-5 border-t border-line pt-8">
              <legend className="sr-only">Your details</legend>
              <p className="text-sm font-medium">
                4. Your details{" "}
                {!ready && <span className="font-normal text-ink-soft">— finish steps 1–3 first</span>}
              </p>

              <Field label="Full name">
                <input name="name" required autoComplete="name" className={inputClass} placeholder="Your name" />
              </Field>
              <div className="grid gap-5 sm:grid-cols-2">
                <Field label="Email" hint="Your username">
                  <input name="email" type="email" required autoComplete="email" className={inputClass} placeholder="you@example.com" />
                </Field>
                <Field label="Mobile number" hint="Your password">
                  <input name="phone" type="tel" required autoComplete="tel" className={inputClass} placeholder="01XXXXXXXXX" />
                </Field>
              </div>
              <Field label="Parent's / guardian's mobile number" hint="Receipts and reports go here">
                <input name="parentPhone" type="tel" required autoComplete="off" className={inputClass} placeholder="01XXXXXXXXX" />
              </Field>

              <div ref={errorRef}>
                <ErrorNote message={error} />
              </div>
              <SubmitButton loading={false}>Send registration</SubmitButton>
              <p className="text-center text-xs text-ink-soft">
                Your teacher confirms your seat first — then you sign in with your email and your mobile number as the password.
              </p>
            </fieldset>
          </form>
        )}
      </div>
      <FeesDialog open={Boolean(pendingFees)} busy={busy} onAgree={agreeAndSend} onClose={() => !busy && setPendingFees(null)} />
    </div>
  );
}

/** Shown when the form is sent: the registration and book fees, confirmed with "I Agree". */
function FeesDialog({ open, busy, onAgree, onClose }: { open: boolean; busy: boolean; onAgree: () => void; onClose: () => void }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[70] grid place-items-center p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <button type="button" aria-label="Close" className="absolute inset-0 bg-ink/50 backdrop-blur-sm" onClick={onClose} />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="fees-title"
            data-lenis-prevent
            className="relative max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-3xl bg-paper p-6 shadow-lift sm:p-8"
            initial={{ y: 24, scale: 0.97 }}
            animate={{ y: 0, scale: 1 }}
            exit={{ y: 24, scale: 0.97 }}
            transition={{ duration: 0.3 }}
          >
            <span className="grid size-12 place-items-center rounded-2xl bg-ember/15 text-ember">
              <ReceiptText className="size-6" aria-hidden />
            </span>
            <h2 id="fees-title" className="mt-4 font-display text-2xl sm:text-3xl">
              Fees at admission
            </h2>
            <p className="mt-1.5 text-sm text-ink-soft">Please read and agree before your registration is sent.</p>
            <dl className="mt-5 divide-y divide-line rounded-2xl border border-line">
              <div className="flex items-center justify-between gap-4 px-4 py-3.5">
                <dt>Registration Fee</dt>
                <dd className="font-semibold tabular-nums">{REGISTRATION_FEE.toLocaleString("en-US")} BDT</dd>
              </div>
              <div className="flex items-center justify-between gap-4 px-4 py-3.5">
                <dt>Book Purchase Fee</dt>
                <dd className="font-semibold tabular-nums">
                  {BOOK_FEE.toLocaleString("en-US")} BDT<span className="text-ember">*</span>
                </dd>
              </div>
            </dl>
            <p className="mt-3 text-xs text-ink-soft">
              <span className="text-ember">*</span> Subject to discussion if needed.
            </p>
            <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row">
              <button type="button" onClick={onClose} disabled={busy} className="flex-1 rounded-full border border-line px-6 py-3.5 text-sm hover:border-ink disabled:opacity-60">
                Go back
              </button>
              <button
                type="button"
                onClick={onAgree}
                disabled={busy}
                className="flex flex-1 items-center justify-center gap-2 rounded-full bg-forest px-6 py-3.5 text-sm font-semibold text-forest-ink transition-colors hover:bg-ink hover:text-paper disabled:opacity-60"
              >
                {busy && <Loader2 className="size-4 animate-spin" />} I Agree
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
