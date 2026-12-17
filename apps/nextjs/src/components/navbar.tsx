"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { ThemeToggle } from "@acme/ui/theme";
import { toast } from "@acme/ui/toast";

import { ownPosts, useCollectionFeed } from "~/app/_components/backlog-feed";
import { authClient } from "~/auth/client";
import { AddGameButton } from "./add-game";
import { useBacklog } from "./backlog-provider";
import { followedGames } from "./collection";
import { useNewsSeen } from "./news-seen";
import { closeOnEscape, usePickerMenus } from "./picker-menus";
import { useWishlistPrices } from "./price-ui";

const links = [
  {
    label: "Home",
    href: "/",
    id: "home",
    path: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
  },
  {
    label: "Deals",
    href: "/deals",
    id: "deals",
    path: "M20 13 13 20a2 2 0 0 1-3 0L3 13V3h10l7 7a2 2 0 0 1 0 3ZM7 7h.01",
  },
  {
    label: "Library",
    href: "/library",
    id: "library",
    path: "M4 4v16M9 4v16M14 4v16M18 4l4 16",
  },
  {
    label: "Wishlist",
    href: "/wishlist",
    id: "wishlist",
    path: "M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z",
  },
  {
    label: "Updates",
    href: "/updates",
    id: "updates",
    path: "M12 3a6 6 0 0 0-6 6c0 7-3 7-3 9h18c0-2-3-2-3-9a6 6 0 0 0-6-6ZM10 21h4",
  },
] as const;

const subscribeDesktop = () => () => undefined;
const desktopSnapshot = () => Boolean(window.__TAURI__);
const serverDesktopSnapshot = () => false;

/** The cartridge mark at its small optical size; source:
 *  `brand/mark-small.svg`, drawn at exactly 2× so every edge is crisp. */
export function BrandMark() {
  return (
    <svg viewBox="2 1 12 13" width="24" height="26" aria-hidden="true">
      <path
        fillRule="evenodd"
        d="M4 1h8a1 1 0 0 1 1 1v8l-1 2H4l-1-2V2a1 1 0 0 1 1-1Zm1 1v1h6V2H5ZM4 4v7h8V4H4Z"
        fill="currentColor"
        opacity=".78"
      />
      <path
        fillRule="evenodd"
        d="M4 4h8v7H4V4Zm1 1v5h6V7H8v1h2v1H6V6h5V5H5Z"
        fill="currentColor"
      />
      {[4, 7, 10].map((x) => (
        <rect key={x} x={x} y="12" width="2" height="2" fill="currentColor" />
      ))}
    </svg>
  );
}

/** Starts a sign-in with one provider; a toast if it can't start. */
async function signInWith(provider: "discord" | "google") {
  const fail = () =>
    toast.error("Sign in is unavailable right now. Try again.");
  try {
    const result = await authClient.signIn.social({
      provider,
      callbackURL: "/",
    });
    if (result.error) fail();
  } catch {
    fail();
  }
}

