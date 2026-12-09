"use client";

import React, { useEffect, useRef, useState, ReactNode } from "react";
import { SCROLL_RESTORED_EVENT } from "@/lib/pageStateCache";

type RevealState = "hidden" | "visible" | "settled" | "instant";

interface ScrollRevealProps {
  children: ReactNode;
  className?: string;
  delay?: number;
  immediate?: boolean;
}

export default function ScrollReveal({
  children,
  className = "",
  delay = 0,
  immediate = false,
}: ScrollRevealProps) {
  const [state, setState] = useState<RevealState>(
    immediate ? "instant" : "hidden"
  );
  const ref = useRef<HTMLDivElement>(null);
  const stateRef = useRef<RevealState>(immediate ? "instant" : "hidden");

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    if (immediate) return;
    const element = ref.current;
    if (!element || typeof window === "undefined") return;

    const prefersReduced =
      window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let settleTimer: number | null = null;
    let rafId: number | null = null;

    const reveal = (asInstant: boolean) => {
      if (stateRef.current !== "hidden") return;
      if (asInstant || prefersReduced) {
        stateRef.current = "instant";
        setState("instant");
        return;
      }
      stateRef.current = "visible";
      setState("visible");
      settleTimer = window.setTimeout(() => {
        stateRef.current = "settled";
        setState("settled");
      }, 720 + Math.max(0, delay));
    };

    const checkPosition = (preferInstantOnScrolled: boolean) => {
      const el = ref.current;
      if (!el || stateRef.current !== "hidden") return false;
      const rect = el.getBoundingClientRect();
      const viewportH = window.innerHeight || 800;

      // Element is already above the viewport (user returned to a lower scrollY)
      if (rect.bottom <= 24) {
        reveal(true);
        return true;
      }

      // Element is inside the visible viewport
      if (rect.top <= viewportH * 0.97) {
        const shouldSnap = preferInstantOnScrolled && window.scrollY > 40;
        reveal(shouldSnap);
        return true;
      }

      return false;
    };

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (stateRef.current !== "hidden") {
            observer.disconnect();
            return;
          }
          if (entry.isIntersecting) {
            reveal(false);
            observer.disconnect();
            return;
          }
          // Already scrolled past above viewport
          if (entry.boundingClientRect.bottom <= 24) {
            reveal(true);
            observer.disconnect();
            return;
          }
        }
      },
      {
        threshold: 0.02,
        rootMargin: "0px 0px -24px 0px",
      }
    );

    observer.observe(element);

    // Initial check on next animation frame (keeps React 19 ESLint clean and
    // ensures elements already in/above viewport reveal promptly)
    rafId = window.requestAnimationFrame(() => {
      if (prefersReduced) {
        reveal(true);
        observer.disconnect();
        return;
      }
      if (checkPosition(true)) {
        observer.disconnect();
      }
    });

    const handleScrollRestored = () => {
      if (checkPosition(true)) {
        observer.disconnect();
      }
    };

    window.addEventListener(SCROLL_RESTORED_EVENT, handleScrollRestored);

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      if (settleTimer !== null) window.clearTimeout(settleTimer);
      observer.disconnect();
      window.removeEventListener(SCROLL_RESTORED_EVENT, handleScrollRestored);
    };
  }, [delay, immediate]);

  const stateClass =
    state === "hidden"
      ? "scroll-reveal-hidden"
      : state === "visible"
      ? "scroll-reveal-visible"
      : state === "settled"
      ? "scroll-reveal-settled"
      : "scroll-reveal-instant";

  return (
    <div
      ref={ref}
      style={
        state === "visible" && delay > 0
          ? { transitionDelay: `${delay}ms` }
          : undefined
      }
      className={`${stateClass} ${className}`}
    >
      {children}
    </div>
  );
}
