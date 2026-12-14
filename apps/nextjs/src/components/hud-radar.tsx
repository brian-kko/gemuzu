"use client";

import type { CSSProperties, KeyboardEvent, PointerEvent } from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

import type { ComparedDeal } from "./deal-cards";
import { offerAnchor } from "./deal-cards";
import { price, storeName } from "./game-ui";

const tau = Math.PI * 2;
/** The scope's size in CSS pixels; the plot's radius leaves room for the bezel. */
const size = 216;
const centre = size / 2;
const plotRadius = centre - 16;
const introMs = 1800;
/** Hover rests this long on a new contact before the lock moves to it. */
const hoverIntentMs = 70;
/** Up to this many contacts are plotted, including the dollar leader. */
const maxContacts = 30;
/** The narrowest a store's sector gets, however few deals it has. */
const minSpan = (45 * Math.PI) / 180;
const reducedMotion = "(prefers-reduced-motion: reduce)";
const percent = new Intl.NumberFormat("en-US", {
  style: "percent",
  maximumFractionDigits: 0,
});

/**
 * The intro sweep and its ping play once per page load (a refresh plays
 * them again) and whenever Deals asks for a fresh scan (Reset filters).
 */
const introRun = { played: false, scan: 0, requested: 0 };
const scanListeners = new Set<() => void>();

/** Deals calls this from Reset filters: the radar sweeps and pings again. */
export function scanRadar() {
  introRun.requested += 1;
  for (const listener of scanListeners) listener();
}

const wantsIntro = () =>
  typeof window !== "undefined" &&
  (!introRun.played || introRun.requested !== introRun.scan) &&
  !window.matchMedia(reducedMotion).matches;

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
  /** Distance from the centre, 0..1 of the plot radius. */
  radius: number;
  /** Where the sweep finds it, 0..1 of a turn from the start angle. */
  turn: number;
  x: number;
  y: number;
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

/**
 * Contacts and store sectors. Distance from the centre is the discount;
 * within its store's sector each contact takes the free angle farthest from
 * its neighbours, so dense stores spread out instead of piling up.
 */
