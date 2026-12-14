(() => {
  const chatFeed = document.getElementById("chat");
  const welcomeState = document.getElementById("welcomeState");
  const chatForm = document.getElementById("chatForm");
  const input = document.getElementById("input");
  const sendButton = document.getElementById("send");
  const newChatBtn = document.getElementById("newChatBtn");
  const themeToggleBtn = document.getElementById("themeToggleBtn");
  const statusText = document.getElementById("statusText");
  const promptChips = document.querySelectorAll(".prompt-chip");

  const THEME_STORAGE_KEY = "pdf_chatbot_theme";

  function createSessionId() {
    if (window.crypto && typeof window.crypto.randomUUID === "function") {
      return window.crypto.randomUUID();
    }
    return "session-" + Date.now() + "-" + Math.random().toString(36).slice(2, 10);
  }

  let sessionId = createSessionId();
  let isSending = false;

  /* -------------------------------------------------------------
   * Theme initialization & toggle
   * ----------------------------------------------------------- */
  function applyTheme(theme) {
    if (theme === "dark") {
      document.documentElement.setAttribute("data-theme", "dark");
    } else {
      document.documentElement.removeAttribute("data-theme");
    }
  }

  function initTheme() {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved) {
      applyTheme(saved);
      return;
    }
    const prefersDark =
      window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
    applyTheme(prefersDark ? "dark" : "light");
  }

  themeToggleBtn.addEventListener("click", () => {
    const isDark = document.documentElement.getAttribute("data-theme") === "dark";
    const nextTheme = isDark ? "light" : "dark";
    applyTheme(nextTheme);
    localStorage.setItem(THEME_STORAGE_KEY, nextTheme);
  });

  /* -------------------------------------------------------------
   * Helpers
   * ----------------------------------------------------------- */
  function formatTime(date = new Date()) {
    return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }

  function scrollToBottom() {
    chatFeed.scrollTop = chatFeed.scrollHeight;
  }

  function autoResizeInput() {
    input.style.height = "auto";
    input.style.height = Math.min(input.scrollHeight, 140) + "px";
  }

  function hideWelcomeState() {
    if (welcomeState && !welcomeState.hidden) {
      welcomeState.hidden = true;
    }
  }

  function showWelcomeState() {
    if (welcomeState) {
      welcomeState.hidden = false;
    }
  }

  function setBusyState(busy) {
    isSending = busy;
    sendButton.disabled = busy;
    input.disabled = busy;
    statusText.textContent = busy ? "Thinking..." : "Ready to answer";
  }

  function createSvgIcon(type) {
    const svgNS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(svgNS, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "2");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    svg.setAttribute("aria-hidden", "true");

    if (type === "bot") {
      const path = document.createElementNS(svgNS, "path");
      path.setAttribute(
        "d",
        "m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z"
      );
      svg.appendChild(path);
    } else if (type === "copy") {
      const rect = document.createElementNS(svgNS, "rect");
      rect.setAttribute("x", "9");
      rect.setAttribute("y", "9");
      rect.setAttribute("width", "13");
      rect.setAttribute("height", "13");
      rect.setAttribute("rx", "2");
      rect.setAttribute("ry", "2");
      const path = document.createElementNS(svgNS, "path");
      path.setAttribute("d", "M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1");
      svg.appendChild(rect);
      svg.appendChild(path);
    }

    return svg;
  }

  function createCopyButton(getText) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "copy-btn";
    btn.title = "Copy response";

    const label = document.createElement("span");
    label.textContent = "Copy";

    btn.appendChild(createSvgIcon("copy"));
    btn.appendChild(label);

    btn.addEventListener("click", async () => {
      const text = getText();
      if (!text) return;
      try {
        await navigator.clipboard.writeText(text);
        label.textContent = "Copied!";
        setTimeout(() => {
          label.textContent = "Copy";
        }, 1600);
      } catch {
        label.textContent = "Failed";
        setTimeout(() => {
          label.textContent = "Copy";
        }, 1600);
      }
    });

    return btn;
  }

  /* -------------------------------------------------------------
   * Message rendering
   * ----------------------------------------------------------- */
  function createMessageRow(who) {
    hideWelcomeState();

    const row = document.createElement("div");
    row.className = "msg-row " + who;

    const avatar = document.createElement("div");
    avatar.className = "msg-avatar";
    avatar.setAttribute("aria-hidden", "true");
    if (who === "bot") {
      avatar.appendChild(createSvgIcon("bot"));
    } else {
      avatar.textContent = "You";
    }

    const body = document.createElement("div");
    body.className = "msg-body";

    const bubble = document.createElement("div");
    bubble.className = "msg-bubble";

    const meta = document.createElement("div");
    meta.className = "msg-meta";

    const timeEl = document.createElement("span");
    timeEl.textContent = formatTime();
    meta.appendChild(timeEl);

    body.appendChild(bubble);
    body.appendChild(meta);
    row.appendChild(avatar);
    row.appendChild(body);

    chatFeed.appendChild(row);
    scrollToBottom();

    return { row, bubble, meta, timeEl };
  }

  function addUserMessage(text) {
    const { bubble } = createMessageRow("user");
    bubble.textContent = text;
    scrollToBottom();
  }

  function addTypingBotMessage() {
    const parts = createMessageRow("bot");
    const dots = document.createElement("div");
    dots.className = "typing-dots";
    dots.setAttribute("aria-label", "Thinking");
    dots.appendChild(document.createElement("span"));
    dots.appendChild(document.createElement("span"));
    dots.appendChild(document.createElement("span"));

    parts.bubble.appendChild(dots);
    scrollToBottom();
    return parts;
  }

  function finalizeBotMessage(parts, text, isError = false) {
    parts.bubble.textContent = text;
    parts.timeEl.textContent = formatTime();

    if (isError) {
      parts.row.classList.add("is-error");
    } else {
      parts.meta.appendChild(createCopyButton(() => parts.bubble.textContent));
    }

    scrollToBottom();
  }

  /* -------------------------------------------------------------
   * Backend communication (POST /chat)
   * ----------------------------------------------------------- */
  async function sendMessage(rawText) {
    const message = (rawText !== undefined ? rawText : input.value).trim();
    if (!message || isSending) return;

    addUserMessage(message);
    if (rawText === undefined) {
      input.value = "";
      autoResizeInput();
    }

    setBusyState(true);
    const botParts = addTypingBotMessage();

    try {
      const response = await fetch("/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: message, session_id: sessionId })
      });

      if (!response.ok) {
        throw new Error("Server error " + response.status);
      }

      const data = await response.json();
      finalizeBotMessage(botParts, data.answer);
    } catch (error) {
      finalizeBotMessage(botParts, "Error: " + error.message, true);
    } finally {
      setBusyState(false);
      input.focus();
    }
  }

  /* -------------------------------------------------------------
   * Event listeners
   * ----------------------------------------------------------- */
  chatForm.addEventListener("submit", (event) => {
    event.preventDefault();
    sendMessage();
  });

  input.addEventListener("input", autoResizeInput);

  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      sendMessage();
    }
  });

  promptChips.forEach((chip) => {
    chip.addEventListener("click", () => {
      const prompt = chip.getAttribute("data-prompt") || chip.textContent.trim();
      sendMessage(prompt);
    });
  });

  newChatBtn.addEventListener("click", () => {
    if (isSending) return;
    sessionId = createSessionId();

    const messageRows = chatFeed.querySelectorAll(".msg-row");
    messageRows.forEach((row) => row.remove());

    showWelcomeState();
    input.value = "";
    autoResizeInput();
    input.focus();
  });

  initTheme();
  input.focus();
})();
