"use client";

import { useEffect, useRef, useState } from "react";

// A wide table with a second scrollbar above it, so it can be scrolled sideways without first
// going down to its bottom. Both bars move together.
export default function TopScroll({ children }: { children: React.ReactNode }) {
  const top = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);

  useEffect(() => {
    const element = body.current;
    if (!element) return;
    const measure = () => setWidth(element.scrollWidth > element.clientWidth ? element.scrollWidth : 0);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    if (element.firstElementChild) observer.observe(element.firstElementChild);
    return () => observer.disconnect();
  }, []);

  const follow = (from: HTMLDivElement | null, to: HTMLDivElement | null) => {
    if (from && to && to.scrollLeft !== from.scrollLeft) to.scrollLeft = from.scrollLeft;
  };

  return (
    <>
      {width > 0 && (
        <div ref={top} aria-hidden onScroll={() => follow(top.current, body.current)} className="overflow-x-auto border-b border-line">
          <div style={{ width, height: 1 }} />
        </div>
      )}
      <div ref={body} onScroll={() => follow(body.current, top.current)} className="overflow-x-auto">
        {children}
      </div>
    </>
  );
}