export function Navbar({ google = false }: { google?: boolean }) {
  usePickerMenus();
  const pathname = usePathname();
  const session = authClient.useSession();
  const { items, isGuest } = useBacklog();
  const desktop = useSyncExternalStore(
    subscribeDesktop,
    desktopSnapshot,
    serverDesktopSnapshot,
  );
  const active = (href: string) =>
    href === "/" ? pathname === "/" : pathname.startsWith(href);
  const { alerts } = useWishlistPrices(items);
  const seen = useNewsSeen();
  // The same 24 games (and query) as Updates, so the dot and the page agree.
  const games = followedGames(items).slice(0, 24);
  const feed = useCollectionFeed(games.map((game) => game.steamAppId));
  const unread =
    seen > 0 &&
    !active("/updates") &&
    feed.data !== undefined &&
    ownPosts(
      feed.data.items,
      new Map(games.map((game) => [game.steamAppId, game.title])),
    ).some((item) => item.publishedAt.getTime() > seen);

  // One indicator slides between sections instead of each link drawing its own.
  const nav = useRef<HTMLElement>(null);
  useEffect(() => {
    const place = () => {
      const element = nav.current;
      if (!element) return;
      const current = element.querySelector<HTMLElement>(
        '[aria-current="page"]',
      );
      element.dataset.indicator = current ? "on" : "off";
      if (!current) return;
      element.style.setProperty("--ind-x", `${current.offsetLeft}px`);
      element.style.setProperty("--ind-w", `${current.offsetWidth}px`);
      element.style.setProperty("--ind-s", String(current.offsetWidth / 100));
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [pathname, items.length, alerts.length, unread]);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 4);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header className="site-nav" data-scrolled={scrolled || undefined}>
      <div className="nav-shell">
        <Link href="/" aria-label="Gemuzu home" className="brand">
          <span className="brand-emblem">
            <BrandMark />
          </span>
          <span className="brand-name">Gemuzu</span>
        </Link>
        <nav ref={nav} aria-label="Main navigation" className="nav-links">
          {links.map(({ label, href, id, path }) => {
            const count =
              id === "library" || id === "wishlist"
                ? items.filter((item) =>
                    id === "library" ? item.isOwned : !item.isOwned,
                  ).length
                : 0;
            return (
              <Link
                key={id}
                href={href}
                data-testid={`nav-${id}`}
                aria-current={active(href) ? "page" : undefined}
                className="nav-link"
              >
                <svg
                  viewBox="0 0 24 24"
                  width="18"
                  height="18"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.7"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d={path} />
                </svg>
                <span>{label}</span>
                {/* The count always means games; alerts get their own dot,
                    so the badge never jumps from "4" to "1". */}
                {count > 0 && (
                  <span className="nav-count">
                    {count}
                    <span className="sr-only">
                      {id === "library" ? " owned games" : " wishlisted games"}
                    </span>
                  </span>
                )}
                {id === "wishlist" && alerts.length > 0 && (
                  <span className="nav-dot nav-alert-dot">
                    <span className="sr-only">
                      {alerts.length === 1
                        ? ", 1 price alert"
                        : `, ${alerts.length} price alerts`}
                    </span>
                  </span>
                )}
                {id === "updates" && unread && (
                  <span className="nav-dot">
                    <span className="sr-only">New posts</span>
                  </span>
                )}
              </Link>
            );
          })}
        </nav>
        <div className="nav-controls">
          {desktop && (
            <span
              className="companion-badge"
              title="Launching through the Gemuzu desktop app"
            >
              Desktop Connected
            </span>
          )}
          <div className="nav-add">
            <AddGameButton shortcut />
          </div>
          <ThemeToggle />
          {!isGuest && session.data ? (
            <div className="flex items-center gap-3">
              <span className="nav-user" title={session.data.user.name}>
                {session.data.user.name}
              </span>
              <button
                className="action secondary"
                onClick={() => void authClient.signOut()}
              >
                Sign out
              </button>
            </div>
          ) : google ? (
            // More than one way in: a small menu, so the button doesn't
            // promise one provider.
            <details
              className="popover-picker sign-in-picker"
              onKeyDown={closeOnEscape}
            >
              <summary>Sign in</summary>
              <div
                className="picker-menu"
                role="group"
                aria-label="Sign in with"
              >
                <button
                  type="button"
                  className="action secondary"
                  onClick={() => void signInWith("google")}
                >
                  Continue with Google
                </button>
                <button
                  type="button"
                  className="action secondary"
                  onClick={() => void signInWith("discord")}
                >
                  Continue with Discord
                </button>
              </div>
            </details>
          ) : (
            <button
              className="action secondary sign-in-button"
              onClick={() => void signInWith("discord")}
            >
              {/* Names the provider on phones too, on a second line: one line
                  "Sign in (Discord)" pushed the header past 390px. */}
              <span className="sign-in-stack sm:hidden">
                <span>Sign in</span>
                <span className="sr-only"> with </span>
                <span className="sign-in-provider">Discord</span>
              </span>
              <span className="hidden sm:inline">Sign in with Discord</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
