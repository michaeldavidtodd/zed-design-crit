/*
 * Minimap overlay for the agent panel conversation.
 *
 * Renders scaled-down blocks (one per user message, tool-call row, and agent
 * reply) along the right edge of the conversation scroller, plus a draggable
 * viewport handle.
 *
 * Interactions:
 *   - drag the handle (or scrub anywhere on the strip) to scroll
 *   - click the strip (no movement) to jump — click point becomes the
 *     center of the visible viewport
 *   - hover to expand the strip into an overview with a label that follows
 *     the pointer ("Turn N · You/Tool/Agent · % down · Xpx below")
 *   - keyboard: ArrowUp/Down scroll, Home/End jump, PageUp/Down page-flip
 *   - focus the minimap and use arrow keys to navigate
 *
 * Layout is recomputed once per frame whenever the conversation content
 * changes, which keeps the minimap in sync while demo.js types replies.
 * The minimap is pinned by living inside the scroller (which is
 * position:relative in the markup), so it never scrolls with the thread.
 */

(() => {
  "use strict";

  const shell = document.getElementById("theme-preview-shell");
  if (!shell) return;

  // New structure:
  //   conversation (relative flex) — wrapper for layout
  //     conversation-scroll (overflow-y-auto) — the actual scroll container
  //       conversation-content — message blocks
  //     conversation-minimap (absolute) — pinned overlay, sibling of scroll
  const conversation = shell.querySelector('[data-ui="conversation"]');
  if (!conversation) return;

  const scroller = shell.querySelector('[data-ui="conversation-scroll"]');
  const content = scroller && scroller.querySelector('[data-ui="conversation-content"]');
  const minimap = shell.querySelector('[data-ui="conversation-minimap"]');
  if (!scroller || !content || !minimap) return;

  const track = minimap.querySelector("[data-minimap-track]");
  const handle = minimap.querySelector("[data-minimap-handle]");
  const label = minimap.querySelector("[data-minimap-label]");

  const labelTitle = document.createElement("span");
  labelTitle.className = "mm-label__title";
  const labelText = document.createElement("span");
  label.append(labelTitle, labelText);

  const MIN_HANDLE = 14; // px — keep the handle grabbable on very long threads
  const TYPE_NAMES = { user: "You", tool: "Tool", agent: "Agent", "checkpoint-restore": "Checkpoint", "checkpoint-compaction": "Compaction" };

  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

  /** @type {Array<{el: Element, type: string, turn: number, block: HTMLElement, rawTop: number, rawH: number, top: number, height: number, summary: string, icon: SVGSVGElement?}>} */
  let entries = [];
  let scale = 1;
  let contentH = 0;
  let maxScroll = 0;

  function typeOf(el) {
    if (el.dataset.demo === "user") return "user";
    if (el.dataset.demoTool) return "tool";
    if (el.dataset.demoReply) return "agent";
    if (el.dataset.demoCheckpoint) return "checkpoint";
    return null;
  }

  function checkpointType(el) {
    const ct = el.dataset.demoCheckpoint;
    if (ct === "restore") return "checkpoint-restore";
    if (ct === "compaction") return "checkpoint-compaction";
    return null;
  }

  function summaryOf(el, type) {
    const text = (el.textContent || "").replace(/\s+/g, " ").trim();
    if (!text) return type === "tool" ? "tool call" : "…";
    return text.length > 60 ? text.slice(0, 60).trimEnd() + "…" : text;
  }

  // --- Inventory + geometry ------------------------------------------------

  function rebuild() {
    entries = [];
    track.textContent = "";
    let turn = 0;

    for (const el of content.querySelectorAll(
      '[data-demo="user"], [data-demo-tool], [data-demo-reply], [data-demo-checkpoint]'
    )) {
      const type = typeOf(el);
      const ctype = checkpointType(el);
      if (!type && !ctype) continue;
      if (el.hidden) continue;
      if (type === "user") turn = Number(el.dataset.demoTurn) || turn + 1;

      const block = document.createElement("div");
      if (ctype) {
        block.className = "mm-block mm-block--checkpoint";
        block.dataset.checkpointIcon = ctype;
        // Fixed-size container keeps dot and icon centered on the same
        // point so they can be sized independently.
        const marker = document.createElement("span");
        marker.className = "mm-milestone";
        const dot = document.createElement("span");
        dot.className = "mm-milestone__dot";
        marker.appendChild(dot);
        const svg = el.querySelector("svg");
        if (svg) marker.appendChild(svg.cloneNode(true));
        block.appendChild(marker);
      } else {
        block.className = "mm-block mm-block--" + type;
      }
      track.appendChild(block);
      entries.push({
        el,
        type: ctype || type,
        turn,
        block,
        rawTop: 0,
        rawH: 0,
        top: 0,
        height: 0,
        summary: ctype ? (ctype === "checkpoint-restore" ? "Checkpoint" : "Compaction") : summaryOf(el, type),
        icon: ctype
          ? el.querySelector('.icon-compaction, .icon-restore')
          : null,
      });
    }
    layout();
  }

  function stripHeight() {
    return minimap.clientHeight;
  }

  function layout() {
    contentH = content.scrollHeight;
    const viewH = scroller.clientHeight;
    maxScroll = Math.max(0, contentH - viewH);
    // The whole document maps onto the whole strip.
    scale = stripHeight() / Math.max(1, contentH);

    const isHover = minimap.classList.contains("is-hover");
    for (const e of entries) {
      e.rawTop = e.el.offsetTop;
      e.rawH = e.el.offsetHeight;
      e.top = e.rawTop * scale;
      e.height = Math.max(2, e.rawH * scale);
      e.block.style.top = e.top + "px";
      e.block.style.height = e.height + "px";
      // Populate the checkpoint icon in expanded state
      if (e.type && e.type.startsWith("checkpoint-") && e.icon && isHover) {
        if (!e.block.querySelector("svg")) {
          e.block.appendChild(e.icon.cloneNode(true));
        }
      }
    }
    positionHandle();
  }

  function handleRect() {
    const h = Math.min(
      stripHeight(),
      Math.max(MIN_HANDLE, scroller.clientHeight * scale)
    );
    const t =
      maxScroll === 0
        ? 0
        : clamp((scroller.scrollTop / contentH) * stripHeight(), 0, stripHeight() - h);
    return { top: t, height: h };
  }

  function positionHandle() {
    const r = handleRect();
    handle.style.top = r.top + "px";
    handle.style.height = r.height + "px";
    // When there's no scrollable content, make the handle more subtle.
    minimap.classList.toggle("mm-handle--no-scroll", maxScroll <= 0);
  }

  // --- Interactions: drag, scrub, click-to-jump ----------------------------

  let dragging = false;
  let moved = false;
  let startY = 0;
  let grabDY = 0; // pointer offset from handle center at drag start

  function stripY(e) {
    const rect = minimap.getBoundingClientRect();
    return e.clientY - rect.top - 1; // subtract 1 for the strip's top border
  }

  function scrollForY(y) {
    const h = parseFloat(handle.style.height) || 0;
    return clamp((y - h / 2) / scale, 0, maxScroll);
  }

  minimap.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const y = stripY(e);
    dragging = true;
    moved = false;
    startY = y;
    // Offset from the top of the handle to where we grabbed — keeps cursor at same relative spot
    grabDY = y - (parseFloat(handle.style.top) || 0);
    minimap.classList.add("is-dragging");
    minimap.setPointerCapture(e.pointerId);
  });

  minimap.addEventListener("pointermove", (e) => {
    const y = stripY(e);
    if (dragging) {
      if (!moved && Math.abs(y - startY) > 2) moved = true;
      if (moved) {
        scroller.scrollTop = clamp((y - grabDY) / scale, 0, maxScroll);
        positionHandle();
      }
    } else if (e.pointerType === "mouse") {
      updateLabel(y);
    }
  });

  function endDrag(e) {
    if (!dragging) return;
    dragging = false;
    minimap.classList.remove("is-dragging");
    if (!moved) {
      // Plain click on the strip (handle or track): jump, centered.
      scroller.scrollTo({ top: scrollForY(stripY(e)), behavior: "smooth" });
    }
  }
  minimap.addEventListener("pointerup", endDrag);
  minimap.addEventListener("pointercancel", endDrag);

  minimap.addEventListener("wheel", (e) => {
    e.preventDefault();
    scroller.scrollTop += e.deltaY;
    positionHandle();
  }, { passive: false });

  // --- Hover overview -------------------------------------------------------

  minimap.addEventListener("pointerenter", (e) => {
    if (e.pointerType === "mouse") minimap.classList.add("is-hover");
  });
  minimap.addEventListener("pointerleave", () => {
    if (!dragging) minimap.classList.remove("is-hover");
  });

  function updateLabel(y) {
    const docY = y / scale;
    const hit = entries.find(
      (en) => docY >= en.rawTop && docY < en.rawTop + Math.max(1, en.rawH)
    );
    if (hit && TYPE_NAMES[hit.type]) {
      labelTitle.textContent = "Turn " + hit.turn + " · " + TYPE_NAMES[hit.type];
      // Milestones are fully described by the title; don't repeat the word
      // in the body.
      labelText.textContent = hit.type.startsWith("checkpoint") ? "" : hit.summary;
      label.style.display = "";
      // The label is centered on the pointer (translateY(-50%)); keep at
      // least 2px of gap between the label edge and the strip edge so it
      // never clips.
      const h = label.offsetHeight;
      label.style.top = clamp(y, 2 + h / 2, stripHeight() - 2 - h / 2) + "px";
    } else {
      labelTitle.textContent = "";
      labelText.textContent = "";
      label.style.display = "none";
    }
  }

  // --- Reactivity -----------------------------------------------------------

  let rafId = 0;
  function refresh() {
    if (rafId) return;
    rafId = requestAnimationFrame(() => {
      rafId = 0;
      rebuild();
    });
  }

  new ResizeObserver(refresh).observe(content);
  new ResizeObserver(refresh).observe(scroller);
  new ResizeObserver(refresh).observe(conversation); // wrapper sets minimap height bounds
  new MutationObserver(refresh).observe(content, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
    attributeFilter: ["hidden"],
  });

  scroller.addEventListener("scroll", positionHandle, { passive: true });
  window.addEventListener("resize", layout);

  // --- Keyboard navigation (ARIA slider role) -------------------------------

  minimap.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown" || e.key === "PageDown") {
      e.preventDefault();
      const step = e.key === "PageDown" ? scroller.clientHeight : 40;
      scroller.scrollTo({ top: Math.min(scroller.scrollTop + step, maxScroll), behavior: "smooth" });
    } else if (e.key === "ArrowUp" || e.key === "PageUp") {
      e.preventDefault();
      const step = e.key === "PageUp" ? scroller.clientHeight : 40;
      scroller.scrollTo({ top: Math.max(scroller.scrollTop - step, 0), behavior: "smooth" });
    } else if (e.key === "Home") {
      e.preventDefault();
      scroller.scrollTo({ top: 0, behavior: "smooth" });
    } else if (e.key === "End") {
      e.preventDefault();
      scroller.scrollTo({ top: maxScroll, behavior: "smooth" });
    }
  });

  // Expose ARIA slider state for screen readers
  let previousScrollPct = -1;
  function updateAria() {
    const pct = maxScroll === 0 ? 0 : Math.round((scroller.scrollTop / maxScroll) * 100);
    if (pct !== previousScrollPct) {
      previousScrollPct = pct;
      minimap.setAttribute("aria-valuenow", pct);
      minimap.setAttribute("aria-valuemin", "0");
      minimap.setAttribute("aria-valuemax", "100");
      minimap.setAttribute("aria-label", `Thread scroll position: ${pct}%`);
      minimap.setAttribute("tabindex", "0");
    }
  }
  scroller.addEventListener("scroll", updateAria, { passive: true });

  // Emit aria-valuenow on user interaction (drag/click)
  minimap.addEventListener("pointerdown", () => {
    previousScrollPct = -1; // force update
  });

  rebuild();
})();
