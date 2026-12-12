"use client";

import type { CSSProperties, KeyboardEvent, MouseEvent } from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

import type { ComparedDeal } from "./deal-cards";
import { offerAnchor } from "./deal-cards";
import { price, storeName } from "./game-ui";

const tau = Math.PI * 2;
const introMs = 1800;
const reducedMotion = "(prefers-reduced-motion: reduce)";
const sweepKey = "gemuzu-radar-swept";
const percent = new Intl.NumberFormat("en-US", {
  style: "percent",
  maximumFractionDigits: 0,
});

interface Contact {
  key: string;
  deal: ComparedDeal["deal"];
  store: string;
  storeId: string;
  savingCents: number;
  steamCents: number;
  /** Share below Steam: the radar's spatial measure (centre = deepest). */
  fraction: number;
  titleMatch: boolean;
  angle: number;
  radius: number;
}

const seller = (deal: ComparedDeal["deal"]) =>
  storeName(deal.storeId, deal.storeName, deal.url);

/** Ring radius (0..1 of the plot) for a share below Steam. A square-root
 *  scale: store deals bunch at 70–95% off, so the inner rings get room. */
const ringFor = (fraction: number) =>
  0.22 + 0.72 * Math.sqrt(1 - Math.min(1, Math.max(0, fraction)));

const labelFor = (contact: Contact) =>
  `${contact.deal.title}: ${price(contact.deal.cheapestPrice)} at ${contact.store}, ${
    contact.savingCents > 0
      ? `${price(contact.savingCents / 100)} less than Steam`
      : "same price as Steam"
  }${contact.titleMatch ? " (matched by title)" : ""}`;

/** Contacts and store sectors: deeper discounts sit nearer the centre. */
function plot(groups: ComparedDeal[]) {
  const counts = new Map<string, { count: number; id: string }>();
  const raw = groups.flatMap(({ key, deal, comparison }) => {
    if (comparison.kind !== "cheaper" && comparison.kind !== "same") return [];
    const store = seller(deal);
    const entry = counts.get(store) ?? { count: 0, id: deal.storeId ?? "" };
    entry.count += 1;
    counts.set(store, entry);
    const savingCents =
      comparison.kind === "cheaper" ? comparison.savingCents : 0;
    return [
      {
        key,
        deal,
        store,
        storeId: deal.storeId ?? "",
        savingCents,
        steamCents: comparison.steamCents,
        fraction: savingCents > 0 ? savingCents / comparison.steamCents : 0,
        titleMatch: comparison.titleMatch,
      },
    ];
  });
  const named = [...counts]
    .sort((a, b) => b[1].count - a[1].count || a[0].localeCompare(b[0]))
    .slice(0, counts.size > 4 ? 3 : 4)
    .map(([name, { id }]) => ({ name, id }));
  const sectors = [
    ...named,
    ...(raw.some((c) => !named.some((s) => s.name === c.store))
      ? [{ name: "Other", id: "" }]
      : []),
  ];
  const step = sectors.length ? tau / sectors.length : tau;
  // Sector labels sit on the diagonals (the stage's corners), where they
  // have room; a third sector takes the bottom.
  const firstMid =
    sectors.length === 3 ? -150 : sectors.length === 4 ? -135 : -45;
  const start = (firstMid * Math.PI) / 180 - step / 2;
  const contacts: Contact[] = [];
  sectors.forEach((sector, index) => {
    const inSector = raw
      .filter((c) =>
        sector.name === "Other"
          ? !named.some((s) => s.name === c.store)
          : c.store === sector.name,
      )
      .sort((a, b) => b.fraction - a.fraction);
    inSector.forEach((c, j) => {
      contacts.push({
        ...c,
        angle:
          start + (index + 0.14 + (0.72 * (j + 0.5)) / inSector.length) * step,
        radius: ringFor(c.fraction),
      });
    });
  });
  return { contacts, sectors, step, start };
}

function readColors(element: HTMLElement) {
  const style = getComputedStyle(element);
  const read = (name: string, fallback: string) =>
    style.getPropertyValue(name).trim() || fallback;
  return {
    signal: read("--signal", "#c8ed78"),
    ink: read("--foreground", "#f2f4eb"),
    muted: read("--muted-foreground", "#b6bcad"),
    line: read("--border", "#2c3227"),
  };
}

