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
        if (!file || tooLarge(file)) continue;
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
    turns.forEach((turn) => {
      liftPictures(turn);
      explainFailure(turn);
    });
  }).observe(document.body, { childList: true, subtree: true });

  // Thinking effort belongs where the message is written, not in a settings panel.
  // Same control as our own chats: each click moves to the next level.
  const EFFORTS = ["", "low", "medium", "high", "max", "none"];
  const NEAREST = { minimal: "low", xhigh: "max" };
  let effort = "";
  let chosenAt = 0;
  const think = document.createElement("button");
  think.type = "button";
  think.className = "think-chip";
  think.title = "Cycle thinking effort (Auto → Low → Medium → High → Max → Off)";
  const showEffort = (value) => {
    effort = value;
    think.textContent = value ? `Think: ${value}` : "Think";
    think.classList.toggle("set", Boolean(value));
  };
  think.addEventListener("click", () => {
    showEffort(EFFORTS[(EFFORTS.indexOf(NEAREST[effort] || effort) + 1) % EFFORTS.length]);
    chosenAt = Date.now();
    forward({ type: "setReasoningEffort", effort });
  });
  showEffort("");
  window.addEventListener("message", ({ data }) => {
    if (!data || data.type !== "hydrate" || !data.state) return;
    const left = document.querySelector(".composer-left");
    if (left && !think.isConnected) left.prepend(think);
    // While clicking through levels, a reply to an earlier click must not undo the latest one.
    if (Date.now() - chosenAt > 1500) showEffort((data.state.meta && data.state.meta.reasoningEffort) || "");
    think.disabled = Boolean(data.state.busy);
  });

  // Trouble is part of the conversation: a failed message says so where it is and can be
  // sent again; anything about the chat itself sits on the message box until it is over.
  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  };
  let chat = null; // the latest state
  let offline = "";
  let note = null;
  let closed = "";
  const line = el("div", "trouble");
  line.setAttribute("role", "status");
  function current() {
    if (offline) return { title: "Lost the connection. Reconnecting…", why: "" };
    const meta = (chat && chat.meta) || {};
    if (meta.trouble) {
      const last = chat.messages[chat.messages.length - 1];
      if (last && last.status === "failed" && last.notice === meta.trouble) return null; // said there already
      if (meta.status === "Waiting for lock") return { title: "This chat is still open somewhere else. It'll be ready as soon as that closes.", why: "" };
      if (meta.status === "Unavailable") return { title: "Axon isn't running. I'll keep trying to start it.", why: meta.trouble, retry: true };
      return { title: "Something went wrong.", why: meta.trouble };
    }
    return note;
  }
  function showTrouble() {
    const now = current();
    const key = now ? now.title + now.why : "";
    if (!now) closed = "";
    const wrap = document.getElementById("composerWrap");
    if (!now || key === closed || !wrap) { line.remove(); line.dataset.key = ""; return; }
    if (line.isConnected && line.dataset.key === key) return;
    line.dataset.key = key;
    const words = el("div", "trouble-words");
    words.append(el("div", "", now.title));
    if (now.why) words.append(el("div", "trouble-why", now.why));
    line.replaceChildren(words);
    if (now.retry) {
      const retry = el("button", "trouble-act", "Try now");
      retry.type = "button";
      retry.addEventListener("click", () => {
        retry.disabled = true;
        retry.textContent = "Starting…";
        forward({ type: "restart" });
        // A failed start says the same thing again: give the button back.
        setTimeout(() => { retry.disabled = false; retry.textContent = "Try now"; }, 4000);
      });
      line.append(retry);
    }
    const close = el("button", "trouble-close", "×");
    close.type = "button";
    close.title = "Dismiss";
    close.setAttribute("aria-label", "Dismiss");
    close.addEventListener("click", () => { note = null; closed = key; showTrouble(); });
    line.append(close);
    wrap.prepend(line);
  }
  function say(title, why, host) {
    note = title ? { title, why: why || "", host } : null;
    closed = "";
    showTrouble();
  }
  function tooLarge(file) {
    if (file.size <= MAX_ATTACHMENT_BYTES) return false;
    say(`${file.name || "That file"} is over 8 MB, so I left it out.`);
    return true;
  }
  // Axon's own drop and paste skip large files without a word.
  for (const type of ["drop", "paste"]) {
    window.addEventListener(type, (event) => {
      const data = event.dataTransfer || event.clipboardData;
      Array.from((data && data.files) || []).forEach(tooLarge);
    }, true);
  }
  window.addEventListener("message", ({ data }) => {
    if (!data) return;
    if (data.type === "hydrate" && data.state) chat = data.state;
    else if (data.type === "switchContext") { chat = null; note = null; offline = ""; }
    else if (data.type === "hostOffline") offline = data.off ? data.text || "offline" : "";
    else if (data.type === "hostNote") {
      if (!data.text && !(note && note.host)) return;
      say(data.text ? "That didn't work." : "", data.text, true);
      return;
    } else return;
    queueMicrotask(showTrouble); // Axon's page builds the message box while handling the same message
  });

  function explainFailure(turn) {
    const notice = turn.querySelector(":scope > .notice.failed");
    if (!notice || notice.dataset.plain) return;
    notice.dataset.plain = "1";
    const why = notice.textContent;
    const words = el("div", "trouble-words");
    words.append(el("div", "", turn.querySelector(":scope > .text")?.textContent.trim() ? "The answer was cut short." : "That didn't go through."), el("div", "trouble-why", why));
    const retry = el("button", "trouble-act", "Try again");
    retry.type = "button";
    retry.addEventListener("click", () => {
      const messages = (chat && chat.messages) || [];
      const at = messages.findIndex((m) => m && m.id === turn.dataset.messageId);
      const asked = messages[at - 1];
      if (!asked || asked.role !== "user" || chat.busy) return;
      retry.disabled = true;
      const paths = (image) => (asked.attachments || []).filter((a) => (a.kind === "image") === image).map((a) => a.path);
      forward({ type: "ask", retry: true, prompt: asked.content || "", images: paths(true), files: paths(false) });
    });
    notice.classList.add("trouble");
    notice.replaceChildren(words, retry);
  }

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
