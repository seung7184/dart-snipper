# SnapAudit — UI/UX Complete Redesign

## READ FIRST
Read CLAUDE.md, then read ALL files in frontend/src/components/ and frontend/src/App.tsx before writing any code.

## Hard Constraints (never violate)
- No `any` TypeScript types
- No rounded-full, no CSS gradients
- No inline styles — Tailwind only
- Sidebar always bg-[#1e1e2e] text-white (CLAUDE.md rule)
- Run npx tsc --noEmit after every phase — zero errors allowed
- Do NOT touch: CLAUDE.md, .env, backend/
- All API calls stay in frontend/src/api/client.ts only
- All types stay in frontend/src/types.ts only

## Design Direction
Professional audit/finance tool. Reference: Linear, Vercel, Notion — clean, dark, data-dense.

## Design Tokens
Add these to frontend/src/index.css inside :root {}:
--bg-base: #0a0a0f
--bg-card: #13131a
--bg-elevated: #1a1a24
--bg-hover: #1e1e2e
--border: #2a2a3a
--border-subtle: #1e1e2e
--text-primary: #f0f0f5
--text-secondary: #8888aa
--text-muted: #55556a
--accent: #3b82f6
--accent-hover: #2563eb
--accent-subtle: rgba(59,130,246,0.12)
--success: #22c55e
--success-subtle: rgba(34,197,94,0.12)
--warning: #f59e0b
--warning-subtle: rgba(245,158,11,0.12)
--danger: #ef4444
--danger-subtle: rgba(239,68,68,0.12)

---

# PHASE 1 — Global Foundation

## Step 1.1 — Replace frontend/src/index.css entirely

```css
@import "tailwindcss";

:root {
  --bg-base: #0a0a0f;
  --bg-card: #13131a;
  --bg-elevated: #1a1a24;
  --bg-hover: #1e1e2e;
  --border: #2a2a3a;
  --border-subtle: #1e1e2e;
  --text-primary: #f0f0f5;
  --text-secondary: #8888aa;
  --text-muted: #55556a;
  --accent: #3b82f6;
  --accent-hover: #2563eb;
  --accent-subtle: rgba(59,130,246,0.12);
  --success: #22c55e;
  --success-subtle: rgba(34,197,94,0.12);
  --warning: #f59e0b;
  --warning-subtle: rgba(245,158,11,0.12);
  --danger: #ef4444;
  --danger-subtle: rgba(239,68,68,0.12);
}

* { box-sizing: border-box; }

body {
  background: var(--bg-base);
  color: var(--text-primary);
  font-family: 'SF Pro Display', 'Inter', system-ui, sans-serif;
  -webkit-font-smoothing: antialiased;
}

::-webkit-scrollbar { width: 4px; height: 4px; }
::-webkit-scrollbar-track { background: transparent; }
::-webkit-scrollbar-thumb { background: var(--border); border-radius: 2px; }
::-webkit-scrollbar-thumb:hover { background: var(--text-muted); }

::selection { background: var(--accent-subtle); color: var(--text-primary); }
```

## Step 1.2 — Rebuild App.tsx tab bar

Change the tab bar from white to dark:
- Outer div: bg-[var(--bg-card)] border-b border-[var(--border)] px-4 flex gap-0 (remove bg-white)
- Main content area: bg-[var(--bg-base)] (remove bg-white)
- Each tab button classes:
  Default: px-4 py-2.5 text-sm font-medium rounded-md mx-0.5 text-[var(--text-muted)] hover:text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] transition-all duration-150 border-b-0
  Active: bg-[var(--accent-subtle)] text-[var(--accent)]
  Remove border-b-2 border-blue-500 pattern entirely — use background highlight instead

## Step 1.3 — Rebuild Sidebar.tsx

