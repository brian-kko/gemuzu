# Gemuzu Interactivity & Engagement Proposal (Research-Backed)

- **Date:** 2026-12-06
- **Inputs Reviewed:** [`PLAN.md`](file:///wsl$/Ubuntu/home/brian/projects/backlog/PLAN.md) (§0 & M0–M6 roadmap), [`docs/known-issues.md`](file:///wsl$/Ubuntu/home/brian/projects/backlog/docs/known-issues.md), [`docs/ux-conversion-audit-2026-12.md`](file:///wsl$/Ubuntu/home/brian/projects/backlog/docs/ux-conversion-audit-2026-12.md), live `http://localhost:3100` walkthrough (`1440×900` & `390×844` across `/`, `/deals`, `/library`, `/wishlist`, `/updates`, `/game/1091500`, and `+ Add game`), plus API/schema inspection (`packages/db/src/schema.ts`, `packages/validators/src/backlog-parser.ts`, `packages/api/src/router/backlog.ts`, `packages/api/src/steam-discovery.ts`).
- **Sketches:** [`apps/nextjs/ux/handoff/gemini/interactivity/`](file:///wsl$/Ubuntu/home/brian/projects/backlog/apps/nextjs/ux/handoff/gemini/interactivity/) (no app code modified).

---

## Baseline: Where Live Interactivity Stands Today

Direct live inspection on `http://localhost:3100` surfaced several specific interactive gaps and strengths to design around:
- **`+ Add game` (`/`)**: Fast debounced `searchGames` with inline state (`Wishlist`, `I own it`, `Keep sample`) and immediate `TargetPrompt` / `OwnPrompt` follow-ups, but no quick-add presets or bulk/Steam profile import. Clicking `/` opens the dialog cleanly (note existing audit finding on focus timing).
- **Home (`/`)**: `Play next` lets players click `Up next` items into the spotlight and `Mark as playing`, but lacks a randomizer/`Shuffle` or status/genre filter. `GuestBanner`'s `+ Add your games` button currently overflows its card container by `6 px` at `390 px`.
- **Deals (`/deals`)**: Preset chips (`Under $15`, `50%+ off`, `Activates on Steam`) work cleanly on desktop (`Activates on Steam` clips at `390 px`), `Track ▾` opens inline, and `"2 you own are hidden · Show"` reveals owned games inline with no inline `Hide` toggle back. Under CheapShark `429` rate-limiting, `PriceRadar` and multi-store cards drop away into Steam-only specials.
- **Wishlist (`/wishlist`) & `/game/1091500`**: `Edit target` saves with inline `"Target saved."` feedback, `PriceTrack` is non-interactive, and `I own this` moves games to Library immediately with zero toast or undo confirmation. On `/game/1091500`, rapidly changing `Completion status` before blurring `Amount paid` cleared the edited price (`29.99` -> blank).
- **Updates (`/updates`)**: Category tabs, 30d game filter badges, and `"Show 15 older posts"` work, while first-visit read markers auto-clear (`markNewsSeen()`), leaving no visible `"Mark all as read"` or per-item triage actions on arrival, and no topic filters inside patch feeds.
- **Dormant Motif Asset:** `BootIntro` (`apps/nextjs/src/components/boot-intro.tsx`) already contains a crisp cartridge-into-slot SVG/CSS animation currently hidden behind `?boot` so it doesn't stall first paint.

---

## Part 1: Comparable Product Research

### 1. Backlog Trackers

| Product | Patterns Worth Learning From (2–3) | Pattern / UX Trap to Avoid (1) | Sources |
| :--- | :--- | :--- | :--- |
| **Backloggd** | 1. **Session Journal / Dated Log:** Daily diary-style play logs help players feel the passage of time across months.<br>2. **Curated Custom Lists:** Shareable themed shelves ("GotY contenders", chronological series runs) turn tracking into creative curation.<br>3. **Expanded Log Editor (v1.14):** Separating status, playthrough logs, and platform tags cleanly instead of stuffing everything in one checkbox. | **Low-effort meme/tweet review feeds & clunky fast logging:** "Top liked" reviews are flooded with one-liner jokes burying helpful signal, while quick mobile session logging takes too many taps. | `r/backloggd`, Two Average Gamers backloggd guide, Backloggd 1.14 update logs (Medium) |
| **HowLongToBeat (HLTB)** | 1. **Built-in Backlog Randomizer (`Shuffle` icon):** One click picks from your filtered backlog/list to break choice paralysis.<br>2. **Multi-tier time pacing bars (`Main` / `Main + Extra` / `Completionist`):** Lets players match a game to realistic free time.<br>3. **Time-Estimate Guessing Minigame & Annual Stats:** Turns community length data into playful engagement. | **"Hours-of-debt" guilt & pacing anxiety:** Showing huge cumulative backlog hour totals (*"1,400 hours to finish"*) induces stress and breaks immersion by turning games into measured chores. | `r/patientgamers`, `howlongtobeat.com`, Phenixx Gaming backlog critique |
| **Grouvee** | 1. **Clear status-shelf separation:** Simple default shelves (`Backlog`, `Playing`, `Played`, `Wishlist`) plus custom shelves keep mental models legible.<br>2. **Community database & shelf filtering:** Quick genre/platform slicing directly over owned shelves. | **Treating Wishlist like a rigid owned shelf:** Overlapping "date added" / default log triggers between owned shelves and Wishlist confuse buying intent with backlog tracking; dated utilitarian mobile layout. | `r/patientgamers`, `r/games`, `grouvee.com` forums, SaaSHub comparisons |
| **Infinite Backlog** | 1. **Built-in Randomizer directly on filtered backlog views:** Solves the *"300 games, what do I play tonight?"* freeze.<br>2. **Non-intrusive Gamified Progression (XP / Challenges / Synced Achievements):** Rewards finishing games and taking on self-paced challenges.<br>3. **Installable PWA + Multi-service Auto-Import:** Feels app-like on mobile without needing separate store binaries. | **Everything-at-once density & split focus:** Combining heavy social feeds, trophy databases, forums, and dense management grids makes large libraries overwhelming on mobile viewports. | `infinitebacklog.net`, `r/gamecollecting`, `r/gaming`, Patreon creator notes |

### 2. Price Trackers

| Product | Patterns Worth Learning From (2–3) | Pattern / UX Trap to Avoid (1) | Sources |
| :--- | :--- | :--- | :--- |
| **GG.deals** | 1. **Instant Keyshop vs. Official Store Toggle:** Lets cautious buyers strip grey-market listings cleanly with one persistent switch.<br>2. **Verified Historical Low Callouts + Embedded HLTB Context:** Places deal timing ("matches lowest ever") beside expected value/length.<br>3. **Granular Per-Game Alert Conditions:** Threshold price + historical low match options. | **Visual card density & polluted "Historical Low" badges:** By default, keyshop prices can skew what appears to be a game's "Historical Low", confusing casual buyers who think an official store hit that price, and dense cards feel cluttered. | `r/Steam`, `r/GameDealsMeta`, `r/pcmasterrace`, GG.deals community threads |
| **SteamDB** | 1. **Account Value & "Money vs. Unplayed" Calculator:** Visualizing spent total and unplayed share delivers an instant "aha" reality check.<br>2. **Exact Lowest Recorded Price + Percent & Currency Context:** Answers *"is this 50% sale actually weak?"* in one glance.<br>3. **Lightweight In-Context Metadata Injection (Extension):** Brings patch date, player count, and low prices straight onto game decision views. | **Power-user wall & missing native alert loop:** Dense tables overwhelm non-technical players, and lacking built-in waitlist push/email alerts forces users back into external trackers. | `steamdb.info`, gHacks extension review, `r/Steam` |
| **IsThereAnyDeal (ITAD)** | 1. **Authorized-Stores-Only Trust Guarantee:** Builds instant credibility (`Fanatical`, `Humble`, `GMG`, `GOG`, `Steam`) without grey-market disclaimers.<br>2. **One-Click "Waitlist Rules" Popover (`Default rule` vs. `Specific price/cut`):** Editable rules right inside the list without full-page navigation.<br>3. **Community "Heating Up" Signal:** Highlights standout drops without needing noisy social timelines. | **Over-engineered rule hierarchy & silent alert regressions:** Transitioning to `new.isthereanydeal.com` buried global vs. per-game rule settings, broke some users' list density preference, and left users worried alerts stopped firing. | `isthereanydeal.com`, `r/GameDealsMeta`, `r/Steam`, Steam Community discussions |

### 3. Storefront & Launchers

| Product | Patterns Worth Learning From (2–3) | Pattern / UX Trap to Avoid (1) | Sources |
| :--- | :--- | :--- | :--- |
| **Steam (Native Platform)** | 1. **Interactive Recommender Sliders (`Popular ↔ Niche`, `Recent ↔ Classic`):** Direct tactile tuning makes algorithmic picks feel owned by the player.<br>2. **Discovery Queue Card Progression + Instant Triage:** Fast keyboard/click loop (`Wishlist` / `Ignore` / `Next`) keeps curation brisk.<br>3. **Steam Replay (Annual Recap):** Hardware split, genre spider web, and clean share cards delight users once a year. | **Time-gated FOMO events & bandwidth-hostage quests:** Older *Spring Cleaning* daily streaks penalized players who missed a day (driving fake launches via Steam Achievement Manager), *Play Next* pushes irrelevant genres/DLCs, and offline players get locked out of Replay badges. | `store.steampowered.com/recommender`, `r/Steam`, `r/FreeGameFindings`, PCMag Steam Replay breakdown |
| **Playnite** | 1. **Filtered Random Game Picker (`F6` / top dice icon):** Respects existing tags (`Unplayed`, `Singleplayer`) so the roll is always actionable.<br>2. **Composable Achievement (`SuccessStory`) & Length (`HowLongToBeat`) Cards:** Integrates progress context unobtrusively inside the game hub.<br>3. **Zero-lock-in Local Speed & Multi-Store Unity:** Opens fast without nagging upsells or broken cloud dependency. | **High initial setup wall & mismatched plugin UI:** Out-of-the-box chrome feels stark and disjointed when community extensions draw mismatched bars and spinners—something Gemuzu avoids by shipping one cohesive PWA system. | `playnite.link`, `github.com` (Playnite HLTB extension docs), `r/playnite` |
| **GOG Galaxy 2.0** | 1. **Bookmarked Custom Views in Sidebar:** Turning any multi-filter query ("Installed RPGs", "Cheap buys") into a 1-click destination.<br>2. **Clean Visual Tile Customization:** Optional metadata pills cleanly framed under poster art.<br>3. **Cross-Launcher Unified Hour/Achievement Totals:** Single view of progress across ecosystems. | **Fragile OAuth sync plugins & random logouts:** Relying on fragile third-party storefront connectors left libraries stuck in sync loops and drove frustrated users to Playnite. *(Supports Gemuzu's `PLAN.md` rule: start with reliable manual/public Steam import + CheapShark/Steam APIs, never brittle scrapers.)* | `gog.com`, `r/gog`, `r/playnite` |

### What PC Players Complain About & Ask For Most (Synthesis)
1. **"Trackers help me log, not choose what to play next"** (`r/backloggd`, `r/patientgamers`): Players want a *"filter by time/mood/spend and pick for me"* helper—especially one highlighting games they *already paid for*.
2. **"My Steam wishlist became a 200-game junk drawer"** (`r/Steam`, `r/patientgamers`): Without target prices or lightweight triage, sale emails become ignorable noise, feeding the *"90%-off impulse purchase trap"* (`r/Steam`).
3. **"Spreadsheets feel like homework after 50+ games"** (`r/patientgamers`, `r/gaming`): Manual entry kills engagement unless bulk/public-profile import and one-click edits are fast and unambiguous.
4. **"FOMO streaks & broken alerts ruin trust"** (`r/Steam`, `r/GameDealsMeta`): Players strongly resent daily streak lockouts, noisy keyshop lows masquerading as safe prices, and missed email/push alerts during big sales.

### Scope & What Could Not Be Verified Live
- Search citations come from `search_web` summaries citing the communities/sites listed above; redirect links were not followed individually to thread permalinks, and authenticated member-only flows on external trackers (Infinite Backlog challenges, Backloggd v1.14 mobile editor, new ITAD alert rules) were not inspected logged-in.
- On live `http://localhost:3100`, CheapShark was returning HTTP `429` (breaker active), so healthy live cross-store `PriceRadar` tooltips and multi-day `PriceChart` series could not be tested interactively in the browser and were evaluated via source inspection instead.

---

## Part 2: 13 Interactive Concepts for Gemuzu

All concepts follow Gemuzu's **video-game motif** (`#121411` / `#f4f3ed`, `#c8ed78` lime / `#3c5e16` olive, `Barlow Condensed` + `IBM Plex Mono`), keep `CoverDeck` exclusive to `/library`, and preserve strict pricing honesty.

---

### 1. Cartridge-Slot Launch Dock ("Click-In & Boot")
- **What the player does & sees (Pages: `/game/[appId]`, `/library`, `/` `Play next`):** Repurposes `BootIntro`'s cartridge-in-slot SVG out of its blocking page-load overlay into a non-blocking, top-right desktop dock (`280 × 124 px`) that slides the game's labeled cartridge into the slot for ~`450 ms` and flashes a lime LED when clicking `Launch in Steam` (`steam://rungameid/...`). If the launched game is still `Unplayed`, the dock offers a one-click `"Mark as Playing?"` action right inside the toast before fading out (`cartridge-launch-and-xp.svg`).
- **Why it passes `PLAN.md` §0:** Steam launches directly with a dry protocol dialog; Gemuzu turns launching into tactile collection feedback while automatically bridging the gap between "launching a game" and updating your cross-store backlog state (which Steam doesn't track).
- **Real data needed & availability today:** Needs `title`, `steamAppId`, `completionStatus`, `platform` (`canLaunch(game)`). **Available 100% today**—in fact `BootIntro` SVG geometry and CSS already exist in `apps/nextjs/src/components/boot-intro.tsx`.
- **Effort / Value:** **S** / **Medium–High** (signature brand moment at near-zero engineering cost).
- **Risks:**
  - *Honesty:* Never mark the game `Playing` silently without user confirmation (`Launch` URI cannot verify the OS actually opened the game); keep launcher hidden on touch devices per `PLAN.md` §0.
  - *Manipulative:* None—purely triggered by user intent.
  - *Accessibility / Reduced motion:* Announce `"Launching <Title> in Steam"` via `aria-live="polite"`; under `prefers-reduced-motion: reduce`, skip slide transition and show static status + `"Mark as Playing?"` button.
  - *Performance:* Single CSS `transform` (`translateY`) and `opacity` keyframe; zero layout shift (`position: fixed`).

### 2. Play-Next Matchmaker ("What Should I Launch Next?")
- **What the player does & sees (Pages: `/` `Play next`, `/library`):** Evolves `PlayNext` (`apps/nextjs/src/app/page.tsx`) with interactive filter chips (`Unplayed`, `Paid $20+`, `Genre` pills from Steam metadata, `Fresh Patch`) and a tactile `↻ Pick Match` dice button (`play-next-matchmaker.svg`). Pressing `Pick Match` flips rapidly through up to 3 candidate cartridges (~`300 ms` settle) and pins the winning card with an explicit explanation badge (`"MATCHED WHY · UNPLAYED · PAID $39.99 · ACTION RPG"`) and `[▶ Mark as Playing]`.
- **Why it passes `PLAN.md` §0:** Addresses Reddit's #1 complaint across Backloggd and Steam (`Play Next`): Steam ignores how much unplayed money sits in your wallet and ignores non-Steam purchases, whereas Gemuzu turns *"paid, never played"* spend plus owned store diversity into a decision aid.
- **Real data needed & availability today:** `isOwned`, `completionStatus`, `amountPaid`, `platform` (in `user_backlog` today), `genres` (already parsed by `steamGameSchema` in `packages/api/src/steam-discovery.ts`—just expose on collection summary/details cache), and `game_feed_items` recency (today). Does **not** require M3 playtime!
- **Effort / Value:** **S–M** / **High**.
- **Risks:**
  - *Honesty:* Never label a match `"Recommended for you (94%)"` with invented affinity; display only objective filter criteria (`Unplayed · Paid $39.99 · Action RPG`). Handle games missing `amountPaid` or `genres` cleanly (`"Price not set"`).
  - *Manipulative:* Zero guilt copy (*don't* shame unplayed value).
  - *Accessibility / Reduced motion:* Keyboard focus follows selected cartridge cleanly (pattern already started in `page.tsx:299-302`); under reduced motion, swap spotlight immediately without roll animation.
  - *Performance:* Filters run client-side over existing collection state; zero extra upstream API calls per roll.

### 3. Guilt-Free Backlog XP Bar & Level-Up Flourishes
- **What the player does & sees (Pages: `/` Home HUD, `/library` `Spending & progress`):** Inside the fixed HUD header and Library summary, an XP bar visualizes verified progress (`Completed` titles + smart-target acquisitions) toward calm milestone ranks (`Rank 1 → Rank 2: Backlog Tamer`). Whenever the player finishes a game (`Mark as Completed`) or logs a patient purchase at/below target, the bar smoothly fills and runs a subtle `650 ms` lime pixel shimmer (`LEVEL UP`) without popups blocking their workflow (`cartridge-launch-and-xp.svg`).
- **Why it passes `PLAN.md` §0:** Steam gamifies spending money (`Seasonal Sale Badges`, spending points) and card trading—never clearing your existing library or restraining impulse purchases across 14 stores.
- **Real data needed & availability today:** `isOwned`, `completionStatus`, `amountPaid`, `targetPrice` vs actual purchase price (all exist in `userBacklog` / `guestSnapshot` today). *Exclude* sample games (`isSample`) so guests start at 0 real XP unless they keep or add real games (`"Preview HUD · Sample XP"` badge when demo active).
- **Effort / Value:** **S** / **Medium**.
- **Risks:**
  - *Honesty:* Exclude `isSample` items from persistent rank; never invent XP from unplayed guesses. If user skips `amountPaid`, award XP only on `Completed` status (`100 XP`), keeping math transparent.
  - *Manipulative:* **Zero streaks, zero XP decay, zero countdowns.** Never punish switching a game back to `Unplayed` or `Playing`.
  - *Accessibility / Reduced motion:* Always pair bar fill with explicit monospace readout (`"150 / 300 XP · 1 of 3 finished"`). Reduced motion snaps bar width cleanly via static state.
  - *Performance:* Lightweight CSS transition (`scaleX` transform preferred over `width` reflow).

### 4. Deal Loot Rarity Tiers (`Legendary / Epic / Rare`)
- **What the player does & sees (Pages: `/deals`, `/wishlist`):** Translates verified cross-store value into scan-friendly game loot tags paired with non-color star counts and exact savings (`deals-loot-tiers-and-scoreboard.svg`): `★★★ LEGENDARY` (matches CheapShark `cheapestPriceEver` AND beats Steam), `★★ EPIC` (`50%+` off retail AND `$5+` under Steam), `★ RARE` (beats Steam today). Hovering/focusing the badge expands a 1-line provenance tooltip (`"Fanatical $11.49 vs $29.99 Steam · Matches Jun 2026 recorded low"`).
- **Why it passes `PLAN.md` §0:** Steam marks everything with bright green `%` discounts—even weak `20%` sales or prices beaten by Fanatical/GMG/GOG—making players inspect SteamDB externally.
- **Real data needed & availability today:** Live CheapShark best offer (`price`, `retailPrice`, `steamPrice`, `cheapestPriceEver`) from `steam-discovery.ts`. **Available today** whenever CheapShark is healthy.
- **Effort / Value:** **S** / **High**.
- **Risks:**
  - *Honesty:* **Critical guardrail:** When CheapShark is rate-limited (`HTTP 429`, as observed live), offline, or serving the Oct 29 saved catalog (`source === "catalog"`), **suppress `Legendary`/`Epic`/`Rare` badges completely**—never apply "Legendary" to Steam-only discounts or stale snapshots without current multi-store proof (`deals-loot-tiers-and-scoreboard.svg` right column). Distinguish CheapShark `"recorded low"` clearly from M4 history.
  - *Manipulative:* Never use fake urgency (*"Drops in 02:14!"*); base rarity strictly on objective math.
  - *Accessibility / Reduced motion:* Distinct star prefixes (`★★★`, `★★`, `★`) + bold label ensure zero color-only encoding; light mode swaps `#c8ed78` onto `#e4f2be` pill + `#263c0d` ink / `#3c5e16` border (passing WCAG 4.5:1 AA).
  - *Performance:* Pure computed string/badge tag on already-fetched deal DTOs.

### 5. Drag-to-Set Buy-Signal Target Pin (Fixed Explicit Save)
- **What the player does & sees (Pages: `/wishlist`, `/game/[appId]`, `+ Add game`):** Turns `PriceTrack` from a static `<figure>` into a tactile `$0 → Steam Baseline` slider rail (`wishlist-target-slider-and-sandbox.svg`). Players drag a lime pin (or tap `−$1` / `+$1` steppers / type exact cents) and watch live feedback update (`"At $15.00: Fanatical ($14.99) triggers an alert right now"`), then press an explicit primary `[Save target]` button—directly solving the audit's confusion around blur-only saving.
- **Why it passes `PLAN.md` §0:** Steam's wishlist only emails *"your game is on sale"* with no user-defined price ceiling and no 15-store awareness.
- **Real data needed & availability today:** `targetPrice`, current cheapest deal + store, Steam regular/current price, and optional CheapShark `cheapestPriceEver`. **Available 100% today.**
- **Effort / Value:** **M** / **High** (immediately fixes a top-3 audit friction item AND replaces the unloved Wishlist chart direction cleanly).
- **Risks:**
  - *Honesty:* Never auto-save while scrubbing (`Pending until Save target`); if CheapShark `cheapestPriceEver` is unavailable, omit the `◇ Low` diamond cleanly rather than plotting an estimate.
  - *Manipulative:* Neutral, helpful feedback (*"Wait · $4.99 above target"* rather than pushy *"Buy before it rises!"*).
  - *Accessibility / Reduced motion:* Built natively over `<input type="range">` + `<input type="number">` + `44 px` `−$1` / `+$1` / `Save target` buttons for full keyboard & touch access (`SC 2.5.8` compliant).
  - *Performance:* Zero network requests during drag; commits only on `Save target` / `Enter`.

### 6. Honorary Cartridge Cabinet (Positive-Only Milestones)
- **What the player does & sees (Pages: `/library` below `Spending & progress`):** A compact shelf of 6–8 unlockable pixel/vector cartridge badges celebrating **intentional buying and actual completion** (`Patient Buyer` — logged a purchase `<=` your previous wishlist target; `First Credits` — finished 1 game; `Store Scout` — bought across 3 PC stores; `Sunk-Cost Slayer` — finished a game bought for `$20+`). Locked slots for future M3 playtime milestones (`Sub-$1 / Hour`) are visibly labeled `"Unlocks with Steam playtime sync"` (`cartridge-launch-and-xp.svg`).
- **Why it passes `PLAN.md` §0:** Playnite/Infinite Backlog show per-game Steam trophies (mostly unlocked mid-game); Steam has collector badges for buying/crafting cards. Gemuzu rewards **smart cross-store purchasing and backlog follow-through**.
- **Real data needed & availability today:** `completionStatus`, `amountPaid`, `purchaseStore`, prior `targetPrice` when moving from Wishlist (`I own this`). Needs a tiny client/DB field or event log (`hadMetTargetOnBuy` optional boolean, or pure computed badges from existing `user_backlog` fields first). **Core 4 badges work today**; playtime badges wait for **M3**.
- **Effort / Value:** **M** / **Medium**.
- **Risks:**
  - *Honesty:* Never grant `Patient Buyer` unless the user explicitly confirmed both target and paid price (`never infer from offer`).
  - *Manipulative:* **No leaderboard comparisons, no hidden "Whale / Big Spender" shaming badges, no time-limited seasonal FOMO badges** (learning directly from Steam *Spring Cleaning* backlash).
  - *Accessibility / Reduced motion:* Each badge is plain structured HTML with clear unlock criteria text (`"1 / 3 stores logged"`); optional shine animation disabled under reduced motion.
  - *Performance:* Derived purely in memory over owned `items`.

### 7. Calm Personal Quest Slots ("Monthly Focus Board")
- **What the player does & sees (Pages: `/` Home, `/library`):** Players can optionally pin **at most 2 active personal quests** chosen from grounded presets (`"Finish 1 unplayed game"`, `"Pick a game under $15 from Wishlist"`, `"Log purchase prices on 3 untagged Library games"`) or pick a single game card as `"This month's cartridge"`. Completing a quest stamps a crisp lime `CLEARED` seal onto the slot with zero expiration guilt if a month runs over.
- **Why it passes `PLAN.md` §0:** Steam's event quests were time-gated FOMO sprints forcing fake launches (`SAM`). Gemuzu offers player-paced backlog focus directly tied to unplayed inventory and wishlist discipline.
- **Real data needed & availability today:** Local preference or small `user_quests` table + existing `userBacklog` state (`completionStatus`, `amountPaid`). **Works today in `localStorage` for guests** and tiny JSON column/table for signed-in users.
- **Effort / Value:** **M** / **Medium**.
- **Risks:**
  - *Honesty:* Track progress via real state transitions (`completionStatus` turning `"completed"`), never auto-completing quests based on assumptions.
  - *Manipulative:* **Strictly opt-in (hidden/collapsed by default until `"Pin a focus goal"` is clicked)** and **never auto-fails or resets streak counters** if untouched for 3 weeks.
  - *Accessibility / Reduced motion:* Simple radio/picker dialog with `44 px` controls; clear `role="status"` announcement on clear.
  - *Performance:* Negligible client calculation.

### 8. Patient Buyer Savings Ledger ("Vs. Steam Benchmark")
- **What the player does & sees (Pages: `/library` `Spending & progress`):** Adds an interactive mode toggle on `Spending & progress`: `Total Spent` vs. `Verified Savings vs. Steam`. For owned games where the user confirmed `amountPaid` and current/base Steam retail price exists (`appdetails`), Gemuzu shows an honest bar comparing what they paid across stores (`Fanatical`, `Humble`, `GOG`, `Steam`) against full Steam retail (`"You paid $48.47 across 3 games vs $119.97 Steam full price · Kept $71.50 in your wallet"`).
- **Why it passes `PLAN.md` §0:** Answers `PLAN.md` §0's core ledger question (*"how much have I spent across stores?"*) with positive proof of why tracking 14 stores pays off—Steam's purchase history buries receipts and ignores third-party keys.
- **Real data needed & availability today:** `amountPaid`, `purchaseStore` (`userBacklog` today) + Steam regular price (`price_overview.initial` in `steam-discovery.ts` today). Waits for **M3** only if pairing with `"Cost per hour"`.
- **Effort / Value:** **M** / **High**.
- **Risks:**
  - *Honesty:* Label carefully: **"vs. current Steam regular price"** (since Gemuzu doesn't know what discount Steam offered *on the historical day you bought your key*) and calculate **only** over games with confirmed non-null `amountPaid` (`"Calculated on 3 of 5 games with recorded prices"`). Never use guest `demoItems` numbers as the user's real savings!
  - *Manipulative:* Don't frame *"savings"* as an excuse to buy more backlog games (*"Buy more to save more!"*).
  - *Accessibility / Reduced motion:* Tab/toggle control with `aria-pressed` and accessible tabular numbers.
  - *Performance:* Batches metadata reads safely using existing server cache; degrades smoothly if Steam details are offline (`"Reference retail unavailable offline"`).

### 9. `+ Add Game` Public Steam Profile Importer + Multi-Select Quick Rack
- **What the player does & sees (Global `+ Add game` dialog):** Adds a compact second tab (`Quick Add` | `Import Steam Profile`) inside the existing `+ Add game` modal (`add-game.tsx`), plus a `Saved queue (N)` footer strip when searching manually so users can tick `Wishlist` or `Owned` on multiple search hits with explicit `Done` target/price controls without losing scroll position. On `Import Steam Profile`, guests or signed-in users paste any public Steam vanity URL/SteamID to preview and selectively import unplayed games or wishlist items without creating an account first.
- **Why it passes `PLAN.md` §0 & Audit Finding #1:** Eliminates Gemuzu's single biggest conversion drop-off (`docs/ux-conversion-audit-2026-12.md`: broad PC gamers won't manually search 200 games or create a Discord account just to test Gemuzu). Directly brings forward **M3's guest public-profile import**.
- **Real data needed & availability today:** Multi-select `Quick Rack` needs **only existing `searchGames` + `save` today**. Public Steam Profile import requires Steam Web API `GetOwnedGames` / `IPlayerService` + `wishlist` endpoint (`STEAM_API_KEY`, **M3 scope**).
- **Effort / Value:** Quick Rack (`S`) / **High**; Public Steam Import (`L`, M3) / **High** (highest onboarding impact).
- **Risks:**
  - *Honesty:* Mark imported Steam games explicitly with `Plays on: Steam` (`amountPaid: null`, never assuming Steam price paid!) and note `"Private Steam wishlist/profile"` transparently if Steam privacy blocks a read.
  - *Manipulative:* Let users pick *"Import top 20 Unplayed / Recent"* instead of dumping 600 dead bundles onto their clean Home HUD blindly (preventing instant HLTB/Infinite-Backlog overwhelm!).
  - *Accessibility / Reduced motion:* Fix `/` key leak via `requestAnimationFrame` focus defer; include explicit `Save target` button inside `TargetPrompt` and full keyboard arrow/Escape focus trapping.
  - *Performance:* Paginate/virtualize preview list so importing 300+ Steam IDs doesn't lock mobile browsers.

### 10. Wishlist Spring Pruner Stack (Combat "200-Item Junk Drawer" Bloat)
- **What the player does & sees (Page: `/wishlist`):** Whenever a user has `5+` wishlist games lacking targets (or stale items far above target), an optional `"Triage 5 un-targeted games"` button launches an inline 1-card-at-a-time stack (`wishlist-pruner-and-patch-topics.svg`). Each card shows current best store price vs. Steam and 4 keyboard-friendly `44 px` decisions: `Set quick target` (e.g., 50% off suggestion button, user-clicked), `I already own it`, `Keep lowest-ever only`, or `Drop from wishlist` (with instant `Undo` banner).
- **Why it passes `PLAN.md` §0:** Steam's wishlist lets games rot into 200+ ignored entries and mixes releases with spam. Gemuzu keeps your watch lean so every price alert actually earns attention.
- **Real data needed & availability today:** Wishlist `items`, `targetPrice`, current live best price/Steam price. **Available 100% today.**
- **Effort / Value:** **S–M** / **Medium–High**.
- **Risks:**
  - *Honesty:* Pre-filled quick-target chip (`"$15 (50% off)"`) is **never saved until clicked** (`PLAN.md` §0 rule: never invent targets).
  - *Manipulative:* Never nag or pop up the pruner automatically as a modal blocker—always user-initiated via a calm pill on `/wishlist`.
  - *Accessibility / Reduced motion:* **Must NOT rely on touch-swipe gestures** (WCAG 2.2 SC 2.5.1 Pointer Gestures)—use explicit `44 px` buttons with `1`–`4` optional keyboard shortcuts and `Undo`.
  - *Performance:* Renders 1 DOM card at a time; instant local/tRPC mutations.

### 11. Patch Topic Filter Chips & "Caught Up" Pulse
- **What the player does & sees (Pages: `/updates`, `/patch/[appId]/[newsId]`, `/` `What changed`):** Turns `Updates` from a passive chronological scroll into an interactive digest (`wishlist-pruner-and-patch-topics.svg`). Adds topic filter pills (`All`, `Balance`, `Bugfixes`, `Performance / Deck`, `Content / DLC`) powered by deterministic keyword tags + `getPatchAiSummary`, plus an explicit per-game `✓ Mark caught up` toggle (fixing the missing read control observed live on `localhost:3100`) and a compact `"Major patch since you shelved it"` tag on `Unplayed`/`Playing` games on `/game/[appId]` and `/library`.
- **Why it passes `PLAN.md` §0:** Steam's News Hub lumps store sales, DLC promos, and indie devblogs together without letting you mark games caught up cleanly across your curated shelf or filter specifically for performance/patch notes.
- **Real data needed & availability today:** `game_feed_items` / `getCollectionFeed` + `getPatchAiSummary` + `news-seen.ts` client storage. **Available today** (topic tagging can run deterministically on normalized patch titles/summaries first, falling back gracefully when AI summaries aren't cached).
- **Effort / Value:** **M** / **Medium–High**.
- **Risks:**
  - *Honesty:* If keyword/summary tagging has low confidence (`0` matched keywords), place the item cleanly under `"General notes"` rather than mislabeling a patch as `"Performance"`. Never re-mark old news as `"New"` arbitrarily.
  - *Manipulative:* Avoid screaming red notification dots (`99+`); use calm olive/muted `"Unread"` markers that clear cleanly in one click.
  - *Accessibility / Reduced motion:* Keep chips in a `44 px` horizontal scroller or clean `<select>` on `<640 px` (solving the 4-row mobile filter cloud observed in the audit!).
  - *Performance:* Runs client-side text matching over already-fetched ≤24 followed game feeds; instant filter switching.

### 12. "What If I Buy Today?" Checkout Loadout Sandbox
- **What the player does & sees (Pages: `/wishlist`, `/deals`):** Adds an optional `[+ Add to haul]` checkbox on wishlist/deal cards (collapsed bar at bottom of screen when `0` selected) (`wishlist-target-slider-and-sandbox.svg`). Toggling 2–4 live offers opens a crisp sticky bottom bar showing **real store-split cart math**: `"2 games across Fanatical ($8.49) + GOG ($7.49) = $15.98 vs $39.98 Steam · You save $24.00"` plus direct links per store and an optional budget warning line (`"Compare against your monthly spend"` if desired).
- **Why it passes `PLAN.md` §0:** Steam's cart checks only Steam's own checkout. A player buying 3 sale games across Fanatical, GMG, and GOG currently has to do mental math across 4 browser tabs and frequently overspends into impulse "Steam Sale Trap" bundles (`r/Steam`).
- **Real data needed & availability today:** Live multi-store prices + Steam comparison price from `searchDeals` / `getGamePrices` + ephemeral client selection state. **Available 100% today** whenever multi-store prices are live.
- **Effort / Value:** **S–M** / **Medium–High**.
- **Risks:**
  - *Honesty:* **Critical:** Show explicit note during Steam-only outages (`"Multi-store loadout paused — Steam prices only"`), never silently sum stale saved catalog prices alongside live prices without flagging the older timestamp, and note clearly if games activate on different launchers (`"1 Steam key + 1 GOG launcher"` via `purchaseStore`/`platform` inference!).
  - *Manipulative:* Keep as an optional comparison bar, **never** a pushy `"BUY ALL NOW!"` upsell; explicitly encourage budgeting.
  - *Accessibility / Reduced motion:* `role="region" aria-label="Checkout comparison"`, sticky bar must not overlap mobile bottom `.nav-links` (`bottom` offset above tab bar at `390 px`), `44 px` touch checkboxes.
  - *Performance:* Pure arithmetic on client state; zero extra network requests.

### 13. Honest Player Ledger Replay ("Shelf & Savings Card")
- **What the player does & sees (Page: `/library` modal/view):** A shareable dark/light card deck styled like console collectible cards summarizing your **verified** collection snapshot: `Games Completed`, `Store Diversity Breakdown` (`Steam / Fanatical / Humble / GOG`), `Total Saved vs. Steam Baseline`, and `Top Patched Game Watched`. Two cleanly framed slots (`Hours Played` & `Cost per Hour`) show `"Unlocks with Steam Sync (M3)"` until real playtime arrives rather than guessing.
- **Why it passes `PLAN.md` §0:** Steam Replay celebrates *hours inside Steam*, silently excluding Epic/GOG/itch.io games, spending discipline across 14 stores, and backlog completion ratios—and locks out offline/low-hour players.
- **Real data needed & availability today:** Collection `items` (`completionStatus`, `amountPaid`, `purchaseStore`, `platform`) + `Steam` baseline price (**today**). `Hours Played` and `Best Value ($/hr)` wait for **M3 Steam OpenID** (`GetOwnedGames`), and `Alert Timing Wins` waits for **M4 price poller history**.
- **Effort / Value:** **M** / **Medium** (strong delight & organic social sharing once M3 populates real user libraries).
- **Risks:**
  - *Honesty:* Exclude guest sample items (`isSample`) or stamp a bold watermark `"SAMPLE PREVIEW — ADD YOUR GAMES"` across exported cards. Never estimate hours using HLTB averages and claim them as player playtime!
  - *Manipulative:* Focus on finished titles and money saved rather than gamifying total spending volume.
  - *Accessibility / Reduced motion:* Provide HTML structured summary + copyable plain-text stats alongside any optional Canvas/SVG PNG export; optional subtle foil sheen on card hover degrades to flat surface under `prefers-reduced-motion` and mobile (`pointer: coarse`).
  - *Performance:* Use crisp inline SVG/HTML (`svg` -> `canvas` only on explicit `"Download PNG"` click) rather than persistent heavy WebGL shaders.

---

## Part 3: Recommendations, Build Order & Open Questions

### Top 5 Ranked by Value vs. Effort

| Priority | Idea | Effort | Value | Why This Rank |
| :---: | :--- | :---: | :---: | :--- |
| **1** | **#5 Drag-to-Set Buy-Signal Target Pin (with Explicit `Save target`)** | M | **High** | Solves live `Wishlist` chart dissatisfaction, fixes blur-save ambiguity flagged in the UX audit, and needs 0 history days. |
| **2** | **#2 Play-Next Matchmaker (`Unplayed` / `Spend` / `Genre` / `Pick Match`)** | S–M | **High** | Directly answers the #1 universal backlog player complaint (*"helps me track, not choose"*) using existing data—no M3 playtime needed. |
| **3** | **#4 Deal Loot Rarity Tiers (`Legendary / Epic / Rare` + Outage Guard)** | S | **High** | Makes Gemuzu's `15`-store value prop scannable in `0.5s` on `/deals` & `/wishlist` while staying dead honest during CheapShark `429` pauses. |
| **4** | **#11 Patch Topic Chips + `"Mark Game Caught Up"` (`/updates`)** | M | **Medium–High** | Gives `/updates` genuine interactive utility, pairs naturally with removing its redundant `CoverDeck`, and cleans up mobile filter bloat. |
| **5** | **#1 Cartridge-Slot Launch Dock (Repurposed `BootIntro`)** | S | **Medium–High** | Turns an already-built dormant cartridge SVG into a signature video-game moment without slowing page load; doubles as an optional `"Mark as Playing"` prompt. |

*(Runners-up to pair next: **#12 Checkout Loadout Sandbox** `S–M` on `/wishlist` & `/deals`, and **#10 Wishlist Spring Pruner** `S–M` once users reach `5+` wishlist entries.)*

---

### Now vs. Later Split (Respecting Current Architecture)

| Horizon | Build Now (Current Guest + Live Data State) | Wait for M3 / M4 / M5 (Why Waiting Protects Honesty) |
| :--- | :--- | :--- |
| **Build Now (Pre-M3)** | **#5 Target Pin Gauge**, **#2 Play-Next Matchmaker**, **#4 Deal Loot Tiers**, **#11 Patch Topic Chips + Caught-Up**, **#1 Cartridge Launch Dock**, **#12 Checkout Loadout**, **#10 Wishlist Pruner**, **#3 / #6 / #7 Basic Clearance XP & Opt-In Quests**, **#8 Verified Savings Toggle**, and **#9 Manual Multi-Select Quick Rack** *(with `/` leak & `Amount paid` blur-reset bug fixed first!)*. | All of these run cleanly on `userBacklog`, `guestSnapshot`, `steam-discovery`, and `game_feed_items` **without** playtime, accounts, or 90-day snapshot poller history. |
| **Hold Until M3 (Steam OpenID & `GetOwnedGames`)** | **#9 Public Steam Profile Import tab** *(actually candidate to pull slightly ahead per UX audit cliff #1)* | Full **Playtime Matchmaker filters (`< 5 hr quick win`)**, **#6 `Sub-$1 / Hour` badges**, and **#13 Playtime Cards in Ledger Replay** *(Gemuzu has zero playtime data pre-M3; faking via HLTB guesses violates `PLAN.md` §0).* |
| **Hold Until M4 (`sync-backlog` Cron + Push/Email)** | — | **True Multi-Month `"Lowest Ever Across Official Stores"` streak alerts**, **Weekly `"Since Your Last Visit"` Digest Quests**, and **Verified Alert-Timing ROI Stats** *(requires daily persisted `price_snapshots` beyond sporadic loads).* |
| **Hold Until M5/M6 (Multi-Store IDs + Tauri)** | — | **Cross-Launcher Playtime / Launch Cartridges** for GOG/Epic/itch.io without Steam AppIDs *(requires M5 internal game ID + M6 local launcher detection).* |

---

### Open Questions for the Owner

1. **Public Steam Profile Import vs. M2.7 Scope:** Since Discord-only login + manual 1-by-1 search is a major conversion cliff for broad PC gamers (`docs/ux-conversion-audit-2026-12.md`), should **Public SteamID/Vanity Profile Import** (guest preview + selective import of unplayed/wishlisted titles) move up *before* shipping social/XP polish, even without full M3 OpenID accounts?
2. **XP & Achievement Visibility for Minimalist Users:** Should Backlog XP (`#3`) and the Cartridge Cabinet (`#6`) live gently inside `/library`'s `Spending & progress` card by default (keeping Home super calm), or deserve a top-level status indicator in Home's Collection HUD?
3. **Wishlist `I own this` + Target History Retention:** When a player buys a game from Wishlist via `I own this`, do you want to store a small optional field (e.g., `boughtAtTarget` or `savedTargetPrice`) so **"Patient Buyer"** badges and Ledger Replay savings can credit past smart buys accurately?
4. **Humble / Bundle & Keyshop Boundary Clarity:** Today `purchaseStore` includes Humble/Fanatical/GMG/GOG (`CheapShark` official/authorized feeds). When players log custom purchases in `OwnPrompt`, should `"I paid $0"` (Epic freebie / Humble Choice bundle split) be guided explicitly (e.g., quick `$0 Freebie` chip) so `"Average Paid"` and `"Total Spent"` stay clean?
5. **`Game Hub` Play-Trigger Policy:** When clicking `Launch in Steam` on an `Unplayed` game triggers the Cartridge Launch Dock (`#1`), is offering a 1-click `"Move from Unplayed → Playing"` prompt inside that dock welcome, or should status stay strictly manual?

---

### Verification & Sketch Files
- [`play-next-matchmaker.svg`](file:///wsl$/Ubuntu/home/brian/projects/backlog/apps/nextjs/ux/handoff/gemini/interactivity/play-next-matchmaker.svg) — `Play next` genre/spend filter tray + `Pick Match` spotlight (`1200 × 440`).
- [`cartridge-launch-and-xp.svg`](file:///wsl$/Ubuntu/home/brian/projects/backlog/apps/nextjs/ux/handoff/gemini/interactivity/cartridge-launch-and-xp.svg) — Non-blocking Cartridge Launch Dock + guilt-free Backlog XP & Cartridge Badges (`1200 × 420`).
- [`wishlist-target-slider-and-sandbox.svg`](file:///wsl$/Ubuntu/home/brian/projects/backlog/apps/nextjs/ux/handoff/gemini/interactivity/wishlist-target-slider-and-sandbox.svg) — Drag-to-Set Target Rail + Checkout Loadout Sandbox (`1200 × 450`).
- [`deals-loot-tiers-and-scoreboard.svg`](file:///wsl$/Ubuntu/home/brian/projects/backlog/apps/nextjs/ux/handoff/gemini/interactivity/deals-loot-tiers-and-scoreboard.svg) — Loot Rarity Tiers + Steam-only honesty guard + `#f4f3ed`/`#3c5e16` light-theme tokens (`1200 × 420`).
- [`wishlist-pruner-and-patch-topics.svg`](file:///wsl$/Ubuntu/home/brian/projects/backlog/apps/nextjs/ux/handoff/gemini/interactivity/wishlist-pruner-and-patch-topics.svg) — Wishlist Spring Pruner stack + `/updates` Patch Topic Chips (`1200 × 420`).

---

## Addendum: Social / Motion Inspiration Breakdown (`@crownzdesigns` Reel — "10 Scroll Effects")

- **Reference:** User-shared Instagram reel screenshot ([`@crownzdesigns` / Crownz Designs — "10 Scroll Effects · 10 real sites"](https://www.instagram.com/reel/Df9Vl3SBicj/)). *(Note: individual Instagram reel links aren't publicly indexed for deep-crawl scraping; visual UI evaluation below comes directly from the uploaded reel frame.)*

Instead of applying trendy showcase effects uniformly onto a daily price-checking and backlog utility, filter each of the 10 patterns through Gemuzu's constraints (**zero CLS, fast scanning, `prefers-reduced-motion`, GPU-smooth on laptops and phones**):

| # | Reel Pattern | Fit for Gemuzu | Where & How to Use (or Why to Skip) |
| :---: | :--- | :---: | :--- |
| **1** | **Layered Parallax** *(Firewatch example)* | **Use** | **`/game/[appId]` HeroBackdrop:** Split background art from the `Barlow Condensed` logo/CTA plane for subtle depth on scroll inside the fixed `440 px` hero stage. |
| **2** | **Pinned Heading** | **Use** | **`/updates` Date Groups & `/library` Toolbar:** Keep `"Last 7 days"` / `"Last 30 days"` headers and library filter pills pinned while feeds scroll underneath. |
| **3** | **3D Card Zoom** | **Use (Scoped)** | **`/library` Ledger Replay Card & Top Deal Spotlight:** Subtle perspective zoom/tilt (`<= 6 deg`) with foil highlight on opt-in collectible cards; snap flat on reduced motion & touch. |
| **6** | **Card Arc Carousel** | **Use** | **`/library` Exclusive `CoverDeck`:** Enhance Library's fanned card hand so desktop hover or `←`/`→` keyboard focus sweeps cards cleanly along the arc while preserving `216 px` height. |
| **9** | **Focus-frame Slider** | **Use** | **Home `/` `Play next` Matchmaker (`#2`):** Frame the active candidate game inside a sharp lime `#c8ed78` viewfinder reticle while queued slots sit softly dimmed alongside. |
| **8** | **Stacking Cards** | **Conditional** | **`/wishlist` Spring Pruner (`#10`):** Cleanly isolates `1` triage card at a time (`Keep` / `Own` / `Drop`); avoid stacking cards over searchable `/deals` or `/wishlist` comparison grids. |
| **7** | **Fixed 3D Model** | **Conditional** | **Optional Collectible Cartridge Modal / Launch Showcase only:** Do **not** run persistent WebGL canvases across price lists; keep static SVG/HTML baseline for battery & low-end phones. |
| **10** | **Scroll-triggered Demo** | **Marketing Only** | Save strictly for any future public `/about` feature tour—never hijack scrolling inside signed-in/guest workspace routes. |
| **4** | **Line-by-line Reveal** | **Skip** | Delays scannability of prices (`$14.99 at Fanatical`) and titles; risks leaving text invisible if `opacity: 0` fails or lags. |
| **5** | **Sideways Text** | **Skip** | Breaks vertical table scanning, `Ctrl+F` lookup expectations, and keyboard scrolling across price comparisons and patch notes. |

### Implementation Guardrail: CSS Scroll-Driven Progressive Enhancement
When implementing `#1 Layered Parallax`, `#2 Pinned Heading`, `#3 3D Card Zoom`, or `#6 Card Arc`:
1. **Static first (`opacity: 1`):** Elements must read cleanly with zero JavaScript or scroll-timeline support—never start prices or cards at `opacity: 0`.
2. **Progressive `@supports (animation-timeline: view())` layer:** Enhance modern Chromium/Edge/Safari browsers natively off the main thread without scroll listeners where possible.
3. **Mandatory `@media (prefers-reduced-motion: reduce)` override:** Set `animation: none; animation-timeline: auto; transform: none;` so vestibular-sensitive users get crisp instant states.
