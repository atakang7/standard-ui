// Sends every browser error to the lab's Grafana (Loki via Alloy's Faro receiver at /collect).
// Only active on *.lab.atakangul.com; no dependencies.
const script = `(function(){
  if (!location.hostname.endsWith("lab.atakangul.com")) return;
  function send(type, value, stack) {
    try {
      navigator.sendBeacon("https://lab.atakangul.com/collect", new Blob([JSON.stringify({
        meta: { app: { name: "standard-ui" }, page: { url: location.href } },
        exceptions: [{ type: type, value: String(value).slice(0, 2000), timestamp: new Date().toISOString(),
          stacktrace: stack ? { frames: [{ filename: String(stack).slice(0, 4000), function: "" }] } : undefined }]
      })], { type: "application/json" }));
    } catch (_) {}
  }
  addEventListener("error", function(e){ send("Error", e.message, e.error && e.error.stack); });
  addEventListener("unhandledrejection", function(e){ var r = e.reason || {}; send("UnhandledRejection", r.message || r, r.stack); });
})();`;

export function ErrorReporter() {
  return <script dangerouslySetInnerHTML={{ __html: script }} />;
}
