/** Versioned, self-contained MCP Apps resource; no third-party scripts or tool calls. */
export const AUDIO_PLAYER_URI = "ui://ttsmint/audio-player-v1.html";
export const AUDIO_PLAYER_MIME = "text/html;profile=mcp-app";

export const generationOutputSchema = {
  type: "object", additionalProperties: false,
  required: ["generation_id", "status", "charged_credits", "expires_at"],
  properties: {
    generation_id: { type: "string" }, status: { type: "string", enum: ["pending", "ready", "failed", "expired"] },
    charged_credits: { type: "number" }, expires_at: { type: "string" }, failure_code: { type: "string" },
    audio: { type: "object", additionalProperties: false, required: ["url", "mime_type", "filename", "size"], properties: {
      url: { type: "string" }, mime_type: { type: "string" }, filename: { type: "string" }, size: { type: "number" },
    } },
    subtitle: { type: "object", additionalProperties: false, required: ["url", "mime_type", "filename"], properties: {
      url: { type: "string" }, mime_type: { type: "string" }, filename: { type: "string" },
    } },
  },
};
export const recentOutputSchema = {
  type: "object", additionalProperties: false, required: ["generations"],
  properties: { generations: { type: "array", items: generationOutputSchema } },
};
export const speechOutputSchema = {
  type: "object",
  anyOf: [generationOutputSchema, {
    type: "object", additionalProperties: false, required: ["delivery"],
    properties: { delivery: { type: "string", const: "inline" } },
  }],
};

export function playerToolMetadata() {
  return {
    ui: { resourceUri: AUDIO_PLAYER_URI },
    "openai/outputTemplate": AUDIO_PLAYER_URI,
    "openai/toolInvocation/invoking": "Preparing audio…",
    "openai/toolInvocation/invoked": "Audio results",
  };
}

export function audioPlayerResource(origin: string) {
  return {
    uri: AUDIO_PLAYER_URI, name: "TTSMint audio player", mimeType: AUDIO_PLAYER_MIME,
    text: audioPlayerHtml(origin),
    _meta: {
      ui: { prefersBorder: true, csp: { connectDomains: [], resourceDomains: [origin] } },
      "openai/widgetDescription": "Play saved TTSMint MP3 audio, seek, adjust playback speed, or download. Links expire after 24 hours.",
      "openai/widgetPrefersBorder": true,
      "openai/widgetCSP": { connect_domains: [], resource_domains: [origin] },
      "openai/ui": { availableDisplayModes: ["inline"] },
    },
  };
}