function plot(groups: ComparedDeal[], biggest: string | undefined) {
  const counts = new Map<string, { count: number; id: string }>();
  const all = groups.flatMap(({ key, deal, comparison }) => {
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
  all.sort((a, b) => b.fraction - a.fraction);
  const raw = all.slice(0, maxContacts);
  const dollarLeader = all.find((contact) => contact.key === biggest);
  const leaderOutsideCut =
    dollarLeader !== undefined && !raw.includes(dollarLeader);
  if (leaderOutsideCut) raw[maxContacts - 1] = dollarLeader;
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
  // Sector widths follow how many contacts each store has (dense stores get
  // room to spread out), never narrower than minSpan.
  const members = sectors.map((sector) =>
    raw
      .filter((c) =>
        sector.name === "Other"
          ? !named.some((s) => s.name === c.store)
          : c.store === sector.name,
      )
      .sort((x, y) => y.fraction - x.fraction),
  );
  const spare = Math.max(0, tau - minSpan * sectors.length);
  const spans = members.map(
    (list) => minSpan + (spare * list.length) / Math.max(1, raw.length),
  );
  const offsets = spans.map((_, index) =>
    spans.slice(0, index).reduce((sum, span) => sum + span, 0),
  );
  // Turn the whole layout so the store names land near the diagonals, where
  // the stage has room for them, with the biggest store at the upper left.
  let start = (-225 * Math.PI) / 180;
  if (sectors.length > 1) {
    let lowest = Infinity;
    for (let deg = 0; deg < 360; deg += 2) {
      const turn = (deg * Math.PI) / 180;
      const cost =
        spans.reduce(
          (sum, span, index) =>
            sum + Math.cos(2 * (turn + (offsets[index] ?? 0) + span / 2)) ** 2,
          0,
        ) +
        0.15 *
          (1 - Math.cos(turn + (spans[0] ?? 0) / 2 + (135 * Math.PI) / 180));
      if (cost < lowest) {
        lowest = cost;
        start = turn;
      }
    }
  }
  const placed: { x: number; y: number }[] = [];
  const contacts: Contact[] = [];
  const geometry = sectors.map((sector, index) => {
    const span = spans[index] ?? tau;
    const from = start + (offsets[index] ?? 0);
    const inner = from + 0.1 * span;
    const usable = 0.8 * span;
    const slots = Math.max(9, Math.round(usable / 0.06));
    for (const c of members[index] ?? []) {
      const radius = ringFor(c.fraction);
      let best = { angle: inner + usable / 2, score: -1, x: 0, y: 0 };
      for (let k = 0; k < slots; k++) {
        const angle = inner + (usable * (k + 0.5)) / slots;
        const x = centre + Math.cos(angle) * radius * plotRadius;
        const y = centre + Math.sin(angle) * radius * plotRadius;
        const gap = Math.min(
          20,
          ...placed.map((p) => Math.hypot(p.x - x, p.y - y)),
        );
        // Prefer room; among roomy spots, stay near the sector's middle.
        const score = gap - (Math.abs(k - (slots - 1) / 2) / slots) * 0.5;
        if (score > best.score) best = { angle, score, x, y };
      }
      placed.push({ x: best.x, y: best.y });
      contacts.push({
        ...c,
        angle: best.angle,
        radius,
        turn: ((((best.angle - start) % tau) + tau) % tau) / tau,
        x: best.x,
        y: best.y,
      });
    }
    return { ...sector, from, span, mid: from + span / 2 };
  });
  // Each ring's label takes the clearest spot on its own ring, away from
  // contacts and the other labels, leaning to the upper right.
  const scale: { fraction: number; x: number; y: number }[] = [];
  for (const fraction of [0.9, 0.75, 0.5]) {
    const r = ringFor(fraction) * plotRadius;
    let pick = { x: centre, y: centre - r, cost: Infinity };
    for (let deg = 0; deg < 360; deg += 5) {
      const angle = (deg * Math.PI) / 180;
      const x = centre + Math.cos(angle) * r;
      const y = centre + Math.sin(angle) * r;
      const crowd =
        placed.filter((p) => Math.abs(p.x - x) < 19 && Math.abs(p.y - y) < 10)
          .length +
        scale.filter((l) => Math.abs(l.x - x) < 32 && Math.abs(l.y - y) < 14)
          .length *
          2;
      const cost = crowd + (1 - Math.cos(angle + Math.PI / 3)) * 0.2;
      if (cost < pick.cost) pick = { x, y, cost };
    }
    scale.push({ fraction, x: pick.x, y: pick.y });
  }
  return {
    contacts,
    sectors: geometry,
    start,
    scale,
    hidden: all.length - raw.length,
    leaderOutsideCut,
  };
}

function readColors(element: HTMLElement) {
  const style = getComputedStyle(element);
  const read = (name: string, fallback: string) =>
    style.getPropertyValue(name).trim() || fallback;
  return {
    signal: read("--signal", "#c8ed78"),
    muted: read("--muted-foreground", "#b6bcad"),
    line: read("--border", "#2c3227"),
    ring: read("--control-border", "#77816c"),
    ringAlpha: Number(read("--radar-ring-alpha", "0.35")),
  };
}

/** The scope's still layer: rings with their scale, sectors, bezel ticks. */
function drawScope(
  el: HTMLCanvasElement,
  colors: ReturnType<typeof readColors>,
  sectors: { id: string; from: number; span: number }[],
  scale: { fraction: number; x: number; y: number }[],
  selectedStore: string | undefined,
) {
  const ctx = el.getContext("2d");
  if (!ctx) return;
  const dpr = window.devicePixelRatio || 1;
  el.width = Math.round(size * dpr);
  el.height = Math.round(size * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, size, size);
  const { signal, muted, line, ring, ringAlpha } = colors;
  const c = centre;
  const R = plotRadius;

  ctx.lineWidth = 1;
  ctx.font = "11px ui-monospace, SFMono-Regular, monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (const f of [0.9, 0.75, 0.5, 0]) {
    const r = ringFor(f) * R;
    ctx.beginPath();
    ctx.setLineDash(f === 0 ? [] : [2, 4]);
    ctx.strokeStyle = f === 0 ? muted : ring;
    ctx.globalAlpha = f === 0 ? 0.4 : ringAlpha;
    ctx.arc(c, c, r, 0, tau);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;

  sectors.forEach(({ id, from, span }) => {
    if (id && id === selectedStore) {
      ctx.beginPath();
      ctx.moveTo(c, c);
      ctx.arc(c, c, R, from, from + span);
      ctx.closePath();
      ctx.fillStyle = signal;
      ctx.globalAlpha = 0.08;
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    if (sectors.length > 1) {
      ctx.beginPath();
      ctx.moveTo(c + Math.cos(from) * R * 0.16, c + Math.sin(from) * R * 0.16);
      ctx.lineTo(c + Math.cos(from) * R, c + Math.sin(from) * R);
      ctx.strokeStyle = line;
      ctx.stroke();
    }
  });

  for (const { fraction, x, y } of scale) {
    // Clear the ring under its label, so the line never crosses the text.
    ctx.globalCompositeOperation = "destination-out";
    ctx.fillRect(x - 14, y - 6, 28, 12);
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = muted;
    ctx.fillText(`−${fraction * 100}%`, x, y);
    ctx.globalAlpha = 1;
  }

  ctx.strokeStyle = muted;
  for (let deg = 0; deg < 360; deg += 10) {
    const t = (deg * Math.PI) / 180;
    const major = deg % 30 === 0;
    ctx.globalAlpha = major ? 0.4 : 0.15;
    ctx.beginPath();
    ctx.moveTo(c + Math.cos(t) * (R + 3), c + Math.sin(t) * (R + 3));
    ctx.lineTo(
      c + Math.cos(t) * (R + (major ? 9 : 6)),
      c + Math.sin(t) * (R + (major ? 9 : 6)),
    );
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

/** New contacts and resumed flares use the sweep's clock. */
function syncScan(scope: HTMLElement) {
  if (scope.closest(".hud-radar[data-idle]")) return;
  const animations = scope
    .getAnimations({ subtree: true })
    .filter((animation) => animation instanceof CSSAnimation);
  const sweep = animations.find(
    ({ animationName }) => animationName === "hud-sweep",
  );
  if (!sweep) return;
  // CSS resumes the sweep on the next frame, when its start time is resolved.
  void sweep.ready.then(
    () => {
      if (!scope.isConnected || scope.closest(".hud-radar[data-idle]")) return;
      const origin = sweep.startTime;
      if (origin === null) return;
      for (const animation of animations) {
        if (
          animation.animationName === "hud-dot-flare" ||
          animation.animationName === "hud-dot-in" ||
          animation.animationName === "hud-sweep-intro"
        ) {
          if (animation.startTime !== origin) animation.startTime = origin;
        }
      }
    },
    () => {
      // The sweep can be cancelled by reduced motion or unmounting.
    },
  );
}

/**
 * Deals header: a HUD radar of offers that beat or tie Steam. Distance from
 * the centre is the share below Steam (rings at −50/−75/−90%); sectors are
 * stores. A slow sweep keeps scanning and each contact glows as it passes;
 * on load and on Reset filters a fast intro sweep finds every contact and
 * pings from the biggest dollar saving. Hovering locks on (after a short
 * rest) and the lock stays on the last contact until it's dismissed. Click
 * jumps to the deal; on touch the first tap inspects. The scope is
 * decoration: an accessible list of links carries the data.
 *
 * The rings and ticks are drawn once on a canvas; everything that moves is
 * a CSS layer animated on the compositor, so the scan costs no main thread.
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
  const { contacts, sectors, start, scale, hidden, leaderOutsideCut } = useMemo(
    () => plot(groups, biggest),
    [groups, biggest],
  );
  const best = contacts.find((c) => c.key === biggest);
  const [active, setActive] = useState<string>();
  const [focused, setFocused] = useState(false);
  const [ripple, setRipple] = useState<CSSProperties>();
  const [intro, setIntro] = useState(() => ({ id: 0, play: wantsIntro() }));
  // A store sector highlights its contacts; it doesn't refetch the page.
  const [selectedStore, setSelectedStore] = useState<string>();
  const onPickStore = (id: string) =>
    setSelectedStore((value) => (value === id ? undefined : id));
  const figure = useRef<HTMLElement>(null);
  const scope = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const pointer = useRef("mouse");
  const intent = useRef<{ key: string; timer: number }>(null);
  const bestRef = useRef(best);
  const activeContact = contacts.find((c) => c.key === active);
  const locked = Boolean(activeContact);
  const lockOn = activeContact ?? best;
  const tabStop = activeContact ?? best ?? contacts[0];

  useEffect(() => {
    bestRef.current = best;
  }, [best]);

  // The still layer: redrawn when its inputs, the theme or the DPR change.
  useEffect(() => {
    const el = canvas.current;
    const fig = figure.current;
    if (!el || !fig) return;
    const paint = () =>
      drawScope(el, readColors(fig), sectors, scale, selectedStore);
    paint();
    const theme = new MutationObserver(paint);
    theme.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });
    const zoom = window.matchMedia(
      `(resolution: ${window.devicePixelRatio}dppx)`,
    );
    zoom.addEventListener("change", paint);
    return () => {
      theme.disconnect();
      zoom.removeEventListener("change", paint);
    };
  }, [sectors, scale, selectedStore, intro.id]);

  // Reset filters asks for a fresh scan, now or when the radar next mounts.
  useEffect(() => {
    const listen = () => {
      if (wantsIntro()) setIntro((value) => ({ id: value.id + 1, play: true }));
      else introRun.scan = introRun.requested;
    };
    scanListeners.add(listen);
    return () => {
      scanListeners.delete(listen);
    };
  }, []);

  // A playing intro pings from the biggest saving as the sweep reaches it.
  useEffect(() => {
    if (!intro.play) return;
    introRun.scan = introRun.requested;
    figure.current?.removeAttribute("data-intro-done");
    let live = true;
    const target = bestRef.current;
    const ping = window.setTimeout(
      () => {
        const contact = bestRef.current;
        const box = scope.current?.getBoundingClientRect();
        if (document.hidden || !contact || !box?.width || !box.height) return;
        const x = box.left + contact.x;
        const y = box.top + contact.y;
        if (y < -40 || y > window.innerHeight + 40) return;
        const far = Math.max(
          Math.hypot(x, y),
          Math.hypot(window.innerWidth - x, y),
          Math.hypot(x, window.innerHeight - y),
          Math.hypot(window.innerWidth - x, window.innerHeight - y),
        );
        const d = Math.min(3200, far * 2);
        setRipple({ width: d, height: d, left: x - d / 2, top: y - d / 2 });
      },
      (target?.turn ?? 0) * introMs,
    );
    const done = window.setTimeout(() => {
      introRun.played = true;
      const lockIn = figure.current
        ?.querySelector(".hud-radar-lock")
        ?.getAnimations()
        .find(
          (animation) =>
            animation instanceof CSSAnimation &&
            animation.animationName === "hud-lock-in",
        );
      const finish = () => {
        if (live) figure.current?.setAttribute("data-intro-done", "");
      };
      // A late contact may still be zooming in or waiting off screen.
      if (lockIn) void lockIn.finished.then(finish, finish);
      else finish();
    }, introMs);
    return () => {
      live = false;
      window.clearTimeout(ping);
      window.clearTimeout(done);
    };
  }, [intro]);

  // The scan pauses off screen and in background tabs.
  useEffect(() => {
    const element = figure.current;
    if (!element) return;
    let inView = false;
    const updateIdle = () => {
      const wasIdle = element.hasAttribute("data-idle");
      const idle = !inView || document.hidden;
      element.toggleAttribute("data-idle", idle);
      if (wasIdle && !idle && scope.current) syncScan(scope.current);
    };
    const observer = new IntersectionObserver(([entry]) => {
      inView = entry?.isIntersecting ?? false;
      updateIdle();
    });
    updateIdle();
    observer.observe(element);
    document.addEventListener("visibilitychange", updateIdle);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", updateIdle);
    };
  }, []);

  // Contacts added later (Load more) join the running scan in step.
  useEffect(() => {
    if (scope.current) syncScan(scope.current);
  }, [contacts, intro]);

  // Outline the deal card the lock points at.
  useEffect(() => {
    if (!activeContact) return;
    const card = document.getElementById(offerAnchor(activeContact.deal));
    card?.setAttribute("data-radar-active", "");
    return () => card?.removeAttribute("data-radar-active");
  }, [activeContact]);

  const settleIntent = useCallback(() => {
    if (!intent.current) return;
    window.clearTimeout(intent.current.timer);
    intent.current = null;
  }, []);
  useEffect(() => settleIntent, [settleIntent]);

  useEffect(() => {
    if (!locked) return;
    const onEscape = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (document.querySelector('details[open], [aria-expanded="true"]'))
        return;
      if (
        document.activeElement?.closest(
          "input, textarea, select, dialog[open], [role='dialog']",
        )
      )
        return;
      event.preventDefault();
      settleIntent();
      setActive(undefined);
    };
    document.addEventListener("keydown", onEscape);
    return () => document.removeEventListener("keydown", onEscape);
  }, [locked, settleIntent]);

  function nearest(clientX: number, clientY: number) {
    const box = scope.current?.getBoundingClientRect();
    if (!box) return undefined;
    let found: Contact | undefined;
    let closest = 16;
    for (const contact of contacts) {
      const d = Math.hypot(
        clientX - box.left - contact.x,
        clientY - box.top - contact.y,
      );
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
  function onMove(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType !== "mouse") return;
    const hit = nearest(event.clientX, event.clientY);
    event.currentTarget.style.cursor = hit ? "pointer" : "";
    // Empty space keeps the lock; a new contact takes it after a short rest.
    if (!hit || hit.key === active) return settleIntent();
    if (intent.current?.key === hit.key) return;
    settleIntent();
    intent.current = {
      key: hit.key,
      timer: window.setTimeout(() => {
        intent.current = null;
        setActive(hit.key);
      }, hoverIntentMs),
    };
  }
  // Jump on click, after the browser's own focus handling for the tap.
  function onClick(event: { clientX: number; clientY: number }) {
    settleIntent();
    const hit = nearest(event.clientX, event.clientY);
    if (!hit) return setActive(undefined);
    // Touch and pen inspect first; a second tap (or View deal) jumps.
    if (pointer.current !== "mouse" && hit.key !== active) {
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
      data-sweep={intro.play ? "play" : "done"}
    >
      <div className="hud-radar-readout">
        <div
          className="hud-radar-summary"
          data-hidden={activeContact ? "" : undefined}
        >
          <p className="hud-kicker" aria-hidden="true">
            Price radar
          </p>
          {selectedStore && (
            <button
              type="button"
              className="text-link text-left"
              onClick={() => setSelectedStore(undefined)}
            >
              Highlighting{" "}
              {sectors.find((sector) => sector.id === selectedStore)?.name}{" "}
              <span aria-hidden="true">×</span>
              <span className="sr-only">: show every store</span>
            </button>
          )}
          {best && (
            <p className="hud-radar-row hud-radar-best">
              <span>Biggest saving</span>
              <a
                className="hud-radar-best-value"
                href={`#${offerAnchor(best.deal)}`}
                onClick={(event) => {
                  event.preventDefault();
                  jump(best);
                }}
              >
                <strong data-tone="go">{price(best.savingCents / 100)}</strong>
                {" · "}
                {best.deal.title}
              </a>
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
            <li>
              <span className="hud-radar-legend-dot" aria-hidden="true" />
              beats Steam
            </li>
            {contacts.some((c) => c.titleMatch) && <li>○ matched by title</li>}
            {ties > 0 && <li>• same as Steam</li>}
            <li>Rings: % below Steam</li>
            {hidden > 0 && (
              <li>
                {leaderOutsideCut
                  ? `Deepest ${maxContacts - 1} + biggest saving shown`
                  : `Deepest ${maxContacts} shown`}
              </li>
            )}
            {/* Says the dots answer back; keyboard users get the group's
                own "use arrow keys". */}
            <li className="hud-radar-hint" aria-hidden="true">
              <span data-pointer="fine">Point at a dot for the deal</span>
              <span data-pointer="coarse">Tap a dot for the deal</span>
            </li>
          </ul>
        </div>
        {activeContact && (
          <div className="hud-radar-contact">
            <div className="hud-radar-contact-head">
              <p className="hud-kicker">Contact locked</p>
              <button
                type="button"
                className="hud-radar-close"
                aria-label="Back to the radar summary"
                onClick={() => setActive(undefined)}
              >
                <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden>
                  <path
                    d="m3 3 6 6M9 3 3 9"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                  />
                </svg>
              </button>
            </div>
            <div
              key={activeContact.key}
              className="hud-radar-contact-body"
              aria-hidden="true"
            >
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
              <p className="hud-radar-note">
                {activeContact.titleMatch ? "Matched to Steam by title" : ""}
              </p>
            </div>
            <button
              type="button"
              className="hud-radar-view"
              onClick={() => jump(activeContact)}
            >
              View deal ↓
            </button>
          </div>
        )}
        <span className="price-radar-coverage sr-only">
          {beatSteam} beat Steam · {comparisonCoverage}
        </span>
        <span className="price-radar-detail sr-only" aria-live="polite">
          {activeContact ? labelFor(activeContact) : null}
        </span>
      </div>
      <div className="hud-radar-stage">
        <div
          ref={scope}
          key={intro.id}
          className="hud-radar-scope"
          style={
            {
              "--start": `${(start * 180) / Math.PI + 90}deg`,
            } as CSSProperties
          }
          onPointerMove={onMove}
          onPointerLeave={settleIntent}
          onPointerDown={(event) => {
            pointer.current = event.pointerType;
          }}
          onClick={onClick}
        >
          <canvas
            ref={canvas}
            className="price-radar-plot hud-radar-canvas"
            aria-hidden="true"
          />
          <svg
            className="hud-radar-arcs"
            viewBox={`0 0 ${size} ${size}`}
            aria-hidden="true"
          >
            {[0, 1, 2, 3].map((q) => (
              <path
                key={q}
                d={`M ${centre + 104 * Math.cos((q * tau) / 4)} ${centre + 104 * Math.sin((q * tau) / 4)} A 104 104 0 0 1 ${centre + 104 * Math.cos((q * tau) / 4 + 0.3)} ${centre + 104 * Math.sin((q * tau) / 4 + 0.3)}`}
              />
            ))}
          </svg>
          <span className="hud-radar-sweep" aria-hidden="true" />
          {contacts.map((contact) => (
            <span
              key={contact.key}
              className="hud-radar-dot"
              aria-hidden="true"
              data-saving={contact.savingCents > 0 ? "yes" : "tie"}
              data-match={contact.titleMatch ? "title" : undefined}
              data-dim={
                selectedStore && contact.storeId !== selectedStore
                  ? ""
                  : undefined
              }
              data-active={contact === activeContact || undefined}
              style={
                {
                  "--x": `${contact.x}px`,
                  "--y": `${contact.y}px`,
                  "--turn": contact.turn,
                } as CSSProperties
              }
            />
          ))}
          {lockOn && (
            <span
              className="hud-radar-lock"
              aria-hidden="true"
              data-locked={activeContact ? "" : undefined}
              style={
                {
                  "--x": `${lockOn.x}px`,
                  "--y": `${lockOn.y}px`,
                  "--turn": lockOn.turn,
                } as CSSProperties
              }
            />
          )}
        </div>
        {sectors.map((sector) => {
          // Names sit just outside the bezel: beside it towards the sides,
          // above or below it near the top and bottom.
          const x = Math.cos(sector.mid);
          const y = Math.sin(sector.mid);
          const side = x > 0.35 ? "right" : x < -0.35 ? "left" : "centre";
          const lx = side === "centre" ? 0 : x * 114;
          const ly =
            side === "centre"
              ? Math.sign(y) * 112
              : Math.max(-106, Math.min(106, y * 114));
          return (
            <SectorLabel
              key={sector.name}
              name={sector.name}
              id={sector.id}
              selected={selectedStore === sector.id}
              onPick={onPickStore}
              className="price-radar-sector hud-radar-sector"
              side={side}
              style={
                {
                  "--lx": `${lx}px`,
                  "--ly": `${ly}px`,
                  maxWidth:
                    side === "centre" ? 160 : Math.max(56, 166 - Math.abs(lx)),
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
          if (!event.currentTarget.contains(event.relatedTarget as Node))
            setFocused(false);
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
              onFocus={() => {
                settleIntent();
                setActive(contact.key);
              }}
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
