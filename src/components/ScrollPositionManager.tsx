"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import {
  SCROLL_RESTORED_EVENT,
  consumeBackRestoreTarget,
  markBackFromDashboard,
  readNavTrail,
  readScrollPosition,
  saveScrollPosition,
  writeNavTrail,
} from "@/lib/pageStateCache";

const MAX_RESTORE_WINDOW_MS = 2800;
const SETTLE_CONFIRM_MS = 220;
const SCROLL_KEYS = new Set([
  "ArrowUp",
  "ArrowDown",
  "PageUp",
  "PageDown",
  "Home",
  "End",
  " ",
]);

function getCurrentRouteKey(pathname: string): string {
  if (typeof window === "undefined") return pathname;
  return `${pathname}${window.location.search || ""}`;
}

export default function ScrollPositionManager() {
  const pathname = usePathname();

  const currentRouteKeyRef = useRef<string>("");
  const pendingPopstateRef = useRef<boolean>(false);
  const isRestoringRef = useRef<boolean>(false);
  const canPersistScrollRef = useRef<boolean>(false);

  // Set manual scroll restoration and listen to browser back/forward + scroll persistence
  useEffect(() => {
    if (typeof window === "undefined") return;

    const prevScrollRestoration = window.history.scrollRestoration;
    if ("scrollRestoration" in window.history) {
      window.history.scrollRestoration = "manual";
    }

    let rafId: number | null = null;

    const handleScroll = () => {
      if (isRestoringRef.current || !canPersistScrollRef.current) return;
      const liveKey = `${window.location.pathname}${window.location.search || ""}`;
      if (liveKey !== currentRouteKeyRef.current) return;
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        if (isRestoringRef.current || !canPersistScrollRef.current) return;
        const routeKey = currentRouteKeyRef.current;
        const currentLiveKey = `${window.location.pathname}${window.location.search || ""}`;
        if (routeKey && routeKey === currentLiveKey) {
          saveScrollPosition(routeKey, window.scrollY);
        }
      });
    };

    const handlePopState = () => {
      pendingPopstateRef.current = true;
      const prevRoute = currentRouteKeyRef.current.split("?")[0];
      if (prevRoute === "/dashboard") {
        markBackFromDashboard();
      }
    };

    const flushCurrentScroll = () => {
      if (isRestoringRef.current || !canPersistScrollRef.current) return;
      const routeKey = currentRouteKeyRef.current;
      const currentLiveKey = `${window.location.pathname}${window.location.search || ""}`;
      if (routeKey && routeKey === currentLiveKey) {
        saveScrollPosition(routeKey, window.scrollY);
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        flushCurrentScroll();
      }
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    window.addEventListener("popstate", handlePopState);
    window.addEventListener("pagehide", flushCurrentScroll);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
      window.removeEventListener("scroll", handleScroll);
      window.removeEventListener("popstate", handlePopState);
      window.removeEventListener("pagehide", flushCurrentScroll);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      if ("scrollRestoration" in window.history && prevScrollRestoration) {
        window.history.scrollRestoration = prevScrollRestoration;
      }
    };
  }, []);

  // Restore or reset scroll position whenever the active route changes
  useEffect(() => {
    if (typeof window === "undefined" || !pathname) return;

    const routeKey = getCurrentRouteKey(pathname);
    currentRouteKeyRef.current = routeKey;

    const isPopstate = pendingPopstateRef.current;
    pendingPopstateRef.current = false;

    const isExplicitBack = consumeBackRestoreTarget(pathname);

    // Track in-session route trail so returning to an earlier page (e.g.
    // /dashboard -> /practice/89/report -> /dashboard) restores its state
    const trail = readNavTrail();
    const existingIdx = trail.lastIndexOf(routeKey);
    const isReturningToEarlierRoute =
      existingIdx !== -1 && existingIdx < trail.length - 1;

    if (isReturningToEarlierRoute) {
      writeNavTrail(trail.slice(0, existingIdx + 1));
    } else if (trail[trail.length - 1] !== routeKey) {
      writeNavTrail([...trail, routeKey]);
    }

    const hasHash = Boolean(window.location.hash);
    const savedY = readScrollPosition(routeKey);
    const shouldRestore =
      !hasHash &&
      savedY !== null &&
      savedY > 0 &&
      (isPopstate || isExplicitBack || isReturningToEarlierRoute);

    // Fresh forward navigation (or savedY === 0): settle cleanly without fighting hash anchors
    if (!shouldRestore) {
      isRestoringRef.current = false;
      canPersistScrollRef.current = false;

      if (!hasHash && window.scrollY > 0) {
        window.scrollTo({ top: 0, left: 0, behavior: "instant" });
      }

      const enableTimer = window.setTimeout(() => {
        canPersistScrollRef.current = true;
        saveScrollPosition(routeKey, window.scrollY);
      }, 140);

      return () => {
        window.clearTimeout(enableTimer);
      };
    }

    // Back/return navigation: layout-aware scroll restoration that waits for
    // async-loaded cards/sections while yielding immediately to user input
    const targetY = savedY;
    let cancelled = false;
    let settleTimer: number | null = null;
    let maxTimer: number | null = null;
    let initialRaf: number | null = null;
    let followUpRaf: number | null = null;
    let resizeObserver: ResizeObserver | null = null;
    let mutationObserver: MutationObserver | null = null;

    isRestoringRef.current = true;
    canPersistScrollRef.current = false;

    const notifyRestored = () => {
      window.dispatchEvent(
        new CustomEvent(SCROLL_RESTORED_EVENT, { detail: { y: window.scrollY } })
      );
    };

    const cleanup = (persistFinal: boolean) => {
      if (cancelled) return;
      cancelled = true;
      isRestoringRef.current = false;
      canPersistScrollRef.current = true;

      if (initialRaf !== null) window.cancelAnimationFrame(initialRaf);
      if (followUpRaf !== null) window.cancelAnimationFrame(followUpRaf);
      if (settleTimer !== null) window.clearTimeout(settleTimer);
      if (maxTimer !== null) window.clearTimeout(maxTimer);

      resizeObserver?.disconnect();
      mutationObserver?.disconnect();

      window.removeEventListener("wheel", handleUserInterrupt);
      window.removeEventListener("touchstart", handleUserInterrupt);
      window.removeEventListener("keydown", handleKeyInterrupt);

      notifyRestored();
      if (persistFinal) {
        saveScrollPosition(routeKey, window.scrollY);
      }
    };

    const handleUserInterrupt = () => {
      cleanup(true);
    };

    const handleKeyInterrupt = (e: KeyboardEvent) => {
      if (SCROLL_KEYS.has(e.key)) {
        cleanup(true);
      }
    };

    const applyScrollAttempt = () => {
      if (cancelled) return;

      const docEl = document.documentElement;
      const maxScrollY = Math.max(0, docEl.scrollHeight - window.innerHeight);
      const nextY = Math.min(targetY, maxScrollY);

      if (Math.abs(window.scrollY - nextY) > 1) {
        window.scrollTo({ top: nextY, left: 0, behavior: "instant" });
      }

      notifyRestored();

      // Once document height can satisfy targetY, wait briefly for any second
      // async section before concluding restoration
      if (maxScrollY >= targetY - 2 && Math.abs(window.scrollY - targetY) <= 4) {
        if (settleTimer !== null) window.clearTimeout(settleTimer);
        settleTimer = window.setTimeout(() => {
          if (cancelled) return;
          const latestMax = Math.max(
            0,
            document.documentElement.scrollHeight - window.innerHeight
          );
          const finalY = Math.min(targetY, latestMax);
          if (Math.abs(window.scrollY - finalY) > 2) {
            window.scrollTo({ top: finalY, left: 0, behavior: "instant" });
          }
          cleanup(true);
        }, SETTLE_CONFIRM_MS);
      }
    };

    window.addEventListener("wheel", handleUserInterrupt, { passive: true });
    window.addEventListener("touchstart", handleUserInterrupt, { passive: true });
    window.addEventListener("keydown", handleKeyInterrupt);

    if (typeof ResizeObserver !== "undefined") {
      resizeObserver = new ResizeObserver(() => {
        applyScrollAttempt();
      });
      resizeObserver.observe(document.documentElement);
      if (document.body) {
        resizeObserver.observe(document.body);
      }
    }

    if (typeof MutationObserver !== "undefined" && document.body) {
      mutationObserver = new MutationObserver(() => {
        applyScrollAttempt();
      });
      mutationObserver.observe(document.body, {
        childList: true,
        subtree: true,
      });
    }

    // Immediate attempt on next two animation frames (handles instant cached render
    // as well as Next.js committing scroll right after route change)
    initialRaf = window.requestAnimationFrame(() => {
      applyScrollAttempt();
      followUpRaf = window.requestAnimationFrame(() => {
        applyScrollAttempt();
      });
    });

    maxTimer = window.setTimeout(() => {
      applyScrollAttempt();
      cleanup(true);
    }, MAX_RESTORE_WINDOW_MS);

    return () => {
      cleanup(false);
    };
  }, [pathname]);

  return null;
}
