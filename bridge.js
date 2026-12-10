// Isolated-world content script: passes settings from chrome.storage to
// inject.js (page world) and stores the skip counter.
(() => {
  "use strict";
  const DEFAULTS = { enabled: true, mode: "allow", countries: [], unknown: "skip" };

  function push() {
    chrome.storage.sync.get(DEFAULTS, (settings) => {
      chrome.storage.local.get({ skippedTotal: 0 }, ({ skippedTotal }) => {
        window.postMessage({ source: "tscf-bridge", settings, skippedTotal }, location.origin);
      });
    });
  }

  window.addEventListener("message", (ev) => {
    if (ev.source !== window || !ev.data || ev.data.source !== "tscf-page") return;
    if (ev.data.type === "hello") push();
    if (ev.data.type === "skipped") {
      chrome.storage.local.get({ skippedTotal: 0 }, ({ skippedTotal }) => {
        chrome.storage.local.set({ skippedTotal: skippedTotal + 1, lastSkipped: ev.data.code || null });
      });
    }
  });

  chrome.storage.onChanged.addListener(() => push());

  push();
})();
