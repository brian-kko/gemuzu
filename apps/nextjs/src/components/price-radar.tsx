"use client";

import type { CSSProperties, KeyboardEvent } from "react";
import { useRef, useState } from "react";

import type { ComparedDeal } from "./deal-cards";
import { price, storeName } from "./game-ui";

interface Dot {
  key: string;
  deal: ComparedDeal["deal"];
  savingCents: number;
  fraction: number;
  titleMatch: boolean;
}

const centre = 110;
const outerRadius = 100;
const radiusFor = (fraction: number) => outerRadius * fraction ** 2;
const rings = [
  { fraction: 0.5, dash: "2 3" },
  { fraction: 0.75, dash: "5 3" },
  { fraction: 0.9, dash: undefined },
];
const percent = new Intl.NumberFormat("en-US", {
  style: "percent",
  maximumFractionDigits: 1,
});

function radarSectors(groups: ComparedDeal[]) {
  const counts = new Map<string, number>();
  const dots = groups.flatMap<Dot>(({ key, deal, comparison }) => {
    if (comparison.kind !== "cheaper" && comparison.kind !== "same") return [];
    const name = storeName(deal.storeId);
    counts.set(name, (counts.get(name) ?? 0) + 1);
    const savingCents =
      comparison.kind === "cheaper" ? comparison.savingCents : 0;
    return [
      {
        key,
        deal,
        savingCents,
        fraction: savingCents > 0 ? savingCents / comparison.steamCents : 0,
        titleMatch: comparison.titleMatch,
      },
    ];
  });
  const stores = [...counts]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 5)
    .map(([name]) => name);
  const sectors = stores.map((name) => ({ name, dots: [] as Dot[] }));
  const other = { name: "Other", dots: [] as Dot[] };
  for (const dot of dots) {
    const sector =
      sectors.find(({ name }) => name === storeName(dot.deal.storeId)) ?? other;
    sector.dots.push(dot);
  }
  if (other.dots.length) sectors.push(other);
  for (const sector of sectors)
    sector.dots.sort((a, b) => b.savingCents - a.savingCents);
  return sectors;
}

function labelFor({ deal, savingCents, titleMatch }: Dot) {
  const saving =
    savingCents > 0
      ? `${price(savingCents / 100)} less than Steam`
      : "same price as Steam";
  return `${deal.title}: ${price(deal.cheapestPrice)} at ${storeName(deal.storeId)}, ${saving}${titleMatch ? " (matched by title)" : ""}`;
}

