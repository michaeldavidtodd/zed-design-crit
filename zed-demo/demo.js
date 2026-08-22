/*
 * Standalone re-implementation of zed.dev's agent-thread animation.
 *
 * On zed.dev the server-rendered HTML contains the finished conversation
 * and the client bundle replays it. This file replays the same sequence:
 *
 *   1. For each turn:
 *      - the user message fades in
 *      - the tool-call rows appear one by one (150 ms apart)
 *      - the agent reply is typed out character by character (20 ms/char)
 *
 * Keys:
 *   R  — replay the animation
 *   T  — force-toggle the theme (defaults to following the system)
 */

(() => {
  "use strict";

  const shell = document.getElementById("theme-preview-shell");
  if (!shell) return;

  // --- Build turn structure from the DOM ---

  const conversation = shell.querySelector('[data-ui="conversation"]');
  if (!conversation) return;

  // Get all conversation message children (flat or nested)
  function flattenChildren(el) {
    const out = [];
    for (const child of el.children) {
      if (child.dataset.demo === "user") {
        out.push({ type: "user", el: child });
      } else if (child.dataset.demoTool) {
        out.push({ type: "tool", el: child });
      } else if (child.dataset.demoReply) {
        out.push({ type: "reply", el: child });
      } else if (child.children.length > 0) {
        out.push(...flattenChildren(child));
      }
    }
    return out;
  }

  const flat = flattenChildren(conversation);

  // Group into turns: user -> tools -> reply, repeated
  const turns = [];
  for (const item of flat) {
    if (item.type === "user") {
      const turn = { user: item.el, tools: [], reply: null };
      turns.push(turn);
    } else if (turns.length > 0) {
      const last = turns[turns.length - 1];
      if (item.type === "tool") last.tools.push(item.el);
      if (item.type === "reply") last.reply = item.el;
    }
  }

  const TOOL_STEP_MS = 150;
  const REPLY_GAP_MS = 400;
  const TURN_GAP_MS = 550;
  const TYPE_MS = 20;

  const timers = new Set();
  function after(ms, fn) {
    const id = setTimeout(() => {
      timers.delete(id);
      fn();
    }, ms);
    timers.add(id);
    return id;
  }
  function clearTimers() {
    for (const id of timers) clearTimeout(id);
    timers.clear();
  }

  function scrollBottom() {
    const scroller = conversation.closest(".overflow-y-auto") || conversation;
    if (scroller) scroller.scrollTop = scroller.scrollHeight;
  }

  function reset() {
    clearTimers();
    for (const turn of turns) {
      if (turn.user) turn.user.style.opacity = "0";
      for (const row of turn.tools) row.hidden = true;
      if (turn.reply) turn.reply.textContent = "";
    }
  }

  function play() {
    reset();

    let t = 250;

    for (let ti = 0; ti < turns.length; ti++) {
      const turn = turns[ti];

      if (turn.user) {
        after(t, () => {
          turn.user.style.transition = "opacity 0.25s ease";
          turn.user.style.opacity = "1";
        });
        t += 550;
      }

      for (const row of turn.tools) {
        after(t, () => {
          row.hidden = false;
          scrollBottom();
        });
        t += TOOL_STEP_MS;
      }

      if (turn.reply) {
        const replyText = turn.reply.textContent.replace(/\s+/g, " ").trim();
        if (replyText) {
          after(t + REPLY_GAP_MS, () => typeReply(turn.reply, replyText));
          t += REPLY_GAP_MS + TYPE_MS * replyText.length + TURN_GAP_MS;
        }
      }
    }
  }

  function typeReply(replyEl, replyText) {
    const caret = document.createElement("span");
    caret.className = "animate-blink";
    caret.textContent = "▍";
    let i = 0;

    function tick() {
      i += 1;
      replyEl.textContent = replyText.slice(0, i);
      replyEl.appendChild(caret);
      scrollBottom();
      if (i < replyText.length) {
        after(TYPE_MS, tick);
      } else {
        after(1200, () => caret.remove());
      }
    }
    tick();
  }

  // --- Theme: follow the system by default, T overrides ---

  const root = document.documentElement;
  const systemDark = matchMedia("(prefers-color-scheme: dark)");
  let userForced = null; // null = follow system

  function applyTheme() {
    const dark = userForced === null ? systemDark.matches : userForced;
    root.classList.toggle("dark", dark);
  }
  systemDark.addEventListener("change", applyTheme);
  applyTheme();

  document.addEventListener("keydown", (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const key = e.key.toLowerCase();
    if (key === "r") play();
    if (key === "t") {
      userForced = !root.classList.contains("dark");
      applyTheme();
    }
  });

  // Run immediately: the script tag sits at the end of <body>, so this
  // executes before first paint and the finished state never flashes.
  play();
})();
