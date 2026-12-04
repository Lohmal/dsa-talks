"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";

// Result charts as plain rows: the name on top (wrapping on phones, never cut), the bar under it,
// the number on the right. Hovering or tapping a piece shows its exact numbers (title).
type Stat = {
  questionId: string;
  text: string;
  average: number | null;
  count: number;
  distribution: Record<1 | 2 | 3 | 4 | 5, number>;
};

// 5 (strongly agree) in navy through 1 (strongly disagree) in red.
const SCALE = [
  { value: 5, label: "Kesinlikle katılıyorum", color: "#13224b", text: "#fff" },
  { value: 4, label: "Katılıyorum", color: "#4a64a8", text: "#fff" },
  { value: 3, label: "Kararsızım", color: "#b9c1d6", text: "#13224b" },
  { value: 2, label: "Katılmıyorum", color: "#f08a95", text: "#13224b" },
  { value: 1, label: "Kesinlikle katılmıyorum", color: "#d7182a", text: "#fff" },
] as const;

const EASE = [0.22, 1, 0.36, 1] as const;

// A bar that grows from the left when the page opens (not when motion is reduced).
function Grow({
  share,
  className,
  style,
  title,
  children,
}: {
  share: number;
  className: string;
  style?: React.CSSProperties;
  title?: string;
  children?: React.ReactNode;
}) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      title={title}
      className={className}
      style={{ ...style, width: `${share}%`, transformOrigin: "left" }}
      initial={reduce ? false : { scaleX: 0 }}
      animate={{ scaleX: 1 }}
      transition={{ duration: 0.7, ease: EASE }}
    >
      {children}
    </motion.div>
  );
}

function Row({ index, name, side, children }: { index?: number; name: string; side: React.ReactNode; children: React.ReactNode }) {
  return (
    <li>
      <div className="mb-1.5 flex items-start justify-between gap-4">
        <p className="min-w-0 text-sm font-semibold text-ink">
          {index !== undefined && <span className="mr-1.5 text-muted">{index}.</span>}
          {name}
        </p>
        <p className="shrink-0 text-sm text-muted">{side}</p>
      </div>
      {children}
    </li>
  );
}

// Long lists (many questions or courses) show their first rows and open the rest on request.
const FIRST = 8;
function Rows({ children }: { children: React.ReactNode[] }) {
  const [all, setAll] = useState(false);
  const hidden = children.length - FIRST;
  return (
    <>
      <ul className="space-y-5">{all || hidden <= 0 ? children : children.slice(0, FIRST)}</ul>
      {hidden > 0 && (
        <button
          type="button"
          onClick={() => setAll(!all)}
          aria-expanded={all}
          className="mt-5 inline-flex min-h-10 items-center gap-1.5 text-sm font-bold text-brand hover:underline"
        >
          <ChevronDown className={`size-4 transition-transform duration-200 ${all ? "rotate-180" : ""}`} />
          {all ? "Daha az göster" : `Tümünü göster (${hidden} daha)`}
        </button>
      )}
    </>
  );
}

const Track = ({ children }: { children?: React.ReactNode }) => (
  <div className="flex h-3 overflow-hidden rounded-full bg-surface ring-1 ring-line">{children}</div>
);

// unit: what `count` counts ("yanıt" per question; "puan" when a row adds up several questions).
export function AverageChart({ stats, unit = "yanıt" }: { stats: Stat[]; unit?: string }) {
  return (
    <Rows>
      {stats.map((stat, index) => (
        <Row
          key={stat.questionId}
          index={index + 1}
          name={stat.text}
          side={
            stat.average === null ? (
              "Yanıt yok"
            ) : (
              <>
                <span className="text-base font-extrabold text-ink">{stat.average.toFixed(2)}</span> / 5
                <span className="block text-right text-xs">
                  {stat.count} {unit}
                </span>
              </>
            )
          }
        >
          <Track>
            {stat.average !== null && (
              <Grow share={(stat.average / 5) * 100} className="rounded-full bg-brand" title={`${stat.average.toFixed(2)} / 5 · ${stat.count} ${unit}`} />
            )}
          </Track>
        </Row>
      ))}
    </Rows>
  );
}

export function DistributionChart({ stats, unit = "yanıt" }: { stats: Stat[]; unit?: string }) {
  return (
    <div className="space-y-5">
      <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted" aria-label="Renkler">
        {SCALE.map(({ value, label, color }) => (
          <li key={value} className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-sm" style={{ background: color }} />
            {value} · {label}
          </li>
        ))}
      </ul>
      <Rows>
        {stats.map((stat, index) => (
          <Row key={stat.questionId} index={index + 1} name={stat.text} side={`${stat.count} ${unit}`}>
            <div className="flex h-6 overflow-hidden rounded-lg bg-surface ring-1 ring-line">
              {stat.count > 0 &&
                SCALE.map(({ value, label, color, text }) => {
                  const people = stat.distribution[value];
                  if (!people) return null;
                  const share = (people / stat.count) * 100;
                  return (
                    <Grow
                      key={value}
                      share={share}
                      className="grid place-items-center text-[11px] font-bold"
                      style={{ background: color, color: text }}
                      title={`${value} · ${label}: %${Math.round(share)} (${people} kişi)`}
                    >
                      {share >= 10 && `%${Math.round(share)}`}
                    </Grow>
                  );
                })}
            </div>
          </Row>
        ))}
      </Rows>
    </div>
  );
}

type Choice = { respondents: number; options: { label: string; count: number }[] };

// Topic preferences: how many people ticked each option, most picked first.
export function ChoiceChart({ stat }: { stat: Choice }) {
  return (
    <Rows>
      {stat.options.map((option) => {
        const share = stat.respondents ? Math.round((option.count / stat.respondents) * 100) : 0;
        return (
          <Row
            key={option.label}
            name={option.label}
            side={
              <>
                <span className="text-base font-extrabold text-ink">{option.count}</span> kişi · %{share}
              </>
            }
          >
            <Track>{option.count > 0 && <Grow share={share} className="rounded-full bg-ink" title={`${option.count} kişi (%${share})`} />}</Track>
          </Row>
        );
      })}
    </Rows>
  );
}
