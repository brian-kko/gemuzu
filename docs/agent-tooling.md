# Agent tooling: installed and on the shelf

The skills, plugins and MCP servers Claude uses on Gemuzu, and the ones worth
installing later. Rule: **one skill per job**. Design-direction and motion
skills give conflicting rules when stacked (routing is in `CLAUDE.md` §2).
Researched 2026-12-08; check each repo again before installing, because they
change fast.

## Installed

| Scope | What | Job |
|---|---|---|
| Project (`.claude/skills`) | `impeccable` | Design direction, critique, polish. Its edit hook stays off. |
| Project | `better-auth-best-practices`, `better-auth-security-best-practices`, `email-and-password-best-practices` | Sign-in work (Google, Steam M3, email). |
| User | `modern-web-guidance` plugin | Native platform features; Baseline Widely available target. |
| User | `typescript-lsp` plugin | Live type errors across packages. |
| User | `next-devtools` MCP | Errors and routes from the running Next.js 16 dev server. |
| User | `web-design-guidelines` | Pre-review checklist before council rounds. |
| User | `vercel-react-best-practices` | React/Next performance. |
| User | Emil Kowalski: `animate`, `review-animations`, `improve-animations`, `find-animation-opportunities`, `animation-performance`, `fix-layout-shift` | Motion, the only motion skills. |

## On the shelf (install when the trigger happens)

| Candidate | Install | Use it when… |
|---|---|---|
| **shadcn MCP** (official) | `npx shadcn@latest mcp init --client claude` | We add new primitives to `packages/ui`, such as a slider or popover for the drag-to-set target. |
| **Vercel `vercel-react-view-transitions`** | `npx skills add vercel-labs/agent-skills -s vercel-react-view-transitions` | We build spatial transitions (an Up next game sliding into the Play next spotlight). Check that View Transitions fit the Baseline target. |
| **Vercel `vercel-composition-patterns`** | same repo, `-s vercel-composition-patterns` | Shared components (`game-ui.tsx`, `deal-cards.tsx`) collect boolean props and need refactoring. |
| **context7** plugin | `claude plugin install context7@claude-plugins-official` | We hit outdated API advice for tRPC 11, Zod 4, Tailwind 4 or TanStack. Sends library queries to Upstash's hosted server. |
| **GSAP official skills** (`greensock/gsap-skills`) | `npx skills add greensock/gsap-skills` | We ever adopt GSAP (complex timelines or scroll scenes that CSS can't do). Not `gsap-master`, which is unofficial. |
| **Emil Kowalski's other skills**: `choreograph`, `gestures`, `animation-vocabulary` | `npx skills add emilkowalski/skills -g -s <name>` | Staggered lists, drag or swipe interactions (the target pin, the wishlist pruner). Skip his design-direction ones (`apple-design`, `learn-taste`, `pick-ui-library`). |
| **Better Auth extras**: `two-factor-authentication-best-practices`, `organization-best-practices` | `npx skills add better-auth/skills -s <name>` | We add 2FA or shared/team collections. |
| **Accessibility skill** (e.g. AccessLint `accesslint/skills`) | see repo | axe plus the Design plugin's accessibility review stop catching what reviewers flag (screen-reader flows, ARIA patterns). |
| **SEO plugin** (e.g. Anthropic Directory "SEO Audit") | Anthropic Directory | Public game pages need to rank in search. |
| **Vercel plugin** | Anthropic Directory | We deploy to Vercel (deploys, env vars, firewall, caching). |
| **Playwright MCP** | `claude mcp add playwright npx @playwright/mcp@latest` | The Chrome browser tools aren't available and we need live accessibility-tree checks. |
| **UI Design Review** (UXKIN) | Anthropic Directory | We want "how do real products solve this" comparisons. It's mostly iOS screens, so it's a weak fit for now. |

**Alternatives, not additions.** Swap only if the current pick disappoints:
- **frontend-design** (Anthropic): a lighter design-direction skill, already
  enabled on the claude.ai account. It replaces Impeccable; don't run both.
- **taste-skill** (`Leonxlnx/taste-skill`, `design-taste-frontend`): tuned for
  landing pages and portfolios, and v2 is experimental. Same rule: it replaces
  Impeccable.

## Declined (and why)

- **Motion / framer-motion skills:** no official one, and the library is unused.
- **Convex create component:** not our stack (Postgres + Drizzle + tRPC).
- **Vercel React Native skills:** the Expo app was cut; the desktop app is Tauri.
- **21st.dev Magic MCP:** paid credits, sends prompts to a third party,
  generic components the rubric penalises.
- **`smukh/a11y-agent-skills`:** couldn't find that it exists.
