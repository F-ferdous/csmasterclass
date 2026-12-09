"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { ArrowUpRight, ClipboardList, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { ease } from "@/components/motion/reveal";
import { TOTAL_MOCKS } from "@/lib/mock";

const SEEN_KEY = "mock-popup-seen";
const DELAY_MS = 2500;
/** The exam series the pop-up promotes. */
const SESSION = "May/June 2027";

/** Mock exam registration promotion — opens 2.5 s into a visit to the public site, once per browser session. */
export function MockPopup() {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  // Not over the order form, nor on /free-resources (it has its own class-based offer).
  const skip = pathname.startsWith("/order") || pathname.startsWith("/free-resources");
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (skip) return;
    try {
      if (sessionStorage.getItem(SEEN_KEY)) return;
    } catch {
      // Storage blocked — still show it once for this page view.
    }
    const timer = window.setTimeout(() => {
      setOpen(true);
      try {
        sessionStorage.setItem(SEEN_KEY, "1");
      } catch {}
    }, DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [skip]);

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[65] grid place-items-center px-4"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.3 }}
        >
          <button type="button" aria-label="Close" className="absolute inset-0 bg-ink/45 backdrop-blur-sm" onClick={() => setOpen(false)} />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="mock-popup-title"
            className="relative w-full max-w-[420px] overflow-hidden rounded-3xl bg-band p-7 text-band-ink shadow-lift"
            initial={{ opacity: 0, scale: 0.85, y: 40 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9, y: 20 }}
            transition={{ type: "spring", stiffness: 260, damping: 22 }}
          >
            <motion.div
              aria-hidden
              className="absolute -right-16 -top-16 size-48 rounded-full bg-band-accent/25 blur-3xl"
              animate={{ scale: [1, 1.25, 1] }}
              transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }}
            />
            <div aria-hidden className="absolute -bottom-20 -left-10 size-48 rounded-full bg-ember/25 blur-3xl" />
            <button
              ref={closeRef}
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close"
              className="absolute right-3 top-3 z-10 grid size-9 place-items-center rounded-full bg-band-ink/10 transition-colors hover:bg-band-ink/20"
            >
              <X className="size-4" />
            </button>

            <div className="relative">
              <motion.span
                className="inline-flex items-center gap-1.5 rounded-full bg-band-accent px-3 py-1 text-xs font-semibold text-band"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: 0.2, ease }}
              >
                <ClipboardList className="size-3.5" aria-hidden /> Exam {SESSION}
              </motion.span>
              <motion.h2
                id="mock-popup-title"
                className="mt-4 font-display text-3xl leading-[1.1] text-balance"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6, delay: 0.3, ease }}
              >
                Mock exam registration <em className="text-band-accent">is open.</em>
              </motion.h2>
              <p className="mt-3 text-sm leading-relaxed opacity-85">
                {TOTAL_MOCKS} full Computer Science mocks under exam conditions, marked with feedback — for O Level / IGCSE and A Level students sitting
                the {SESSION} exams.
              </p>
              <p className="mt-4 font-display text-2xl tracking-tight text-band-accent">
                from 1,000 <span className="text-sm font-normal tracking-normal">BDT per mock</span>
              </p>
              <div className="mt-6 flex flex-wrap items-center gap-3">
                <Link
                  href="/mock-registration"
                  onClick={() => setOpen(false)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-band-accent px-5 py-3 text-sm font-semibold text-band transition-transform hover:-translate-y-0.5"
                >
                  Register for the mocks <ArrowUpRight className="size-4" aria-hidden />
                </Link>
                <button type="button" onClick={() => setOpen(false)} className="text-sm underline-offset-4 opacity-75 hover:underline hover:opacity-100">
                  Maybe later
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
