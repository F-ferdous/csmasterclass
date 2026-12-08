"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { Check, CheckCircle2, ClipboardList, X } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { getSignedInMockStudent, registerMockStudent, signInMockStudent } from "@/app/mock-actions";
import { checkForUpdate } from "@/components/layout/update-watcher";
import { classLevels } from "@/lib/coaching";
import { mockClassLabels, mockOptionInfo, mockOptions, mockSessions, TOTAL_MOCKS, type MockOption } from "@/lib/mock";
import { defaultMonthlyFee } from "@/lib/payments";
import { phoneKey } from "@/lib/phone";
import type { ClassLevel } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useAuth } from "./auth-provider";
import { ErrorNote, Field, inputClass, NotConfiguredNote, PasswordInput, SubmitButton } from "./auth-ui";

type Tab = "register" | "signin";
type Details = { name: string; phone: string; parentName: string; parentPhone: string; classLevel: ClassLevel | ""; session: string };

const empty: Details = { name: "", phone: "", parentName: "", parentPhone: "", classLevel: "", session: "" };
const mayHaveSession = () => typeof document !== "undefined" && /(?:^|;\s*)cs_student=1/.test(document.cookie);

/** /mock-registration — register for the mock exam series, or (once approved) sign in to the mock dashboard. */
export function MockRegistration({ fees }: { fees: Partial<Record<ClassLevel, number>> }) {
  const router = useRouter();
  const params = useSearchParams();
  const { configured } = useAuth();
  const [tab, setTab] = useState<Tab>(params.get("tab") === "signin" ? "signin" : "register");

  // Already signed in as a mock student → straight to the dashboard.
  useEffect(() => {
    if (!mayHaveSession()) return;
    let live = true;
    getSignedInMockStudent().then((me) => live && me && router.replace("/mock-dashboard"), () => {});
    return () => {
      live = false;
    };
  }, [router]);

  return (
    <div>
      <p className="eyebrow">Mock exams</p>
      <h1 className="mt-3 font-display text-4xl sm:text-5xl">{tab === "register" ? "Mock exam registration" : "Mock student sign in"}</h1>
      <p className="mt-3 text-ink-soft">
        {TOTAL_MOCKS} full Computer Science mocks under exam conditions, marked with feedback.
      </p>

      <div role="tablist" aria-label="Register or sign in" className="mt-6 grid grid-cols-2 gap-1 rounded-full border border-line p-1">
        {(["register", "signin"] as Tab[]).map((t) => (
          <button
            key={t}
            role="tab"
            type="button"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={cn("rounded-full px-4 py-2.5 text-sm font-medium transition-colors", tab === t ? "bg-ink text-paper" : "text-ink-soft hover:text-ink")}
          >
            {t === "register" ? "Register" : "Sign in"}
          </button>
        ))}
      </div>

      <div className="mt-8">
        {!configured ? <NotConfiguredNote /> : tab === "register" ? <RegisterForm fees={fees} onSignIn={() => setTab("signin")} /> : <SignInForm />}
      </div>
    </div>
  );
}

function Pills<T extends string>({ name, options, value, onChange, label }: { name: string; options: T[]; value: T | ""; onChange: (v: T) => void; label: (v: T) => string }) {
  return (
    <div role="radiogroup" aria-label={name} className="flex flex-wrap gap-2">
      {options.map((o) => (
        <button
          key={o}
          type="button"
          role="radio"
          aria-checked={value === o}
          onClick={() => onChange(o)}
          className={cn(
            "rounded-full border px-4 py-2.5 text-sm transition-colors",
            value === o ? "border-ink bg-ink text-paper" : "border-line hover:border-ink",
          )}
        >
          {label(o)}
        </button>
      ))}
    </div>
  );
}