export function PriceRadar({
  groups,
  beatSteam,
  steamSales,
  cantCompare,
  biggest,
}: {
  groups: ComparedDeal[];
  beatSteam: number;
  steamSales: number;
  cantCompare: number;
  biggest?: string;
}) {
  const [hovered, setHovered] = useState<string>();
  const [focused, setFocused] = useState<string>();
  const [selected, setSelected] = useState<string>();
  const plot = useRef<SVGSVGElement>(null);
  const sectors = radarSectors(groups);
  const step = sectors.length ? (Math.PI * 2) / sectors.length : 0;
  // Centre the sectors off the vertical axis to leave room for the HTML labels.
  const start = -Math.PI / 2 + (sectors.length % 2 ? step / 4 : 0);
  const dots = sectors.flatMap((sector, sectorIndex) =>
    sector.dots.map((dot, index) => {
      const angle =
        start + (sectorIndex + (index + 0.5) / sector.dots.length) * step;
      const radius =
        dot.savingCents > 0
          ? radiusFor(Math.min(1, dot.fraction))
          : 8 + (index % 3) * 6;
      return {
        ...dot,
        x: centre + radius * Math.cos(angle),
        y: centre + radius * Math.sin(angle),
      };
    }),
  );
  const best = dots.find(({ key }) => key === biggest);
  const tabStop =
    dots.find(({ deal }) => deal.id === selected) ?? best ?? dots[0];
  const active = dots.find(({ deal }) => deal.id === (hovered ?? focused));

  function moveFocus(event: KeyboardEvent, index: number) {
    const { key } = event;
    const direction =
      key === "ArrowRight" || key === "ArrowDown"
        ? 1
        : key === "ArrowLeft" || key === "ArrowUp"
          ? -1
          : 0;
    if (direction === 0) return;
    event.preventDefault();
    const next = (index + direction + dots.length) % dots.length;
    plot.current?.querySelectorAll<SVGAElement>("a")[next]?.focus();
  }

  return (
    <figure
      className="price-radar"
      role="group"
      aria-label={`Price Radar: ${beatSteam} ${beatSteam === 1 ? "deal" : "deals"} below Steam${dots.length ? ", use arrow keys" : ""}`}
    >
      <div className="price-radar-stage">
        <svg
          ref={plot}
          className="price-radar-plot"
          viewBox="0 0 220 220"
          role="group"
          aria-label="Store offers by percentage below Steam"
        >
          <g className="price-radar-grid" aria-hidden="true">
            <circle cx={centre} cy={centre} r={outerRadius} />
            {rings.map(({ fraction, dash }) => (
              <circle
                key={fraction}
                cx={centre}
                cy={centre}
                r={radiusFor(fraction)}
                strokeDasharray={dash}
              />
            ))}
            {sectors.length > 1 &&
              sectors.map(({ name }, index) => {
                const angle = start + step * index;
                return (
                  <line
                    key={name}
                    x1={centre}
                    y1={centre}
                    x2={centre + outerRadius * Math.cos(angle)}
                    y2={centre + outerRadius * Math.sin(angle)}
                  />
                );
              })}
          </g>
          {dots.map((dot, index) => {
            const { deal, x, y, savingCents, titleMatch } = dot;
            const anchor = `offer-${encodeURIComponent(deal.id)}`;
            return (
              <a
                key={deal.id}
                className="price-radar-link"
                href={
                  deal.steamAppId == null
                    ? `#${encodeURIComponent(anchor)}`
                    : `/game/${deal.steamAppId}`
                }
                tabIndex={dot === tabStop ? 0 : -1}
                aria-label={labelFor(dot)}
                aria-description={
                  savingCents > 0
                    ? `${percent.format(dot.fraction)} below Steam${dot === best ? " · Biggest saving" : ""}`
                    : undefined
                }
                data-match={titleMatch ? "title" : "app"}
                data-saving={savingCents > 0 ? "yes" : "tie"}
                onPointerEnter={() => setHovered(deal.id)}
                onPointerLeave={() => setHovered(undefined)}
                onFocus={() => {
                  setHovered(undefined);
                  setFocused(deal.id);
                  setSelected(deal.id);
                }}
                onBlur={() => setFocused(undefined)}
                onKeyDown={(event) => moveFocus(event, index)}
              >
                <circle className="price-radar-hit" cx={x} cy={y} r="9" />
                <g className="price-radar-dot" aria-hidden="true">
                  <circle className="price-radar-focus" cx={x} cy={y} r="9" />
                  {dot === best && (
                    <circle className="price-radar-best" cx={x} cy={y} r="7" />
                  )}
                  <circle
                    className="price-radar-mark"
                    cx={x}
                    cy={y}
                    r={savingCents > 0 ? 4 : 3}
                  />
                </g>
              </a>
            );
          })}
        </svg>
        {sectors.map(({ name }, index) => {
          const midpoint = start + step * (index + 0.5);
          const side = Math.cos(midpoint) < 0 ? "left" : "right";
          const offset = Math.sin(midpoint) * 96;
          return (
            <span
              key={name}
              className="price-radar-sector"
              data-side={side}
              style={{ "--sector-y": `${offset}px` } as CSSProperties}
            >
              {name}
            </span>
          );
        })}
      </div>
      <div className="price-radar-key">
        <div className="price-visual-heading" aria-hidden="true">
          Price Radar
        </div>
        <div className="price-radar-scale" aria-label="Savings below Steam">
          {rings.map(({ fraction, dash }) => (
            <span key={fraction} data-dash={dash}>
              {percent.format(fraction)}
            </span>
          ))}{" "}
          below Steam
        </div>
        {/* A wrapping list, so no separator dangles at a line end. */}
        <ul className="price-radar-legend">
          <li>● beats Steam</li>
          <li>○ matched by title</li>
          <li>◎ biggest saving</li>
          <li>• same as Steam</li>
        </ul>
      </div>
      <figcaption className="price-radar-caption">
        <span>
          {beatSteam} beat Steam · {steamSales} Steam{" "}
          {steamSales === 1 ? "sale" : "sales"} · {cantCompare} can’t compare
        </span>
        <span
          className="price-radar-detail"
          title={active ? labelFor(active) : undefined}
        >
          {active ? labelFor(active) : null}
        </span>
      </figcaption>
    </figure>
  );
}
