(() => {
  "use strict";

  const $ = id => document.getElementById(id);
  const modal = $("modal");
  const content = $("modalContent");

  if (!modal || !content) {
    alert("Не найдены элементы игры. Проверь index.html");
    return;
  }

  const tg = window.Telegram?.WebApp;
  tg?.ready();
  tg?.expand();

  const API = "/api/gifts";

  const STORE = {
    coins: "lucky_coins",
    power: "mine_power",
    inventory: "lucky_inventory_v2",
    caseDaily: "lucky_case_daily",
    crystalCooldown: "lucky_crystal_cooldown",
    mineReadyAt: "lucky_mine_ready_at",
    mineLevel: "lucky_mine_level"
  };

  let coins = Number(localStorage.getItem(STORE.coins));
  if (!Number.isFinite(coins) || coins < 0) coins = 500;

  let mineLevel = Math.max(
    0,
    Math.min(149, Number(localStorage.getItem(STORE.mineLevel)) || 0)
  );

  let power = mineLevel + 1;
  let mineReadyAt = Math.max(
    0,
    Number(localStorage.getItem(STORE.mineReadyAt)) || 0
  );

  let crystalCooldownUntil = Math.max(
    0,
    Number(localStorage.getItem(STORE.crystalCooldown)) || 0
  );

  let inventory = [];

  try {
    const parsed = JSON.parse(
      localStorage.getItem(STORE.inventory) || "[]"
    );
    if (Array.isArray(parsed)) inventory = parsed;
  } catch (_) {
    inventory = [];
  }

  let telegramGifts = [];
  let giftsLoading = true;
  let giftsError = "";

  let currentGame = "";
  let timer = null;
  let memory = [];
  let selected = [];
  let matched = 0;
  let locked = false;
  let gems = [];
  let found = 0;
  let reactionStart = 0;
  let reactionReady = false;
  let caseBusy = false;
  let contractSelection = new Set();

  const normalItems = {
    // 8 старых подарков
    bear: { id: "bear", name: "Мишка", emoji: "🧸", value: 15, rarity: "Обычный" },
    bouquet: { id: "bouquet", name: "Букет", emoji: "💐", value: 25, rarity: "Обычный" },
    cake: { id: "cake", name: "Тортик", emoji: "🎂", value: 50, rarity: "Редкий" },
    ring: { id: "ring", name: "Кольцо", emoji: "💍", value: 100, rarity: "Эпический" },
    star: { id: "star", name: "Звёздный сувенир", emoji: "🌟", value: 75, rarity: "Редкий" },
    heart: { id: "heart", name: "Сердечко", emoji: "💝", value: 40, rarity: "Обычный" },
    balloon: { id: "balloon", name: "Шарик", emoji: "🎈", value: 20, rarity: "Обычный" },
    trophy: { id: "trophy", name: "Кубок", emoji: "🏆", value: 150, rarity: "Эпический" },

    // 7 новых подарков
    elf_hat: {
      id: "elf_hat", name: "Новогодняя шапка", emoji: "🧝‍♂️🎄",
      value: 90000, sourceStars: 900, rarity: "Легендарный", caseTier: 3
    },
    snoopdog: {
      id: "snoopdog", name: "Снупдог", emoji: "🐶🎩",
      value: 1500, sourceStars: 720, rarity: "Легендарный", caseTier: 4
    },
    socks: {
      id: "socks", name: "Носки", emoji: "🧦",
      value: 33800, sourceStars: 338, rarity: "Редкий", caseTier: 2
    },
    mystery_wrap: {
      id: "mystery_wrap", name: "Таинственный свёрток", emoji: "📜🎁",
      value: 96500, sourceStars: 965, rarity: "Эпический", caseTier: 3
    },
    candle: {
      id: "candle", name: "Свеча", emoji: "🕯️",
      value: 33800, sourceStars: 338, rarity: "Редкий", caseTier: 2
    },
    pepe: {
      id: "pepe", name: "Пепе", emoji: "🐸💗",
      value: 500, sourceStars: 723765, rarity: "Мифический", caseTier: 5
    },
    black_cat: {
      id: "black_cat", name: "Чёрный кот", emoji: "🐈‍⬛",
      value: 1732200, sourceStars: 17322, rarity: "Мифический", caseTier: 6
    }
  };

  const cases = [
    {
      id: "daily",
      name: "Ежедневный",
      price: 0,
      emoji: "🎁",
      note: "Бесплатно · раз в сутки",
      tier: 0
    },
    {
      id: "starter",
      name: "Начальный",
      price: 29,
      emoji: "📦",
      note: "Обычные подарки",
      tier: 0
    },
    {
      id: "silver",
      name: "Серебряный",
      price: 99,
      emoji: "🥈",
      note: "Более ценные подарки",
      tier: 1
    },
    {
      id: "gold",
      name: "Золотой",
      price: 299,
      emoji: "🥇",
      note: "Редкие подарки",
      tier: 2
    },
    {
      id: "diamond",
      name: "Алмазный",
      price: 999,
      emoji: "💎",
      note: "Ценные подарки",
      tier: 3
    },
    {
      id: "elite",
      name: "Элитный",
      price: 4999,
      emoji: "🔮",
      note: "Особая коллекция",
      tier: 4
    },
    {
      id: "legend",
      name: "Легендарный",
      price: 9999,
      emoji: "👑",
      note: "Очень ценные подарки",
      tier: 5
    },
    {
      id: "royal",
      name: "Королевский",
      price: 25000,
      emoji: "🏆",
      note: "Самая дорогая категория",
      tier: 6
    }
  ];

  const mineMaterials = [
    { name: "Дерево", emoji: "🪵", from: 1, to: 25 },
    { name: "Камень", emoji: "🪨", from: 26, to: 50 },
    { name: "Медь", emoji: "🟠", from: 51, to: 75 },
    { name: "Железо", emoji: "⚙️", from: 76, to: 100 },
    { name: "Алмаз", emoji: "💎", from: 101, to: 125 },
    { name: "Незерит", emoji: "🔥", from: 126, to: 150 }
  ];

  const allItems = { ...normalItems };

  function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[char]);
  }

  function safeImageUrl(url) {
    if (!url) return "";
    try {
      const parsed = new URL(url, location.origin);
      if (
        parsed.origin !== location.origin &&
        parsed.protocol !== "https:"
      ) return "";
      return parsed.href;
    } catch (_) {
      return "";
    }
  }

  function normalizeStickerType(type) {
    const value = String(type || "static").toLowerCase();
    if (value.includes("video") || value.includes("webm")) return "video";
    if (value.includes("tgs") || value.includes("animated") || value.includes("lottie")) {
      return "animated";
    }
    return "static";
  }

  function imageHtml(url, emoji, className = "gift-image", stickerType = "static") {
    const safe = safeImageUrl(url);
    const fallback = escapeHtml(emoji || "🎁");
    if (!safe) return `<span class="${className}">${fallback}</span>`;

    const type = normalizeStickerType(stickerType);

    if (type === "video") {
      return `
        <video class="${className} lc-gift-video" autoplay muted loop playsinline preload="metadata">
          <source src="${escapeHtml(safe)}" type="video/webm">
        </video>
      `;
    }

    if (type === "animated") {
      return `
        <span
          class="${className} lc-tgs"
          data-tgs-url="${escapeHtml(safe)}"
          data-tgs-emoji="${fallback}"
          aria-label="Анимированный подарок"
        >${fallback}</span>
      `;
    }

    return `
      <img
        class="${className}"
        src="${escapeHtml(safe)}"
        alt=""
        loading="lazy"
        onerror="this.replaceWith(Object.assign(document.createElement('span'),{textContent:'🎁',className:'${className}'}))"
      >
    `;
  }

  let lottiePromise = null;

  function loadLottie() {
    if (window.lottie?.loadAnimation) return Promise.resolve(window.lottie);
    if (lottiePromise) return lottiePromise;

    lottiePromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://cdnjs.cloudflare.com/ajax/libs/lottie-web/5.12.2/lottie.min.js";
      script.async = true;
      script.onload = () => window.lottie?.loadAnimation
        ? resolve(window.lottie)
        : reject(new Error("Lottie не загрузился"));
      script.onerror = () => reject(new Error("Не удалось загрузить Lottie"));
      document.head.appendChild(script);
    });

    return lottiePromise;
  }

  async function renderTgs(root = document) {
    if (!root) return;

    const nodes = [];
    if (root instanceof Element && root.matches(".lc-tgs:not([data-loaded])")) {
      nodes.push(root);
    }
    if (root.querySelectorAll) {
      nodes.push(...root.querySelectorAll(".lc-tgs:not([data-loaded])"));
    }

    for (const node of nodes) {
      node.dataset.loaded = "1";
      const url = safeImageUrl(node.dataset.tgsUrl);
      if (!url) continue;

      try {
        const response = await fetch(url, { cache: "force-cache" });
        if (!response.ok) throw new Error("Ошибка загрузки TGS: " + response.status);

        const bytes = new Uint8Array(await response.arrayBuffer());
        let jsonText;

        if (bytes[0] === 0x1f && bytes[1] === 0x8b) {
          if (!("DecompressionStream" in window)) {
            throw new Error("Браузер не поддерживает распаковку TGS");
          }
          const stream = new Blob([bytes]).stream().pipeThrough(
            new DecompressionStream("gzip")
          );
          jsonText = await new Response(stream).text();
        } else {
          jsonText = new TextDecoder().decode(bytes);
        }

        const animationData = JSON.parse(jsonText);
        const lottie = await loadLottie();
        if (!node.isConnected) continue;

        node.textContent = "";
        lottie.loadAnimation({
          container: node,
          renderer: "svg",
          loop: true,
          autoplay: true,
          animationData
        });
      } catch (error) {
        console.warn("Не удалось показать анимированный подарок:", error);
        node.textContent = node.dataset.tgsEmoji || "🎁";
        node.classList.add("lc-tgs-fallback");
      }
    }
  }

  function startMediaObserver() {
    if (!("MutationObserver" in window) || !document.body) return;

    const observer = new MutationObserver(records => {
      for (const record of records) {
        record.addedNodes.forEach(node => {
          if (node instanceof Element) {
            renderTgs(node);
            node.querySelectorAll?.("video.lc-gift-video").forEach(video => {
              video.play?.().catch(() => {});
            });
          }
        });
      }
    });

    observer.observe(document.body, { childList: true, subtree: true });
    renderTgs(document);

    document.querySelectorAll("video.lc-gift-video").forEach(video => {
      video.play?.().catch(() => {});
    });
  }

  function giftFromApi(raw) {
    const id = String(raw.id || "");
    const stars = Math.max(0, Number(raw.stars) || 0);
    const emoji = raw.emoji || "🎁";

    return {
      id: "telegram_" + id,
      telegramId: id,
      name: raw.name || "Подарок Telegram",
      emoji,
      value: Math.max(1, Number(raw.coins) || stars || 1),
      stars,
      rarity: "Подарок Telegram",
      telegramGift: true,
      stickerUrl: safeImageUrl(raw.sticker_url),
      stickerType: normalizeStickerType(raw.sticker_type || "static"),
      upgradeStars: raw.upgrade_stars ?? null,
      totalCount: raw.total_count ?? null,
      remainingCount: raw.remaining_count ?? null
    };
  }

  async function loadTelegramGifts() {
    giftsLoading = true;
    giftsError = "";

    try {
      const response = await fetch(API, {
        method: "GET",
        cache: "no-store",
        headers: { Accept: "application/json" }
      });

      if (!response.ok) {
        throw new Error("Ошибка сервера: " + response.status);
      }

      const data = await response.json();

      if (!data || !Array.isArray(data.gifts)) {
        throw new Error("Сервер вернул неправильный каталог.");
      }

      telegramGifts = data.gifts
        .map(giftFromApi)
        .filter(gift => gift.telegramId);

      giftsLoading = false;
      renderInventoryViews();

      if (currentGame === "🎁 Кейсы") {
        const page = $("casePage");
        if (page && page.dataset.page === "shop") {
          page.innerHTML = caseShopHtml();
        }
      }

      console.log("Lucky Games: загружено подарков Telegram:", telegramGifts.length);
    } catch (error) {
      giftsLoading = false;
      giftsError = error.message || "Не удалось загрузить подарки.";
      console.error("Ошибка каталога Telegram:", error);

      renderInventoryViews();
    }
  }

  function getItem(itemId) {
    if (allItems[itemId]) return allItems[itemId];

    const gift = telegramGifts.find(item => item.id === itemId);
    if (gift) return gift;

    return null;
  }

  function itemVisual(item, className = "lc-item-icon") {
    if (item?.telegramGift && item.stickerUrl) {
      return imageHtml(item.stickerUrl, item.emoji, className, item.stickerType);
    }

    return `<span class="${className}">${escapeHtml(item?.emoji || "🎁")}</span>`;
  }

  function save() {
    localStorage.setItem(STORE.coins, String(coins));
    localStorage.setItem(STORE.power, String(power));
    localStorage.setItem(STORE.mineLevel, String(mineLevel));
    localStorage.setItem(STORE.mineReadyAt, String(mineReadyAt));
    localStorage.setItem(
      STORE.crystalCooldown,
      String(crystalCooldownUntil)
    );
    localStorage.setItem(STORE.inventory, JSON.stringify(inventory));
  }

  function renderCoins() {
    document.querySelectorAll("#coins, [data-coins]").forEach(el => {
      el.textContent = coins.toLocaleString("ru-RU");
    });
  }

  function updateCoins() {
    coins = Math.max(0, Math.floor(Number(coins) || 0));
    save();
    renderCoins();
  }

  function toast(message) {
    const el = $("toast");
    if (!el) {
      console.log(message);
      return;
    }

    el.textContent = message;
    el.classList.add("show");

    clearTimeout(toast.timeout);

    toast.timeout = setTimeout(() => {
      el.classList.remove("show");
    }, 2200);
  }

  function reward(amount) {
    coins += Math.max(0, Math.floor(amount));
    updateCoins();
    toast("+" + Math.floor(amount).toLocaleString("ru-RU") + " монет 🪙");
  }

  function clearGameTimer() {
    if (timer !== null) {
      clearTimeout(timer);
      clearInterval(timer);
      timer = null;
    }
  }

  function open(title, html) {
    clearGameTimer();
    currentGame = title;
    caseBusy = false;
    content.innerHTML = `<h2>${title}</h2>${html}`;
    modal.classList.add("show");
  }

  function close() {
    clearGameTimer();
    currentGame = "";
    reactionReady = false;
    caseBusy = false;
    modal.classList.remove("show");
  }

  function actionButton(text) {
    return `<button id="gameAction">${text}</button>`;
  }

  function startGame(name) {
    if (name === "slots") return slots();
    if (name === "plums") return memoryGame();
    if (name === "mines") return crystalGame();
    if (name === "cases") return caseGame();
    if (name === "rocket") return reactionGame();
    if (name === "pickaxe") return mineGame();
  }

  // СЛОТЫ

  function slots() {
    open("🎰 Слоты", `
      <p>Собери одинаковые символы!</p>
      <div id="slotResult" style="font-size:45px;text-align:center;padding:20px">
        🍒 🍋 🍇
      </div>
      <p>Цена попытки: 10 монет</p>
      ${actionButton("КРУТИТЬ")}
    `);
  }

  function spin() {
    if (coins < 10) return toast("Недостаточно монет!");

    coins -= 10;
    updateCoins();

    const symbols = ["🍒", "🍋", "🍇", "💎", "⭐", "🍀"];
    const result = $("slotResult");
    const btn = $("gameAction");

    if (!result || !btn) return;

    btn.disabled = true;
    let count = 0;

    timer = setInterval(() => {
      result.textContent = Array.from(
        { length: 3 },
        () => symbols[Math.floor(Math.random() * symbols.length)]
      ).join(" ");

      count++;

      if (count >= 12) {
        clearInterval(timer);
        timer = null;

        const final = Array.from(
          { length: 3 },
          () => symbols[Math.floor(Math.random() * symbols.length)]
        );

        result.textContent = final.join(" ");

        if (final[0] === final[1] && final[1] === final[2]) {
          reward(100);
          toast("ДЖЕКПОТ! 🎉");
        } else if (new Set(final).size === 2) {
          reward(20);
        } else {
          toast("Не повезло. Ещё раз!");
        }

        if ($("gameAction")) $("gameAction").disabled = false;
      }
    }, 100);
  }

  // ПАМЯТЬ

  function memoryGame() {
    const icons = ["🍀", "💎", "🔥", "⭐", "🍒", "👑"];

    memory = [...icons, ...icons].sort(
      () => Math.random() - 0.5
    );

    selected = [];
    matched = 0;
    locked = false;

    open("🧠 Память", `
      <p>Найди все одинаковые пары!</p>
      <p id="memoryScore">Найдено: 0 / 6</p>
      <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px">
        ${memory.map((_, i) => `
          <button data-memory="${i}" style="height:65px;font-size:23px">?</button>
        `).join("")}
      </div>
    `);
  }

  function memoryClick(index) {
    if (locked || selected.includes(index)) return;

    const card = document.querySelector(`[data-memory="${index}"]`);
    if (!card || card.disabled) return;

    card.textContent = memory[index];
    selected.push(index);

    if (selected.length !== 2) return;

    const [a, b] = selected;

    if (memory[a] === memory[b]) {
      document.querySelectorAll(
        `[data-memory="${a}"],[data-memory="${b}"]`
      ).forEach(el => el.disabled = true);

      selected = [];
      matched++;

      const score = $("memoryScore");
      if (score) score.textContent = `Найдено: ${matched} / 6`;

      if (matched === 6) reward(60);
    } else {
      locked = true;

      timer = setTimeout(() => {
        const first = document.querySelector(`[data-memory="${a}"]`);
        const second = document.querySelector(`[data-memory="${b}"]`);

        if (first) first.textContent = "?";
        if (second) second.textContent = "?";

        selected = [];
        locked = false;
      }, 800);
    }
  }

  // КРИСТАЛЛЫ

  function formatTime(ms) {
    const total = Math.max(0, Math.ceil(ms / 1000));
    const minutes = Math.floor(total / 60);
    const seconds = total % 60;

    return `${minutes}:${String(seconds).padStart(2, "0")}`;
  }

  function crystalGame() {
    found = 0;
    gems = [];

    const remaining = crystalCooldownUntil - Date.now();

    if (remaining > 0) {
      open("💎 Кристаллы", `
        <p>Раунд завершён после неправильного выбора.</p>
        <div style="font-size:54px;text-align:center;padding:12px">⏳</div>
        <p style="text-align:center">Новая игра будет доступна через:</p>
        <h2 id="crystalCooldownText" style="text-align:center">
          ${formatTime(remaining)}
        </h2>
      `);

      timer = setInterval(() => {
        const left = crystalCooldownUntil - Date.now();
        const label = $("crystalCooldownText");

        if (!label) return;

        if (left <= 0) {
          clearInterval(timer);
          timer = null;
          label.textContent = "Можно играть!";

          setTimeout(() => {
            if (currentGame === "💎 Кристаллы") crystalGame();
          }, 500);
        } else {
          label.textContent = formatTime(left);
        }
      }, 500);

      return;
    }

    while (gems.length < 5) {
      const n = Math.floor(Math.random() * 16);
      if (!gems.includes(n)) gems.push(n);
    }

    open("💎 Кристаллы", `
      <p>Найди 5 спрятанных кристаллов!</p>
      <p id="gemScore">Найдено: 0 / 5</p>
      <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px">
        ${Array.from({ length: 16 }, (_, i) => `
          <button data-gem="${i}" style="height:60px;font-size:23px">?</button>
        `).join("")}
      </div>
    `);
  }

  function gemClick(index) {
    if (Date.now() < crystalCooldownUntil) return;

    const cell = document.querySelector(`[data-gem="${index}"]`);
    if (!cell || cell.disabled) return;

    cell.disabled = true;

    if (gems.includes(index)) {
      cell.textContent = "💎";
      found++;

      const score = $("gemScore");
      if (score) score.textContent = `Найдено: ${found} / 5`;

      if (found === 5) {
        reward(80);
        document.querySelectorAll("[data-gem]").forEach(
          el => el.disabled = true
        );
        toast("Все кристаллы найдены! 🎉");
      }
    } else {
      cell.textContent = "·";

      document.querySelectorAll("[data-gem]").forEach(
        el => el.disabled = true
      );

      crystalCooldownUntil = Date.now() + 5 * 60 * 1000;
      save();

      toast("Неверно! Игра закрывается на 5 минут.");

      timer = setTimeout(() => {
        if (currentGame === "💎 Кристаллы") close();
      }, 650);
    }
  }

  // СТИЛИ

  function injectCaseStyles() {
    if ($("luckyCaseStyles")) return;

    const style = document.createElement("style");
    style.id = "luckyCaseStyles";

    style.textContent = `
      .lc-grid{
        display:grid;
        grid-template-columns:repeat(2,minmax(0,1fr));
        gap:10px;
        margin:14px 0
      }
      .lc-card{
        border:1px solid rgba(255,255,255,.13);
        border-radius:15px;
        padding:13px 8px;
        background:#111;
        color:#fff;
        text-align:center;
        min-width:0
      }
      .lc-card:disabled{opacity:.45}
      .lc-card .lc-icon{font-size:32px;display:block;margin-bottom:5px}
      .lc-card b{display:block;font-size:14px}
      .lc-card small{display:block;opacity:.72;margin-top:4px;font-size:11px}
      .lc-row{
        display:flex;
        gap:10px;
        align-items:center;
        justify-content:space-between;
        flex-wrap:wrap
      }
      .lc-secondary{
        margin:5px 0;
        padding:10px 12px;
        border-radius:10px;
        background:#080808;
        color:white;
        border:1px solid #333
      }
      .lc-muted{opacity:.72;font-size:12px}
      .lc-item{
        display:flex;
        align-items:center;
        gap:9px;
        padding:11px;
        border-radius:12px;
        background:rgba(255,255,255,.06);
        margin:8px 0
      }
      .lc-item-icon{
        font-size:30px;
        width:42px;
        height:42px;
        flex:0 0 42px;
        object-fit:contain;
        text-align:center
      }
      .lc-item-info{flex:1;min-width:0}
      .lc-item-info b{display:block;font-size:13px}
      .lc-item-info small{opacity:.7;font-size:11px}
      .lc-sell{
        padding:9px 11px;
        white-space:nowrap;
        background:#080808;
        color:#fff;
        border:1px solid #444;
        border-radius:9px
      }
      .lc-stage{
        overflow:hidden;
        position:relative;
        border-radius:15px;
        padding:15px 0;
        margin:12px 0;
        background:rgba(0,0,0,.18);
        min-height:104px
      }
      .lc-chest{
        font-size:76px;
        text-align:center;
        transition:transform .8s ease,opacity .8s ease;
        line-height:1.2
      }
      .lc-chest.fly{
        transform:translateY(-150px) scale(.55) rotate(-12deg);
        opacity:0
      }
      .lc-ribbon-wrap{
        overflow:hidden;
        position:relative;
        margin:10px 0;
        border-radius:12px;
        opacity:0;
        transform:translateY(35px);
        transition:opacity .7s ease,transform .7s ease
      }
      .lc-ribbon-wrap.show{opacity:1;transform:translateY(0)}
      .lc-ribbon{
        display:flex;
        gap:7px;
        width:max-content;
        transform:translateX(0);
        will-change:transform;
        padding:10px 0
      }
      .lc-ribbon.spinning{
        transition:transform 5.5s cubic-bezier(.08,.72,.12,1)
      }
      .lc-prize-card{
        width:72px;
        height:76px;
        flex:0 0 72px;
        border-radius:11px;
        background:rgba(255,255,255,.09);
        display:flex;
        flex-direction:column;
        align-items:center;
        justify-content:center;
        border:1px solid rgba(255,255,255,.1)
      }
      .lc-prize-card span{font-size:27px}
      .lc-prize-card img{
        width:38px;
        height:38px;
        object-fit:contain
      }
      .lc-prize-card small{
        font-size:9px;
        opacity:.8;
        max-width:68px;
        overflow:hidden;
        text-overflow:ellipsis;
        white-space:nowrap
      }
      .lc-pointer{
        height:0;
        width:0;
        margin:auto;
        border-left:9px solid transparent;
        border-right:9px solid transparent;
        border-top:12px solid #f5c451;
        position:relative;
        z-index:2
      }
      .lc-win{
        display:none;
        text-align:center;
        padding:12px;
        border-radius:14px;
        background:rgba(255,210,90,.1);
        border:1px solid rgba(255,210,90,.3)
      }
      .lc-win.show{display:block;animation:lcPop .55s ease}
      .lc-win .lc-win-icon{font-size:58px}
      .lc-win-image{
        width:110px;
        height:110px;
        object-fit:contain
      }
      @keyframes lcPop{
        0%{transform:scale(.7);opacity:0}
        100%{transform:scale(1);opacity:1}
      }
      .lc-result-note{text-align:center;min-height:20px;font-size:13px;opacity:.8}
      .lc-tabs{display:flex;gap:7px;margin:10px 0}
      .lc-tabs button{flex:1;padding:10px 5px}
      .lc-empty{text-align:center;padding:28px 10px;opacity:.8}
      .inventory-screen{
        display:none;
        position:fixed;
        z-index:55;
        top:95px;
        right:12px;
        bottom:90px;
        left:12px;
        overflow-y:auto;
        padding:20px 15px;
        border:1px solid rgba(255,255,255,.15);
        border-radius:22px;
        background:#111b32;
        box-shadow:0 10px 35px #0008
      }
      .inventory-screen h2{margin:5px 0 20px;font-size:24px;color:white}
      .inventory-screen::-webkit-scrollbar{display:none}
      .inventory-screen button:active{transform:scale(.96)}
      .lc-contract{
        margin:16px 0;
        padding:14px;
        border-radius:16px;
        background:rgba(115,75,210,.13);
        border:1px solid rgba(160,125,255,.3)
      }
      .lc-contract h3{margin:0 0 8px}
      .lc-contract-pick{
        padding:7px 10px;
        border-radius:9px;
        background:#111;
        color:#fff;
        border:1px solid #555;
        font-size:12px
      }
      .lc-contract-pick.active{
        background:#463080;
        border-color:#b99aff
      }
      .lc-contract-create{
        width:100%;
        padding:13px;
        border-radius:11px;
        background:#6941c6;
        color:#fff;
        border:1px solid #a88aff;
        font-weight:bold;
        margin-top:10px
      }
      .lc-contract-create:disabled{opacity:.35}
      .lc-contract-info{font-size:12px;opacity:.8;line-height:1.5}
      .lc-gift-detail{text-align:center;padding:15px}
      .lc-gift-detail img{
        width:170px;
        height:170px;
        object-fit:contain;
        animation:giftFloat 3s ease-in-out infinite
      }
      .lc-gift-detail .emoji{font-size:100px}
      @keyframes giftFloat{
        0%,100%{transform:translateY(0) rotate(-4deg)}
        50%{transform:translateY(-8px) rotate(4deg)}
      }
      .lc-mine-material{
        text-align:center;
        font-size:54px;
        padding:10px
      }
      .lc-mine-progress{
        height:10px;
        background:#252b3c;
        border-radius:20px;
        overflow:hidden;
        margin:10px 0
      }
      .lc-mine-progress div{
        height:100%;
        background:linear-gradient(90deg,#7650db,#50c6ff);
        border-radius:20px
      }
      .lc-mine-levels{
        display:grid;
        grid-template-columns:repeat(5,1fr);
        gap:5px;
        margin:12px 0
      }
      .lc-mine-levels span{
        padding:7px 2px;
        border-radius:7px;
        text-align:center;
        font-size:10px;
        background:#20283b
      }
      .lc-tgs{
        display:inline-flex;
        align-items:center;
        justify-content:center;
        overflow:hidden;
        vertical-align:middle;
      }
      .lc-tgs svg{width:100%;height:100%;display:block}
      .lc-tgs-fallback{font-size:inherit}
      .lc-gift-video{object-fit:contain;background:transparent}
      .lc-item-icon.lc-tgs,.lc-item-icon.lc-gift-video{width:42px;height:42px;flex:0 0 42px}
      .gift-detail-image.lc-tgs,.gift-detail-image.lc-gift-video{width:170px;height:170px}
      .lc-prize-image.lc-tgs,.lc-prize-image.lc-gift-video{width:38px;height:38px}
      .lc-win-image.lc-tgs,.lc-win-image.lc-gift-video{width:110px;height:110px}
      .lc-card{
        position:relative;
        overflow:hidden;
        background:linear-gradient(145deg,rgba(58,68,105,.95),rgba(15,20,38,.98));
        box-shadow:inset 0 1px 0 rgba(255,255,255,.18),0 7px 16px rgba(0,0,0,.22);
        transform:translateZ(0);
        transition:transform .18s ease,box-shadow .18s ease;
      }
      .lc-card:before{
        content:"";
        position:absolute;
        inset:0;
        pointer-events:none;
        background:linear-gradient(135deg,rgba(255,255,255,.13),transparent 42%,rgba(0,0,0,.12));
      }
      .lc-card:active{transform:scale(.97)}
      .lc-card .lc-icon{
        position:relative;
        display:flex;
        align-items:center;
        justify-content:center;
        min-height:43px;
        filter:drop-shadow(0 5px 5px rgba(0,0,0,.35));
      }
      .lc-item{
        background:linear-gradient(110deg,rgba(255,255,255,.10),rgba(255,255,255,.035));
        border:1px solid rgba(255,255,255,.08);
        box-shadow:inset 0 1px 0 rgba(255,255,255,.06),0 5px 12px rgba(0,0,0,.12);
      }
      .lc-item-icon,.gift-detail-image,.lc-prize-image,.lc-win-image{
        filter:drop-shadow(0 5px 7px rgba(0,0,0,.28));
      }
      .lc-gift-detail{
        border-radius:18px;
        background:radial-gradient(ellipse at 50% 28%,rgba(116,146,255,.18),transparent 58%);
      }
      .lc-gift-detail img,.lc-gift-detail video,.lc-gift-detail .lc-tgs{
        filter:drop-shadow(0 12px 16px rgba(0,0,0,.38));
      }
      .lc-prize-card{
        background:linear-gradient(145deg,rgba(255,255,255,.14),rgba(255,255,255,.045));
        box-shadow:inset 0 1px 0 rgba(255,255,255,.12),0 4px 9px rgba(0,0,0,.18);
      }
      .lc-win{
        box-shadow:0 8px 25px rgba(255,190,60,.10),inset 0 1px 0 rgba(255,255,255,.1);
      }
      @media(max-width:360px){
        .lc-grid{gap:6px}
        .lc-card{padding:10px 5px}
        .lc-item{gap:5px;padding:8px}
      }
    `;

    document.head.appendChild(style);
  }

  // КАТАЛОГ И КЕЙСЫ

  function caseGame() {
    injectCaseStyles();

    const dailyUsed =
      localStorage.getItem(STORE.caseDaily) === new Date().toDateString();

    open("🎁 Кейсы", `
      <div class="lc-row">
        <p style="margin:0">Твоя коллекция подарков</p>
        <b>🪙 <span data-coins>${coins.toLocaleString("ru-RU")}</span></b>
      </div>

      <div class="lc-tabs">
        <button class="lc-secondary" data-case-tab="shop">КЕЙСЫ</button>
        <button class="lc-secondary" data-case-tab="inventory">
          ИНВЕНТАРЬ (${inventory.length})
        </button>
      </div>

      <div id="casePage" data-page="shop">
        ${caseShopHtml(dailyUsed)}
      </div>
    `);
  }

  function caseShopHtml(dailyUsed) {
    let status = "";

    if (giftsLoading) {
      status = `<p class="lc-muted">⏳ Загружаем подарки Telegram...</p>`;
    } else if (giftsError) {
      status = `
        <p class="lc-muted">
          ⚠️ Каталог Telegram временно недоступен.
          ${escapeHtml(giftsError)}
        </p>
        <button class="lc-secondary" data-reload-gifts>ПОВТОРИТЬ ЗАГРУЗКУ</button>
      `;
    } else {
      status = `
        <p class="lc-muted">
          Загружено настоящих подарков Telegram: ${telegramGifts.length}
        </p>
      `;
    }

    return `
      <p class="lc-muted">
        Кейсы открываются за игровые монеты.
        Предметы сохраняются в твоём инвентаре.
      </p>
      ${status}

      <div class="lc-grid">
        ${cases.map(c => {
          const disabled = c.id === "daily" && dailyUsed;
          const price = c.price === 0
            ? (disabled ? "Уже открыт сегодня" : "БЕСПЛАТНО")
            : c.price.toLocaleString("ru-RU") + " 🪙";

          return `
            <button
              class="lc-card"
              data-case-open="${c.id}"
              ${disabled ? "disabled" : ""}
            >
              <span class="lc-icon">${c.emoji}</span>
              <b>${c.name}</b>
              <small>${price}</small>
              <small>${c.note}</small>
            </button>
          `;
        }).join("")}
      </div>

      <p class="lc-muted">
        Бесплатный кейс обновляется раз в сутки.
      </p>
    `;
  }

  function getCasePrizePool(caseData) {
    const tier = Number(caseData?.tier) || 0;

    const customGifts = Object.values(normalItems).filter(item =>
      item.caseTier === undefined || tier >= item.caseTier
    );

    const sortedTelegram = [...telegramGifts].sort(
      (a, b) => (Number(a.stars) || 0) - (Number(b.stars) || 0)
    );

    let telegramPool = [];
    const count = sortedTelegram.length;

    if (count > 0) {
      if (tier === 0) {
        telegramPool = sortedTelegram.slice(0, Math.max(1, Math.ceil(count * 0.35)));
      } else if (tier === 1) {
        telegramPool = sortedTelegram.slice(0, Math.max(1, Math.ceil(count * 0.5)));
      } else if (tier === 2) {
        telegramPool = sortedTelegram.slice(Math.floor(count * 0.15), Math.max(2, Math.ceil(count * 0.7)));
      } else if (tier === 3) {
        telegramPool = sortedTelegram.slice(Math.floor(count * 0.3), Math.max(2, Math.ceil(count * 0.85)));
      } else if (tier === 4) {
        telegramPool = sortedTelegram.slice(Math.floor(count * 0.45));
      } else if (tier === 5) {
        telegramPool = sortedTelegram.slice(Math.floor(count * 0.65));
      } else {
        telegramPool = sortedTelegram.slice(Math.floor(count * 0.8));
      }
    }

    const pool = [...customGifts, ...telegramPool];
    return pool.length ? pool : Object.values(normalItems);
  }

  function choosePrize(caseData) {
    const pool = getCasePrizePool(caseData);
    return pool[Math.floor(Math.random() * pool.length)];
  }

  function showGiftDetail(item) {
    if (!item) return;

    const visual = item.telegramGift && item.stickerUrl
      ? imageHtml(item.stickerUrl, item.emoji, "gift-detail-image", item.stickerType)
      : `<div class="emoji">${escapeHtml(item.emoji || "🎁")}</div>`;

    open("🎁 Подарок", `
      <div class="lc-gift-detail">
        ${visual}
        <h3>${escapeHtml(item.name)}</h3>
        <p>${escapeHtml(item.rarity || "Подарок")}</p>
        <p>Стоимость в игре: ${Number(item.value || 0).toLocaleString("ru-RU")} 🪙</p>
        ${item.telegramGift
          ? `<p class="lc-muted">Настоящий подарок из каталога Telegram Bot API.</p>`
          : `<p class="lc-muted">Игровой предмет Lucky Games.</p>`
        }
        <button class="lc-secondary" data-gift-back>НАЗАД</button>
      </div>
    `);
  }

  function showCaseAnimation(caseData) {
    const page = $("casePage");
    if (!page) return;

    page.dataset.page = "animation";

    page.innerHTML = `
      <p style="text-align:center;margin:4px 0 8px">
        ${caseData.emoji} ${caseData.name}
      </p>

      <div class="lc-stage">
        <div id="caseChest" class="lc-chest">
          ${caseData.emoji === "🎁" ? "🎁" : "📦"}
        </div>
      </div>

      <p id="caseAnimationText" class="lc-result-note">
        Кейс открывается...
      </p>

      <div id="caseRibbonWrap" class="lc-ribbon-wrap">
        <div class="lc-pointer"></div>
        <div style="overflow:hidden">
          <div id="caseRibbon" class="lc-ribbon"></div>
        </div>
        <div class="lc-pointer" style="transform:rotate(180deg)"></div>
      </div>

      <div id="caseWin" class="lc-win">
        <div id="caseWinIcon" class="lc-win-icon"></div>
        <b id="caseWinName"></b>
        <p id="caseWinInfo"></p>
        <button class="lc-secondary" data-case-tab="inventory">В ИНВЕНТАРЬ</button>
        <button class="lc-secondary" data-case-tab="shop">ЕЩЁ КЕЙСЫ</button>
      </div>
    `;

    const prize = choosePrize(caseData);
    const ribbon = $("caseRibbon");
    const prizeIndex = 32;

    const pool = getCasePrizePool(caseData);
    const sequence = Array.from({ length: 42 }, () =>
      pool[Math.floor(Math.random() * pool.length)]
    );

    sequence[prizeIndex] = prize;

    ribbon.innerHTML = sequence.map(item => `
      <div class="lc-prize-card">
        ${item.telegramGift && item.stickerUrl
          ? imageHtml(item.stickerUrl, item.emoji, "lc-prize-image", item.stickerType)
          : `<span>${escapeHtml(item.emoji)}</span>`
        }
        <small>${escapeHtml(item.name)}</small>
      </div>
    `).join("");

    timer = setTimeout(() => {
      const chest = $("caseChest");
      const wrap = $("caseRibbonWrap");
      const label = $("caseAnimationText");

      if (!chest || !wrap || currentGame !== "🎁 Кейсы") return;

      chest.classList.add("fly");
      if (label) label.textContent = "Ищем твой подарок...";

      timer = setTimeout(() => {
        if (currentGame !== "🎁 Кейсы") return;

        wrap.classList.add("show");

        const ribbonEl = $("caseRibbon");

        if (ribbonEl) {
          const cardWidth = 79;
          const viewport = ribbonEl.parentElement.clientWidth;
          const targetX =
            -(prizeIndex * cardWidth - viewport / 2 + cardWidth / 2);

          requestAnimationFrame(() => {
            ribbonEl.classList.add("spinning");
            ribbonEl.style.transform = `translateX(${targetX}px)`;
          });
        }

        timer = setTimeout(() => finishCase(prize), 5700);
      }, 650);
    }, 650);
  }

  function finishCase(prize) {
    const uid =
      "gift_" + Date.now() + "_" + Math.random().toString(36).slice(2, 8);

    inventory.unshift({
      ...prize,
      uid,
      obtainedAt: Date.now()
    });

    save();

    const label = $("caseAnimationText");

    if (label) label.textContent = "🎉 ТВОЙ ПОДАРОК!";

    const icon = $("caseWinIcon");

    if (icon) {
      icon.innerHTML = prize.telegramGift && prize.stickerUrl
        ? imageHtml(prize.stickerUrl, prize.emoji, "lc-win-image", prize.stickerType)
        : escapeHtml(prize.emoji || "🎁");
    }

    if ($("caseWinName")) {
      $("caseWinName").textContent = prize.name;
    }

    if ($("caseWinInfo")) {
      $("caseWinInfo").textContent =
        `${prize.rarity || "Подарок"} · ${Number(prize.value || 0).toLocaleString("ru-RU")} 🪙`;
    }

    const win = $("caseWin");
    if (win) win.classList.add("show");

    caseBusy = false;
    toast("Подарок добавлен в инвентарь!");
  }

  function openSelectedCase(caseId) {
    const caseData = cases.find(c => c.id === caseId);
    if (!caseData || caseBusy) return;

    if (
      caseData.id === "daily" &&
      localStorage.getItem(STORE.caseDaily) === new Date().toDateString()
    ) {
      return toast("Бесплатный кейс уже открыт сегодня!");
    }

    if (coins < caseData.price) {
      return toast("Недостаточно монет!");
    }

    if (caseData.price > 0) {
      coins -= caseData.price;
      updateCoins();
    } else {
      localStorage.setItem(
        STORE.caseDaily,
        new Date().toDateString()
      );
    }

    caseBusy = true;
    showCaseAnimation(caseData);
  }

  // КОНТРАКТЫ

  function contractTotal() {
    return inventory
      .filter(item => contractSelection.has(item.uid))
      .reduce(
        (sum, item) => sum + Math.max(0, Number(item.value) || 0),
        0
      );
  }

  function contractCandidates() {
    const minimum = Math.ceil(contractTotal() * 1.5);

    return [
      ...Object.values(normalItems),
      ...telegramGifts
    ].filter(item => Number(item.value) >= minimum);
  }

  function contractHtml() {
    const count = contractSelection.size;
    const total = contractTotal();
    const minimum = Math.ceil(total * 1.5);
    const candidates = count === 10 ? contractCandidates() : [];

    return `
      <div class="lc-contract">
        <h3>📜 Контракт обмена</h3>

        <p class="lc-contract-info">
          Выбери 10 подарков. Игра обменяет их на один предмет
          стоимостью не менее 150% от общей стоимости выбранных предметов.
        </p>

        <div class="lc-contract-info">
          Выбрано: <b>${count} / 10</b><br>
          Общая стоимость: <b>${total.toLocaleString("ru-RU")} 🪙</b><br>
          Минимальная стоимость награды:
          <b>${minimum.toLocaleString("ru-RU")} 🪙</b>
        </div>

        ${count === 10 && candidates.length
          ? `<p class="lc-contract-info">Подходящих наград: ${candidates.length}</p>`
          : count === 10
            ? `<p class="lc-contract-info">Нет подходящей награды для этой комбинации.</p>`
            : ""
        }

        <button
          class="lc-contract-create"
          data-contract-create
          ${count !== 10 || !candidates.length ? "disabled" : ""}
        >
          СОЗДАТЬ КОНТРАКТ
        </button>

        <button
          class="lc-secondary"
          style="width:100%"
          data-contract-clear
        >
          СБРОСИТЬ ВЫБОР
        </button>
      </div>
    `;
  }

  function toggleContractItem(uid) {
    const item = inventory.find(entry => entry.uid === uid);
    if (!item) return;

    if (contractSelection.has(uid)) {
      contractSelection.delete(uid);
    } else {
      if (contractSelection.size >= 10) {
        return toast("Можно выбрать только 10 подарков!");
      }

      contractSelection.add(uid);
    }

    renderInventoryViews();
  }

  function createContract() {
    if (contractSelection.size !== 10) {
      return toast("Для контракта нужно выбрать 10 подарков!");
    }

    const selectedItems = inventory.filter(
      item => contractSelection.has(item.uid)
    );

    if (selectedItems.length !== 10) {
      contractSelection.clear();
      renderInventoryViews();
      return toast("Некоторые предметы уже отсутствуют!");
    }

    const total = selectedItems.reduce(
      (sum, item) => sum + Math.max(0, Number(item.value) || 0),
      0
    );

    const minimum = Math.ceil(total * 1.5);

    const candidates = [
      ...Object.values(normalItems),
      ...telegramGifts
    ].filter(item => Number(item.value) >= minimum);

    if (!candidates.length) {
      return toast("Нет подходящей награды!");
    }

    const prize = candidates.reduce(
      (best, item) =>
        !best || item.value < best.value ? item : best,
      null
    );

    if (!window.confirm(
      "Создать контракт?\n\n" +
      "Предметов: 10\n" +
      "Общая стоимость: " + total.toLocaleString("ru-RU") + " монет\n\n" +
      "Будет выдан предмет стоимостью не менее " +
      minimum.toLocaleString("ru-RU") + " монет."
    )) return;

    const selectedUids = new Set(selectedItems.map(item => item.uid));

    inventory = inventory.filter(
      item => !selectedUids.has(item.uid)
    );

    inventory.unshift({
      ...prize,
      uid: "contract_" + Date.now(),
      obtainedAt: Date.now(),
      fromContract: true
    });

    contractSelection.clear();
    save();
    renderInventoryViews();

    toast("Контракт выполнен! 🎉");
  }

  // ИНВЕНТАРЬ

  function inventoryHtml() {
    const contract = contractHtml();

    if (!inventory.length) {
      return `
        ${contract}
        <div class="lc-empty">
          <div style="font-size:55px">🎒</div>
          <h3>Пока пусто</h3>
          <p class="lc-muted">Открой кейс и получи первый подарок!</p>
        </div>
      `;
    }

    const total = inventory.reduce(
      (sum, item) => sum + (Number(item.value) || 0),
      0
    );

    return `
      <div class="lc-row">
        <p>Предметов: <b>${inventory.length}</b></p>
        <p>Стоимость: <b>${total.toLocaleString("ru-RU")} 🪙</b></p>
      </div>

      ${contract}

      ${inventory.map(item => {
        const isSelected = contractSelection.has(item.uid);

        return `
          <div class="lc-item">
            <button
              class="lc-secondary"
              data-gift-view="${escapeHtml(item.uid || "")}"
              style="padding:3px;border:0;background:transparent"
            >
              ${itemVisual(item)}
            </button>

            <div class="lc-item-info">
              <b>${escapeHtml(item.name || "Подарок")}</b>
              <small>
                ${escapeHtml(item.rarity || "Обычный")}
                · ${Number(item.value || 0).toLocaleString("ru-RU")} монет
              </small>
            </div>

            <button
              class="lc-contract-pick ${isSelected ? "active" : ""}"
              data-contract-pick="${escapeHtml(item.uid || "")}"
            >
              ${isSelected ? "✓" : "Выбрать"}
            </button>

            <button
              class="lc-sell"
              data-sell="${escapeHtml(item.uid || "")}"
            >
              Продать
            </button>
          </div>
        `;
      }).join("")}

      <p class="lc-muted">
        Нажми на изображение подарка, чтобы посмотреть его подробнее.
      </p>
    `;
  }

  function renderInventoryViews() {
    const standalone = $("standaloneInventory");
    const casePage = $("casePage");

    if (standalone) {
      standalone.innerHTML = inventoryHtml();
    }

    if (casePage && casePage.dataset.page === "inventory") {
      casePage.innerHTML = inventoryHtml();
    }

    document.querySelectorAll("[data-case-tab='inventory']").forEach(tab => {
      tab.textContent = "ИНВЕНТАРЬ (" + inventory.length + ")";
    });
  }

  function showCasePage(page) {
    const target = $("casePage");
    if (!target) return;

    if (page === "inventory") {
      target.dataset.page = "inventory";
      target.innerHTML = inventoryHtml();
    } else {
      target.dataset.page = "shop";

      const used =
        localStorage.getItem(STORE.caseDaily) === new Date().toDateString();

      target.innerHTML = caseShopHtml(used);
    }
  }

  function sellItem(uid) {
    const index = inventory.findIndex(item => item.uid === uid);
    if (index < 0) return toast("Предмет не найден.");

    const item = inventory[index];
    const value = Math.max(0, Number(item.value) || 0);

    inventory.splice(index, 1);
    contractSelection.delete(uid);

    coins += value;
    updateCoins();
    renderInventoryViews();

    toast(`Продано за ${value.toLocaleString("ru-RU")} монет 🪙`);
  }

  function inventoryPage() {
    injectCaseStyles();
    close();

    const main = document.querySelector("main");
    if (main) main.style.display = "none";

    let screen = $("inventoryScreen");

    if (!screen) {
      screen = document.createElement("section");
      screen.id = "inventoryScreen";
      screen.className = "inventory-screen";
      document.body.appendChild(screen);
    }

    screen.innerHTML = `
      <h2>🎒 Мой инвентарь</h2>
      <p class="lc-muted">Твоя коллекция подарков</p>

      <div id="standaloneInventory">
        ${inventoryHtml()}
      </div>

      <button
        class="lc-secondary"
        style="width:100%;margin-top:15px"
        data-open-cases
      >
        🎁 ОТКРЫТЬ КЕЙСЫ
      </button>
    `;

    screen.style.display = "block";
  }

  // РЕАКЦИЯ

  function reactionGame() {
    reactionReady = false;

    open("⚡ Реакция", `
      <p>Нажми, когда кнопка станет зелёной!</p>

      <button
        id="reactionButton"
        style="width:100%;height:140px;background:#222;color:white;font-size:20px"
      >
        ЖДИ...
      </button>

      <p id="reactionResult" style="text-align:center">
        Приготовься!
      </p>
    `);

    timer = setTimeout(() => {
      if (currentGame !== "⚡ Реакция") return;

      reactionReady = true;
      reactionStart = performance.now();

      const button = $("reactionButton");

      if (button) {
        button.style.background = "#16834f";
        button.textContent = "ЖМИ!";
      }
    }, 1500 + Math.random() * 3500);
  }

  function reactionClick() {
    if (!reactionReady) {
      clearGameTimer();

      const result = $("reactionResult");
      const button = $("reactionButton");

      if (result) result.textContent = "Слишком рано! Попробуй снова.";
      if (button) button.disabled = true;

      timer = setTimeout(() => {
        if (currentGame === "⚡ Реакция") reactionGame();
      }, 1000);

      return;
    }

    reactionReady = false;

    const time = Math.round(performance.now() - reactionStart);
    const button = $("reactionButton");
    const result = $("reactionResult");

    if (button) {
      button.textContent = time + " мс";
      button.disabled = true;
    }

    if (result) result.textContent = "Твоя реакция: " + time + " мс";

    reward(time < 400 ? 30 : 10);
  }

  // ШАХТА — 150 УРОВНЕЙ

  function getMineMaterial(level = mineLevel + 1) {
    return mineMaterials.find(
      material => level >= material.from && level <= material.to
    ) || mineMaterials[5];
  }

  function mineUpgradeCost() {
    if (mineLevel >= 149) return 0;

    const nextLevel = mineLevel + 1;

    return Math.floor(5000 + 8 * Math.pow(nextLevel, 3));
  }

  function mineCooldownMs() {
    return Math.max(750, 3000 - mineLevel * 15);
  }

  function mineReward() {
    const level = mineLevel + 1;

    return Math.floor(
      5 * level * (1 + level * 0.25)
    );
  }

  function mineGame() {
    power = mineLevel + 1;

    const level = mineLevel + 1;
    const material = getMineMaterial(level);
    const cooldown = mineCooldownMs();
    const left = Math.max(0, mineReadyAt - Date.now());
    const cost = mineUpgradeCost();

    const progress = Math.min(100, level / 150 * 100);

    open("⛏️ Шахта", `
      <p>Развивай кирку и добывай всё более ценные ресурсы!</p>

      <div class="lc-mine-material">
        ${material.emoji}
      </div>

      <h3 style="text-align:center">
        ${material.name}
      </h3>

      <div class="lc-mine-progress">
        <div style="width:${progress}%"></div>
      </div>

      <p class="game-stat">
        <span>Уровень кирки</span>
        <b>${level} / 150</b>
      </p>

      <p class="game-stat">
        <span>Материал</span>
        <b>${material.name}</b>
      </p>

      <p class="game-stat">
        <span>Сила кирки</span>
        <b>${power}</b>
      </p>

      <p class="game-stat">
        <span>Награда за удар</span>
        <b>${mineReward().toLocaleString("ru-RU")} 🪙</b>
      </p>

      <p class="game-stat">
        <span>Перезарядка</span>
        <b>${(cooldown / 1000).toFixed(2)} сек.</b>
      </p>

      <p class="game-stat">
        <span>Баланс</span>
        <b>${coins.toLocaleString("ru-RU")} 🪙</b>
      </p>

      <div class="lc-mine-levels">
        ${mineMaterials.map(m => `
          <span>
            ${m.emoji}<br>
            ${m.from}–${m.to}
          </span>
        `).join("")}
      </div>

      <button
        id="gameAction"
        ${left > 0 ? "disabled" : ""}
      >
        ${left > 0 ? "ПОДОЖДИ..." : "ДОБЫВАТЬ"}
      </button>

      <p id="mineCooldownText" style="text-align:center">
        ${left > 0
          ? "Следующий удар через " + formatTime(left)
          : "Кирка готова!"
        }
      </p>

      <button
        id="upgradeMine"
        ${mineLevel >= 149 ? "disabled" : ""}
      >
        ${mineLevel >= 149
          ? "МАКСИМАЛЬНЫЙ УРОВЕНЬ"
          : "УЛУЧШИТЬ КИРКУ — " + cost.toLocaleString("ru-RU") + " 🪙"
        }
      </button>

      <p class="lc-muted">
        Каждое улучшение повышает силу кирки, увеличивает награду
        и уменьшает время восстановления.
      </p>
    `);

    if (left > 0) {
      timer = setInterval(() => {
        const remaining = Math.max(0, mineReadyAt - Date.now());
        const button = $("gameAction");
        const label = $("mineCooldownText");

        if (label) {
          label.textContent = remaining > 0
            ? "Следующий удар через " + formatTime(remaining)
            : "Кирка готова!";
        }

        if (remaining <= 0) {
          if (button) {
            button.disabled = false;
            button.textContent = "ДОБЫВАТЬ";
          }

          clearInterval(timer);
          timer = null;
        }
      }, 200);
    }
  }

  function dig() {
    if (Date.now() < mineReadyAt) {
      return toast("Кирка ещё восстанавливается!");
    }

    mineReadyAt = Date.now() + mineCooldownMs();
    save();

    reward(mineReward());

    const button = $("gameAction");
    const label = $("mineCooldownText");

    if (button) {
      button.disabled = true;
      button.textContent = "ПОДОЖДИ...";
    }

    if (label) {
      label.textContent =
        "Следующий удар через " + formatTime(mineReadyAt - Date.now());
    }

    timer = setInterval(() => {
      const remaining = Math.max(0, mineReadyAt - Date.now());
      const currentLabel = $("mineCooldownText");
      const currentButton = $("gameAction");

      if (currentLabel) {
        currentLabel.textContent = remaining > 0
          ? "Следующий удар через " + formatTime(remaining)
          : "Кирка готова!";
      }

      if (remaining <= 0) {
        if (currentButton) {
          currentButton.disabled = false;
          currentButton.textContent = "ДОБЫВАТЬ";
        }

        clearInterval(timer);
        timer = null;
      }
    }, 200);
  }

  function upgrade() {
    if (mineLevel >= 149) {
      return toast("Ты достиг максимального уровня!");
    }

    const cost = mineUpgradeCost();

    if (coins < cost) {
      return toast(
        "Для улучшения нужно " +
        cost.toLocaleString("ru-RU") +
        " монет!"
      );
    }

    coins -= cost;
    mineLevel++;
    power = mineLevel + 1;

    updateCoins();
    mineGame();

    toast(
      "Кирка улучшена! Уровень " +
      (mineLevel + 1) +
      " 🔥"
    );
  }

  // ЕЖЕДНЕВНЫЙ БОНУС

  function dailyBonus() {
    const today = new Date().toDateString();

    if (localStorage.getItem("daily_bonus") === today) {
      return toast("Бонус уже получен!");
    }

    localStorage.setItem("daily_bonus", today);
    reward(50);

    const button = $("dailyBonus");
    if (button) button.textContent = "Получено ✓";
  }

  // ПРОФИЛЬ

  function profile() {
    const main = document.querySelector("main");
    const screen = $("inventoryScreen");

    if (main) main.style.display = "";
    if (screen) screen.style.display = "none";

    open("👤 Профиль", `
      <div class="game-stat">
        <span>Баланс</span>
        <b><span data-coins>${coins.toLocaleString("ru-RU")}</span> 🪙</b>
      </div>

      <div class="game-stat">
        <span>Сила кирки</span>
        <b>${mineLevel + 1}</b>
      </div>

      <div class="game-stat">
        <span>Уровень шахты</span>
        <b>${mineLevel + 1} / 150</b>
      </div>

      <div class="game-stat">
        <span>Предметов в инвентаре</span>
        <b>${inventory.length}</b>
      </div>

      <div class="game-stat">
        <span>Подарков Telegram в каталоге</span>
        <b>${giftsLoading ? "Загрузка..." : telegramGifts.length}</b>
      </div>

      <p>Продолжай играть и собирать коллекцию!</p>
    `);
  }

  // НАВИГАЦИЯ

  function setActiveNav(button) {
    document.querySelectorAll(".nav-item").forEach(el => {
      el.classList.remove("active");
    });

    if (button) button.classList.add("active");
  }

  function goHome() {
    close();

    const main = document.querySelector("main");
    const screen = $("inventoryScreen");

    if (main) main.style.display = "";
    if (screen) screen.style.display = "none";

    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // ОБРАБОТЧИКИ

  document.addEventListener("click", event => {
    const target = event.target;

    if (!(target instanceof Element)) return;

    const game = target.closest("[data-game]");

    if (game) {
      startGame(game.dataset.game);
      return;
    }

    const mem = target.closest("[data-memory]");

    if (mem) {
      memoryClick(Number(mem.dataset.memory));
      return;
    }

    const gem = target.closest("[data-gem]");

    if (gem) {
      gemClick(Number(gem.dataset.gem));
      return;
    }

    const caseTab = target.closest("[data-case-tab]");

    if (caseTab) {
      showCasePage(caseTab.dataset.caseTab);
      return;
    }

    const caseOpen = target.closest("[data-case-open]");

    if (caseOpen) {
      openSelectedCase(caseOpen.dataset.caseOpen);
      return;
    }

    if (target.closest("[data-reload-gifts]")) {
      loadTelegramGifts();
      const page = $("casePage");
      if (page) page.innerHTML = "<p>Загружаем каталог...</p>";
      return;
    }

    if (target.closest("[data-gift-back]")) {
      if ($("casePage")) {
        showCasePage("inventory");
      } else {
        inventoryPage();
      }
      return;
    }

    const giftView = target.closest("[data-gift-view]");

    if (giftView) {
      const item = inventory.find(
        entry => entry.uid === giftView.dataset.giftView
      );

      if (item) showGiftDetail(item);
      return;
    }

    const contractPick = target.closest("[data-contract-pick]");

    if (contractPick) {
      toggleContractItem(contractPick.dataset.contractPick);
      return;
    }

    if (target.closest("[data-contract-create]")) {
      createContract();
      return;
    }

    if (target.closest("[data-contract-clear]")) {
      contractSelection.clear();
      renderInventoryViews();
      return;
    }

    const sell = target.closest("[data-sell]");

    if (sell) {
      sellItem(sell.dataset.sell);
      return;
    }

    if (target.closest("[data-open-cases]")) {
      const main = document.querySelector("main");
      const screen = $("inventoryScreen");

      if (main) main.style.display = "";
      if (screen) screen.style.display = "none";

      caseGame();
      return;
    }

    if (target.closest("#gameAction")) {
      if (currentGame === "🎰 Слоты") spin();
      else if (currentGame === "⛏️ Шахта") dig();
      return;
    }

    if (target.closest("#upgradeMine")) {
      upgrade();
      return;
    }

    if (target.closest("#reactionButton")) {
      reactionClick();
      return;
    }

    if (target.closest("#dailyBonus")) {
      dailyBonus();
      return;
    }

    if (target.closest("#close") || target === modal) {
      close();
      return;
    }

    const nav = target.closest("[data-page]");

    if (nav && nav.classList.contains("nav-item")) {
      setActiveNav(nav);

      if (nav.dataset.page === "profile") {
        profile();
      } else if (nav.dataset.page === "inventory") {
        inventoryPage();
      } else if (nav.dataset.page === "home") {
        goHome();
      }
    }
  });

  // СИНХРОНИЗАЦИЯ ВКЛАДОК

  window.addEventListener("storage", event => {
    if (event.key === STORE.coins) {
      const value = Number(event.newValue);

      if (Number.isFinite(value) && value >= 0) {
        coins = value;
        renderCoins();
      }
    }

    if (event.key === STORE.inventory) {
      try {
        const value = JSON.parse(event.newValue || "[]");

        if (Array.isArray(value)) {
          inventory = value;
          renderInventoryViews();
        }
      } catch (_) {}
    }
  });

  // ЗАПУСК

  updateCoins();

  if (
    localStorage.getItem("daily_bonus") === new Date().toDateString()
  ) {
    const dailyButton = $("dailyBonus");
    if (dailyButton) dailyButton.textContent = "Получено ✓";
  }

  startMediaObserver();
  loadTelegramGifts();

})();
