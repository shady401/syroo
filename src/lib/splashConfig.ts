export const SPLASH_MIN_DURATION_MS = 2150;
export const SPLASH_REDUCED_DURATION_MS = 350;
export const SPLASH_EXIT_DURATION_MS = 420;

export interface SplashDecisionInput {
  pathname: string;
  search: string;
}

/**
 * Determines whether the animated startup splash should play on initial load.
 * Skips direct public promo video links and explicit `?nosplash=1` URLs.
 */
export function shouldShowSplash({ pathname, search }: SplashDecisionInput): boolean {
  const normalizedPath = pathname.toLowerCase().replace(/\/+$/, "") || "/";
  if (normalizedPath === "/promo") return false;

  const params = new URLSearchParams(search.startsWith("?") ? search : `?${search}`);
  if (params.get("nosplash") === "1") return false;

  return true;
}

/**
 * Returns whether the startup intro should begin its exit curtain transition.
 */
export function shouldExitSplash(
  elapsedMs: number,
  authReady: boolean,
  durationMs: number = SPLASH_MIN_DURATION_MS
): boolean {
  return authReady && elapsedMs >= Math.max(durationMs, 0);
}
