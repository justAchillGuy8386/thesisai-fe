"use client";

import React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  markBackRestoreTarget,
  readNavTrail,
} from "@/lib/pageStateCache";

interface BackLinkProps {
  href: string;
  className?: string;
  title?: string;
  children: React.ReactNode;
}

/**
 * Smart in-app Back link that pops browser history (`router.back()`) when the
 * immediately preceding route in this session matches `href`, avoiding duplicate
 * `/dashboard` entries in history so pressing Browser Back from `/dashboard`
 * returns cleanly to `/`. Falls back to direct `<Link scroll={false}>` when
 * opened directly in a new tab or via deep link.
 */
export default function BackLink({
  href,
  className,
  title,
  children,
}: BackLinkProps) {
  const router = useRouter();

  const handleClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    // Allow browser default for new-tab / modifier clicks
    if (
      e.button !== 0 ||
      e.metaKey ||
      e.ctrlKey ||
      e.shiftKey ||
      e.altKey
    ) {
      return;
    }

    const targetPath = href.split("?")[0];
    markBackRestoreTarget(targetPath);

    const trail = readNavTrail();
    const prevEntry = trail.length >= 2 ? trail[trail.length - 2] : null;
    const prevPath = prevEntry ? prevEntry.split("?")[0] : null;

    if (prevPath === targetPath && window.history.length > 1) {
      e.preventDefault();
      router.back();
    }
  };

  return (
    <Link
      href={href}
      scroll={false}
      onClick={handleClick}
      className={className}
      title={title}
    >
      {children}
    </Link>
  );
}
