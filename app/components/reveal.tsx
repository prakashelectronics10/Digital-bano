"use client";

import { createElement, useEffect, useRef, useState, type ReactNode } from "react";

type RevealTag = "a" | "article" | "aside" | "div" | "figure" | "ol" | "section" | "ul";

type RevealItemProps = {
  as: RevealTag;
  children?: ReactNode;
  className?: string;
  href?: string;
  id?: string;
  "aria-hidden"?: boolean | "true" | "false";
  "aria-labelledby"?: string;
  "data-tone"?: string;
};

export function RevealItem({ as, children, ...props }: RevealItemProps) {
  const element = useRef<HTMLElement>(null);
  const [state, setState] = useState<"ready" | "shown">();

  useEffect(() => {
    const node = element.current;
    if (!node || window.matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) return;
    if (node.getBoundingClientRect().top < window.innerHeight - 18) return;

    setState("ready");
    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) {
        setState("shown");
        observer.disconnect();
      }
    }, { rootMargin: "0px 0px -18px 0px" });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  // `as` is restricted to intrinsic HTML tags, so React never calls it as a component.
  // eslint-disable-next-line react-hooks/refs
  return createElement(as, {
    ...props,
    ref: (node: HTMLElement | null) => { element.current = node; },
    "data-reveal-state": state,
  }, children);
}
