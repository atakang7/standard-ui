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
  addEventListener("error", function(e){
    var t = e.target;
    if (t && t !== window && (t.src || t.href)) send("ResourceError", (t.tagName || "") + " " + (t.src || t.href));
    else send("Error", e.message, e.error && e.error.stack);
  }, true);
  var ce = console.error;
  console.error = function(){ ce.apply(console, arguments);
    send("ConsoleError", Array.prototype.map.call(arguments, function(a){ return a && a.stack || (typeof a === "object" ? JSON.stringify(a) : a); }).join(" ")); };
  var f = window.fetch;
  window.fetch = function(u, o){ var url = String(u && u.url || u);
    return f.apply(this, arguments).then(function(r){ if (r.status >= 400 && url.indexOf("/collect") < 0) send("HTTP" + r.status, url); return r; },
      function(e){ send("FetchFailed", url + " " + e); throw e; }); };
  addEventListener("unhandledrejection", function(e){ var r = e.reason || {}; send("UnhandledRejection", r.message || r, r.stack); });
})();`;

export function ErrorReporter() {
  return <script dangerouslySetInnerHTML={{ __html: script }} />;
}