function RegisterForm({ fees, onSignIn }: { fees: Partial<Record<ClassLevel, number>>; onSignIn: () => void }) {
  const [details, setDetails] = useState<Details>(empty);
  const [error, setError] = useState("");
  const [choosing, setChoosing] = useState(false);
  const [done, setDone] = useState<Details & { option: MockOption } | null>(null);
  const errorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (error) errorRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [error]);

  const set = (k: keyof Details) => (v: string) => {
    setDetails((d) => ({ ...d, [k]: v }));
    setError("");
  };

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const d = { ...details, name: details.name.trim(), parentName: details.parentName.trim() };
    if (d.name.length < 2) return setError("Enter the student's full name.");
    if (!phoneKey(d.phone)) return setError("Enter the student's mobile number, e.g. 01712345678.");
    if (d.parentName.length < 2) return setError("Enter the parent's or guardian's name.");
    if (!phoneKey(d.parentPhone)) return setError("Enter the parent's or guardian's mobile number, e.g. 01712345678.");
    if (phoneKey(d.parentPhone) === phoneKey(d.phone)) return setError("The parent's mobile number must be different from the student's.");
    if (!d.classLevel) return setError("Choose your class.");
    if (!d.session) return setError("Choose your exam session.");
    setDetails(d);
    setChoosing(true);
  }

  if (done) {
    return (
      <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}>
        <span className="grid size-14 place-items-center rounded-2xl bg-forest/15 text-forest">
          <CheckCircle2 className="size-7" aria-hidden />
        </span>
        <h2 className="mt-6 font-display text-3xl sm:text-4xl">Registration received{done.name ? `, ${done.name.split(" ")[0]}` : ""}!</h2>
        <p className="mt-4 leading-relaxed text-ink-soft">
          The admin will check your details and <strong className="font-medium text-ink">confirm your registration</strong>. We&apos;ll message you
          on WhatsApp once it&apos;s approved.
        </p>
        <dl className="mt-6 space-y-2 rounded-2xl border border-line bg-paper-2 p-5 text-sm">
          <Row label="Class">{done.classLevel ? mockClassLabels[done.classLevel] : ""}</Row>
          <Row label="Exam session">{done.session}</Row>
          <Row label="Package">{mockOptionInfo[done.option].short}</Row>
        </dl>
        <p className="mt-5 text-sm leading-relaxed text-ink-soft">
          After approval, sign in here with your mobile number <strong className="font-medium text-ink">{done.phone}</strong> and your parent&apos;s
          mobile number <strong className="font-medium text-ink">{done.parentPhone}</strong> as the password.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <button type="button" onClick={onSignIn} className="rounded-full bg-forest px-6 py-3.5 text-sm font-semibold text-forest-ink hover:bg-ink hover:text-paper">
            Go to sign in
          </button>
          <Link href="/" className="rounded-full border border-line px-6 py-3.5 text-sm hover:border-ink">
            Back to the website
          </Link>
        </div>
      </motion.div>
    );
  }

  return (
    <>
      <form onSubmit={onSubmit} className="space-y-5" noValidate>
        <Field label="Student's full name">
          <input value={details.name} onChange={(e) => set("name")(e.target.value)} required autoComplete="name" className={inputClass} placeholder="Your name" />
        </Field>
        <Field label="Student's mobile number" hint="Your username">
          <input value={details.phone} onChange={(e) => set("phone")(e.target.value)} type="tel" inputMode="tel" required autoComplete="tel" className={inputClass} placeholder="01XXXXXXXXX" />
        </Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Parent's / guardian's name">
            <input value={details.parentName} onChange={(e) => set("parentName")(e.target.value)} required autoComplete="off" className={inputClass} placeholder="Parent's name" />
          </Field>
          <Field label="Parent's mobile number" hint="Your password">
            <input value={details.parentPhone} onChange={(e) => set("parentPhone")(e.target.value)} type="tel" inputMode="tel" required autoComplete="off" className={inputClass} placeholder="01XXXXXXXXX" />
          </Field>
        </div>
        <div>
          <p className="mb-2 text-sm font-medium">Class</p>
          <Pills name="Class" options={classLevels} value={details.classLevel} onChange={set("classLevel")} label={(c) => `Class ${c}`} />
        </div>
        <div>
          <p className="mb-2 text-sm font-medium">Exam session</p>
          <Pills name="Exam session" options={mockSessions} value={details.session} onChange={set("session")} label={(s) => s} />
        </div>
        <div ref={errorRef}>
          <ErrorNote message={error} />
        </div>
        <SubmitButton loading={false}>Submit</SubmitButton>
        <p className="text-center text-xs text-ink-soft">Next you&apos;ll choose your package. The admin confirms every registration.</p>
      </form>

      <OptionsDialog
        open={choosing}
        details={details}
        monthlyFee={details.classLevel ? defaultMonthlyFee(details.classLevel, fees) : 0}
        onClose={() => setChoosing(false)}
        onDone={(option) => {
          setChoosing(false);
          setDone({ ...details, option });
          window.scrollTo({ top: 0, behavior: "smooth" });
        }}
      />
    </>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-ink-soft">{label}</dt>
      <dd className="text-right font-medium">{children}</dd>
    </div>
  );
}