/** A soft glow sprite, drawn once per colour (no per-frame shadowBlur). */
function glowSprite(color: string) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, color);
  gradient.addColorStop(0.22, color);
  gradient.addColorStop(1, "transparent");
  ctx.globalAlpha = 0.4;
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 64, 64);
  return canvas;
}

/**
 * Deals header: a HUD radar of offers that beat or tie Steam. Distance from
 * the centre is the share below Steam (rings at −50/−75/−90%); sectors are
 * stores. One intro sweep per session finds each contact; the sonar ripple
 * leaves from the biggest dollar saving. Hover or focus locks on and fills
 * the readout; click jumps to the deal (on touch, the first tap inspects).
 * The canvas is decoration: an accessible list of links carries the data.
 */
export function HudRadar({
  groups,
  beatSteam,
  comparisonCoverage,
  steamSales,
  ties,
  steamCheaper,
  cantCompare,
  biggest,
}: {
  groups: ComparedDeal[];
  beatSteam: number;
  comparisonCoverage: string;
  steamSales: number;
  ties: number;
  steamCheaper: number;
  cantCompare: number;
  /** Key of the biggest dollar saving. */
  biggest?: string;
}) {
  const { contacts, sectors, step, start } = useMemo(
    () => plot(groups),
    [groups],
  );
  const best = contacts.find((c) => c.key === biggest);
  const [active, setActive] = useState<string>();
  const [focused, setFocused] = useState(false);
  const [ripple, setRipple] = useState<CSSProperties>();
  // A store sector highlights its contacts; it doesn't refetch the page.
  const [selectedStore, setSelectedStore] = useState<string>();
  const onPickStore = (id: string) =>
    setSelectedStore((value) => (value === id ? undefined : id));
  const figure = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const pointer = useRef("mouse");
  const size = useRef(216);
  const anim = useRef({
    frame: 0,
    introStart: -1,
    sweep: start,
    pings: new Map<string, number>(),
    bracket: { x: 0, y: 0, s: 26, ready: false },
    rippled: false,
  });
  const colors = useRef<ReturnType<typeof readColors>>(null);
  const sprites = useRef<{
    signal: HTMLCanvasElement;
    muted: HTMLCanvasElement;
  }>(null);
  const activeContact = contacts.find((c) => c.key === active);
  const lockOn = activeContact ?? best;
  const tabStop = activeContact ?? best ?? contacts[0];

  const position = useCallback((contact: Contact) => {
    const c = size.current / 2;
    const R = c - 16;
    return {
      x: c + Math.cos(contact.angle) * contact.radius * R,
      y: c + Math.sin(contact.angle) * contact.radius * R,
    };
  }, []);

  const draw = useCallback(
    (now: number) => {
      const el = canvas.current;
      const ctx = el?.getContext("2d");
      if (!el || !ctx || !colors.current || !sprites.current) return false;
      const a = anim.current;
      const s = size.current;
      const c = s / 2;
      const R = c - 16;
      const dpr = window.devicePixelRatio || 1;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, s, s);
      const { signal, ink, muted, line } = colors.current;
      const intro = a.introStart >= 0 ? (now - a.introStart) / introMs : 1;
      let moving = intro < 1;
      if (intro < 1) a.sweep = start + intro * tau;
      else if (a.introStart >= 0) {
        a.introStart = -1;
        a.sweep = start;
        try {
          sessionStorage.setItem(sweepKey, "1");
        } catch {
          // Storage blocked: the sweep may play again next visit.
        }
      }

      // Range rings, labelled with the share below Steam.
      ctx.lineWidth = 1;
      ctx.font = "10px ui-monospace, SFMono-Regular, monospace";
      ctx.textBaseline = "bottom";
      for (const f of [0.9, 0.75, 0.5, 0]) {
        const r = ringFor(f) * R;
        ctx.beginPath();
        ctx.setLineDash(f === 0 ? [] : [2, 4]);
        ctx.strokeStyle = f === 0 ? muted : line;
        ctx.globalAlpha = f === 0 ? 0.4 : 1;
        ctx.arc(c, c, r, 0, tau);
        ctx.stroke();
        if (f > 0) {
          ctx.globalAlpha = 0.75;
          ctx.fillStyle = muted;
          ctx.fillText(`−${f * 100}%`, c + 4, c - r - 1);
        }
      }
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;

      // Sector dividers and the selected store's wedge.
      sectors.forEach((sector, index) => {
        const from = start + index * step;
        if (sector.id && sector.id === selectedStore) {
          ctx.beginPath();
          ctx.moveTo(c, c);
          ctx.arc(c, c, R, from, from + step);
          ctx.closePath();
          ctx.fillStyle = signal;
          ctx.globalAlpha = 0.08;
          ctx.fill();
          ctx.globalAlpha = 1;
        }
        if (sectors.length > 1) {
          ctx.beginPath();
          ctx.moveTo(
            c + Math.cos(from) * R * 0.16,
            c + Math.sin(from) * R * 0.16,
          );
          ctx.lineTo(c + Math.cos(from) * R, c + Math.sin(from) * R);
          ctx.strokeStyle = line;
          ctx.stroke();
        }
      });

      // Bezel: soft degree ticks and four HUD arcs that turn with the sweep.
      ctx.strokeStyle = muted;
      for (let deg = 0; deg < 360; deg += 10) {
        const t = (deg * Math.PI) / 180;
        const major = deg % 30 === 0;
        ctx.globalAlpha = major ? 0.45 : 0.18;
        ctx.beginPath();
        ctx.moveTo(c + Math.cos(t) * (R + 3), c + Math.sin(t) * (R + 3));
        ctx.lineTo(
          c + Math.cos(t) * (R + (major ? 9 : 6)),
          c + Math.sin(t) * (R + (major ? 9 : 6)),
        );
        ctx.stroke();
      }
      ctx.globalAlpha = 0.6;
      ctx.lineWidth = 2;
      ctx.strokeStyle = signal;
      const turn = a.sweep * 0.25;
      for (let q = 0; q < 4; q++) {
        const from = turn + (q * tau) / 4;
        ctx.beginPath();
        ctx.arc(c, c, R + 12, from, from + 0.3);
        ctx.stroke();
      }
      ctx.lineWidth = 1;
      ctx.globalAlpha = 1;

      // The intro sweep: a phosphor wedge trailing its leading edge.
      if (intro < 1) {
        const trail = 1.1;
        const gradient = ctx.createConicGradient(a.sweep - trail, c, c);
        gradient.addColorStop(0, "transparent");
        gradient.addColorStop(trail / tau, signal);
        gradient.addColorStop(trail / tau + 0.0001, "transparent");
        ctx.beginPath();
        ctx.moveTo(c, c);
        ctx.arc(c, c, R, a.sweep - trail, a.sweep);
        ctx.closePath();
        ctx.globalAlpha = 0.2;
        ctx.fillStyle = gradient;
        ctx.fill();
        ctx.globalAlpha = 0.85;
        ctx.strokeStyle = signal;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(c, c);
        ctx.lineTo(c + Math.cos(a.sweep) * R, c + Math.sin(a.sweep) * R);
        ctx.stroke();
        ctx.lineWidth = 1;
        ctx.globalAlpha = 1;
      }

      // Contacts: found by the sweep, they flare and settle to a glow.
      for (const contact of contacts) {
        const { x, y } = position(contact);
        const swept = ((((contact.angle - start) % tau) + tau) % tau) / tau;
        if (intro < 1 && intro < swept) continue;
        if (intro < 1 && !a.pings.has(contact.key))
          a.pings.set(contact.key, now);
        const since = now - (a.pings.get(contact.key) ?? -1e9);
        const flare = Math.exp(-since / 500);
        if (flare > 0.02) moving = true;
        const dim =
          selectedStore && contact.storeId !== selectedStore ? 0.25 : 1;
        const sprite =
          contact.savingCents > 0
            ? sprites.current.signal
            : sprites.current.muted;
        const glow = 10 + flare * 14;
        ctx.globalAlpha = (0.35 + flare * 0.65) * dim;
        ctx.drawImage(sprite, x - glow, y - glow, glow * 2, glow * 2);
        ctx.globalAlpha = dim;
        ctx.beginPath();
        ctx.arc(x, y, contact.savingCents > 0 ? 3.5 : 2.5, 0, tau);
        if (contact.titleMatch) {
          ctx.strokeStyle = signal;
          ctx.lineWidth = 1.5;
          ctx.stroke();
          ctx.lineWidth = 1;
        } else {
          ctx.fillStyle = contact.savingCents > 0 ? signal : muted;
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }

      // Lock-on brackets glide to the contact under the pointer or focus;
      // at rest they mark the biggest saving.
      if (lockOn && intro >= 1) {
        const target = position(lockOn);
        const b = a.bracket;
        const goal = activeContact ? 11 : 15;
        if (!b.ready)
          Object.assign(b, { x: target.x, y: target.y, s: 26, ready: true });
        const ease = window.matchMedia(reducedMotion).matches ? 1 : 0.3;
        b.x += (target.x - b.x) * ease;
        b.y += (target.y - b.y) * ease;
        b.s += (goal - b.s) * ease;
        if (
          Math.abs(target.x - b.x) +
            Math.abs(target.y - b.y) +
            Math.abs(goal - b.s) >
          0.3
        )
          moving = true;
        ctx.strokeStyle = activeContact ? ink : signal;
        ctx.lineWidth = 1.5;
        for (const [sx, sy] of [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, 1],
        ] as const) {
          const cx = b.x + sx * b.s;
          const cy = b.y + sy * b.s;
          ctx.beginPath();
          ctx.moveTo(cx, cy - sy * 5);
          ctx.lineTo(cx, cy);
          ctx.lineTo(cx - sx * 5, cy);
          ctx.stroke();
        }
        ctx.lineWidth = 1;
      }

      // The sonar ripple leaves from the biggest saving as the sweep finds it.
      if (best && intro < 1 && !a.rippled && a.pings.has(best.key)) {
        a.rippled = true;
        const box = el.getBoundingClientRect();
        const p = position(best);
        const x = box.left + p.x;
        const y = box.top + p.y;
        const far = Math.max(
          Math.hypot(x, y),
          Math.hypot(window.innerWidth - x, y),
          Math.hypot(x, window.innerHeight - y),
          Math.hypot(window.innerWidth - x, window.innerHeight - y),
        );
        const d = Math.min(3200, far * 2);
        if (y > -40 && y < window.innerHeight + 40)
          setRipple({ width: d, height: d, left: x - d / 2, top: y - d / 2 });
      }
      return moving;
    },
    [
      activeContact,
      best,
      contacts,
      lockOn,
      position,
      sectors,
      selectedStore,
      start,
      step,
    ],
  );

  // One stable loop that always paints with the latest draw (so hovering
  // mid-sweep doesn't restart the intro); it stops once nothing moves.
  const drawRef = useRef(draw);
  const run = useCallback(() => {
    const a = anim.current;
    cancelAnimationFrame(a.frame);
    const tick = (now: number) => {
      if (drawRef.current(now) && !document.hidden)
        a.frame = requestAnimationFrame(tick);
    };
    a.frame = requestAnimationFrame(tick);
  }, []);

  // Size the canvas (device pixels) and follow the theme's colours.
  useEffect(() => {
    const el = canvas.current;
    const fig = figure.current;
    const state = anim.current;
    if (!el || !fig) return;
    const refresh = () => {
      colors.current = readColors(fig);
      sprites.current = {
        signal: glowSprite(colors.current.signal),
        muted: glowSprite(colors.current.muted),
      };
    };
    refresh();
    const resize = () => {
      const s = el.clientWidth || 216;
      size.current = s;
      const dpr = window.devicePixelRatio || 1;
      el.width = Math.round(s * dpr);
      el.height = Math.round(s * dpr);
      state.bracket.ready = false;
      run();
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(el);
    const theme = new MutationObserver(() => {
      refresh();
      run();
    });
    theme.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });
    return () => {
      observer.disconnect();
      theme.disconnect();
      cancelAnimationFrame(state.frame);
    };
  }, [run]);

  // One intro sweep per session, never with reduced motion.
  useEffect(() => {
    const a = anim.current;
    let play = !window.matchMedia(reducedMotion).matches;
    try {
      // Marked as seen when the sweep ends (see draw), so a remount
      // mid-sweep plays it again rather than skipping it.
      if (sessionStorage.getItem(sweepKey)) play = false;
    } catch {
      play = false;
    }
    a.pings = new Map();
    a.rippled = false;
    a.introStart = play ? performance.now() : -1;
    figure.current?.setAttribute("data-sweep", play ? "play" : "done");
    run();
  }, [run]);

  useEffect(() => {
    drawRef.current = draw;
    run();
  }, [draw, run]);

  // Outline the deal card the lock-on points at.
  useEffect(() => {
    if (!activeContact) return;
    const card = document.getElementById(offerAnchor(activeContact.deal));
    card?.setAttribute("data-radar-active", "");
    return () => card?.removeAttribute("data-radar-active");
  }, [activeContact]);

  function nearest(clientX: number, clientY: number) {
    const box = canvas.current?.getBoundingClientRect();
    if (!box) return undefined;
    let found: Contact | undefined;
    let closest = 18;
    for (const contact of contacts) {
      const p = position(contact);
      const d = Math.hypot(clientX - box.left - p.x, clientY - box.top - p.y);
      if (d < closest) {
        closest = d;
        found = contact;
      }
    }
    return found;
  }
  function jump(contact: Contact) {
    const card = document.getElementById(offerAnchor(contact.deal));
    card?.scrollIntoView({
      block: "center",
      behavior: window.matchMedia(reducedMotion).matches ? "auto" : "smooth",
    });
    card
      ?.querySelector<HTMLElement>("a[href], button:not([disabled])")
      ?.focus({ preventScroll: true });
  }
  // Jump on click, after the browser's own focus handling for the tap.
  function onCanvasClick(event: MouseEvent<HTMLCanvasElement>) {
    const hit = nearest(event.clientX, event.clientY);
    const touch = pointer.current !== "mouse";
    if (!hit) {
      if (touch) setActive(undefined);
      return;
    }
    // Touch and pen inspect first; a second tap (or View deal) jumps.
    if (touch && hit.key !== active) {
      setActive(hit.key);
      return;
    }
    jump(hit);
  }
  function onKey(event: KeyboardEvent, index: number) {
    const by =
      event.key === "ArrowRight" || event.key === "ArrowDown"
        ? 1
        : event.key === "ArrowLeft" || event.key === "ArrowUp"
          ? -1
          : 0;
    if (!by) return;
    event.preventDefault();
    const links = list.current?.querySelectorAll<HTMLAnchorElement>("a");
    links?.[(index + by + contacts.length) % contacts.length]?.focus();
  }

  const counts = [
    ties > 0 && `${ties} same as Steam`,
    steamCheaper > 0 && `${steamCheaper} cheaper at Steam`,
    steamSales > 0 &&
      `${steamSales} Steam ${steamSales === 1 ? "sale" : "sales"}`,
    cantCompare > 0 && `${cantCompare} can’t compare`,
  ].filter((value): value is string => Boolean(value));
  const summary =
    beatSteam > 0
      ? `${beatSteam} ${beatSteam === 1 ? "deal" : "deals"} below Steam`
      : `${ties} ${ties === 1 ? "deal" : "deals"} at the same price as Steam`;

  return (
    <figure
      ref={figure}
      className="price-radar hud-radar"
      role="group"
      aria-label={`Price Radar: ${summary}, use arrow keys`}
      data-focus={focused || undefined}
    >
      <div className="hud-radar-readout">
        {activeContact ? (
          <div className="hud-radar-contact" aria-hidden="true">
            <p className="hud-kicker">Contact locked</p>
            <p className="hud-radar-title">{activeContact.deal.title}</p>
            <p className="hud-radar-row">
              <span>{activeContact.store}</span>
              <strong>{price(activeContact.deal.cheapestPrice)}</strong>
            </p>
            <p className="hud-radar-row">
              <span>Steam {price(activeContact.steamCents / 100)}</span>
              <strong
                data-tone={activeContact.savingCents > 0 ? "go" : undefined}
              >
                {activeContact.savingCents > 0
                  ? `−${price(activeContact.savingCents / 100)} (${percent.format(activeContact.fraction)})`
                  : "Same price"}
              </strong>
            </p>
            {activeContact.titleMatch && (
              <p className="hud-radar-note">Matched to Steam by title</p>
            )}
          </div>
        ) : (
          <div className="hud-radar-summary">
            <p className="hud-kicker" aria-hidden="true">
              Price radar
            </p>
            <p className="hud-radar-big" aria-hidden="true">
              {beatSteam}
              <span> beat Steam</span>
            </p>
            {best && (
              <p className="hud-radar-row hud-radar-best">
                <span>Biggest saving</span>
                <span className="hud-radar-best-value">
                  <strong data-tone="go">
                    {price(best.savingCents / 100)}
                  </strong>
                  {" · "}
                  {best.deal.title}
                </span>
              </p>
            )}
            {counts.length > 0 && (
              <p className="hud-radar-counts">
                {counts.map((value, index) => (
                  <span key={value}>
                    {index > 0 && " · "}
                    {value}
                  </span>
                ))}
              </p>
            )}
            <ul className="price-radar-legend" aria-label="Legend">
              <li>● beats Steam</li>
              {contacts.some((c) => c.titleMatch) && (
                <li>○ matched by title</li>
              )}
              {ties > 0 && <li>• same as Steam</li>}
              <li>Rings: % below Steam</li>
            </ul>
          </div>
        )}
        {activeContact && (
          <button
            type="button"
            className="hud-radar-view"
            onClick={() => jump(activeContact)}
          >
            View deal ↓
          </button>
        )}
        <span className="price-radar-coverage sr-only">
          {beatSteam} beat Steam · {comparisonCoverage}
        </span>
        <span className="price-radar-detail sr-only" aria-live="polite">
          {activeContact ? labelFor(activeContact) : null}
        </span>
      </div>
      <div
        className="hud-radar-stage"
        onPointerLeave={(event) => {
          if (event.pointerType === "mouse") setActive(undefined);
        }}
      >
        <canvas
          ref={canvas}
          className="price-radar-plot hud-radar-canvas"
          aria-hidden="true"
          onPointerMove={(event) => {
            if (event.pointerType !== "mouse") return;
            const hit = nearest(event.clientX, event.clientY);
            setActive(hit?.key);
            event.currentTarget.style.cursor = hit ? "pointer" : "";
          }}
          onPointerDown={(event) => {
            pointer.current = event.pointerType;
          }}
          onClick={onCanvasClick}
        />
        {sectors.map((sector, index) => {
          const mid = start + step * (index + 0.5);
          const x = Math.cos(mid);
          return (
            <SectorLabel
              key={sector.name}
              name={sector.name}
              id={sector.id}
              selected={selectedStore === sector.id}
              onPick={onPickStore}
              className="price-radar-sector hud-radar-sector"
              side={x > 0.25 ? "right" : x < -0.25 ? "left" : "centre"}
              style={
                {
                  "--x": `${x}`,
                  "--y": `${Math.sin(mid)}`,
                } as CSSProperties
              }
            />
          );
        })}
      </div>
      <ul
        ref={list}
        className="sr-only"
        aria-label="Radar contacts"
        onFocus={() => setFocused(true)}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node)) {
            setFocused(false);
            setActive(undefined);
          }
        }}
      >
        {contacts.map((contact, index) => (
          <li key={contact.key}>
            <a
              className="price-radar-link"
              href={`#${offerAnchor(contact.deal)}`}
              tabIndex={contact === tabStop ? 0 : -1}
              aria-label={labelFor(contact)}
              data-match={contact.titleMatch ? "title" : "app"}
              data-saving={contact.savingCents > 0 ? "yes" : "tie"}
              data-best={contact === best || undefined}
              data-angle={contact.angle.toFixed(4)}
              data-radius={contact.radius.toFixed(4)}
              onFocus={() => setActive(contact.key)}
              onKeyDown={(event) => onKey(event, index)}
              onClick={(event) => {
                event.preventDefault();
                jump(contact);
              }}
            >
              {labelFor(contact)}
            </a>
          </li>
        ))}
      </ul>
      {ripple &&
        createPortal(
          <div className="radar-ping-layer" aria-hidden="true">
            <div className="radar-ping-ring" style={ripple} />
            <div
              className="radar-ping-ring"
              style={ripple}
              onAnimationEnd={(event) => {
                if (event.animationName === "radar-ping-fade")
                  setRipple(undefined);
              }}
            />
          </div>,
          document.body,
        )}
    </figure>
  );
}

function SectorLabel({
  name,
  id,
  selected,
  onPick,
  className,
  side,
  style,
}: {
  name: string;
  id: string;
  selected: boolean;
  onPick: (id: string) => void;
  className: string;
  side: "left" | "right" | "centre";
  style?: CSSProperties;
}) {
  return id ? (
    <button
      type="button"
      className={className}
      data-side={side}
      style={style}
      aria-pressed={selected}
      aria-label={selected ? "Show every store" : `Highlight ${name} deals`}
      onClick={() => onPick(id)}
    >
      {name}
    </button>
  ) : (
    <span className={className} data-side={side} style={style}>
      {name}
    </span>
  );
}
