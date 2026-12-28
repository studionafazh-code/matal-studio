// MATAL STUDIO: TALLOUL AI (الشات العائم)
(() => {
  "use strict";

  /* ======================================================
     Configuration — Talloul AI Proxy
  ====================================================== */
  const CONFIG = Object.freeze({
    endpoint: "https://odd-haze-talloul-ai.matal-studio0.workers.dev/",
    maxInput: 4000,
    historyLimit: 6,
    storedMessages: 60,
    firstTokenTimeout: 12000,
    timeout: 30000,
    proactiveCooldown: 75000,
    proactiveLimit: 5,
    keyPrefix: "matal_talloul_or_"
  });

  const host = document.getElementById("matal-talloul-root");
  if (!host || host.shadowRoot) return;

  const root = host.attachShadow({ mode: "open" });

  const logo = `
    <svg viewBox="0 0 120 100" xmlns="http://www.w3.org/2000/svg" fill="none">
      <path d="M5 95 L32 22 L60 95 Z" fill="#415950"/>
      <path d="M52 95 L86 14 L115 95 Z" fill="#415950"/>
      <circle cx="60" cy="18" r="9" fill="#CCA97D"/>
      <path d="M5 10 V95 H20 V42 L60 80 L100 42 V95 H115 V10 L60 62 L5 10 Z" fill="#F3F0EA"/>
    </svg>
  `;

  root.innerHTML = `
    <style>
      :host {
        --navy: #1F2633;
        --navy2: #283040;
        --gold: #CCA97D;
        --goldHover: #B99466;
        --sage: #415950;
        --cream: #F3F0EA;
        --paper: #FAF8F5;
        --muted: #687180;
        font-family: "IBM Plex Sans Arabic", Arial, sans-serif;
        font-size: 14px;
        line-height: 1.6;
        color: var(--navy);
        position: fixed;
        inset: 0;
        pointer-events: none;
        z-index: 45;
        isolation: isolate;
      }
      * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
      [hidden] { display: none !important; }
      button, textarea { font-family: inherit; font-size: inherit; }
      button {
        cursor: pointer; border: none;
        transition: background .2s, transform .2s, color .2s, opacity .2s;
      }
      button:active { transform: scale(.93); }
      button:focus-visible, textarea:focus-visible { outline: 2px solid var(--gold); outline-offset: 3px; }
      button:disabled { opacity: .55; cursor: default; }

      #ball {
        position: fixed; width: 68px; height: 68px; border-radius: 50%;
        border: 1.5px solid var(--gold);
        display: grid; place-items: center;
        background: radial-gradient(circle at 30% 20%, #344054, var(--navy) 72%);
        box-shadow: 0 12px 35px #1f263345, 0 3px 10px #1f263320, inset 0 0 0 4px #ffffff05;
        pointer-events: auto; touch-action: none; user-select: none;
        padding: 13px; cursor: grab; z-index: 5;
        transition: box-shadow .2s, background .25s;
        will-change: left, top;
      }
      #ball:hover { box-shadow: 0 15px 40px #1f263360, 0 0 0 6px #cca97d25; }
      #ball svg { width: 100%; height: 100%; pointer-events: none; transition: transform .25s; }
      #ball:hover svg { transform: rotate(-7deg) scale(1.08); }
      #ball.dragging { cursor: grabbing; box-shadow: 0 18px 40px #1f263365, 0 0 0 8px #cca97d30; }
      #ball.dragging svg { transform: rotate(12deg) scale(.89); }
      #ball.bounce { animation: bounce .55s ease; }
      @keyframes bounce {
        0% { transform: scale(1); }
        25% { transform: scale(1.15,.85); }
        55% { transform: scale(.91,1.1); }
        80% { transform: scale(1.04,.96); }
        100% { transform: scale(1); }
      }
      #ball.shake { animation: shake .35s ease; }
      @keyframes shake {
        0%,100% { transform: rotate(0); }
        25% { transform: rotate(-13deg); }
        50% { transform: rotate(12deg); }
        75% { transform: rotate(-9deg); }
      }

      #onlineDot {
        position: absolute; bottom: 3px; right: 3px;
        width: 14px; height: 14px; border-radius: 50%;
        background: #68c69b; border: 3px solid var(--navy); pointer-events: none;
      }
      #onlineDot.ready { background: #68c69b; }
      #onlineDot.loading { background: var(--gold); animation: pulse 1.3s infinite; }
      #onlineDot.offline { background: #9aa0ac; }
      @keyframes pulse { 50% { opacity: .4; } }

      #unread {
        position: absolute; top: -5px; left: -5px; min-width: 23px; height: 23px;
        display: grid; place-items: center; padding: 0 5px; border-radius: 30px;
        background: var(--gold); color: var(--navy); font-size: 12px; font-weight: 700;
        border: 2px solid white;
      }

      #bubble {
        position: fixed; width: max-content; max-width: min(265px, calc(100vw - 35px));
        padding: 13px 18px; color: var(--navy); background: white;
        border: 1px solid #cca97d40; border-radius: 20px;
        box-shadow: 0 10px 30px #1f263320;
        font-size: 14px; font-weight: 500; line-height: 1.8;
        z-index: 4; pointer-events: auto; cursor: pointer;
        animation: pop .3s ease; overflow-wrap: anywhere;
      }
      @keyframes pop {
        from { opacity: 0; transform: translateY(8px) scale(.94); }
        to { opacity: 1; transform: translateY(0) scale(1); }
      }

      #panel {
        position: fixed; width: min(400px, calc(100vw - 24px));
        height: min(640px, calc(100dvh - 112px));
        display: flex; flex-direction: column; pointer-events: auto;
        background: var(--cream); border-radius: 27px; overflow: hidden;
        border: 1px solid #1f263316;
        box-shadow: 0 30px 90px #1f263335, 0 5px 22px #1f263315;
        z-index: 6; animation: openPanel .32s cubic-bezier(.2,.8,.2,1);
      }
      @keyframes openPanel {
        from { opacity: 0; transform: translateY(22px) scale(.96); }
        to { opacity: 1; transform: translateY(0) scale(1); }
      }

      .header {
        background: var(--navy); color: white;
        display: flex; align-items: center; justify-content: space-between;
        gap: 10px; padding: 15px 16px; flex-shrink: 0;
      }
      .identity { display: flex; gap: 10px; align-items: center; min-width: 0; }
      .header-logo {
        width: 47px; height: 47px; background: #ffffff06; border-radius: 50%;
        border: 1px solid #cca97d85; padding: 9px; flex-shrink: 0;
      }
      .header-logo svg { width: 100%; height: 100%; }
      .name { font-size: 21px; color: var(--gold); font-weight: 700; line-height: 1.25; }
      .status-line { display: flex; align-items: center; gap: 6px; margin-top: 5px; font-size: 11px; color: #ffffffc9; }
      #headerDot { width: 7px; height: 7px; border-radius: 50%; background: #7dcca7; flex-shrink: 0; }
      #headerDot.ready { background: #7dcca7; }
      #headerDot.loading { background: var(--gold); animation: pulse 1s infinite; }
      #headerDot.offline { background: #a0a7b3; }

      .actions { display: flex; gap: 5px; align-items: center; }
      .action {
        width: 33px; height: 33px; border-radius: 11px; display: grid; place-items: center;
        background: #ffffff0b; color: white; font-size: 17px; flex-shrink: 0;
      }
      .action:hover { background: #ffffff1c; color: var(--gold); }

      #messages {
        flex: 1; min-height: 0; overflow-y: auto; padding: 18px 13px 12px;
        overscroll-behavior: contain; scrollbar-width: thin;
        scrollbar-color: #1f263320 transparent; background-color: var(--cream);
        background-image: radial-gradient(#1f263307 1px, transparent 1px);
        background-size: 18px 18px;
      }
      #messages::-webkit-scrollbar { width: 5px; }
      #messages::-webkit-scrollbar-thumb { background: #1f263320; border-radius: 12px; }

      .row { display: flex; align-items: flex-end; gap: 7px; margin-bottom: 16px; animation: appear .22s ease; }
      @keyframes appear { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: translateY(0); } }
      .row.user { justify-content: flex-end; }
      .avatar { height: 30px; width: 30px; border-radius: 50%; background: var(--navy); padding: 6px; flex-shrink: 0; }
      .avatar svg { width: 100%; height: 100%; }
      .message {
        background: white; padding: 12px 15px; max-width: 84%;
        border-radius: 20px; box-shadow: 0 3px 12px #00000003; overflow-wrap: anywhere;
      }
      .assistant .message { border-end-start-radius: 5px; }
      .user .message { background: var(--navy); color: white; border-end-end-radius: 5px; }
      .message-text { white-space: pre-wrap; font-size: 15px; line-height: 1.85; overflow-wrap: anywhere; letter-spacing: 0; font-variant-ligatures: normal; unicode-bidi: plaintext; }
      .message-time { opacity: .5; margin-top: 6px; font-size: 10px; }

      .typing { display: flex; align-items: center; gap: 5px; min-height: 24px; }
      .typing i { width: 7px; height: 7px; border-radius: 50%; background: var(--gold); animation: typing 1.15s infinite; }
      .typing i:nth-child(2) { animation-delay: .14s; }
      .typing i:nth-child(3) { animation-delay: .28s; }
      @keyframes typing { 0%,60%,100% { transform: translateY(0); } 30% { transform: translateY(-6px); } }

      #quick {
        display: flex; padding: 9px 12px; gap: 6px; flex-shrink: 0;
        overflow-x: auto; scrollbar-width: none;
      }
      #quick::-webkit-scrollbar { display: none; }
      .quick-button {
        background: white; border: 1px solid #cca97d60; color: var(--navy);
        font-size: 12px; padding: 7px 12px; border-radius: 30px; white-space: nowrap; flex-shrink: 0;
      }
      .quick-button:hover { background: var(--gold); }

      .footer { background: white; border-top: 1px solid #00000008; padding: 12px; flex-shrink: 0; }
      #composer { display: flex; align-items: flex-end; gap: 8px; }
      #input {
        flex: 1; width: 100%; min-width: 0; min-height: 46px; max-height: 110px;
        background: var(--paper); border-radius: 17px; border: 1px solid #1f263315;
        outline: none; resize: none; font-size: 15px; line-height: 1.65;
        color: var(--navy); padding: 10px 14px;
      }
      #input:focus { outline: none; border-color: var(--gold); box-shadow: 0 0 0 3px #cca97d12; }
      #input::placeholder { color: #969ba5; }

      #send, #stop {
        width: 46px; height: 46px; border-radius: 50%; flex-shrink: 0;
        display: grid; place-items: center; background: var(--navy); color: var(--gold);
      }
      #send:hover, #stop:hover { background: var(--sage); }
      #send svg { width: 21px; height: 21px; }
      #stop { font-size: 15px; }

      #hint { font-size: 11px; color: var(--muted); text-align: center; padding-bottom: 7px; }
      #disclosure { font-size: 10px; color: #858c96; text-align: center; margin-top: 8px; }

      .retry {
        display: block; margin-top: 9px; padding: 7px 13px; font-size: 12px;
        color: var(--navy); background: var(--cream); border-radius: 10px;
      }
      .retry:hover { background: var(--gold); }

      #resetBox {
        position: absolute; inset: 0; padding: 20px; display: grid; place-items: center;
        z-index: 10; background: #1f263370; backdrop-filter: blur(4px);
      }
      .confirm-card { background: white; padding: 24px; border-radius: 24px; width: 100%; text-align: center; }
      .confirm-card h3 { margin: 0 0 8px; font-size: 19px; }
      .confirm-card p { margin: 0 0 18px; color: var(--muted); }
      .confirm-actions { display: flex; gap: 10px; }
      .confirm-actions button { padding: 11px; border-radius: 13px; flex: 1; }
      #confirmReset { background: var(--navy); color: white; }
      #cancelReset { background: var(--cream); color: var(--navy); }

      @media(max-width:520px) {
        #ball { width: 60px; height: 60px; padding: 12px; }
        #panel { border-radius: 23px; }
        .header { padding: 13px; }
        .header-logo { height: 43px; width: 43px; }
        .name { font-size: 19px; }
        .message-text { font-size: 15px; }
        #input { font-size: 16px; }
        .footer { padding-bottom: max(12px, env(safe-area-inset-bottom)); }
      }
      @media(max-height:500px) {
        #quick, #disclosure { display: none; }
        .header { padding: 8px 12px; }
        .header-logo { width: 35px; height: 35px; padding: 7px; }
      }
      @media(prefers-reduced-motion:reduce) {
        * { animation: none !important; transition: none !important; }
      }
    </style>

    <button id="ball" type="button" aria-expanded="false" aria-controls="panel">
      ${logo}
      <span id="onlineDot" class="ready"></span>
      <span id="unread" hidden></span>
    </button>

    <div id="bubble" role="button" tabindex="0" hidden></div>

    <section id="panel" role="dialog" aria-modal="false" aria-labelledby="name" hidden>
      <div class="header">
        <div class="identity">
          <div class="header-logo">${logo}</div>
          <div>
            <div id="name" class="name">طَلّول</div>
            <div class="status-line">
              <span id="headerDot" class="ready"></span>
              <span id="status"></span>
            </div>
          </div>
        </div>
        <div class="actions">
          <button id="mute" class="action" type="button">🔔</button>
          <button id="reset" class="action" type="button">↻</button>
          <button id="minimize" class="action" type="button">−</button>
          <button id="close" class="action" type="button">×</button>
        </div>
      </div>

      <div id="messages" role="log" aria-live="polite" aria-relevant="additions"></div>
      <div id="quick"></div>

      <div class="footer">
        <div id="hint" hidden></div>
        <form id="composer">
          <textarea id="input" rows="1" maxlength="4000" dir="auto" autocomplete="off"></textarea>
          <button id="send" type="submit">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
              <path d="M22 2L11 13"/>
              <path d="M22 2L15 22L11 13L2 9L22 2Z"/>
            </svg>
          </button>
          <button id="stop" type="button" hidden>■</button>
        </form>
        <div id="disclosure"></div>
      </div>

      <div id="resetBox" hidden>
        <div class="confirm-card">
          <h3 id="resetTitle"></h3>
          <p id="resetText"></p>
          <div class="confirm-actions">
            <button id="confirmReset" type="button"></button>
            <button id="cancelReset" type="button"></button>
          </div>
        </div>
      </div>
    </section>
  `;

  const $ = id => root.getElementById(id);
  const ball = $("ball");
  const panel = $("panel");
  const bubble = $("bubble");
  const messages = $("messages");
  const input = $("input");

  const page = id => document.getElementById(id);
  const english = () => document.documentElement.lang === "en";
  const choose = (ar, en) => english() ? en : ar;
  const clamp = (value, min, max) => Math.max(min, Math.min(Math.max(min, max), value));
  const random = array => array[Math.floor(Math.random() * array.length)];

  function readStorage(key, fallback) {
    try {
      const value = sessionStorage.getItem(CONFIG.keyPrefix + key);
      return value === null ? fallback : JSON.parse(value);
    } catch {
      return fallback;
    }
  }

  function saveStorage(key, value) {
    try {
      sessionStorage.setItem(CONFIG.keyPrefix + key, JSON.stringify(value));
    } catch {}
  }

  let history = readStorage("history", []);
  if (!Array.isArray(history)) history = [];
  history = history.filter(item =>
    item &&
    ["user", "assistant"].includes(item.role) &&
    typeof item.text === "string" &&
    item.text.length <= 20000 &&
    Number.isFinite(item.time)
  ).slice(-CONFIG.storedMessages);

  let muted = readStorage("muted", false) === true;
  let brand = readStorage("brand", "");
  if (typeof brand !== "string") brand = "";

  let opened = false;
  let busy = false;
  let unread = 0;
  let bubbleTimer = null;
  let reactionTimer = null;
  let quickRetry = null;
  let activeRequest = null;
  let requestSequence = 0;
  let currentSection = "home";
  let currentService = "";
  let currentProject = "";
  let lastProactive = 0;
  let proactiveCount = 0;
  let pageTimer = null;
  let holdTimer = null;
  let animationFrame = null;
  let lastBubble = "";
  let lastStatus = navigator.onLine ? "ready" : "offline";
  let dragging = null;
  let lastRelease = 0;
  let visibleWelcome = null;
  const visits = new Map();

  function adminActive() {
    const banner = page("admin-banner");
    return Boolean(
      location.hash.toUpperCase() === "#/ADMIN" ||
      location.pathname.toUpperCase().endsWith("/ADMIN") ||
      (banner && !banner.classList.contains("hidden"))
    );
  }

  function modalActive() {
    return Array.from(document.querySelectorAll('[id$="-modal"]'))
      .some(el => !el.classList.contains("hidden"));
  }

  function blocked() {
    return adminActive() || modalActive();
  }

  function editingPage() {
    const active = document.activeElement;
    return Boolean(
      active && active !== host &&
      active.matches("input, textarea, select, [contenteditable=true]")
    );
  }

  function publicServices() {
    if (adminActive()) return [];
    return Array.from(document.querySelectorAll("#services-list .scroll-zoom"))
      .slice(0, 12)
      .map(card => ({
        title: card.querySelector("h3")?.textContent.trim().slice(0, 100) || "",
        desc: card.querySelector("p")?.textContent.trim().slice(0, 220) || "",
        bullets: Array.from(card.querySelectorAll("li"))
          .slice(0, 6)
          .map(li => li.textContent.trim().slice(0, 100))
      }))
      .filter(item => item.title);
  }

  function publicProjects() {
    if (adminActive()) return [];
    return Array.from(document.querySelectorAll("#portfolio-grid button.truncate"))
      .slice(0, 12)
      .map(btn => btn.textContent.trim().slice(0, 100))
      .filter(Boolean);
  }

  function publicProducts() {
    if (adminActive()) return [];
    return Array.from(document.querySelectorAll("#products-list [data-product-title]"))
      .slice(0, 6)
      .map(el => ({
        name: (el.dataset.productTitle || "").slice(0, 60),
        link: (el.dataset.productLink || "").slice(0, 100) || undefined
      }));
  }

  function buildPageContext() {
    if (blocked()) return "{}";
    const services = publicServices();
    const selectedService = services.find(s => s.title === currentService);
    return JSON.stringify({
      section: currentSection,
      visibleService: currentService,
      visibleProject: currentProject,
      serviceNames: services.map(s => s.title),
      products: publicProducts(),
      serviceDetails: selectedService || undefined,
      portfolio: publicProjects(),
      knownBrand: brand || undefined
    }).slice(0, 1500);
  }

  function hint(text = "") {
    $("hint").textContent = text;
    $("hint").hidden = !text;
  }

  function status(kind) {
    lastStatus = kind;
    const labels = {
      ready: choose("جاهز للمحادثة", "Ready to chat"),
      connected: choose("متصل", "Connected"),
      thinking: choose("بفكر في الرد...", "Thinking..."),
      writing: choose("طَلّول بيكتب...", "Talloul is typing..."),
      offline: choose("في انتظار الإنترنت", "Waiting for internet"),
      unavailable: choose("حصلت مشكلة، جرب تاني", "Connection issue, retry")
    };
    $("status").textContent = labels[kind] || "";
    let dotClass = "ready";
    if (["ready", "connected"].includes(kind)) dotClass = "ready";
    else if (["thinking", "writing"].includes(kind)) dotClass = "loading";
    else dotClass = "offline";
    $("headerDot").className = dotClass;
    $("onlineDot").className = dotClass;
  }

  function buttonLabel(id, ar, en) {
    const btn = $(id);
    const val = choose(ar, en);
    btn.title = val;
    btn.setAttribute("aria-label", val);
  }

  function updateLanguage() {
    panel.dir = english() ? "ltr" : "rtl";
    bubble.dir = "auto";
    $("name").textContent = choose("طَلّول", "Talloul");
    input.placeholder = choose("اكتب لطَلّول أي حاجة...", "Ask Talloul anything...");
    input.setAttribute("aria-label", input.placeholder);
    $("disclosure").textContent = choose(
      "مساعد مطل بالذكاء الاصطناعي · بلاش تبعت بيانات حساسة",
      "Matal AI assistant · Don't share sensitive information"
    );
    $("resetTitle").textContent = choose("نبدأ من جديد؟", "Start over?");
    $("resetText").textContent = choose(
      "المحادثة الحالية وتفاصيل المشروع المحفوظة هتتمسح.",
      "Your current chat and saved project details will be cleared."
    );
    $("confirmReset").textContent = choose("محادثة جديدة", "New chat");
    $("cancelReset").textContent = choose("إلغاء", "Cancel");

    buttonLabel("ball", "افتح طَلّول", "Open Talloul");
    buttonLabel("close", "إغلاق", "Close");
    buttonLabel("minimize", "تصغير", "Minimize");
    buttonLabel("reset", "محادثة جديدة", "New chat");
    buttonLabel("send", "إرسال", "Send");
    buttonLabel("stop", "إيقاف الرد", "Stop response");

    updateMute();
    status(lastStatus);
    renderQuick();

    if (visibleWelcome && !history.length) {
      visibleWelcome.content.textContent = welcomeText();
    }
  }

  function updateMute() {
    $("mute").textContent = muted ? "🔕" : "🔔";
    $("mute").setAttribute("aria-pressed", String(muted));
    buttonLabel(
      "mute",
      muted ? "تشغيل التلميحات" : "كتم التلميحات",
      muted ? "Unmute suggestions" : "Mute suggestions"
    );
  }

  function renderQuick() {
    const quick = $("quick");
    quick.replaceChildren();
    const items = [
      { label: choose("خدماتكم", "Services"), prompt: choose("بتقدموا إيه في مطل؟", "What services does Matal offer?") },
      { label: choose("عندي مشروع", "My project"), prompt: choose("عندي فكرة مشروع ومحتاج مساعدتك", "I have a project idea and need help") },
      { label: choose("منتجاتكم", "Products"), section: "products" },
      { label: choose("وريني شغلكم", "Portfolio"), section: "portfolio" },
      { label: choose("تواصل معاكم", "Contact"), section: "contact" }
    ];
    for (const item of items) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "quick-button";
      btn.textContent = item.label;
      btn.disabled = busy;
      btn.onclick = () => {
        if (busy) return;
        if (item.section) goTo(item.section);
        else sendMessage(item.prompt);
      };
      quick.appendChild(btn);
    }
  }

  function viewport() {
    const visual = window.visualViewport;
    return {
      width: visual?.width || window.innerWidth,
      height: visual?.height || window.innerHeight,
      left: visual?.offsetLeft || 0,
      top: visual?.offsetTop || 0
    };
  }

  let position = readStorage("position", null);

  function positionBall(x, y, persist = true) {
    const view = viewport();
    const size = ball.offsetWidth || 64;
    const left = clamp(x, view.left + 10, view.left + view.width - size - 10);
    const top = clamp(y, view.top + 10, view.top + view.height - size - 12);
    ball.style.left = left + "px";
    ball.style.top = top + "px";
    position = { x: left, y: top };
    if (persist) saveStorage("position", position);
    if (!bubble.hidden) positionBubble();
  }

  function restorePosition() {
    const view = viewport();
    if (position && Number.isFinite(position.x) && Number.isFinite(position.y)) {
      positionBall(position.x, position.y, false);
    } else {
      positionBall(
        view.width - (ball.offsetWidth || 68) - 22,
        view.height - (ball.offsetHeight || 68) - 25,
        false
      );
    }
  }

  function positionPanel() {
    if (!opened) return;
    const view = viewport();
    const small = view.width < 520;
    const margin = small ? 8 : 16;
    const width = Math.min(400, view.width - margin * 2);
    const height = Math.min(640, view.height - (small ? 20 : 100));
    panel.style.width = width + "px";
    panel.style.height = Math.max(160, height) + "px";

    const left = small
      ? view.left + (view.width - width) / 2
      : clamp(position.x + ball.offsetWidth - width, view.left + margin, view.left + view.width - width - margin);
    const top = small
      ? view.top + (view.height - height) / 2
      : clamp(position.y - height - 12, view.top + margin, view.top + view.height - height - margin);

    panel.style.left = left + "px";
    panel.style.top = top + "px";
  }

  function positionBubble() {
    if (bubble.hidden) return;
    const view = viewport();
    const rect = ball.getBoundingClientRect();
    const width = bubble.offsetWidth;
    const height = bubble.offsetHeight;
    const x = clamp(rect.left + rect.width / 2 - width / 2, view.left + 12, view.left + view.width - width - 12);
    const above = rect.top - height - 12;
    const y = above > view.top + 10 ? above : rect.bottom + 12;
    bubble.style.left = x + "px";
    bubble.style.top = clamp(y, view.top + 8, view.top + view.height - height - 8) + "px";
  }

  function hideBubble() {
    clearTimeout(bubbleTimer);
    bubble.hidden = true;
  }

  function showBubble(text, duration = 4800, force = false) {
    if (opened || blocked() || document.hidden || editingPage() || (!force && muted)) return;
    if (!text) return;
    clearTimeout(bubbleTimer);
    bubble.textContent = text;
    bubble.hidden = false;
    lastBubble = text;
    positionBubble();
    bubbleTimer = setTimeout(hideBubble, duration);
  }

  function animateBall(type = "bounce") {
    ball.classList.remove("bounce", "shake");
    void ball.offsetWidth;
    ball.classList.add(type);
    clearTimeout(reactionTimer);
    reactionTimer = setTimeout(() => ball.classList.remove("bounce", "shake"), 600);
  }

  function showUnread() {
    $("unread").hidden = unread === 0;
    $("unread").textContent = unread > 9 ? "9+" : String(unread);
  }

  /* ======================================================
     Physical drag / bounce / shake interactions
     (Intentional thresholds + 80 varied non-repeating lines)
  ====================================================== */
  const BALL_LINES = {
    hold: {
      ar: [
        "هو إحنا هنفضل ماسكين في بعض كده؟ 😂",
        "إيدك دافية والله، بس عندي شغل في الركن 😂",
        "لو عايز تفتح الشات دوس دوسة خفيفة مش خطوبة 👀",
        "أنا زر مش قطة، مش هتموء لو مسكتني كتير 😂",
        "هو إنت بتستشعر النبض ولا بتعمل لي مساج؟ 😎",
        "كده هحسبك على الوقت الإضافي، ومرتبي أصلاً واي فاي 😂",
        "خلاص يا سيدي اعترفت إني ناعم… سيبني بقى 😂",
        "واقفين مستنيين إيه؟ القهوة هتبرد ☕😂",
        "لو فضلت ماسكني كده هتحسدني أنا واللوجو 😂",
        "إنت عارف إن الشاشة فيها حتت تانية غيري صح؟ 👀"
      ],
      en: [
        "Are we holding hands now? 😂",
        "Cozy grip, but I do have a corner to guard 👀",
        "A quick tap opens chat, no need for a long hug 😂",
        "I'm a button, not a stress ball! 😎",
        "Wait, are we waiting for a plot twist? 😂",
        "Okay, I admit I'm smooth—you can let go now 😂"
      ]
    },
    shake: {
      ar: [
        "سيبنييي هرجععع 😵‍💫",
        "هو أنا زبادي خلاط يا جماعة؟! 😂",
        "هو أنا خلاط ولا زر شات؟! 😂",
        "أنا نسيت اسمي واسم الموقع من الهز ده 😵‍💫",
        "طب استنى ألقط نفسي بس 😂",
        "رحمتك يا عم، أنا عصير مانجا ولا زر شات؟! 🥭😂",
        "الدنيا بتلف بيا واللوجو بيقولي استر عليا 😵‍💫",
        "لو بتدور على أسرار مطل، والله مش هتقع بالهز 😂",
        "كفاية هز بقى هطلع لك ديزاين معووج 😂",
        "إنت فاكرني علبة كنز ولا إيه؟ لو فتحتني هفور 😵‍💫",
        "هدي السرعة يا كابتن، الشاشة هتطلب نجدة 😂",
        "أنا كده محتاج حبوب دوار بحر بجد 🥹",
        "ممتاز… فصلت لي السلك اللي رابطني بالركن 😂"
      ],
      en: [
        "Whoa! I'm seriously dizzy now! 😵‍💫",
        "Am I a chat button or a blender?! 😂",
        "Easy! My logo is spinning! 😵‍💫",
        "Secrets won't fall out if you shake me 😂",
        "I definitely need motion-sickness pills now 🥹",
        "Stop! I forgot my own name! 😂"
      ]
    },
    fast: {
      ar: [
        "بالراحة عليا يا عممم!",
        "إحنا في سباق ولا إيه؟ 😂",
        "استنى ألبس الحزام الأول! 😎",
        "ده أوبر ولا سحب ماوس؟! 😂",
        "هدي شوية عشان مناخدش مخالفة سرعة 👀",
        "يا سيدي أنا مش كرة قدم عشان تشوتني كده 😂",
        "الرادار هيلقطنا دلوقتي! 😂",
        "واحدة واحدة، ده أنا لسه مكلتش كهربا!",
        "لو كملت بالسرعة دي هطلع برا الشاشة بجد 😵‍💫",
        "هو إنت مستعجل على البراند للدرجة دي؟ ✨"
      ],
      en: [
        "Easy! I haven't fastened my seatbelt! 😂",
        "Is this a drag race?! 😎",
        "Slow down, we're going to get a speeding ticket 😂",
        "I'm a button, not a soccer ball! 👀",
        "Whoa, turbo mode activated! 😂",
        "Hold on, my pixels can't keep up! 😵‍💫"
      ]
    },
    drag: {
      ar: [
        "هتوديني فين بس قولّي؟ 👀",
        "شكلك ناوي تغير مكان المكتب النهاردة 😂",
        "هو مكاني القديم كان ماله؟ كان مريح والله!",
        "حطني جنب حاجة حلوة طيب، بلاش جنب التذييل 😂",
        "أنا شايل نفسي بالعافية والله 😂",
        "كده بتلففني الموقع سياحة؟ فين التذكرة؟ 😎",
        "لو بتختارلي شقة جديدة، تكون بحري وفيها واي فاي 😂",
        "شيلني بشويش يا حبيبي، اللوجو لسه جديد ✨",
        "أنا موافق أتنقل بس من غير تراب 😂",
        "خدني معاك بالمرة لنماذج الأعمال نتفرج سوا 👀",
        "مشوار طويل ده، طب هاتلي عصير في الطريق 😂",
        "الماوس بتاعك إيده تقيلة شوية ولا بيتهيألي؟ 😎",
        "قولّي إحنا رايحين فين وأنا هامشي لوحدي 😂"
      ],
      en: [
        "Where are we going? 👀",
        "My old spot was pretty comfy, you know!",
        "Put me somewhere with a nice view 😂",
        "Are we doing a site tour? Where's my ticket? 😎",
        "Handle with care, the logo is fresh! ✨",
        "Nice scenery up here! 👀"
      ]
    },
    repeated: {
      ar: [
        "تاني؟! ده أنا لسه مستريح 😂",
        "يا عم استقر على رأي، أنا دوخت!",
        "إحنا بنلعب استغماية ولا بنرتب الأوضة؟ 😂",
        "ثبتني في حتة بقى، ظهري وجعني من الشيل 🥹",
        "كل شوية نقلة؟ ده أنا دفعت إيجار الشهر خلاص 😂",
        "لو عايزني أروح مكان تاني، قولّي بهدوء وأنا أروح 😎",
        "خلاص وعدني إن دي آخر نقلة النهاردة 😂",
        "اللي يشوفنا كده يقول بننقل عفش مش زر شات 😂"
      ],
      en: [
        "Again? I just got comfortable! 😂",
        "Make up your mind, I'm getting dizzy!",
        "Moving furniture or just moving me? 😂",
        "Promise this is the last stop today! 😎"
      ]
    },
    corner: {
      ar: [
        "حاططني في الركن ليه؟ أنا عملت إيه؟ 😂",
        "تاني العقاب ده؟ والله كنت شاطر النهاردة 🥹",
        "الركن هنا ضيق شوية بس الإيجار رخيص 😂",
        "حاضر يا سيدي هقعد في الزاوية وأسكت شوية 👀",
        "حلو الركن ده، شايف الموقع كله من هنا 😎",
        "مكاني الرسمي رجعنا له… أهلاً بالبيت 😂",
        "أمان تام هنا، محدش هيزقني تاني ✨",
        "قاعد في الركن ومراقب كل حاجة بعين صقر 👀"
      ],
      en: [
        "Why am I in the corner? What did I do? 😂",
        "Grounded again? I behaved today! 🥹",
        "Great view of the whole page from this corner 😎",
        "Ah, back to my official headquarters ✨"
      ]
    },
    journey: {
      ar: [
        "الحمد لله على السلامة، كانت رحلة طويلة 😮‍💨",
        "أخيراً وصلنا! الرحلة دي كانت أطول من طريق الساحل 😂",
        "تسلم إيدك، كان فاضل تكة ونطلع برا المتصفح 😎",
        "خلصت الرحلة؟ فين ختم الجوازات بقى؟ 😂",
        "واو… أنا عبرت نص الشاشة وأنا لسه عايش ✨",
        "أحسن من المواصلات بصراحة، بس سواقك سريع شوية 😂",
        "الحمد لله الشاشة مسكتني في الآخر 🥹",
        "دي نقلة تاريخية، تستاهل بوست على السوشيال 😂"
      ],
      en: [
        "That was quite a journey! 😮‍💨",
        "We made it! Do I get a passport stamp? 😂",
        "Crossed the whole screen and survived! ✨",
        "Smooth ride… mostly! 😎"
      ]
    },
    afterShake: {
      ar: [
        "أخيراً وقفت… أنا لسه شايف اتنين من كل حاجة 😵‍💫",
        "البيت بيلف بيا بس الحمد لله لسه في مكاني 😂",
        "ثانية واحدة أرجّع توازني وأرتب أفكاري 🥹",
        "بلاش تعملها تاني إلا لو عايز رد مهلوس 😂",
        "تمام… الدوخة بتخف واحدة واحدة 😵‍💫",
        "يا سيدي لو بتفحص الصمود، أنا نجحت بامتياز 😎"
      ],
      en: [
        "Finally stopped… I'm still seeing double 😵‍💫",
        "Give me a second to find my balance again 😂",
        "Okay, world is slowly stopping now 🥹",
        "If that was a durability test, I passed! 😎"
      ]
    },
    drop: {
      ar: [
        "آه هنا حلو أوي، تسلم إيدك ✨",
        "هو ده مكاني الجديد؟ لايق عليا بصراحة 😎",
        "أخيراً رجلي لمست الأرض!",
        "حلوة النقلة دي، زاوية تصوير ممتازة 👀",
        "مرتاح هنا… بس لو ضغطت عليا هفتحلك الشات ❤️",
        "المكان ده طاقته حلوة، عجبني ذوقك ✨",
        "تمام كده، أنا استقريت وبقيت جاهز أساعدك 😂",
        "لايقة أوي الحتة دي مع ألوان مطل 🎨",
        "شكراً يا غالي على النقلة الفخمة دي 😎",
        "خلاص اعتمدنا اللوكيشن الجديد! 📍😂",
        "هنا أقدر أشوفك كويس وأنت بتتفرج 👀",
        "فخامة… حسيت إني في فيلا مش صفحة ويب 😂"
      ],
      en: [
        "Nice spot. I like it here! ✨",
        "New headquarters approved! 😎",
        "Finally back on solid ground!",
        "Great view from here, great taste! 👀",
        "Cozy! Tap me whenever you want to chat ❤️",
        "Location updated! Ready to help 🎨"
      ]
    }
  };

  const lastPickedLine = Object.create(null);
  function pickBallLine(category) {
    const langKey = english() ? "en" : "ar";
    const pool = BALL_LINES[category]?.[langKey] || BALL_LINES[category]?.ar || [];
    if (!pool.length) return "";
    if (pool.length === 1) return pool[0];
    const prev = lastPickedLine[category + "_" + langKey];
    const options = pool.filter(line => line !== prev);
    const chosen = options[Math.floor(Math.random() * options.length)];
    lastPickedLine[category + "_" + langKey] = chosen;
    return chosen;
  }

  ball.addEventListener("pointerdown", event => {
    if (opened || event.button !== 0 || dragging) return;
    hideBubble();
    const rect = ball.getBoundingClientRect();
    dragging = {
      pointer: event.pointerId,
      startX: event.clientX, startY: event.clientY,
      offsetX: event.clientX - rect.left, offsetY: event.clientY - rect.top,
      lastX: event.clientX, lastY: event.clientY,
      lastTime: performance.now(),
      distance: 0, speed: 0, smoothSpeed: 0, previousDirection: 0, changes: 0,
      moved: false, lastComment: 0, held: false, shook: false, totalChanges: 0
    };
    try { ball.setPointerCapture(event.pointerId); } catch {}
    // Requires holding still for ~1.8s so casual taps never trigger chatter
    holdTimer = setTimeout(() => {
      if (!dragging || dragging.moved) return;
      dragging.held = true;
      animateBall("shake");
      showBubble(pickBallLine("hold"), 3400, true);
    }, 1800);
  });

  ball.addEventListener("pointermove", event => {
    if (!dragging || dragging.pointer !== event.pointerId) return;
    const d = dragging;
    const now = performance.now();
    const dx = event.clientX - d.lastX;
    const dy = event.clientY - d.lastY;
    const dt = Math.max(now - d.lastTime, 8);
    const distance = Math.hypot(dx, dy);
    const total = Math.hypot(event.clientX - d.startX, event.clientY - d.startY);
    // Ignore tiny accidental movements (< 14px)
    if (total < 14 && !d.moved) return;

    clearTimeout(holdTimer);
    d.moved = true;
    d.distance += distance;
    const instantSpeed = distance / dt;
    d.smoothSpeed = d.smoothSpeed ? (d.smoothSpeed * 0.72 + instantSpeed * 0.28) : instantSpeed;
    d.speed = d.smoothSpeed;
    const direction = Math.sign(Math.abs(dx) > Math.abs(dy) ? dx : dy);
    if (direction && d.previousDirection && direction !== d.previousDirection && distance > 10) {
      d.changes++;
      d.totalChanges++;
    }
    if (distance > 8) d.previousDirection = direction;
    d.lastX = event.clientX;
    d.lastY = event.clientY;
    d.lastTime = now;

    ball.classList.add("dragging");
    positionBall(event.clientX - d.offsetX, event.clientY - d.offsetY, false);

    // Longer cooldown (2.6s) and clear intentional thresholds before speaking
    if (now - d.lastComment < 2600) return;
    let category = "";
    const netSoFar = Math.hypot(event.clientX - d.startX, event.clientY - d.startY);
    if (d.changes >= 8) {
      category = "shake";
      d.shook = true;
      d.changes = 0;
      animateBall("shake");
    } else if (!d.shook && d.smoothSpeed > 3.6 && netSoFar > 220 && d.totalChanges < 5) {
      category = "fast";
    } else if (!d.shook && netSoFar > 190 && d.totalChanges < 5) {
      category = "drag";
    }
    if (category) {
      d.lastComment = now;
      showBubble(pickBallLine(category), 2700, true);
    }
  });

  function finishDrag(event, cancelled = false) {
    if (!dragging || event.pointerId !== dragging.pointer) return;
    clearTimeout(holdTimer);
    const d = dragging;
    dragging = null;
    ball.classList.remove("dragging");
    try { ball.releasePointerCapture(event.pointerId); } catch {}
    if (cancelled) return;
    if (!d.moved) {
      if (!d.held) openChat();
      return;
    }
    saveStorage("position", position);

    const netMove = Math.hypot(event.clientX - d.startX, event.clientY - d.startY);
    const wasShaken = d.shook || d.totalChanges >= 8;

    if (wasShaken) {
      animateBall("shake");
      showBubble(pickBallLine("afterShake"), 3400, true);
      return;
    }

    animateBall("bounce");
    const view = viewport();
    const corner = (position.x < 35 || position.x > view.width - ball.offsetWidth - 35) &&
                   (position.y < 35 || position.y > view.height - ball.offsetHeight - 35);
    // Only comment on a real move (straight-line displacement from start >= 110px)
    const intentionalMove = netMove >= 110 || (corner && netMove >= 80);
    if (!intentionalMove) return;

    const repeated = Date.now() - lastRelease < 3500;
    lastRelease = Date.now();
    let category = "drop";
    if (repeated) category = "repeated";
    else if (corner) category = "corner";
    else if (netMove > 550) category = "journey";
    showBubble(pickBallLine(category), 3200, true);
  }

  ball.addEventListener("pointerup", e => finishDrag(e));
  ball.addEventListener("pointercancel", e => finishDrag(e, true));
  ball.addEventListener("click", e => { if (e.detail === 0) opened ? closeChat() : openChat(); });
  ball.addEventListener("contextmenu", e => e.preventDefault());
  bubble.addEventListener("click", openChat);
  bubble.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openChat(); } });

  /* ======================================================
     Chat Messages UI
  ====================================================== */
  function scrollBottom() { messages.scrollTop = messages.scrollHeight; }
  function nearBottom() { return (messages.scrollHeight - messages.clientHeight - messages.scrollTop) < 110; }
  function displayTime(time = Date.now()) {
    return new Date(time).toLocaleTimeString(english() ? "en-US" : "ar-EG", { hour: "2-digit", minute: "2-digit" });
  }

  function createMessage(role, text = "", time = Date.now()) {
    const row = document.createElement("div");
    row.className = role === "user" ? "row user" : "row assistant";
    if (role !== "user") {
      const avatar = document.createElement("div");
      avatar.className = "avatar";
      avatar.innerHTML = logo;
      row.appendChild(avatar);
    }
    const card = document.createElement("div");
    card.className = "message";
    const content = document.createElement("div");
    content.className = "message-text";
    content.dir = "auto";
    content.textContent = text;
    const timeLabel = document.createElement("div");
    timeLabel.className = "message-time";
    timeLabel.textContent = displayTime(time);
    card.append(content, timeLabel);
    row.appendChild(card);
    messages.appendChild(row);
    scrollBottom();
    return { row, card, content, timeLabel };
  }

  function typing(element) {
    element.replaceChildren();
    const dots = document.createElement("div");
    dots.className = "typing";
    dots.setAttribute("aria-label", choose("طَلّول بيكتب", "Talloul is typing"));
    for (let i = 0; i < 3; i++) dots.appendChild(document.createElement("i"));
    element.appendChild(dots);
  }

  function welcomeText() {
    if (currentService) {
      return choose(
        `أهلاً بيك ❤️ أنا طَلّول من مطل. تحب نتكلم عن ${currentService} ولا عندك حاجة تانية في دماغك؟`,
        `Hey! I'm Talloul from Matal. Want to talk about ${currentService}, or something else?`
      );
    }
    return choose(
      "أهلاً بيك، أنا طَلّول من مطل ❤️ احكيلي، عندك مشروع في دماغك ولا جاي نرغي شوية؟ 😂",
      "Hey! I'm Talloul from Matal 👋 Got a project in mind, or just here for a chat?"
    );
  }

  function welcome() {
    if (messages.children.length) return;
    visibleWelcome = createMessage("assistant", welcomeText());
  }

  function openChat() {
    if (blocked() || opened) return;
    opened = true;
    hideBubble();
    unread = 0;
    showUnread();
    ball.setAttribute("aria-expanded", "true");
    panel.hidden = false;
    ball.style.visibility = "hidden";
    positionPanel();
    welcome();
    scrollBottom();
    if (window.innerWidth > 600) input.focus({ preventScroll: true });
  }

  function closeChat() {
    opened = false;
    $("resetBox").hidden = true;
    panel.hidden = true;
    ball.style.visibility = "";
    ball.setAttribute("aria-expanded", "false");
    input.blur();
    restorePosition();
    animateBall();
    lastProactive = Date.now();
  }

  function setBusy(value) {
    busy = value;
    $("send").hidden = value;
    $("stop").hidden = !value;
    $("reset").disabled = value;
    root.querySelectorAll(".quick-button").forEach(btn => { btn.disabled = value; });
  }

  function resizeInput() {
    input.style.height = "auto";
    input.style.height = Math.min(input.scrollHeight, 110) + "px";
  }

  function clearRetry() {
    if (quickRetry) quickRetry.remove();
    quickRetry = null;
  }

  function resetChat() {
    if (busy) return;
    history = [];
    brand = "";
    unread = 0;
    saveStorage("history", history);
    saveStorage("brand", brand);
    messages.replaceChildren();
    visibleWelcome = null;
    $("resetBox").hidden = true;
    input.value = "";
    hint();
    clearRetry();
    showUnread();
    resizeInput();
    welcome();
    status(navigator.onLine ? "ready" : "offline");
    input.focus();
  }

  function goTo(section) {
    if (blocked()) return;
    const allowed = ["home", "services", "products", "portfolio", "contact", "compare-box"];
    if (!allowed.includes(section)) return;
    const target = page(section);
    if (!target) return;
    closeChat();
    target.scrollIntoView({
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
      block: "start"
    });
  }

  function detectNavigation(text) {
    const normalized = text.toLowerCase()
      .replace(/[أإآ]/g, "ا")
      .replace(/[ًٌٍَُِّْ]/g, "")
      .replace(/[؟?!.,،]/g, "")
      .trim();
    if (!/^(وريني|ورينى|وديني|ودينى|افتح|خدني|خدنى|انزلني|اعرض|روح|show me|take me to|open|go to)\s/.test(normalized)) return null;
    if (normalized.length > 65) return null;
    if (/قبل وبعد|المقارنه|المقارنة|before and after/.test(normalized)) return "compare-box";
    if (/شغلكم|اعمالكم|المعرض|اعمالك|portfolio|your work/.test(normalized)) return "portfolio";
    if (/منتجات|المنتجات|المنيو|products|digital menu/.test(normalized)) return "products";
    if (/الخدمات|خدماتكم|services/.test(normalized)) return "services";
    if (/التواصل|تواصل معاكم|contact/.test(normalized)) return "contact";
    if (/الرئيسية|الصفحة الرئيسية|home/.test(normalized)) return "home";
    return null;
  }

  function rememberBrand(text) {
    const expressions = [
      /(?:اسم البراند|اسم المشروع|اسم المحل|اسم المتجر|البراند اسمه|مشروعي اسمه|المشروع اسمه|براند اسمه)\s*[:：]?\s*["«]?([\p{L}\p{N}_-]{2,32})/iu,
      /(?:my brand is called|my brand is named|my project is called|brand name is)\s+["']?([\p{L}\p{N}_-]{2,32})/iu
    ];
    const excluded = ["ايه", "إيه", "ايوه", "هو", "مش", "لسه", "محتاج", "what"];
    for (const expression of expressions) {
      const match = text.match(expression);
      if (match && !excluded.includes(match[1])) {
        brand = match[1];
        saveStorage("brand", brand);
        break;
      }
    }
  }

  function savePair(userText, answer, userTime) {
    history.push(
      { role: "user", text: userText, time: userTime },
      { role: "assistant", text: answer, time: Date.now() }
    );
    if (history.length > CONFIG.storedMessages) {
      history = history.slice(-CONFIG.storedMessages);
    }
    saveStorage("history", history);
    rememberBrand(userText);
  }

  function formatErrorMessage(error) {
    if (!navigator.onLine) {
      return choose("أول ما الإنترنت يرجع نكمل كلامنا ❤️", "We'll continue when you're back online.");
    }
    if (error?.status === 429) {
      return choose(
        "السيرفر مشغول شوية دلوقتي، جرّب تاني بعد لحظات ❤️",
        "The server is a bit busy right now. Try again shortly."
      );
    }
    if (error?.name === "AbortError") {
      return choose(
        "السيرفر اتأخر في الرد، جرّب تاني بعد لحظة ❤️",
        "The server took too long to respond. Try again?"
      );
    }
    return choose(
      "الرد موصلش، جرّب تاني بعد لحظة ❤️",
      "The reply didn't come through. Try again?"
    );
  }

  function offerRetry(reply, text, partial, error = null) {
    clearRetry();
    if (partial) {
      reply.timeLabel.textContent = choose("الرد غير مكتمل", "Incomplete response");
    } else {
      reply.content.textContent = formatErrorMessage(error);
    }
    const button = document.createElement("button");
    button.type = "button";
    button.className = "retry";
    button.textContent = choose("إعادة المحاولة", "Try again");
    button.onclick = () => {
      if (busy) return;
      clearRetry();
      reply.row.remove();
      sendMessage(text, true);
    };
    quickRetry = button;
    reply.card.appendChild(button);
    scrollBottom();
  }

  /* ======================================================
     Secure Proxy SSE Streaming (Zero Secrets in Browser)
  ====================================================== */
  async function sendMessage(customText, isRetry = false) {
    if (busy || blocked()) return;
    const text = (typeof customText === "string" ? customText : input.value).trim();
    if (!text) return;

    if (text.length > CONFIG.maxInput) {
      hint(choose("قسم الرسالة الطويلة على رسالتين.", "Please split your message into two parts."));
      return;
    }

    const navigation = detectNavigation(text);
    if (navigation) {
      input.value = "";
      resizeInput();
      goTo(navigation);
      return;
    }

    clearRetry();
    setBusy(true);
    hint();

    const request = {
      id: ++requestSequence,
      controller: new AbortController(),
      stopped: false
    };
    activeRequest = request;

    const userTime = Date.now();
    const started = performance.now();
    let answer = "";
    let firstToken = null;
    let notified = false;

    if (!isRetry) {
      createMessage("user", text, userTime);
      input.value = "";
      resizeInput();
    }

    const reply = createMessage("assistant");
    typing(reply.content);
    status("thinking");

    const isCurrent = () => activeRequest === request && !request.stopped;

    let replyTextNode = null;
    function appendChunk(piece) {
      if (!isCurrent() || !piece) return;
      const follow = nearBottom();
      if (firstToken === null) {
        firstToken = performance.now() - started;
        replyTextNode = document.createTextNode("");
        reply.content.replaceChildren(replyTextNode);
        status("writing");
      }
      answer += piece;
      // Single TextNode keeps Arabic letter shaping intact on iOS Safari & all mobile browsers
      replyTextNode.data = answer;
      if (follow) scrollBottom();
      if (!opened && !notified) {
        notified = true;
        unread++;
        showUnread();
      }
    }

    function processSseLine(rawLine, state) {
      const line = rawLine.trim();
      if (!line || !line.startsWith("data:")) return;
      const data = line.slice(5).trim();
      if (!data || data === "[DONE]") return;

      let parsed;
      try {
        parsed = JSON.parse(data);
      } catch {
        return;
      }

      if (parsed?.error) {
        const streamErr = new Error(parsed.error?.message || "Stream error");
        streamErr.status = parsed.error?.code;
        throw streamErr;
      }

      const content = parsed?.choices?.[0]?.delta?.content
        ?? parsed?.choices?.[0]?.message?.content;
      if (typeof content === "string" && content.length > 0) {
        if (!state.gotAnyToken) {
          state.gotAnyToken = true;
          state.clearFirstToken();
        }
        appendChunk(content);
      }
    }

    const state = {
      gotAnyToken: false,
      clearFirstToken: () => clearTimeout(firstTokenTimer)
    };
    const firstTokenTimer = setTimeout(() => {
      if (!state.gotAnyToken) request.controller.abort();
    }, CONFIG.firstTokenTimeout);
    const overallTimer = setTimeout(() => {
      request.controller.abort();
    }, CONFIG.timeout);

    try {
      if (!navigator.onLine) throw new Error("Offline");

      const recentHistory = history
        .slice(-CONFIG.historyLimit)
        .map(item => ({
          role: item.role === "assistant" ? "assistant" : "user",
          text: item.text
        }));

      const response = await fetch(CONFIG.endpoint, {
        method: "POST",
        signal: request.controller.signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: text,
          history: recentHistory,
          context: buildPageContext()
        })
      });

      if (!response.ok) {
        const err = new Error(`HTTP ${response.status}`);
        err.status = response.status;
        throw err;
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder("utf-8");
      let buffer = "";

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        if (!isCurrent()) return;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split(/\r?\n/);
        buffer = lines.pop() || "";

        for (const rawLine of lines) {
          processSseLine(rawLine, state);
        }
      }

      if (buffer.trim() && isCurrent()) {
        processSseLine(buffer, state);
      }

      if (!isCurrent()) return;
      if (!state.gotAnyToken || !answer.trim()) {
        throw new Error("Empty response");
      }

      savePair(text, answer.trim(), userTime);
      reply.timeLabel.textContent = displayTime();
      status("connected");

      if (!opened) {
        if (!notified) { unread++; showUnread(); }
        showBubble(choose("رديت عليك، تعالى نكمل ❤️", "Your reply is ready!"), 4500);
      }
      if (nearBottom()) scrollBottom();
    } catch (error) {
      if (activeRequest !== request) return;
      if (request.stopped) {
        if (answer.trim()) {
          reply.timeLabel.textContent = choose("تم إيقاف الرد", "Response stopped");
        } else {
          reply.row.remove();
        }
        status(navigator.onLine ? "ready" : "offline");
      } else {
        offerRetry(reply, text, Boolean(answer.trim()), error);
        status(navigator.onLine ? "unavailable" : "offline");
      }
    } finally {
      clearTimeout(firstTokenTimer);
      clearTimeout(overallTimer);
      if (activeRequest === request) {
        activeRequest = null;
        setBusy(false);
        if (opened && window.innerWidth > 600) input.focus({ preventScroll: true });
      }
    }
  }

  /* ======================================================
     Context-aware proactive suggestions
  ====================================================== */
  function proactive(text) {
    if (
      !text || muted || opened || busy || dragging || blocked() ||
      editingPage() || document.hidden || proactiveCount >= CONFIG.proactiveLimit ||
      text === lastBubble || Date.now() - lastProactive < CONFIG.proactiveCooldown
    ) return;
    lastProactive = Date.now();
    proactiveCount++;
    showBubble(text, 5500);
    animateBall();
  }

  function contextualSuggestion() {
    const repeated = (visits.get(currentService || currentSection) || 0) > 1;
    if (currentService) {
      if (brand) return choose(`إيه رأيك نفكر سوا إزاي ${currentService} ممكن تفيد ${brand}؟ 👀`, `Want to explore how ${currentService} could help ${brand}?`);
      if (repeated) return choose(`واضح إن ${currentService} لفتت نظرك 👀 تحب نفهم تفاصيلها سوا؟`, `Interested in ${currentService}? Want a quick explanation?`);
      if (/مواقع|متجر|web|website/i.test(currentService)) return choose("بتفكر في موقع تعريفي ولا متجر تبيع منه؟ 👀", "Thinking of a website or an online store?");
      if (/هوية|تصميم|branding|design/i.test(currentService)) return choose("عندك لوجو بالفعل ولا لسه بنبدأ من الصفر؟ 🎨", "Do you already have a logo, or are we starting fresh?");
      if (/حساب|سوشيال|social|management/i.test(currentService)) return choose("محتواك محتاج أفكار ولا تنظيم ولا الاتنين؟ 😂", "Need content ideas, a schedule, or both?");
      return choose(`تحب أشرحلك ${currentService} بطريقة بسيطة؟`, `Want a quick explanation of ${currentService}?`);
    }
    if (currentProject) return choose(`إيه أكتر حاجة عجبتك في «${currentProject}»؟ 👀`, `What caught your eye about ${currentProject}?`);
    switch (currentSection) {
      case "services": return choose("محتار تبدأ بأنهي خدمة؟ احكيلي عن مشروعك ❤️", "Not sure which service you need? Tell me about your project.");
      case "products": return choose("عندك مطعم أو كافيه؟ جرّب المنيو الرقمي بتاعنا 👀", "Run a restaurant or café? Try our digital menu 👀");
      case "portfolio": return choose("تحب نتخيل شكل البراند بتاعك مع بعض؟", "Want to imagine your brand together?");
      case "contact": return choose("لو محتار تكتب إيه عن مشروعك، أساعدك ترتب أفكارك.", "Need help putting your project brief together?");
      case "home": return choose("أنا طَلّول، صاحبك من مطل 👋 لو محتاج حاجة ناديني!", "Hey, I'm Talloul! Let me know if you need anything.");
      default: return "";
    }
  }

  function mostVisible(elements) {
    let best = null, bestRatio = 0;
    const height = window.innerHeight;
    for (const el of elements) {
      if (!el) continue;
      const rect = el.getBoundingClientRect();
      if (rect.height <= 0) continue;
      const visible = Math.max(0, Math.min(rect.bottom, height) - Math.max(rect.top, 0));
      const ratio = visible / Math.min(rect.height, height);
      if (ratio > bestRatio) { best = el; bestRatio = ratio; }
    }
    return bestRatio > .28 ? best : null;
  }

  function inspectPage() {
    if (blocked() || document.hidden) return;
    const section = mostVisible([page("home"), page("services"), page("products"), page("portfolio"), page("contact")]);
    const newSection = section?.id || currentSection;
    let newService = "", newProject = "";
    if (newSection === "services") {
      const card = mostVisible(document.querySelectorAll("#services-list .scroll-zoom"));
      newService = card?.querySelector("h3")?.textContent.trim().slice(0, 90) || "";
    }
    if (newSection === "portfolio") {
      const card = mostVisible(document.querySelectorAll("#portfolio-grid .scroll-zoom"));
      newProject = card?.querySelector("button.truncate")?.textContent.trim().slice(0, 90) || "";
    }
    const changed = newSection !== currentSection || newService !== currentService || newProject !== currentProject;
    currentSection = newSection;
    currentService = newService;
    currentProject = newProject;
    if (!changed) return;
    const key = currentService || currentProject || currentSection;
    visits.set(key, (visits.get(key) || 0) + 1);
    clearTimeout(pageTimer);
    pageTimer = setTimeout(() => proactive(contextualSuggestion()), 8000);
  }

  function queueInspect() {
    if (animationFrame !== null) return;
    animationFrame = requestAnimationFrame(() => { animationFrame = null; inspectPage(); });
  }

  window.addEventListener("scroll", queueInspect, { passive: true });
  for (const id of ["services-list", "products-list", "portfolio-grid"]) {
    const target = page(id);
    if (target) new MutationObserver(queueInspect).observe(target, { childList: true });
  }

  let compareInteraction = false;
  page("compare-box")?.addEventListener("pointerdown", () => { compareInteraction = true; });
  window.addEventListener("pointerup", () => {
    if (!compareInteraction) return;
    compareInteraction = false;
    clearTimeout(pageTimer);
    pageTimer = setTimeout(() => {
      proactive(choose("شايف فرق الهوية؟ 👀 تحب نعمل تصور مناسب لمشروعك؟", "Notice the difference branding makes? Want to explore your own?"));
    }, 1300);
  });
  window.addEventListener("pointercancel", () => { compareInteraction = false; });

  /* ======================================================
     UI Events
  ====================================================== */
  $("composer").addEventListener("submit", e => { e.preventDefault(); sendMessage(); });
  input.addEventListener("keydown", e => {
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      sendMessage();
    }
  });
  input.addEventListener("input", resizeInput);
  $("close").onclick = closeChat;
  $("minimize").onclick = closeChat;
  $("stop").onclick = () => {
    if (!activeRequest) return;
    activeRequest.stopped = true;
    activeRequest.controller.abort();
  };
  $("mute").onclick = () => {
    muted = !muted;
    saveStorage("muted", muted);
    updateMute();
    if (muted) hideBubble();
    hint(muted ? choose("تم كتم التلميحات", "Suggestions muted") : choose("تم تشغيل التلميحات", "Suggestions enabled"));
    setTimeout(() => hint(), 2500);
  };
  $("reset").onclick = () => {
    if (busy) return;
    $("resetBox").hidden = false;
    $("cancelReset").focus();
  };
  $("confirmReset").onclick = resetChat;
  $("cancelReset").onclick = () => { $("resetBox").hidden = true; input.focus(); };

  root.addEventListener("keydown", e => {
    if (e.key !== "Escape") return;
    if (!$("resetBox").hidden) $("resetBox").hidden = true;
    else if (opened) { closeChat(); ball.focus(); }
  });

  function updateViewport() {
    if (opened) {
      positionPanel();
      if (nearBottom()) scrollBottom();
    } else {
      restorePosition();
    }
  }
  window.addEventListener("resize", updateViewport, { passive: true });
  window.visualViewport?.addEventListener("resize", updateViewport, { passive: true });
  window.visualViewport?.addEventListener("scroll", updateViewport, { passive: true });

  window.addEventListener("offline", () => {
    status("offline");
    if (opened) hint(choose("هنكمل أول ما الإنترنت يرجع.", "We'll continue when you're online."));
  });
  window.addEventListener("online", () => {
    hint();
    if (!busy) status("ready");
  });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) { hideBubble(); return; }
    queueInspect();
  });

  new MutationObserver(() => {
    updateLanguage();
    queueInspect();
  }).observe(document.documentElement, { attributes: true, attributeFilter: ["lang", "dir"] });

  function syncVisibility() {
    if (blocked()) {
      hideBubble();
      if (opened) closeChat();
      host.style.display = "none";
    } else {
      host.style.display = "";
      restorePosition();
    }
  }

  const privacyObserver = new MutationObserver(syncVisibility);
  [page("admin-banner"), ...document.querySelectorAll('[id$="-modal"]')].forEach(el => {
    if (el) privacyObserver.observe(el, { attributes: true, attributeFilter: ["class"] });
  });
  window.addEventListener("hashchange", syncVisibility);

  function startTalloul() {
    updateLanguage();
    status(navigator.onLine ? "ready" : "offline");
    restorePosition();
    inspectPage();
    syncVisibility();
    if (history.length) {
      for (const item of history) {
        createMessage(item.role, item.text, item.time);
      }
    }
    showUnread();
    setTimeout(() => {
      if (!history.length && !opened && !muted && !blocked()) {
        proactive(contextualSuggestion());
      }
    }, 8500);
  }

  startTalloul();
})();