Keep bg-[#1e1e2e] text-white (CLAUDE.md rule).
Changes:
- Logo: "SnapAudit" font-semibold tracking-tight text-white, add a small blue dot or square before it (text-[var(--accent)])
- Divider: border-b border-white/10 (already exists — keep)
- Drop zone: border-2 border-dashed border-white/20 rounded-lg p-4 text-center cursor-pointer transition-all duration-200
  Hover: border-[var(--accent)]/50 bg-[var(--accent-subtle)]
  Dragging: border-[var(--accent)] bg-[var(--accent-subtle)]
  Text: text-white/60 text-xs, subtext: text-white/30 text-[10px]
- File rows:
  Default: flex items-center gap-2 p-2 rounded-md cursor-pointer group transition-all duration-150 hover:bg-white/5
  Selected: bg-[var(--accent-subtle)] border-l-2 border-[var(--accent)] pl-1.5
  Filename: text-xs font-medium text-white truncate
  Size: text-[10px] text-white/30
  Delete btn: hidden group-hover:flex text-white/30 hover:text-red-400 transition-colors text-xs
- Empty state: text-white/20 text-xs text-center mt-6

## Step 1.4 — Verify
Run: cd frontend && npx tsc --noEmit
Fix all errors before next phase.
echo "PHASE 1 COMPLETE $(date)" >> CLAUDE_PROGRESS.log

---

# PHASE 2 — Dashboard

## Step 2.1 — Rebuild Dashboard.tsx

### Outer layout
div className="p-6 max-w-5xl space-y-6"

### Stat cards — grid grid-cols-2 md:grid-cols-4 gap-3
Each card: bg-[var(--bg-card)] border border-[var(--border)] rounded-lg p-4 relative overflow-hidden
- Left accent bar: absolute left-0 top-0 bottom-0 w-0.5 (different color per card)
  PDFs: bg-[var(--accent)]
  Excel: bg-[var(--success)]
  Exports: bg-[var(--warning)]
  Storage: bg-[var(--text-muted)]
- Label: text-[10px] uppercase tracking-widest text-[var(--text-muted)] font-semibold mb-1
- Value: text-2xl font-bold text-[var(--text-primary)]
- Description: text-[10px] text-[var(--text-muted)] mt-1

### Section title style (reuse)
text-xs uppercase tracking-widest text-[var(--text-muted)] font-semibold mb-3

### Feature guide cards — grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-2
Each: bg-[var(--bg-card)] border border-[var(--border)] rounded-lg p-3 hover:border-[var(--accent)] transition-all duration-200 cursor-default
- Icon + name row: flex items-center gap-2 mb-1
  Icon: text-base (emoji)
  Name: text-sm font-semibold text-[var(--text-primary)]
- Description: text-[11px] text-[var(--text-secondary)] leading-relaxed
- Tab badge: inline-block mt-2 bg-[var(--accent-subtle)] text-[var(--accent)] text-[10px] px-2 py-0.5 rounded font-medium

Features: Text Snip 📄, Table Snip 📊, Form Extraction 🧾, Document Match 🔗, DocuMine 🤖, Fin. Verify 📈, Disclosure ✅

### PDF file list
Section: div with section title "Uploaded Documents"
Each row: flex items-center justify-between bg-[var(--bg-elevated)] rounded-md px-3 py-2 mb-1
- Left: 📄 text-[var(--accent)] + filename text-xs text-[var(--text-primary)] truncate
- Right: size text-[10px] text-[var(--text-muted)]
Empty: centered text-[var(--text-muted)] text-xs py-8 "No files uploaded yet"

### Loading spinner
div className="flex items-center justify-center py-12"
div className="w-6 h-6 border-2 border-[var(--border)] border-t-[var(--accent)] rounded-full animate-spin"

## Step 2.2 — Verify
Run: cd frontend && npx tsc --noEmit
echo "PHASE 2 COMPLETE $(date)" >> CLAUDE_PROGRESS.log

---

# PHASE 3 — Text Snip + Table Snip

## TextSnip.tsx changes:

### Outer layout: flex gap-4 h-full (reduce gap from gap-6)

### PDF viewer panel
- Empty state (no file): full panel centered flex flex-col items-center justify-center gap-3 text-[var(--text-muted)]
  "📄" text-4xl opacity-30 + "Select a PDF from the sidebar" text-sm
- Canvas wrapper: bg-[var(--bg-card)] border border-[var(--border)] rounded-lg overflow-hidden
- Page nav bar: bg-[var(--bg-elevated)] border-b border-[var(--border)] px-3 py-2 flex items-center gap-2
  Prev/Next: text-xs px-3 py-1 border border-[var(--border)] rounded text-[var(--text-secondary)] bg-[var(--bg-card)] hover:border-[var(--accent)] hover:text-[var(--accent)] disabled:opacity-30 transition-all
  Counter: text-xs text-[var(--text-muted)] mx-auto

### Results panel: w-72 flex flex-col gap-2
- Header row: flex items-center justify-between mb-2
  "Extracted Text" text-[10px] uppercase tracking-widest text-[var(--text-muted)] font-semibold
  "Clear all" text-[10px] text-[var(--text-muted)] hover:text-[var(--danger)] underline cursor-pointer
- Snip card: bg-[var(--bg-card)] border border-[var(--border)] rounded-lg p-3
  Top row: "Page N" text-[10px] text-[var(--text-muted)] + method badge
  PDF Text badge: bg-[var(--accent-subtle)] text-[var(--accent)] text-[10px] px-2 py-0.5 rounded font-medium
  OCR badge: bg-[var(--warning-subtle)] text-[var(--warning)] text-[10px] px-2 py-0.5 rounded font-medium
  Divider: border-t border-[var(--border-subtle)] my-2
  Textarea: bg-transparent text-xs text-[var(--text-primary)] resize-none w-full outline-none leading-relaxed
  Copy btn: text-[10px] text-[var(--accent)] hover:underline cursor-pointer mt-1
- Empty state: text-[var(--text-muted)] text-xs text-center py-8
  "Draw a rectangle on the PDF↑" with arrow

## TableSnip.tsx changes:

### Controls bar: bg-[var(--bg-card)] border border-[var(--border)] rounded-lg p-3 mb-4 flex items-center gap-2 flex-wrap
- Select element: bg-[var(--bg-elevated)] border border-[var(--border)] rounded-md px-3 py-1.5 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)] transition-colors
- Extract btn: bg-[var(--accent)] text-white text-xs px-4 py-1.5 rounded-md hover:bg-[var(--accent-hover)] disabled:opacity-40 transition-colors font-medium
- Export btn: bg-[var(--success)] text-white text-xs px-4 py-1.5 rounded-md hover:opacity-90 disabled:opacity-40 transition-opacity font-medium

