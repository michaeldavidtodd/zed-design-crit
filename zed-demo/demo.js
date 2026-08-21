/*
 * Standalone re-implementation of zed.dev's agent-thread animation.
 *
 * On zed.dev the server-rendered HTML contains the finished conversation
 * and the client bundle replays it. This file replays the same sequence:
 *
 *   1. the user message fades in
 *   2. the three tool-call rows appear one by one (150 ms apart)
 *   3. the agent reply is typed out character by character (20 ms/char)
 *
 * Keys:
 *   R  — replay the animation
 *   T  — force-toggle the theme (defaults to following the system)
 */

(() => {
  "use strict";

  const shell = document.getElementById("theme-preview-shell");
  if (!shell) return;

  const userMsg = shell.querySelector('[data-demo="user"]');
  const toolCalls = [...shell.querySelectorAll("[data-demo-tool]")];
  const reply = shell.querySelector("[data-demo-reply]");
  const scroller = reply ? reply.closest(".overflow-y-auto") : null;

  // The reply text is split across whitespace in the markup; capture it
  // once and flatten whitespace for the typewriter effect.
  const replyText = reply ? reply.textContent.replace(/\s+/g, " ").trim() : "";

  const TOOL_STEP_MS = 150;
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
    if (scroller) scroller.scrollTop = scroller.scrollHeight;
  }

  function reset() {
    clearTimers();
    if (userMsg) userMsg.style.opacity = "0";
    for (const row of toolCalls) row.hidden = true;
    if (reply) reply.textContent = "";
  }

  function play() {
    reset();

    let t = 250;

    if (userMsg) {
      after(t, () => {
        userMsg.style.transition = "opacity 0.25s ease";
        userMsg.style.opacity = "1";
      });
      t += 450;
    }

    for (const row of toolCalls) {
      after(t, () => {
        row.hidden = false;
        scrollBottom();
      });
      t += TOOL_STEP_MS;
    }

    if (reply && replyText) {
      after(t + 350, typeReply);
    }
  }

  function typeReply() {
    const caret = document.createElement("span");
    caret.className = "animate-blink";
    caret.textContent = "▍";
    let i = 0;

    (function tick() {
      i += 1;
      reply.textContent = replyText.slice(0, i);
      reply.appendChild(caret);
      scrollBottom();
      if (i < replyText.length) {
        after(TYPE_MS, tick);
      } else {
        after(1200, () => caret.remove());
      }
    })();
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
