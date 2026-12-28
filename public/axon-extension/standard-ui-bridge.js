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
      if (typeof msg.palette === "string") document.body.dataset.palette = msg.palette;
    }
  });

  // Pictures belong to the answer, not to the tool call that made them: lift them
  // out of the steps and show each once, just above the reply. Runs before paint.
  function liftPictures(turn) {
    const steps = turn.querySelector(":scope > .steps");
    const cards = steps ? steps.querySelectorAll(".shots > .browser-shot") : [];
    if (!cards.length) return;
    const pictures = document.createElement("div");
    pictures.className = "pictures";
    const byPath = new Map();
    for (const card of cards) byPath.set(card.dataset.path, card); // the latest version wins
    pictures.append(...byPath.values());
    steps.querySelectorAll(".shots").forEach((shots) => shots.remove());
    steps.after(pictures);
  }
  new MutationObserver((records) => {
    const turns = new Set();
    for (const { addedNodes } of records) {
      for (const node of addedNodes) {
        if (node.nodeType !== 1) continue;
        const own = node.closest(".turn.assistant");
        if (own) turns.add(own);
        else node.querySelectorAll(".turn.assistant").forEach((turn) => turns.add(turn));
      }
    }
    turns.forEach(liftPictures);
  }).observe(document.body, { childList: true, subtree: true });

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