### Table cards: bg-[var(--bg-card)] border border-[var(--border)] rounded-lg p-4 mb-3
- Label row: flex items-center gap-2 mb-3
  Checkbox: accent-[var(--accent)]
  Label: text-sm font-medium text-[var(--text-primary)]
  "Page N, Table N" tag: bg-[var(--bg-elevated)] text-[var(--text-muted)] text-[10px] px-2 py-0.5 rounded ml-auto
- Inner table: w-full text-xs border-collapse
  th: bg-[var(--bg-elevated)] text-[var(--text-muted)] px-3 py-2 text-left font-medium border-b border-[var(--border)] text-[10px] uppercase tracking-wide
  td: text-[var(--text-secondary)] px-3 py-1.5 border-b border-[var(--border-subtle)]
  tr hover td: bg-[var(--bg-elevated)] transition-colors
- Truncation row: text-[var(--text-muted)] italic text-[10px] px-3 py-1.5

## Step 3.1 — Verify
Run: cd frontend && npx tsc --noEmit
echo "PHASE 3 COMPLETE $(date)" >> CLAUDE_PROGRESS.log

---

# PHASE 4 — Form Extraction + Match Panel + DocuMine

## FormExtraction.tsx changes:

### Controls: same bar style as TableSnip controls
Add Run Again + Export buttons same accent/success style

### Results table container: bg-[var(--bg-card)] border border-[var(--border)] rounded-lg overflow-hidden mt-4