export function audioPlayerHtml(origin: string): string {
  // Embed only the configured URL origin, escaped for an HTML script context.
  const originLiteral = JSON.stringify(new URL(origin).origin).replace(/</g, "\\u003c");
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="referrer" content="no-referrer"><title>TTSMint audio</title>
<style>
:root{color-scheme:light dark;font-family:system-ui,sans-serif;color:light-dark(#202824,#edf5ef);background:transparent}*{box-sizing:border-box}body{margin:0;padding:18px}h1{font-size:16px;margin:0 0 14px;letter-spacing:-.2px}main{display:grid;gap:12px}article{border:1px solid light-dark(#dde5df,#36473b);border-radius:14px;padding:14px;background:light-dark(#f8fbf9,#16241a)}h2{font-size:14px;margin:0 0 10px;overflow-wrap:anywhere}p{font-size:13px;line-height:1.5;margin:8px 0;color:light-dark(#526258,#b5c5b9)}audio{display:block;width:100%;height:44px;margin:8px 0}.actions{display:flex;align-items:center;flex-wrap:wrap;gap:14px;font-size:13px}select{font:inherit;border:1px solid light-dark(#cdd9d0,#506653);border-radius:7px;padding:5px;background:light-dark(#fff,#233629);color:inherit}a{color:light-dark(#146c3a,#8bdb9c);text-underline-offset:3px}a[aria-disabled="true"]{pointer-events:none;opacity:.5}.note{font-size:12px;margin-top:12px}
</style></head><body><h1>TTSMint · Your audio</h1><main id="audio-results" aria-live="polite"><p>Preparing your audio…</p></main><p class="note">Saved audio is available for 24 hours.</p>
<script>
(() => {
  const trustedOrigin = ${originLiteral};
  const root = document.getElementById("audio-results");
  let active = [];
  function element(tag, text) {
    const el = document.createElement(tag);
    if (text) el.textContent = text;
    return el;
  }
  function reset() {
    active.forEach(item => { item.audio.pause(); item.audio.removeAttribute("src"); item.audio.load(); });
    active = [];
    root.replaceChildren();
  }
  function message(text) { root.append(element("p", text)); }
  function safeUrl(value, id, kind) {
    if (typeof value !== "string" || typeof id !== "string" || !/^[A-Za-z0-9_-]{1,160}$/.test(id)) return null;
    try {
      const url = new URL(value);
      if (url.origin !== trustedOrigin || url.username || url.password || url.hash || url.pathname !== "/mcp/files/" + id + "/" + kind) return null;
      if (url.searchParams.getAll("cap").length !== 1 || !url.searchParams.get("cap")) return null;
      if ([...url.searchParams.keys()].some(key => key !== "cap")) return null;
      return url;
    } catch { return null; }
  }
  function expire(item) {
    item.audio.pause(); item.audio.removeAttribute("src"); item.audio.load(); item.audio.hidden = true;
    item.rate.disabled = true;
    item.links.forEach(link => { link.removeAttribute("href"); link.setAttribute("aria-disabled", "true"); });
    item.status.textContent = "This audio has expired. Its 24-hour access window has ended.";
    item.expired = true;
  }
  function renderGeneration(g, index) {
    const card = element("article");
    card.append(element("h2", "Audio " + (index + 1)));
    root.append(card);
    const expires = Date.parse(g.expires_at);
    if (g.status === "expired" || Number.isFinite(expires) && expires <= Date.now()) {
      card.append(element("p", "This audio has expired. Its 24-hour access window has ended.")); return;
    }
    if (g.status === "pending") { card.append(element("p", "Audio is still processing. Ask ChatGPT to check your recent audio; do not generate it again.")); return; }
    if (g.status === "failed") { card.append(element("p", "Audio generation failed. No playable file is available.")); return; }
    const url = safeUrl(g.audio && g.audio.url, g.generation_id, "audio");
    if (g.status !== "ready" || !Number.isFinite(expires) || !url) { card.append(element("p", "Audio is unavailable. Ask ChatGPT to check your recent audio.")); return; }
    const audio = element("audio");
    audio.controls = true; audio.preload = "metadata";
    audio.setAttribute("aria-label", "Play or pause audio, seek, and view duration");
    const playUrl = new URL(url.href); playUrl.searchParams.set("play", "1"); audio.src = playUrl.href;
    const status = element("p", "Loading audio…");
    const actions = element("div"); actions.setAttribute("class", "actions");
    const label = element("label", "Playback speed ");
    const rate = element("select"); rate.setAttribute("aria-label", "Playback speed");
    [0.5, 0.75, 1, 1.25, 1.5, 2].forEach(value => { const option = element("option", value + "×"); option.value = String(value); rate.append(option); });
    rate.value = "1"; rate.addEventListener("change", () => { const speed = Number(rate.value); if ([0.5, 0.75, 1, 1.25, 1.5, 2].includes(speed)) audio.playbackRate = speed; });
    label.append(rate);
    const download = element("a", "Download MP3"); download.href = url.href;
    download.setAttribute("target", "_blank"); download.setAttribute("rel", "noopener noreferrer");
    actions.append(label, download);
    const links = [download];
    const subtitleUrl = safeUrl(g.subtitle && g.subtitle.url, g.generation_id, "subtitle");
    if (subtitleUrl) { const subtitle = element("a", "Download subtitles"); subtitle.href = subtitleUrl.href; subtitle.setAttribute("target", "_blank"); subtitle.setAttribute("rel", "noopener noreferrer"); actions.append(subtitle); links.push(subtitle); }
    const item = { audio, status, rate, links, expires, expired: false };
    audio.addEventListener("canplay", () => { if (!item.expired) status.textContent = "Ready to play · use the player to seek and view duration."; });
    audio.addEventListener("waiting", () => { if (!item.expired) status.textContent = "Buffering audio…"; });
    audio.addEventListener("error", () => { if (!item.expired) status.textContent = Date.now() >= expires ? "This audio has expired." : "Audio is unavailable. The link may have expired or access was revoked. Ask ChatGPT to check your recent audio."; });
    card.append(audio, status, actions, element("p", "Available until " + new Date(expires).toLocaleString()));
    active.push(item);
  }
  function update(result) {
    reset();
    if (!result || result.isError) { message("Audio is unavailable. Ask ChatGPT to check the connection or your recent audio."); return; }
    const data = result.structuredContent;
    if (data && data.delivery === "inline") { message("Inline audio was returned in the conversation. Ask ChatGPT to use download delivery next time for this player and a saved link."); return; }
    if (!data || typeof data !== "object") { message("No saved audio to play here. Ask ChatGPT to use download delivery for an in-chat player."); return; }
    const generations = Array.isArray(data.generations) ? data.generations : [data];
    if (!generations.length) { message("No saved audio found in this connection's 24-hour window."); return; }
    generations.slice(0, 10).forEach((g, index) => { if (g && typeof g === "object") renderGeneration(g, index); });
  }
  const expiryTimer = setInterval(() => active.forEach(item => { if (!item.expired && Date.now() >= item.expires) expire(item); }), 1000);
  let bridgeReady = false;
  function notifySize() {
    if (!bridgeReady || !document.body) return;
    const bounds = document.body.getBoundingClientRect();
    window.parent.postMessage({ jsonrpc: "2.0", method: "ui/notifications/size-changed", params: { width: Math.ceil(bounds.width), height: Math.ceil(document.body.scrollHeight) } }, "*");
  }
  const initializeId = 1;
  window.addEventListener("message", event => {
    if (event.source !== window.parent) return;
    const data = event.data;
    if (!data || data.jsonrpc !== "2.0") return;
    if (data.id === initializeId && data.result) { bridgeReady = true; window.parent.postMessage({ jsonrpc: "2.0", method: "ui/notifications/initialized", params: {} }, "*"); notifySize(); }
    else if (data.id === initializeId && data.error) { reset(); message("The audio player could not connect. Your download link is still available in the conversation."); }
    else if (data.method === "ui/notifications/tool-result") update(data.params);
    else if (data.method === "ui/notifications/tool-input") { reset(); message("Preparing your audio…"); }
    else if (data.method === "ui/notifications/tool-cancelled") { reset(); message("Audio request cancelled."); }
    else if (data.method === "ui/resource-teardown") { clearInterval(expiryTimer); reset(); window.parent.postMessage({ jsonrpc: "2.0", id: data.id, result: {} }, "*"); }
  });
  window.parent.postMessage({ jsonrpc: "2.0", id: initializeId, method: "ui/initialize", params: { appInfo: { name: "ttsmint-audio", version: "1.0.0" }, appCapabilities: { availableDisplayModes: ["inline"] }, protocolVersion: "2026-01-26" } }, "*");
  // Let the host resize a multi-result card after content or viewport changes.
  if (typeof ResizeObserver !== "undefined") new ResizeObserver(notifySize).observe(document.body);
  // Compatibility with ChatGPT hosts that hydrate toolOutput before mounting.
  if (window.openai && window.openai.toolOutput) update({ structuredContent: window.openai.toolOutput });
  window.addEventListener("openai:set_globals", event => { const globals = event.detail && event.detail.globals; if (globals && globals.toolOutput) update({ structuredContent: globals.toolOutput }); });
})();
</script></body></html>`;
}
