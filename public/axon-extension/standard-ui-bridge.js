(() => {
  let persisted = window.axonSavedState || {};
  const MAX_ATTACHMENT_BYTES = 8 * 1024 * 1024;

  function forward(message) {
    window.parent.postMessage({ source: "standard-ui-axon", message }, "*");
  }

  function pickLocalAttachments() {
    const input = document.createElement("input");
    input.type = "file";
    input.multiple = true;
    input.style.display = "none";
    document.body.appendChild(input);
    const cleanup = () => input.remove();
    input.addEventListener("cancel", cleanup, { once: true });
    input.addEventListener("change", () => {
      const files = Array.from(input.files || []);
      cleanup();
      for (const file of files) {
        if (!file || file.size > MAX_ATTACHMENT_BYTES) continue;
        const reader = new FileReader();
        reader.onload = () => {
          const result = String(reader.result || "");
          const comma = result.indexOf(",");
          if (comma < 0) return;
          forward({
            type: "stageAttachment",
            name: file.name || "attachment",
            mime: file.type || "",
            data: result.slice(comma + 1),
          });
        };
        reader.readAsDataURL(file);
      }
    }, { once: true });
    input.click();
  }

  window.addEventListener("message", (event) => {
    const msg = event.data;
    if (!msg || typeof msg !== "object") return;
    if (msg.type === "theme" && document.body) {
      document.body.classList.toggle("vscode-dark", Boolean(msg.isDark));
      document.body.classList.toggle("vscode-light", !msg.isDark);
    }
    if (msg.type === "font" && document.documentElement) {
      if (msg.href) {
        let link = document.getElementById("axon-custom-font");
        if (!link) {
          link = document.createElement("link");
          link.id = "axon-custom-font";
          link.rel = "stylesheet";
          document.head.appendChild(link);
        }
        if (link.href !== msg.href) link.href = msg.href;
      }
      if (msg.family) {
        document.documentElement.style.setProperty("--sans", msg.family);
        if (document.body) document.body.style.fontFamily = msg.family;
      }
      if (msg.weight && document.body) document.body.style.fontWeight = String(msg.weight);
    }
  });

  // Axon runs on the server, so its files are downloaded, not shown in a folder.
  window.axonRemoteFiles = true;

  window.acquireVsCodeApi = () => ({
    postMessage(message) {
      if (message && message.type === "pickAttachments") {
        pickLocalAttachments();
        return;
      }
      forward(message);
    },
    getState() {
      return persisted;
    },
    setState(next) {
      persisted = next || {};
      forward({ type: "saveState", state: persisted });
      return persisted;
    },
  });
})();
