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
