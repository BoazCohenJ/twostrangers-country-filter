// Runs in the page's own JS world (MAIN) before the site's scripts.
// Wraps WebSocket so we can read the stranger's country from the
// server's "matched" / "peer-country" messages and send {t:"next"}
// to skip strangers who don't pass the filter.
(() => {
  "use strict";
  if (window.__tscfInstalled) return;
  window.__tscfInstalled = true;

  const SKIP_DELAY_MS = 350; // small pause so we don't hammer the server
  const UNKNOWN_WAIT_MS = 1500; // how long to wait for a late country

  let settings = { enabled: true, mode: "allow", countries: [], unknown: "skip" };
  let skippedTotal = 0;
  let lastSkipped = null;

  const NativeWS = window.WebSocket;
  const nativeSend = NativeWS.prototype.send;
  let activeSocket = null;

  // per-socket state
  let skipping = false; // true between our "next" and the next match
  let pendingTimer = null; // waiting for a country after a match without one
  let peerShown = false; // the page has already seen the current "matched"

  function flag(code) {
    if (!code || code.length !== 2) return "🏳️";
    return String.fromCodePoint(...[...code.toUpperCase()].map((c) => 127397 + c.charCodeAt(0)));
  }

  function readCountry(msg) {
    const c = msg && typeof msg.country === "object" && msg.country ? msg.country : null;
    const code = c ? c.code : msg.code;
    return typeof code === "string" && code ? code.toUpperCase() : null;
  }

  function isActive() {
    if (!settings.enabled) return false;
    // An empty allow list would skip everyone: treat it as "filter off".
    if (settings.mode === "allow" && settings.countries.length === 0) return false;
    return true;
  }

  function passes(code) {
    if (!code) return settings.unknown !== "skip";
    const listed = settings.countries.includes(code);
    return settings.mode === "allow" ? listed : !listed;
  }

  function dispatchFake(sock, obj) {
    const ev = new MessageEvent("message", { data: JSON.stringify(obj) });
    ev.__tscfFake = true;
    sock.dispatchEvent(ev);
  }

  function skip(sock, code) {
    clearTimeout(pendingTimer);
    pendingTimer = null;
    skipping = true;
    skippedTotal++;
    lastSkipped = code || "??";
    report();
    updateBadge();
    if (peerShown) {
      // The page already showed this stranger: put it back to "waiting".
      dispatchFake(sock, { t: "waiting" });
      peerShown = false;
    }
    setTimeout(() => {
      if (sock.readyState === NativeWS.OPEN && sock === activeSocket) {
        nativeSend.call(sock, JSON.stringify({ t: "next" }));
      }
    }, SKIP_DELAY_MS);
  }

  // Returns true if the message should be hidden from the page.
  function filterIncoming(sock, msg) {
    if (!msg || typeof msg.t !== "string") return false;
    const t = msg.t;

    if (t === "matched") {
      skipping = false;
      clearTimeout(pendingTimer);
      pendingTimer = null;
      if (!isActive()) { peerShown = true; return false; }
      const code = readCountry(msg);
      if (code) {
        if (passes(code)) { peerShown = true; return false; }
        skip(sock, code);
        return true;
      }
      // No country in the match message: show it, and decide when
      // "peer-country" arrives or after a short wait.
      peerShown = true;
      pendingTimer = setTimeout(() => {
        pendingTimer = null;
        if (isActive() && !passes(null)) skip(sock, null);
      }, UNKNOWN_WAIT_MS);
      return false;
    }

    if (t === "peer-country") {
      if (skipping) return true;
      if (pendingTimer) { clearTimeout(pendingTimer); pendingTimer = null; }
      if (!isActive() || !peerShown) return false;
      const code = readCountry(msg);
      if (passes(code)) return false;
      skip(sock, code);
      return true;
    }

    if (t === "waiting") {
      // The server confirmed our "next" (or the page's own). Let it through.
      skipping = false;
      peerShown = false;
      return false;
    }

    // While skipping, hide everything from the stranger we left
    // (messages, typing, "peer-left"), but keep global updates.
    if (skipping && t !== "online" && t !== "country" && t !== "busy") return true;

    if (t === "peer-left") peerShown = false;
    return false;
  }

  class FilteredWebSocket extends NativeWS {
    constructor(url, protocols) {
      super(url, protocols);
      if (!String(url).includes("twostrangers")) return;
      activeSocket = this;
      skipping = false;
      peerShown = false;
      clearTimeout(pendingTimer);
      pendingTimer = null;
      // Registered before the page's onmessage, so stopImmediatePropagation
      // keeps filtered messages away from the site.
      super.addEventListener("message", (ev) => {
        if (ev.__tscfFake || typeof ev.data !== "string") return;
        let msg;
        try { msg = JSON.parse(ev.data); } catch { return; }
        if (filterIncoming(this, msg)) ev.stopImmediatePropagation();
      });
    }
    send(data) {
      // If the user presses Skip/Next themselves, drop our pending state.
      if (this === activeSocket && typeof data === "string" && data.includes('"next"')) {
        clearTimeout(pendingTimer);
        pendingTimer = null;
        peerShown = false;
      }
      return super.send(data);
    }
  }
  window.WebSocket = FilteredWebSocket;

  // ---- keep focus in the text box after sending ----
  // The site calls input.blur() right after a message is sent, so you have
  // to click the box again. Cancel that one blur call during the submit.
  document.addEventListener("submit", (ev) => {
    const input = ev.target && ev.target.querySelector && ev.target.querySelector(".composer__input");
    if (!input) return;
    input.blur = () => {};
    setTimeout(() => { delete input.blur; }, 0);
  }, true);

  // ---- settings bridge (bridge.js runs in the extension's isolated world) ----
  function report() {
    window.postMessage({ source: "tscf-page", type: "skipped", code: lastSkipped }, location.origin);
  }

  window.addEventListener("message", (ev) => {
    if (ev.source !== window || !ev.data || ev.data.source !== "tscf-bridge") return;
    if (ev.data.settings) {
      settings = { ...settings, ...ev.data.settings };
      settings.countries = (settings.countries || []).map((c) => String(c).toUpperCase());
    }
    if (typeof ev.data.skippedTotal === "number") skippedTotal = ev.data.skippedTotal;
    updateBadge();
  });
  window.postMessage({ source: "tscf-page", type: "hello" }, location.origin);

  // ---- small on-page badge ----
  let badge = null;
  function updateBadge() {
    if (!document.body) return;
    if (!badge) {
      badge = document.createElement("div");
      badge.id = "tscf-badge";
      badge.title = "TwoStrangers Country Filter: click the extension icon to change it";
      Object.assign(badge.style, {
        position: "fixed", right: "12px", bottom: "12px", zIndex: 2147483647,
        font: "12px/1.3 system-ui, sans-serif", padding: "6px 10px",
        borderRadius: "999px", background: "rgba(59,43,33,.9)", color: "#fdf6e6",
        pointerEvents: "none", boxShadow: "0 2px 8px rgba(0,0,0,.2)",
      });
      document.body.appendChild(badge);
    }
    if (!isActive()) {
      badge.textContent = settings.enabled ? "🌍 Filter: no countries picked" : "🌍 Filter off";
      return;
    }
    const list = settings.countries.slice(0, 6).map(flag).join(" ") + (settings.countries.length > 6 ? " …" : "");
    const verb = settings.mode === "allow" ? "Only" : "Blocking";
    let text = `🌍 ${verb} ${list || "(none)"} · skipped ${skippedTotal}`;
    if (lastSkipped) text += ` · last ${lastSkipped === "??" ? "unknown" : flag(lastSkipped)}`;
    badge.textContent = text;
  }
  document.addEventListener("DOMContentLoaded", updateBadge);
})();