/** The pop-up shown on submit: 14 mocks, three packages — pick one and send the registration. */
function OptionsDialog({
  open,
  details,
  monthlyFee,
  onClose,
  onDone,
}: {
  open: boolean;
  details: Details;
  monthlyFee: number;
  onClose: () => void;
  onDone: (o: MockOption) => void;
}) {
  const [option, setOption] = useState<MockOption | "">("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !busy && onClose();
    window.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [open, busy, onClose]);

  async function send() {
    if (!option) return setError("Choose one of the three options.");
    setBusy(true);
    setError("");
    const result = await registerMockStudent({ ...details, option }).catch(() => {
      checkForUpdate();
      return { ok: false as const, error: "Couldn't send — check your connection and try again. If this page was open for a while, refresh it first." };
    });
    setBusy(false);
    if (!result.ok) return setError(result.error);
    onDone(option);
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[70] grid place-items-center p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <button type="button" aria-label="Close" className="absolute inset-0 bg-ink/50 backdrop-blur-sm" onClick={() => !busy && onClose()} />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="mock-options-title"
            data-lenis-prevent
            className="relative max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-3xl bg-paper p-6 shadow-lift sm:p-8"
            initial={{ y: 24, scale: 0.97 }}
            animate={{ y: 0, scale: 1 }}
            exit={{ y: 24, scale: 0.97 }}
            transition={{ duration: 0.3 }}
          >
            <button
              type="button"
              onClick={onClose}
              disabled={busy}
              aria-label="Close"
              className="absolute right-4 top-4 grid size-10 place-items-center rounded-full border border-line hover:border-ink"
            >
              <X className="size-4" />
            </button>
            <span className="grid size-12 place-items-center rounded-2xl bg-ember/15 text-ember">
              <ClipboardList className="size-6" aria-hidden />
            </span>
            <h2 id="mock-options-title" className="mt-4 pr-10 font-display text-2xl sm:text-3xl">
              Total {TOTAL_MOCKS} mock exams
            </h2>
            <p className="mt-1.5 text-sm text-ink-soft">Choose the package you prefer, then submit your registration.</p>

            <div role="radiogroup" aria-label="Package" className="mt-5 space-y-3">
              {mockOptions.map((o) => {
                const info = mockOptionInfo[o];
                const on = option === o;
                return (
                  <button
                    key={o}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => {
                      setOption(o);
                      setError("");
                    }}
                    className={cn(
                      "flex w-full items-start gap-3 rounded-2xl border p-4 text-left transition-colors",
                      on ? "border-forest bg-forest/[0.07]" : "border-line hover:border-ink",
                    )}
                  >
                    <span className={cn("mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border", on ? "border-forest bg-forest text-forest-ink" : "border-line")}>
                      {on && <Check className="size-3" strokeWidth={3} />}
                    </span>
                    <span className="min-w-0">
                      <span className="block font-medium">{info.title}</span>
                      <span className="mt-0.5 block text-sm font-semibold text-forest">
                        {o === "monthly" && monthlyFee ? `${monthlyFee.toLocaleString("en-US")} BDT / month (Class ${details.classLevel})` : info.price}
                      </span>
                      <span className="mt-1.5 block space-y-0.5 text-sm text-ink-soft">
                        {info.points.map((p) => (
                          <span key={p} className="block">
                            · {p}
                          </span>
                        ))}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="mt-5 space-y-3">
              <ErrorNote message={error} />
              <button
                type="button"
                onClick={send}
                disabled={busy}
                className="flex w-full items-center justify-center gap-2 rounded-full bg-forest px-6 py-4 text-sm font-semibold text-forest-ink transition-colors hover:bg-ink hover:text-paper disabled:opacity-60"
              >
                {busy ? "Sending…" : "Submit registration"}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

const signInErrors: Record<string, string> = {
  invalid: "Those numbers don't match an approved mock registration. Use the student's mobile number and the parent's mobile number you registered with.",
  pending: "Your registration is waiting for the admin to confirm it. You can sign in once it's approved.",
  locked: "Too many wrong tries. Please wait 10 minutes and try again.",
  unavailable: "Sign-in isn't available right now. Please try again later.",
};

function SignInForm() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    const result = await signInMockStudent(String(data.get("phone") ?? ""), String(data.get("parentPhone") ?? "")).catch(() => {
      checkForUpdate();
      return { status: "unavailable" as const };
    });
    if (result.status === "ok") return router.replace("/mock-dashboard");
    setBusy(false);
    setError(
      result.status === "rejected"
        ? `Your registration wasn't accepted${result.note ? ` — “${result.note}”` : ""}. Please contact us on WhatsApp.`
        : signInErrors[result.status],
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      <Field label="Student's mobile number">
        <input name="phone" type="tel" inputMode="tel" required autoComplete="username" className={inputClass} placeholder="01XXXXXXXXX" />
      </Field>
      <Field label="Password" hint="Parent's mobile number">
        <PasswordInput name="parentPhone" inputMode="tel" required autoComplete="current-password" placeholder="01XXXXXXXXX" />
      </Field>
      <ErrorNote message={error} />
      <SubmitButton loading={busy}>Sign in</SubmitButton>
      <p className="text-center text-sm text-ink-soft">
        Regular batch student?{" "}
        <Link href="/login" className="font-medium text-ink underline underline-offset-4 hover:text-ember">
          Sign in here
        </Link>
      </p>
    </form>
  );
}
