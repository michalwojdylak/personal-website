"use client";

import { useLayoutEffect, useRef, useState, type PointerEvent } from "react";
import type { ContributionYear } from "@/lib/contributions";

const CELL = 10;
const STEP = 13;
const LEFT = 28;
const TOP = 16;
const DAY_MS = 24 * 60 * 60 * 1000;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WEEKDAYS = [[1, "Mon"], [3, "Wed"], [5, "Fri"]] as const;
/** Fill opacity per level; level 0 is drawn in the border color instead. */
const OPACITY = [1, 0.3, 0.5, 0.75, 1];

const dayFormat = new Intl.DateTimeFormat("en-US", { dateStyle: "long", timeZone: "UTC" });

function plural(count: number) {
  return `${count.toLocaleString("en-US")} contribution${count === 1 ? "" : "s"}`;
}

function fill(level: number) {
  return level === 0 ? "hsl(var(--border))" : "hsl(var(--accent))";
}

/** Levels split the active days into quartiles, so one busy day does not flatten the rest. */
function levelFor(count: number, active: number[]) {
  if (count === 0) return 0;
  const at = (ratio: number) => active[Math.min(active.length - 1, Math.floor(active.length * ratio))];
  if (count <= at(0.25)) return 1;
  if (count <= at(0.5)) return 2;
  if (count <= at(0.75)) return 3;
  return 4;
}

interface Tooltip {
  text: string;
  x: number;
  y: number;
}

/** `today` comes from the server so the static render and hydration agree. */
export function ContributionHeatmap({ years, today }: { years: ContributionYear[]; today: string }) {
  const [selected, setSelected] = useState(years[0]);
  const [tooltip, setTooltip] = useState<Tooltip | null>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);

  // Keep the tooltip inside the card for cells near either edge.
  useLayoutEffect(() => {
    const element = tooltipRef.current;
    const wrapper = wrapperRef.current;
    if (!tooltip || !element || !wrapper) return;
    const half = element.offsetWidth / 2;
    element.style.left = `${Math.max(half, Math.min(tooltip.x, wrapper.clientWidth - half))}px`;
  }, [tooltip]);

  const showTooltip = (event: PointerEvent<SVGRectElement>, text: string) => {
    const wrapper = wrapperRef.current;
    if (!wrapper) return;
    const cell = event.currentTarget.getBoundingClientRect();
    const bounds = wrapper.getBoundingClientRect();
    setTooltip({ text, x: cell.left - bounds.left + cell.width / 2, y: cell.top - bounds.top });
  };

  const { year, days } = selected;
  const start = Date.UTC(year, 0, 1);
  const offset = new Date(start).getUTCDay();
  const active = Object.values(days).sort((a, b) => a - b);

  // Lay out the whole year so every year has the same width; future days stay faded.
  const cells = [];
  for (let i = 0; ; i++) {
    const date = new Date(start + i * DAY_MS).toISOString().slice(0, 10);
    if (!date.startsWith(String(year))) break;
    const slot = i + offset;
    const x = LEFT + Math.floor(slot / 7) * STEP;
    const y = TOP + (slot % 7) * STEP;
    if (date > today) {
      cells.push(
        <rect key={date} x={x} y={y} width={CELL} height={CELL} rx={2} fill={fill(0)} opacity={0.4} />,
      );
      continue;
    }
    const count = days[date] ?? 0;
    const level = levelFor(count, active);
    const text = `${plural(count)} on ${dayFormat.format(new Date(`${date}T00:00:00Z`))}`;
    cells.push(
      <rect
        key={date}
        x={x}
        y={y}
        width={CELL}
        height={CELL}
        rx={2}
        fill={fill(level)}
        fillOpacity={OPACITY[level]}
        onPointerEnter={(event) => showTooltip(event, text)}
      >
        <title>{text}</title>
      </rect>,
    );
  }

  const width = LEFT + 53 * STEP;
  const height = TOP + 7 * STEP;
  const total = years.reduce((sum, entry) => sum + entry.total, 0);

  return (
    <div>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <p className="text-sm text-muted-foreground">
          {plural(total)} since {years[years.length - 1].year}
        </p>
        <div role="group" aria-label="Year" className="flex flex-wrap gap-1.5">
          {years.map((entry) => {
            const isSelected = entry.year === year;
            return (
              <button
                key={entry.year}
                type="button"
                aria-pressed={isSelected}
                onClick={() => {
                  setTooltip(null);
                  setSelected(entry);
                }}
                className={`rounded-md border px-2.5 py-1 text-left transition-colors ${
                  isSelected
                    ? "border-accent bg-card text-foreground"
                    : "border-border text-muted-foreground hover:text-foreground"
                }`}
              >
                <span className="block text-sm font-semibold tabular-nums">{entry.year}</span>
                <span className="block text-xs tabular-nums">
                  {entry.total.toLocaleString("en-US")}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div ref={wrapperRef} className="relative mt-4 rounded-lg border border-border bg-card p-4">
        <div className="overflow-x-auto" onScroll={() => setTooltip(null)}>
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="block w-full text-muted-foreground"
            style={{ minWidth: width }}
            role="img"
            aria-label={`${year}: ${plural(selected.total)}`}
            onPointerLeave={() => setTooltip(null)}
          >
            {MONTHS.map((month, m) => {
              const dayOfYear = (Date.UTC(year, m, 1) - start) / DAY_MS;
              return (
                <text key={month} x={LEFT + Math.floor((dayOfYear + offset) / 7) * STEP} y={10} fontSize={9} fill="currentColor">
                  {month}
                </text>
              );
            })}
            {WEEKDAYS.map(([row, name]) => (
              <text key={name} x={0} y={TOP + row * STEP + 8} fontSize={9} fill="currentColor">
                {name}
              </text>
            ))}
            {cells}
          </svg>
        </div>

        <div aria-hidden="true" className="mt-3 flex items-center justify-end gap-1 text-xs text-muted-foreground">
          <span className="mr-1">Less</span>
          {[0, 1, 2, 3, 4].map((level) => (
            <svg key={level} width={CELL} height={CELL}>
              <rect width={CELL} height={CELL} rx={2} fill={fill(level)} fillOpacity={OPACITY[level]} />
            </svg>
          ))}
          <span className="ml-1">More</span>
        </div>

        {tooltip && (
          <div
            ref={tooltipRef}
            role="presentation"
            className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-md border border-border bg-background px-2.5 py-1.5 text-xs font-medium shadow-lg"
            style={{ left: tooltip.x, top: tooltip.y - 6 }}
          >
            {tooltip.text}
          </div>
        )}
      </div>
    </div>
  );
}