### Doc type header: flex items-center gap-3 p-4 border-b border-[var(--border)]
Type name: text-sm font-semibold text-[var(--text-primary)]
Confidence badge function — inline logic:
≥0.8: bg-[var(--success-subtle)] text-[var(--success)]
≥0.5: bg-[var(--warning-subtle)] text-[var(--warning)]
<0.5: bg-[var(--danger-subtle)] text-[var(--danger)]
All badges: text-[10px] px-2 py-0.5 rounded font-medium

### Table:
thead: bg-[var(--bg-elevated)]
th: text-[var(--text-muted)] text-[10px] uppercase tracking-widest px-4 py-2 text-left font-semibold border-b border-[var(--border)]
Field name td: font-mono text-[10px] text-[var(--text-muted)] px-4 py-2.5 align-top w-40
Value td: px-4 py-2.5
Value input: bg-transparent text-xs text-[var(--text-primary)] w-full outline-none focus:text-[var(--accent)] transition-colors
Confidence td: px-4 py-2.5 w-24
tr hover: bg-[var(--bg-elevated)] transition-colors

## MatchPanel.tsx changes:

Remove ALL: bg-green-50, bg-red-50, text-green-800, text-red-800, text-green-700, text-red-700
Replace with dark theme equivalents below.

### Step cards: bg-[var(--bg-card)] border border-[var(--border)] rounded-lg p-4
Step label: text-[10px] uppercase tracking-widest text-[var(--accent)] font-semibold mb-2
Select/Input elements: same dark style as above

### Run button: bg-[var(--accent)] text-white text-sm rounded-lg px-6 py-2.5 font-medium hover:bg-[var(--accent-hover)] disabled:opacity-40 transition-colors self-start

### Summary bar: bg-[var(--bg-card)] border border-[var(--border)] rounded-lg p-4 mb-3
Match text: text-sm font-semibold text-[var(--text-primary)]
Progress bar: bg-[var(--bg-elevated)] h-1.5 rounded-full overflow-hidden
Fill: bg-[var(--success)] (or bg-[var(--danger)] if rate < 0.5)
Export btn: bg-[var(--bg-elevated)] border border-[var(--border)] text-[var(--text-secondary)] text-xs px-3 py-1.5 rounded-md hover:border-[var(--accent)] hover:text-[var(--accent)] transition-all

### Filter pills:
Default: border border-[var(--border)] text-[var(--text-muted)] bg-transparent text-xs px-3 py-1 rounded-full
Active: border-[var(--accent)] bg-[var(--accent-subtle)] text-[var(--accent)]

### Results table: border border-[var(--border)] rounded-lg overflow-hidden
thead th: bg-[var(--bg-elevated)] text-[var(--text-muted)] text-[10px] uppercase tracking-widest border-b border-[var(--border)] px-3 py-2 text-left font-semibold
MATCHED row td: bg-[var(--success-subtle)] text-[var(--text-secondary)] border-b border-[var(--border-subtle)]
MATCHED status td: text-[var(--success)] font-semibold
UNMATCHED row td: bg-[var(--danger-subtle)] text-[var(--text-secondary)] border-b border-[var(--border-subtle)]
UNMATCHED status td: text-[var(--danger)] font-semibold

## DocuMine.tsx changes:

### File selector: bg-[var(--bg-card)] border border-[var(--border)] rounded-lg p-3 shrink-0
Label: text-[10px] uppercase tracking-widest text-[var(--text-muted)] font-semibold mb-2
Checkbox labels: text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors

### Suggested questions buttons:
bg-[var(--bg-card)] border border-[var(--border)] text-[var(--text-secondary)] text-xs px-3 py-1.5 rounded-lg hover:border-[var(--accent)] hover:text-[var(--accent)] disabled:opacity-30 transition-all

### Question bubble (right):
bg-[var(--accent)] text-white text-sm px-4 py-2.5 rounded-2xl rounded-tr-sm max-w-sm ml-auto shadow-lg

### Answer bubble (left):
bg-[var(--bg-card)] border border-[var(--border)] rounded-2xl rounded-tl-sm p-4 max-w-2xl

Answer text: font-medium text-[var(--text-primary)] text-sm leading-relaxed

