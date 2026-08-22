# Agent panel conversation minimap — prototype plan

Design exploration for the agent panel (`data-ui="agent-panel"`): a minimap overlay
for long conversation threads, following the direction established in the demo thread
itself (turn 5 summary).

## Concept

An absolutely-positioned overlay (60 px wide) along the right edge of the
`data-ui="conversation"` scroller. It renders scaled-down blocks — one per user
message, tool-call row, and agent reply — so the thread reads as a little map of
its content hierarchy. A viewport "handle" shows the visible region and mirrors
the panel's existing minimap/scrollbar tokens.

- **Handle height** is proportional to the visible fraction of the content
  (`viewport / scrollHeight`). While the demo replays, the thread starts short,
  so the handle is **full-height at the top**; it shrinks as the conversation
  grows and the user scrolls.
- **Content hierarchy** is encoded by block width/indent:
  user = widest, agent reply = medium, tool call = narrow + indented.

## Interactions

| Action | Behavior |
| --- | --- |
| Drag handle (or scrub anywhere on the strip) | Scrolls the conversation 1:1 (pointer capture, grab-offset preserved, CSS transitions suspended while dragging) |
| Click strip (no movement) | Smooth-scrolls so the clicked position is centered in the viewport — works both on the handle ("jump") and on empty track |
| Hover | Strip expands 60 → 180 px, the block track scales ×3 from the right edge (zoomed overview), and a label follows the pointer showing `Turn N · You/Tool/Agent` plus the first ~60 characters of that message |

## Implementation

### `index.html`
- `data-ui="conversation"`: add `relative` (minimap is positioned inside the
  scroller, so it stays pinned while content scrolls).
- Content wrapper (`flex flex-col gap-3`): add `data-ui="conversation-content"`
  (stable hook for the minimap script). Right padding (68 px) lives in
  `styles.css` targeting that hook, so message text never slides under the
  60 px strip — `tailwind.css` is pre-compiled, so arbitrary utilities like
  `pr-[68px]` can't be used.
- New minimap markup as the last child of the scroller:

  ```html
  <div data-ui="conversation-minimap" class="conversation-minimap" aria-hidden="true">
    <div class="mm-track"  data-minimap-track></div>
    <div class="mm-handle" data-minimap-handle></div>
    <div class="mm-label"  data-minimap-label></div>
  </div>
  ```

- Load `minimap.js` after `demo.js`.

### `minimap.js` (new)
- **Inventory**: on every change, collect `[data-demo="user"], [data-demo-tool],
  [data-demo-reply]` inside the content wrapper (skip `hidden` tool rows),
  assigning each to its turn via `data-demo-turn` on user messages.
- **Mapping**: whole document ↔ whole strip.
  `scale = stripHeight / scrollHeight`; block top = `el.offsetTop * scale`,
  block height = `max(2, el.offsetHeight * scale)`; handle top =
  `scrollTop * scale`, height = `min(stripH, max(14, clientHeight * scale))`.
- **Reactivity** (stays in sync while `demo.js` types at 20 ms/char):
  `MutationObserver` (subtree, childList, characterData, `hidden` attribute) +
  `ResizeObserver` on content and scroller → rAF-debounced rebuild/layout.
  No changes to `demo.js` needed — its `scrollBottom()` calls fire normal
  scroll events, which reposition the handle.
- **Pointer model**: pointerdown anywhere starts a potential scrub (records
  grab offset from handle center); movement > 2 px = drag (direct `scrollTop`
  writes, no smooth); pointerup without movement = click → `scrollTo` smooth,
  click point centered.

### `styles.css` (append)
Component styles, all colors from `theme.css` tokens (verified present in both
light and dark blocks):
- strip: `--panel-background` bg, `--border` border, soft shadow (darker in
  `.dark`), 6 px radius, `touch-action: none`; width transition 200 ms.
- blocks: `--border-selected` (user), `--border` (agent), `--border-variant`
  (tool); 140 ms `top`/`height` transitions for the "smooth CSS transitions"
  debounced-recalculation behavior; transitions suspended under `.is-dragging`.
- handle: `--minimap-thumb-background` / `-hover_background` / `-border`
  (the theme already ships minimap tokens), 14 px min height, `pointer-events:
  none` (the strip owns all pointer logic).
- hover label: tooltip floating left of the strip on
  `--elevated_surface-background`, title in `--text`, body in `--text-muted`.

## Edge cases (per the thread's own summary)
- Short conversations → handle grows to full strip height (no special case).
- Layout shifts while typing → per-frame debounced recalculation with smooth
  140 ms transitions.
- Hidden/collapsed tool rows → excluded from the inventory; re-added when shown.
- Accessibility → intentionally deferred (thread follow-up (c)); overlay is
  `aria-hidden` for now.

## Validation (done)
- `node --check` passes on `minimap.js` and `demo.js`.
- Markup nesting verified (minimap is the last child of the scroller, before the composer).
- All CSS tokens confirmed present in both light and dark blocks of `theme.css`.
- `pr-[68px]` arbitrary utility absent from compiled `tailwind.css` → padding moved to `styles.css`.

## Validation (needs a browser — none available headless here)
- Open `zed-demo/index.html`; watch the replay: handle full at start, shrinking
  as replies type; handle tracks `scrollBottom`.
- Press `R` to replay and confirm the minimap rebuilds correctly.
- Try: drag handle, scrub from empty track, click-to-jump, hover expansion +
  label, `T` for dark theme, window resize.
