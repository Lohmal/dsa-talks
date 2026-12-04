"use client";

import { useEffect, useRef, useState } from "react";
import { motion, useAnimationControls, useReducedMotion } from "motion/react";

const LENGTH = 6;

// The e-mailed sign-in code as six boxes. Typing moves to the next box, Backspace to the previous
// one; pasting (or the phone's "fill from e-mail" suggestion) fills every box at once. The six
// digits go to the form as one "code" field; when the last box is filled the form is sent.
// error: a new object after each wrong code (the form state), which shakes the boxes and empties them.
export default function CodeInput({ onComplete, error, disabled }: { onComplete: () => void; error?: object; disabled?: boolean }) {
  const [digits, setDigits] = useState<string[]>(() => Array(LENGTH).fill(""));
  const boxes = useRef<(HTMLInputElement | null)[]>([]);
  const shake = useAnimationControls();
  const reduce = useReducedMotion();

  // A wrong code: empty the boxes (while rendering, React's way to reset state on a new prop),
  // then shake and start again from the first one.
  const [shownError, setShownError] = useState(error);
  if (error !== shownError) {
    setShownError(error);
    if (error) setDigits(Array(LENGTH).fill(""));
  }
  useEffect(() => {
    if (!error) return;
    boxes.current[0]?.focus();
    if (!reduce) void shake.start({ x: [0, -10, 10, -7, 7, -3, 0], transition: { duration: 0.45 } });
  }, [error, reduce, shake]);

  // Puts the digits of `text` into the boxes from `start` on; sends the form once all are filled.
  const fill = (start: number, text: string) => {
    const all = text.replace(/\D/g, "");
    if (all.length >= LENGTH) start = 0; // a whole code always fills from the first box
    const incoming = all.slice(0, LENGTH - start).split("");
    if (!incoming.length) return;
    const next = [...digits];
    incoming.forEach((digit, i) => (next[start + i] = digit));
    setDigits(next);
    const firstEmpty = next.findIndex((digit) => !digit);
    const after = start + incoming.length;
    boxes.current[after < LENGTH ? after : firstEmpty === -1 ? LENGTH - 1 : firstEmpty]?.focus();
    if (firstEmpty === -1) setTimeout(onComplete, 120); // let the last box show its digit first
  };

  const onKeyDown = (index: number, event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Backspace") {
      event.preventDefault();
      const next = [...digits];
      const target = digits[index] ? index : Math.max(0, index - 1);
      next[target] = "";
      setDigits(next);
      boxes.current[target]?.focus();
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      boxes.current[Math.max(0, index - 1)]?.focus();
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      boxes.current[Math.min(LENGTH - 1, index + 1)]?.focus();
    }
  };

  return (
    <motion.div animate={shake} role="group" aria-label="6 haneli doğrulama kodu" className="mt-2 flex justify-between gap-2 sm:gap-3">
      <input type="hidden" name="code" value={digits.join("")} />
      {digits.map((digit, index) => (
        <motion.input
          key={index}
          ref={(element) => {
            boxes.current[index] = element;
          }}
          value={digit}
          // The phone offers the e-mailed code on the first box; it then arrives as all six digits.
          autoComplete={index === 0 ? "one-time-code" : "off"}
          autoFocus={index === 0}
          inputMode="numeric"
          aria-label={`${index + 1}. hane`}
          disabled={disabled}
          onChange={(event) => {
            const value = event.target.value;
            if (!value) return;
            // A typed digit replaces the box's digit; more than one character is a paste or autofill.
            fill(index, value.length === 2 && digit ? value.replace(digit, "") : value);
          }}
          onKeyDown={(event) => onKeyDown(index, event)}
          onPaste={(event) => {
            event.preventDefault();
            fill(index, event.clipboardData.getData("text"));
          }}
          onFocus={(event) => event.target.select()}
          animate={digit && !reduce ? { scale: [1, 1.08, 1] } : { scale: 1 }}
          transition={{ duration: 0.18 }}
          className={`size-12 min-w-0 rounded-xl border-0 bg-surface text-center font-mono text-2xl font-extrabold text-ink caret-brand ring-1 transition-[box-shadow,background-color] duration-150 outline-none focus:bg-white focus:ring-2 focus:ring-brand disabled:opacity-60 sm:size-14 ${
            digit ? "bg-white ring-ink/30" : "ring-line"
          } ${error && !digit ? "ring-brand/40" : ""}`}
        />
      ))}
    </motion.div>
  );
}