Source blockquote:
bg-[var(--bg-elevated)] border-l-2 border-[var(--warning)] pl-3 py-2 rounded-r-md text-xs text-[var(--text-secondary)] italic mt-2
Source file ref: block mt-1 not-italic text-[var(--text-muted)] text-[10px]

Confidence badge:
high: bg-[var(--success-subtle)] text-[var(--success)]
medium: bg-[var(--warning-subtle)] text-[var(--warning)]
low: bg-[var(--danger-subtle)] text-[var(--danger)]
All: text-[10px] px-2 py-0.5 rounded font-medium

Approve/Reject buttons default: border border-[var(--border)] text-[var(--text-muted)] text-xs px-2 py-0.5 rounded hover:border-current transition-all
Approved active: bg-[var(--success)] text-white border-[var(--success)]
Rejected active: bg-[var(--danger)] text-white border-[var(--danger)]

### Loading dots: flex items-center gap-1 px-4 py-3
Three spans: w-1.5 h-1.5 bg-[var(--text-muted)] rounded-full animate-bounce
With animation-delay: 0ms, 150ms, 300ms (use style prop)

### Input bar: flex gap-2 border-t border-[var(--border)] pt-3 shrink-0
Input: bg-[var(--bg-elevated)] border border-[var(--border)] rounded-lg px-3 py-2 text-sm text-[var(--text-primary)] w-full outline-none transition-colors
focus: border-[var(--accent)] (use onFocus/onBlur state or Tailwind focus: variant)
placeholder text-[var(--text-muted)]
Ask btn: bg-[var(--accent)] text-white text-sm px-4 py-2 rounded-lg hover:bg-[var(--accent-hover)] disabled:opacity-40 transition-colors font-medium
Clear btn: border border-[var(--border)] text-[var(--text-muted)] text-xs px-3 py-2 rounded-lg hover:border-[var(--danger)] hover:text-[var(--danger)] transition-all

## Step 4.1 — Verify
Run: cd frontend && npx tsc --noEmit
echo "PHASE 4 COMPLETE $(date)" >> CLAUDE_PROGRESS.log

---

# PHASE 5 — Fin. Verify + Disclosure + Global Error/Loading

## FinancialVerify.tsx changes:

### Section cards: bg-[var(--bg-card)] border border-[var(--border)] rounded-lg p-5
Title: text-sm font-semibold text-[var(--text-primary)]
Desc: text-xs text-[var(--text-muted)] mt-0.5 mb-4

### Check rows: rounded-lg p-3 mb-2 border-l-2
PASS: bg-[var(--success-subtle)] border-[var(--success)]
  Badge: bg-[var(--success-subtle)] text-[var(--success)]
FAIL: bg-[var(--danger-subtle)] border-[var(--danger)]
  Badge: bg-[var(--danger-subtle)] text-[var(--danger)]
UNCERTAIN/CONSISTENT/INCONSISTENT: bg-[var(--warning-subtle)] border-[var(--warning)]
  Badge: bg-[var(--warning-subtle)] text-[var(--warning)]
Description: text-xs text-[var(--text-primary)] font-medium
Details (expandable): text-[10px] text-[var(--text-muted)] mt-1

### Prior year table:
th: bg-[var(--bg-elevated)] text-[var(--text-muted)] text-[10px] uppercase tracking-widest px-3 py-2 border-b border-[var(--border)]
td: text-xs text-[var(--text-secondary)] px-3 py-2 border-b border-[var(--border-subtle)]
Positive % td: text-[var(--success)]
Negative % td: text-[var(--danger)]
Flag ⚠: text-[var(--danger)] font-bold
Flag ✓: text-[var(--success)]

## DisclosureAgent.tsx changes:

### Toggle buttons: flex gap-1 bg-[var(--bg-elevated)] p-1 rounded-lg w-fit
Active: bg-[var(--accent-subtle)] text-[var(--accent)] border border-[var(--accent)] text-xs px-4 py-1.5 rounded-md font-medium
Inactive: text-[var(--text-muted)] text-xs px-4 py-1.5 rounded-md hover:text-[var(--text-secondary)] transition-colors

