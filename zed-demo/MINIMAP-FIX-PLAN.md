# Minimap Width & Scrolling Fix — Plan

## Problem

Three bugs reported by the user:

1. **Width too wide** — The minimap strip is at 60px when it should be ~15px (25% of original).
2. **Minimap scrolls with content** — It's inside `.conversation` (overflow-y-auto), so it scrolls with the thread instead of staying fixed.
3. **Labels get clipped on the left** — The hover label (`right: calc(100% + 8px)`) extends left of the strip into the conversation area, which is clipped by the scroller's overflow.

## Strategy

### 1. HTML: Reposition minimap outside the scroller (~15 min)

**Current structure:**
```
div.conversation (relative, overflow-y-auto, p-1.5)
  div.conversation-content
  div.conversation-minimap  ← INSIDE the scroller — BAD
div.composer
```

**New structure:**
```
div.conversation (relative, flex)
  div.conversation-content (flex-1, pr-[23px])
  div.conversation-minimap-wrapper (relative, flex-shrink-0, height-full)
    div.conversation-minimap  ← OUTSIDE the scroller — GOOD
div.composer
```

Changes:
- The wrapper is a `relative flex-shrink-0` sibling of the conversation-content
- The minimap stays pinned because it's no longer inside the overflow-y container
- The wrapper gets `height: 100%` so it spans the full conversation area
- Remove `overflow-y-auto` from the new wrapper

### 2. CSS: Recalculate widths, positioning, and padding (~20 min)

**Minimap strip normal state:** 15px (was 60px)
**Minimap strip hover state:** 45px (was 180px)
**Compact mode normal:** 8px (was 28px)
**Compact mode hover:** 24px (was 100px)

**Block widths (proportional 25% scale):**
- `.mm-block--user`: 10px (was 42px)
- `.mm-block--agent`: 8px (was 32px)
- `.mm-block--tool`: 5px (was 20px)

**right offsets for blocks:**
- user: 2px (stays same)
- agent: 3px (was 6px)
- tool: 5px (was 8px)

**conversation-content padding-right:** 23px (was 68px)
- 15px minimap + 4px gap + 4px border/shadow

**Hover label positioning:**
- `right: calc(100% + 8px)` stays the same
- With the minimap now OUTSIDE the scroller, it won't be clipped anymore

### 3. minimap.js: Adjust positioning logic (~15 min)

The minimap parent changes from `.conversation` to a new wrapper div.

**Key changes in minimap.js:**
- `scroller` now resolves to the wrapper (not the overflow container)
- The overflow container needs a different selector — use `data-ui="conversation-content"`'s parent
- Update `scrollForY()` if needed — the scroll target is still `.conversation` content div
- Update `layout()` — need to correctly identify the scrollable container vs minimap wrapper

Actually, the simplest approach: keep the JS selectors mostly the same but target the correct DOM nodes. The key insight is that `scroller` is now the wrapper (fixed position), and the conversation content's parent is the actual scroller.

**Revised JS approach:**
- Find the overflow-y container by looking at the conversation div's direct children
- OR add a `data-ui="conversation-scroll"` wrapper and adjust minimap.js accordingly

**Recommended approach:** Add `data-ui="conversation-scroll"` to a wrapper around `conversation-content` (keeping `overflow-y-auto`), then update minimap.js to:
- `scroller = shell.querySelector('[data-ui="conversation-scroll"]')` — the overflow container
- `minimap = shell.querySelector('[data-ui="conversation-minimap"]')` — now a sibling of the scroll wrapper

## Implementation Order

1. **HTML first** — Add the wrapper div, move minimap outside conversation
2. **CSS second** — Update all width, padding, and block position values
3. **JS third** — Update selectors to match new DOM structure
4. **Validate** — Check with `node --check`, then open in browser

## File Changes

| File | Changes |
|------|---------|
| `index.html` | Add wrapper around conversation-content, move minimap to sibling wrapper |
| `styles.css` | Recalculate widths, padding, block positions |
| `minimap.js` | Update `scroller` selector to find overflow container |
