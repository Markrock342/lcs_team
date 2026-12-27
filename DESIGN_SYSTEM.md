# LCS Studio Design System

## 1. Project overview
- Product: Limit Code Studio Team Workspace
- Surface: Dashboard/Admin + App/Product UI redesign
- Platform: Responsive web/PWA
- Users: ทีม PM, Backend, Design/Frontend, Sale, Admin และ Guest
- Goal: อ่านสถานะเร็ว ใช้งานประจำวันง่าย และคงรูปแบบเดียวกันทุกหน้า

## 2. Brand direction
- Style: Creative studio, calm, precise, information-first
- Concept: “Production Job Jacket” — รายการงานเป็นซองงานที่แบ่งชื่อ สถานะ metadata และ action เป็นลำดับชัดเจน
- Voice: ไทยธรรมชาติ กระชับ ใช้คำกริยาตรงไปตรงมา
- Adversarial verdict: แนวคิดยังจำได้เมื่อปิดชื่อแบรนด์ เพราะ card anatomy และ status stamp ผูกกับขั้นตอนผลิตงาน; จุดอ่อนเดิมคือ card grid น้ำหนักเท่ากัน จึงแก้ด้วย surface hierarchy และ metadata rail
- References: [Amber Studio Dashboard](https://contra.com/p/rUZrl7Mc-amber-creative-studio-project-control-dashboard), [beQ Dashboard](https://ux-design-awards.com/winners/2026-1-beq-dashboard-smart-investment-reward-control), [Rubrik Aura](https://www.rubrik.com/blog/company/26/5/rubriks-aura-design-system-wins-the-2026-if-design-award), [ThaiGraph Typography](https://thaigraph.com/learn/typography/)

## 3. Color system
- Dark dominant: `#071018`; surface: `#0D1A28`; raised: `#132433`
- Dark text: `#EEF5FB`; muted: `#A7BDCF`; accent: `#48A8D8`
- Light dominant: `#F3F6F8`; surface: `#FFFFFF`; raised: `#E9F0F4`
- Light text: `#13202C`; muted: `#536B7D`; accent: `#176F9E`
- Status families: slate=pending, amber=waiting, blue=active, violet=review/quoted, green=done/won, red=urgent/lost
- Menu tones: every main menu has its own hue (`data-tone` in `src/lib/nav.ts`). Use it only for the menu icon, the active item and the page-header icon — never for body text or buttons.
- Text on `--accent` or a status `-fg` fill (avatars included) uses `--on-accent`, never fixed white.
- Separation uses background levels and a soft shadow. Borders are reserved for controls, dividers, and dense records.
- Color is always paired with a status label and shape.

## 4. Typography system
- Personality: precise creative studio
- Family: IBM Plex Sans Thai for Thai/Latin metric compatibility and dense dashboard readability
- Scale: h1 28/32, h2 20/24, h3 17/20, body 16/26, body-sm 14/22, caption 13/20, button 14/20
- Thai body line-height is 1.6; long copy is capped at 70ch.
- Do not add letter spacing to Thai copy. Tracking is permitted only for short Latin metadata labels.

## 5. Layout system
- Spacing scale: 4, 8, 12, 16, 24, 32, 48, 64px
- Page gap: 24px mobile, 32px desktop
- Data grids use `repeat(auto-fit, minmax(280px, 1fr))`
- Desktop: sidebar with six main items plus "เพิ่มเติม" (finance, schedule); it can be collapsed and remembers the choice. Mobile: top header and five bottom items วันนี้ · งาน · โปรเจกต์ · แชท · เพิ่มเติม.
- Pages outside the menu stay reachable by URL and from the user menu; the menu, page title and search result always use the same name.
- One primary button per page, in the page header.
- Dense pages use full content width; focused forms/settings use a narrower reading column.
- Horizontal workflows use a responsive grid on desktop and a filtered stack or snap rail on mobile with hidden scrollbars.

## 6. Component system
- Base: native React/HTML + Tailwind v4 utilities
- Card: `Card`, `CardHeader`, `JobJacket`
- Status: `StatusStamp` plus domain wrappers
- Data: `MetricTile`, `ListRow`, `EmptyState`, `ErrorState`, `Skeleton` / `ListSkeleton` / `PageSkeleton` (first load only — after that keep showing the previous data while checking for new data)
- Reading data: `useData` (`src/lib/data/use-data.ts`) — cached in memory, cleared on sign-out; writes refresh every page that depends on them (`affected.ts`)
- Feedback: `useActionFeedback().toast(message, undo?, topic?)`; the same topic replaces its older toast so "เลิกทำ" always refers to the latest change
- Controls: existing Button/Input/Select/Textarea, upgraded with label association and focus-visible states
- Tasks: list grouped by due date, one row per task with one next-step button (เริ่มทำ → ส่งตรวจ → เสร็จ); details open in a side panel (`?open=`), full screen on mobile; board has four columns with the same filters
- Today: one "ทำสิ่งนี้ก่อน" card, then own tasks, reviews and messages; admin and PM also get a team summary
- Briefing: `WorkspaceBrief` on the dashboard — recessed composer, status stamp, typewriter caret
- Team roster: `/team` call sheet of members with department badges, presence, and open tasks
- Chat: ticket-card split of rooms vs DMs; unread pills on the room list and app nav; Slack-style threads; pin/edit stamps; drafts stay in the composer when switching rooms; slash `/งาน` `/ลูกค้า` `/ดีล` `/help`; emoji picker on composer and message toolbar
- Search/⌘K: one palette; arrows choose, Enter opens the exact task, project, invoice, or chat message
- Notifications: the bell count is unread only
- Sales prospects: category → region → province → court cards; never dump a full import as one grid
- Modal: focused task sheet on mobile, dialog on desktop, Escape close and focus restoration; body uses `.sheet-body`, background scroll is locked while open
- Forms (`src/components/form-ui.tsx`): `FormSection` (numbered groups), `FormDisclosure` (optional fields), `ChoiceChips` (tap instead of dropdown), `AmountField` (large ฿ field, decimal keypad, shortcuts), `PersonPicker`, `SlipField` (preview + remove), `FormActions` (sticky save bar with summary). Layout reference: Material Design 3 forms/text fields/segmented buttons/bottom sheets (Apache-2.0); LCS tokens and branding only
- Finance: one page with tabs ค้างรับ · เงินเข้า-ออก · เอกสาร · บัญชีรับโอน (by permission); รับเงิน and จ่ายเงิน stay in the page header; money forms cannot be closed while saving and ask before discarding input
- Documents: PDF and print are laid out at A4 width (794px), never at the dialog width
- `ListRow stack`: on mobile the trailing block drops to its own full-width line instead of squeezing Thai text
- Mobile inputs are always ≥16px (global rule in `globals.css`) so iOS never zooms on focus; role badges and danger buttons use status tokens, never hard-coded pastel reds

## 7. Card and section style
- Job Jacket radius: 16px; sections: 20px; controls: 12px
- Cards use one raised surface and subtle shadow; no nested elevated cards
- Status highlight is a full-width metadata band or subtle whole-card tint, never a side stripe
- Media is optional; missing/failed media collapses without reserving blank space

## 8. Icon system
- Existing Lucide set is retained to avoid mixing icon families during this redesign
- Standard sizes: 16px metadata, 18–20px controls, 24px empty states
- Icon-only controls require an accessible label; status never relies on icons alone

## 9. Image and asset rules
- Logo: existing high-resolution PNG
- Client cover: image MIME types only, 16:9 crop, lazy below fold
- PDFs and documents render as file rows, never image covers
- Avatar failures fall back to initials

## 10. Animation and interaction
- CSS-only; 160ms controls and 240ms entrances using ease-out
- Animate only transform and opacity
- Dashboard briefing uses diamond status dots and an accent caret while Gemini types; reduced-motion shows the answer immediately
- Every control has hover, focus-visible, active, and disabled states
- Lists enter with a short stagger, panels slide from the edge, a finished task gets a check pop; all of it stops with reduced-motion
- Status changes, sent messages and deletes show at once and roll back with a message if the server refuses
- Async work shows loading immediately and resolves to inline success/error
- Reduced-motion disables nonessential animation
- CWV targets are pursued through route splitting, reserved media dimensions, lazy images, small hydrated leaves, and CDN-cached assets

## 11. Accessibility
- Body/supporting text targets WCAG AA 4.5:1; UI and focus indicators target 3:1
- Checked with axe-core (WCAG 2.2 A/AA rules) in both themes, desktop and mobile; automated rules do not replace a keyboard and screen-reader pass
- Composite fields use one ring only: put `.focus-box` on the wrapper
- Touch targets are at least 44×44px
- Keyboard order follows visual order; dialogs trap/restore focus and close on Escape
- Form labels are programmatically associated; errors use alert semantics
- Status always includes readable text and a shape, not color alone

## 12. Anti-AI-slop rules
- Approved palette is limited to the semantic colors in section 3
- No pure black/white defaults, gradient text, decorative glass, neon glow, side-stripe cards, or nested card grids
- The Job Jacket structure must remain visible across pages
- Existing Lucide is a documented migration exception; do not add another icon library

## 13. Future page instructions
Reuse the tokens, card anatomy, status stamps, layout rhythm, Thai typography, and state components here. New statuses must define dark/light semantic tokens and a non-color cue.

## 14. Update policy
Update this file whenever tokens, typography, card anatomy, status semantics, motion, or responsive layout rules change.
