"use client";

import { type ReactNode, useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

const STEP_MS = 3500;

/**
 * One line of boxes. When they do not all fit, the line moves on by itself
 * until the visitor takes over by touching, scrolling or using the keyboard.
 */
export function AutoScrollStrip({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  const listRef = useRef<HTMLUListElement>(null);

  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let hovered = false;
    const timer = window.setInterval(() => {
      const hidden = list.scrollWidth - list.clientWidth;
      if (hidden < 2 || hovered || document.hidden) return;
      const atEnd = list.scrollLeft >= hidden - 2;
      list.scrollTo({
        left: atEnd ? 0 : list.scrollLeft + list.clientWidth * 0.75,
        behavior: "smooth",
      });
    }, STEP_MS);

    const enter = () => {
      hovered = true;
    };
    const leave = () => {
      hovered = false;
    };
    const stop = () => window.clearInterval(timer);
    list.addEventListener("mouseenter", enter);
    list.addEventListener("mouseleave", leave);
    for (const event of ["touchstart", "wheel", "focusin"]) {
      list.addEventListener(event, stop, { passive: true });
    }
    return () => {
      stop();
      list.removeEventListener("mouseenter", enter);
      list.removeEventListener("mouseleave", leave);
      for (const event of ["touchstart", "wheel", "focusin"]) {
        list.removeEventListener(event, stop);
      }
    };
  }, []);

  return (
    <ul
      ref={listRef}
      className={cn(
        "flex gap-3 overflow-x-auto pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
        className,
      )}
    >
      {children}
    </ul>
  );
}
