import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  SPLASH_EXIT_DURATION_MS,
  SPLASH_MIN_DURATION_MS,
  SPLASH_REDUCED_DURATION_MS,
  shouldExitSplash,
  shouldShowSplash,
} from "@/lib/splashConfig";

interface SyrooSplashProps {
  /** Whether initial auth/session hydration has settled. */
  authReady: boolean;
  /** Optional callback invoked after the splash fully unmounts. */
  onComplete?: () => void;
}

const SLIDE_LETTERS = ["Y", "R", "O", "O"];
const MONOGRAM_PATH =
  "M43.5 21.5C43.5 17.3579 39.6 14.5 33.2 14.5H27.8C21.8 14.5 18 17.8 18 22.6C18 27.2 21.4 29.8 27.6 31.1L34.4 32.5C38.4 33.3 40 34.7 40 37.3C40 40.3 37.1 42.3 32.2 42.3H25.2C21.6 42.3 19.6 40.8 19.2 38.4";

export function SyrooSplash({ authReady, onComplete }: SyrooSplashProps) {
  const prefersReducedMotion = useReducedMotion();
  const initialShouldShow = useMemo(() => {
    if (typeof window === "undefined") return false;
    return shouldShowSplash({
      pathname: window.location.pathname,
      search: window.location.search,
    });
  }, []);

  const [mounted, setMounted] = useState(initialShouldShow);
  const [exiting, setExiting] = useState(false);
  const startedAtRef = useRef<number | null>(null);
  const exitStartedRef = useRef(false);
  const authReadyRef = useRef(authReady);

  authReadyRef.current = authReady;

  const targetDuration = prefersReducedMotion
    ? SPLASH_REDUCED_DURATION_MS
    : SPLASH_MIN_DURATION_MS;

  useEffect(() => {
    if (!initialShouldShow) {
      onComplete?.();
    }
  }, [initialShouldShow, onComplete]);

  useEffect(() => {
    if (!mounted) return;
    let rafId = 0;

    const tick = (now: number) => {
      if (startedAtRef.current === null) {
        startedAtRef.current = now;
      }
      const elapsed = now - startedAtRef.current;

      if (shouldExitSplash(elapsed, authReadyRef.current, targetDuration)) {
        if (!exitStartedRef.current) {
          exitStartedRef.current = true;
          setExiting(true);
        }
        return;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [mounted, targetDuration]);

  const handleExitComplete = useCallback(() => {
    setMounted(false);
    onComplete?.();
  }, [onComplete]);

  if (!initialShouldShow) return null;

  return (
    <AnimatePresence onExitComplete={handleExitComplete}>
      {mounted && !exiting && (
        <motion.div
          key="syroo-slide-splash"
          aria-label="Syroo"
          data-testid="syroo-splash"
          data-state={exiting ? "exiting" : "playing"}
          initial={{ opacity: 1 }}
          exit={{
            opacity: 0,
            transition: {
              duration: SPLASH_EXIT_DURATION_MS / 1000,
              ease: [0.4, 0, 0.2, 1],
            },
          }}
          className="fixed inset-0 z-[200] flex items-center justify-center bg-black overflow-hidden select-none"
        >
          {/* Centered lockup: S. sits in front (z-20) while YROO scales small→medium and slides out from behind it (z-10) */}
          <div className="relative flex items-center justify-center">
            {/* Solid foreground S. emblem */}
            <motion.div
              initial={
                prefersReducedMotion
                  ? { opacity: 0, scale: 1 }
                  : { opacity: 0, scale: 0.7 }
              }
              animate={{ opacity: 1, scale: 1 }}
              transition={{
                duration: prefersReducedMotion ? 0.2 : 0.45,
                ease: [0.16, 1, 0.3, 1],
              }}
              className="relative z-20 h-14 w-14 sm:h-16 sm:w-16 shrink-0 rounded-[15px] sm:rounded-[17px] bg-black"
            >
              <svg
                viewBox="0 0 64 64"
                fill="none"
                className="h-full w-full"
                aria-hidden="true"
              >
                <rect
                  x="1"
                  y="1"
                  width="62"
                  height="62"
                  rx="15"
                  fill="#000000"
                  stroke="rgba(255,255,255,0.22)"
                  strokeWidth="2"
                />
                <path
                  d={MONOGRAM_PATH}
                  stroke="#FFFFFF"
                  strokeWidth="5.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <circle cx="44.5" cy="45.5" r="3.5" fill="#FFFFFF" />
              </svg>
            </motion.div>

            {/* Clipped track tucked right behind the right edge of S. */}
            <motion.div
              initial={
                prefersReducedMotion
                  ? { width: "auto", marginLeft: 12, opacity: 0 }
                  : { width: 0, marginLeft: 0, opacity: 1 }
              }
              animate={{
                width: "auto",
                marginLeft: 14,
                opacity: 1,
              }}
              transition={{
                width: {
                  duration: prefersReducedMotion ? 0.15 : 0.72,
                  delay: prefersReducedMotion ? 0 : 0.44,
                  ease: [0.22, 1, 0.36, 1],
                },
                marginLeft: {
                  duration: prefersReducedMotion ? 0.15 : 0.72,
                  delay: prefersReducedMotion ? 0 : 0.44,
                  ease: [0.22, 1, 0.36, 1],
                },
                opacity: { duration: 0.25 },
              }}
              className="relative z-10 overflow-hidden flex items-center"
            >
              <div
                className="flex items-center whitespace-nowrap gap-[0.06em] pr-1"
                style={{ fontFamily: "'Syne', sans-serif" }}
              >
                {SLIDE_LETTERS.map((letter, idx) => (
                  <motion.span
                    key={`${letter}-${idx}`}
                    initial={
                      prefersReducedMotion
                        ? { opacity: 0, x: 0, scale: 1 }
                        : { opacity: 0, x: -48, scale: 0.38 }
                    }
                    animate={{
                      opacity: 1,
                      x: 0,
                      scale: 1,
                    }}
                    transition={{
                      duration: prefersReducedMotion ? 0.2 : 0.62,
                      delay: prefersReducedMotion ? 0 : 0.48 + idx * 0.065,
                      ease: [0.16, 1, 0.3, 1],
                    }}
                    style={{ transformOrigin: "left center" }}
                    className="inline-block text-[28px] sm:text-[34px] font-bold leading-none text-white"
                  >
                    {letter}
                  </motion.span>
                ))}
              </div>
            </motion.div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