### Summary bar: bg-[var(--bg-card)] border border-[var(--border)] rounded-lg p-4 mb-3
Title + count: flex items-center justify-between mb-2
Progress bar: h-2 bg-[var(--bg-elevated)] rounded-full overflow-hidden flex
Segments: each a div with width proportional to count/total
  MET: bg-[var(--success)]
  PARTIAL: bg-[var(--warning)]
  NOT_MET: bg-[var(--danger)]
  UNCLEAR: bg-[var(--text-muted)]

### Results table:
MET badge: bg-[var(--success-subtle)] text-[var(--success)]
NOT_MET badge: bg-[var(--danger-subtle)] text-[var(--danger)]
PARTIAL badge: bg-[var(--warning-subtle)] text-[var(--warning)]
UNCLEAR badge: bg-[var(--bg-elevated)] text-[var(--text-muted)]
All badges: text-[10px] px-2 py-0.5 rounded font-medium whitespace-nowrap
Evidence text: text-xs text-[var(--text-secondary)]
Show more: text-[var(--accent)] text-[10px] underline cursor-pointer hover:no-underline

## Global — Replace in ALL components:
Search and replace these light-theme classes across every file:
- bg-red-50 → bg-[var(--danger-subtle)]
- text-red-700 → text-[var(--danger)]
- border-red-200 → border-[var(--danger)]/30
- bg-green-50 → bg-[var(--success-subtle)]
- text-green-800 → text-[var(--success)]
- bg-yellow-50 → bg-[var(--bg-elevated)]
- border-yellow-400 → border-[var(--warning)]
- text-gray-400 → text-[var(--text-muted)]
- text-gray-500 → text-[var(--text-secondary)]
- text-gray-600 → text-[var(--text-secondary)]
- text-gray-700 → text-[var(--text-primary)]
- bg-gray-100 → bg-[var(--bg-elevated)]
- bg-gray-50 → bg-[var(--bg-elevated)]
- border-gray-200 → border-[var(--border)]
- bg-blue-500 → bg-[var(--accent)]
- text-blue-500 → text-[var(--accent)]
- text-blue-600 → text-[var(--accent)]
- border-blue-500 → border-[var(--accent)]
- animate-pulse text as loading → use bouncing dots pattern (3x span w-1.5 h-1.5 bg-[var(--text-muted)] rounded-full animate-bounce)

## Step 5.1 — Verify
Run: cd frontend && npx tsc --noEmit
echo "PHASE 5 COMPLETE $(date)" >> CLAUDE_PROGRESS.log

---

# PHASE 6 — PDF Highlight Modal Polish

In DocuMine.tsx, find the "View in PDF" modal and update:

Modal backdrop: fixed inset-0 bg-black/75 z-50 flex items-start justify-center pt-12 backdrop-blur-sm
Modal panel: bg-[var(--bg-card)] border border-[var(--border)] rounded-xl w-full max-w-4xl overflow-hidden shadow-2xl

Modal header: bg-[var(--bg-elevated)] border-b border-[var(--border)] px-4 py-3 flex items-center justify-between
Left: filename text-sm font-medium text-[var(--text-primary)] + page badge bg-[var(--bg-card)] border border-[var(--border)] text-[10px] text-[var(--text-muted)] px-2 py-0.5 rounded ml-2
Close btn: w-7 h-7 rounded-md flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-all text-lg

Canvas area: bg-[var(--bg-base)] p-4 overflow-auto max-h-[70vh]
Highlight overlay: keep border-2 border-yellow-400 bg-yellow-400/20 (visible on dark bg)
Not found text: text-[var(--text-muted)] text-xs text-center mt-2

## Step 6.1 — Final Build
Run: cd frontend && npx tsc --noEmit
Run: cd frontend && npm run build

If build fails: fix all TypeScript errors first.
If build succeeds:
echo "PHASE 6 COMPLETE $(date)" >> CLAUDE_PROGRESS.log
echo "ALL UI PHASES COMPLETE $(date)" >> CLAUDE_PROGRESS.log
echo "BUILD SUCCESSFUL" >> CLAUDE_PROGRESS.log
