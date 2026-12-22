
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

  let power = Math.max(1, Number(localStorage.getItem(STORE.power)) || 1);
  let mineLevel = Math.max(0, Number(localStorage.getItem(STORE.mineLevel)) || 0);
  let mineReadyAt = Math.max(0, Number(localStorage.getItem(STORE.mineReadyAt)) || 0);
  let crystalCooldownUntil = Math.max(0, Number(localStorage.getItem(STORE.crystalCooldown)) || 0);

  let inventory = [];
  try {
    const parsed = JSON.parse(localStorage.getItem(STORE.inventory) || "[]");
    if (Array.isArray(parsed)) inventory = parsed;
  } catch (_) {
    inventory = [];
  }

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

  // Выбранные предметы для контракта
  let contractSelection = new Set();

  const normalItems = {
    bear: { id: "bear", name: "Мишка", emoji: "🧸", value: 15, rarity: "Обычный", nft: false },
    bouquet: { id: "bouquet", name: "Букет", emoji: "💐", value: 25, rarity: "Обычный", nft: false },
    cake: { id: "cake", name: "Тортик", emoji: "🎂", value: 50, rarity: "Редкий", nft: false },
    ring: { id: "ring", name: "Кольцо", emoji: "💍", value: 100, rarity: "Эпический", nft: false },
    star: { id: "star", name: "Звёздный сувенир", emoji: "🌟", value: 75, rarity: "Редкий", nft: false },
    heart: { id: "heart", name: "Сердечко", emoji: "💝", value: 40, rarity: "Обычный", nft: false },
    balloon: { id: "balloon", name: "Шарик", emoji: "🎈", value: 20, rarity: "Обычный", nft: false },
    trophy: { id: "trophy", name: "Кубок", emoji: "🏆", value: 150, rarity: "Эпический", nft: false }
  };

  const nftItems = {
    nft300: { id: "nft300", name: "NFT «Мини-коллекция»", emoji: "🖼️", value: 300, rarity: "NFT", nft: true },
    nft500: { id: "nft500", name: "NFT «Лунный кот»", emoji: "🐈", value: 500, rarity: "NFT", nft: true },
    nft1200: { id: "nft1200", name: "NFT «Золотая роза»", emoji: "🌹", value: 1200, rarity: "NFT", nft: true },
    nft3000: { id: "nft3000", name: "NFT «Космический мишка»", emoji: "🐻‍❄️", value: 3000, rarity: "NFT", nft: true },
    nft7500: { id: "nft7500", name: "NFT «Королевский кубок»", emoji: "👑", value: 7500, rarity: "NFT", nft: true },
    nft15000: { id: "nft15000", name: "NFT «Звёздный дракон»", emoji: "🐉", value: 15000, rarity: "NFT", nft: true },
    nft40000: { id: "nft40000", name: "NFT «Космический феникс»", emoji: "🔥", value: 40000, rarity: "NFT", nft: true },
    nft80000: { id: "nft80000", name: "NFT «Корона галактики»", emoji: "💎", value: 80000, rarity: "NFT", nft: true },
    nft150324: { id: "nft150324", name: "NFT «Абсолютная редкость»", emoji: "🌌", value: 150324, rarity: "Легендарный NFT", nft: true }
  };

  const allItems = { ...normalItems, ...nftItems };

  const cases = [
    {
      id: "daily", name: "Ежедневный", price: 0, emoji: "🎁",
      note: "Бесплатно · 1 раз в сутки",
      drops: [["balloon", 2600], ["bear", 2200], ["heart", 1800], ["bouquet", 1500], ["cake", 900], ["star", 700], ["ring", 300]]
    },
    {
      id: "starter", name: "Начальный", price: 29, emoji: "📦",
      note: "Шанс NFT — 1%",
      drops: [["balloon", 1700], ["bear", 1700], ["heart", 1500], ["bouquet", 1400], ["cake", 1300], ["star", 1200], ["ring", 1100], ["nft300", 100]]
    },
    {
      id: "silver", name: "Серебряный", price: 99, emoji: "🥈",
      note: "Больше редких подарков",
      drops: [["bear", 1400], ["bouquet", 1300], ["cake", 1300], ["ring", 1100], ["star", 1000], ["trophy", 1000], ["nft300", 1700], ["nft500", 900], ["nft1200", 300]]
    },
    {
      id: "gold", name: "Золотой", price: 299, emoji: "🥇",
      note: "Коллекционные NFT",
      drops: [["cake", 700], ["ring", 700], ["trophy", 900], ["nft300", 2500], ["nft500", 2200], ["nft1200", 1700], ["nft3000", 1000], ["nft7500", 300]]
    },
    {
      id: "diamond", name: "Алмазный", price: 999, emoji: "💎",
      note: "Ценные NFT",
      drops: [["ring", 500], ["trophy", 500], ["nft500", 1500], ["nft1200", 2200], ["nft3000", 2500], ["nft7500", 1700], ["nft15000", 900], ["nft40000", 200]]
    },
    {
      id: "elite", name: "Элитный", price: 4999, emoji: "🔮",
      note: "Очень редкие коллекции",
      drops: [["nft1200", 800], ["nft3000", 1800], ["nft7500", 2600], ["nft15000", 2500], ["nft40000", 1500], ["nft80000", 700], ["nft150324", 100]]
    },
    {
      id: "legend", name: "Легендарный", price: 9999, emoji: "👑",
      note: "Шанс на легендарный NFT",
      drops: [["nft3000", 900], ["nft7500", 1800], ["nft15000", 2600], ["nft40000", 2600], ["nft80000", 1600], ["nft150324", 500]]
    },
    {
      id: "royal", name: "Королевский", price: 25000, emoji: "🏆",
      note: "Только NFT · главный приз 150 324",
      drops: [["nft7500", 2200], ["nft15000", 2500], ["nft40000", 2500], ["nft80000", 2000], ["nft150324", 800]]
    }
  ];

  // БАЛАНС И СОХРАНЕНИЯ

  function save() {
    localStorage.setItem(STORE.coins, String(coins));
    localStorage.setItem(STORE.power, String(power));
    localStorage.setItem(STORE.mineLevel, String(mineLevel));
    localStorage.setItem(STORE.mineReadyAt, String(mineReadyAt));
    localStorage.setItem(STORE.crystalCooldown, String(crystalCooldownUntil));
    localStorage.setItem(STORE.inventory, JSON.stringify(inventory));
  }

  function renderCoins() {
    document.querySelectorAll("#coins, [data-coins]").forEach(el => {
      el.textContent = coins.toLocaleString("ru-RU");
    });
  }

  function updateCoins() {
    coins = Math.max(0, Math.floor(Number(coins) || 0));
    localStorage.setItem(STORE.coins, String(coins));
    renderCoins();
    save();
  }

  // Синхронизация при изменении баланса в другой вкладке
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

  function toast(message) {
    const el = $("toast");
    if (!el) return;
    el.textContent = message;
    el.classList.add("show");
    clearTimeout(toast.timeout);
    toast.timeout = setTimeout(() => el.classList.remove("show"), 2200);
  }

  function reward(amount) {
    coins += amount;
    updateCoins();
    toast("+" + amount.toLocaleString("ru-RU") + " монет 🪙");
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
      <div id="slotResult" style="font-size:45px;text-align:center;padding:20px">🍒 🍋 🍇</div>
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
      result.textContent = Array.from({ length: 3 }, () =>
        symbols[Math.floor(Math.random() * symbols.length)]
      ).join(" ");
      count++;

      if (count >= 12) {
        clearInterval(timer);
        timer = null;

        const final = Array.from({ length: 3 }, () =>
          symbols[Math.floor(Math.random() * symbols.length)]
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
    memory = [...icons, ...icons].sort(() => Math.random() - 0.5);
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
      document.querySelectorAll(`[data-memory="${a}"],[data-memory="${b}"]`)
        .forEach(el => el.disabled = true);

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

  function crystalGame() {
    found = 0;
    gems = [];

    const remaining = crystalCooldownUntil - Date.now();

    if (remaining > 0) {
      open("💎 Кристаллы", `
        <p>Раунд завершён после неправильного выбора.</p>
        <div style="font-size:54px;text-align:center;padding:12px">⏳</div>
        <p style="text-align:center">Новая игра будет доступна через:</p>
        <h2 id="crystalCooldownText" style="text-align:center">${formatTime(remaining)}</h2>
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

  function formatTime(ms) {
    const total = Math.max(0, Math.ceil(ms / 1000));
    const minutes = Math.floor(total / 60);
    const seconds = total % 60;
    return `${minutes}:${String(seconds).padStart(2, "0")}`;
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
        document.querySelectorAll("[data-gem]").forEach(el => el.disabled = true);
        toast("Все кристаллы найдены! 🎉");
      }
    } else {
      cell.textContent = "·";
      document.querySelectorAll("[data-gem]").forEach(el => el.disabled = true);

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
      .lc-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin:14px 0}
      .lc-card{border:1px solid rgba(255,255,255,.13);border-radius:15px;padding:13px 8px;background:#111;color:#fff;text-align:center;min-width:0;transition:transform .2s ease,background .2s ease}
      .lc-card:active{transform:scale(.96)}
      .lc-card:disabled{opacity:.45}
      .lc-card .lc-icon{font-size:32px;display:block;margin-bottom:5px}
      .lc-card b{display:block;font-size:14px}
      .lc-card small{display:block;opacity:.72;margin-top:4px;font-size:11px}
      .lc-row{display:flex;gap:10px;align-items:center;justify-content:space-between;flex-wrap:wrap}
      .lc-secondary{margin:5px 0;padding:10px 12px;border-radius:10px;background:#080808;color:white;border:1px solid #333}
      .lc-muted{opacity:.72;font-size:12px}
      .lc-item{display:flex;align-items:center;gap:9px;padding:11px;border-radius:12px;background:rgba(255,255,255,.06);margin:8px 0}
      .lc-item-icon{font-size:30px;width:38px;text-align:center}
      .lc-item-info{flex:1;min-width:0}
      .lc-item-info b{display:block;font-size:13px}
      .lc-item-info small{opacity:.7;font-size:11px}
      .lc-sell{padding:9px 11px;white-space:nowrap;background:#080808;color:#fff;border:1px solid #444;border-radius:9px}
      .lc-stage{overflow:hidden;position:relative;border-radius:15px;padding:15px 0;margin:12px 0;background:rgba(0,0,0,.18);min-height:104px}
      .lc-chest{font-size:76px;text-align:center;transition:transform .8s cubic-bezier(.2,.8,.2,1),opacity .8s ease;line-height:1.2}
      .lc-chest.fly{transform:translateY(-150px) scale(.55) rotate(-12deg);opacity:0}
      .lc-ribbon-wrap{overflow:hidden;position:relative;margin:10px 0;border-radius:12px;opacity:0;transform:translateY(35px);transition:opacity .7s ease,transform .7s ease}
      .lc-ribbon-wrap.show{opacity:1;transform:translateY(0)}
      .lc-ribbon{display:flex;gap:7px;width:max-content;transform:translateX(0);will-change:transform;padding:10px 0}
      .lc-ribbon.spinning{transition:transform 5.5s cubic-bezier(.08,.72,.12,1)}
      .lc-prize-card{width:72px;height:76px;flex:0 0 72px;border-radius:11px;background:rgba(255,255,255,.09);display:flex;flex-direction:column;align-items:center;justify-content:center;border:1px solid rgba(255,255,255,.1)}
      .lc-prize-card span{font-size:27px}
      .lc-prize-card small{font-size:9px;opacity:.8;max-width:68px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .lc-pointer{height:0;width:0;margin:auto;border-left:9px solid transparent;border-right:9px solid transparent;border-top:12px solid #f5c451;position:relative;z-index:2}
      .lc-win{display:none;text-align:center;padding:12px;border-radius:14px;background:rgba(255,210,90,.1);border:1px solid rgba(255,210,90,.3)}
      .lc-win.show{display:block;animation:lcPop .55s ease}
      .lc-win .lc-win-icon{font-size:58px}
      @keyframes lcPop{0%{transform:scale(.7);opacity:0}100%{transform:scale(1);opacity:1}}
      .lc-result-note{text-align:center;min-height:20px;font-size:13px;opacity:.8}
      .lc-tabs{display:flex;gap:7px;margin:10px 0}
      .lc-tabs button{flex:1;padding:10px 5px}
      .lc-empty{text-align:center;padding:28px 10px;opacity:.8}
      .inventory-screen{display:none;position:fixed;z-index:55;top:95px;right:12px;bottom:90px;left:12px;overflow-y:auto;padding:20px 15px;border:1px solid rgba(255,255,255,.15);border-radius:22px;background:#111b32;box-shadow:0 10px 35px #0008;animation:inventoryAppear .3s ease}
      .inventory-screen h2{margin:5px 0 20px;font-size:24px;color:white}
      .inventory-screen::-webkit-scrollbar{display:none}
      .inventory-screen .lc-sell,.inventory-screen .lc-secondary{background:#050505;color:white;border:1px solid #444}
      .inventory-screen button:active{transform:scale(.96)}
      @keyframes inventoryAppear{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:translateY(0)}}

      .lc-contract{margin:16px 0;padding:14px;border-radius:16px;background:rgba(115,75,210,.13);border:1px solid rgba(160,125,255,.3)}
      .lc-contract h3{margin:0 0 8px}
      .lc-contract-pick{padding:7px 10px;border-radius:9px;background:#111;color:#fff;border:1px solid #555;font-size:12px}
      .lc-contract-pick.active{background:#463080;border-color:#b99aff}
      .lc-contract-create{width:100%;padding:13px;border-radius:11px;background:#6941c6;color:#fff;border:1px solid #a88aff;font-weight:bold;margin-top:10px}
      .lc-contract-create:disabled{opacity:.35}
      .lc-contract-prize{font-size:25px;margin:8px 0}
      .lc-contract-info{font-size:12px;opacity:.8;line-height:1.5}
      @media(max-width:360px){.lc-grid{gap:6px}.lc-card{padding:10px 5px}}
    `;
    document.head.appendChild(style);
  }

  // КЕЙСЫ

  function caseGame() {
    injectCaseStyles();
    const dailyUsed = localStorage.getItem(STORE.caseDaily) === new Date().toDateString();

    open("🎁 Кейсы", `
      <div class="lc-row">
        <p style="margin:0">Твоя коллекция сюрпризов</p>
        <b>🪙 <span data-coins>${coins.toLocaleString("ru-RU")}</span></b>
      </div>
      <div class="lc-tabs">
        <button class="lc-secondary" data-case-tab="shop">КЕЙСЫ</button>
        <button class="lc-secondary" data-case-tab="inventory">ИНВЕНТАРЬ (${inventory.length})</button>
      </div>
      <div id="casePage">${caseShopHtml(dailyUsed)}</div>
    `);
  }

  function caseShopHtml(dailyUsed) {
    return `
      <p class="lc-muted">Открывай кейсы за игровые монеты. Подарки остаются в твоём инвентаре.</p>
      <div class="lc-grid">
        ${cases.map(c => {
          const disabled = c.id === "daily" && dailyUsed;
          const price = c.price === 0
            ? (disabled ? "Уже открыт сегодня" : "БЕСПЛАТНО")
            : c.price.toLocaleString("ru-RU") + " 🪙";

          return `
            <button class="lc-card" data-case-open="${c.id}" ${disabled ? "disabled" : ""}>
              <span class="lc-icon">${c.emoji}</span>
              <b>${c.name}</b>
              <small>${price}</small>
              <small>${c.note}</small>
            </button>
          `;
        }).join("")}
      </div>
      <p class="lc-muted">Бесплатный кейс обновляется раз в сутки по местному времени устройства.</p>
    `;
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[char]);
  }

  // КОНТРАКТЫ

  function contractTotal() {
    return inventory
      .filter(item => contractSelection.has(item.uid))
      .reduce((sum, item) => sum + Math.max(0, Number(item.value) || 0), 0);
  }

  function contractCandidates() {
    const total = contractTotal();
    const minimum = Math.ceil(total * 1.5);

    return Object.values(allItems).filter(item =>
      Number(item.value) >= minimum
    );
  }

  function contractHtml() {
    const count = contractSelection.size;
    const total = contractTotal();
    const minimum = Math.ceil(total * 1.5);
    const candidates = count === 10 ? contractCandidates() : [];
    const possible = candidates.length > 0;

    let preview = "";

    if (possible) {
      const prize = candidates[Math.floor(Math.random() * candidates.length)];
      preview = `
        <div class="lc-contract-prize">
          ${prize.emoji} ${escapeHtml(prize.name)}
        </div>
        <div class="lc-contract-info">
          Стоимость подарка: ${prize.value.toLocaleString("ru-RU")} монет
        </div>
      `;
    }

    return `
      <div class="lc-contract">
        <h3>📜 Контракт обмена</h3>
        <p class="lc-contract-info">
          Выбери 10 любых подарков из инвентаря.
          Игра обменяет их на один более ценный подарок.
        </p>
        <div class="lc-contract-info">
          Выбрано: <b>${count} / 10</b><br>
          Общая стоимость: <b>${total.toLocaleString("ru-RU")} 🪙</b><br>
          Минимальная стоимость награды: <b>${minimum.toLocaleString("ru-RU")} 🪙</b>
        </div>
        ${count === 10 ? (
          possible
            ? `<p class="lc-contract-info">🎁 Возможная награда:</p>${preview}`
            : `<p class="lc-contract-info">❌ Для этой комбинации пока нет подходящей награды. Выбери подарки меньшей стоимости.</p>`
        ) : ""}
        <button class="lc-contract-create" data-contract-create ${count !== 10 || !possible ? "disabled" : ""}>
          СОЗДАТЬ КОНТРАКТ
        </button>
        <button class="lc-secondary" style="width:100%" data-contract-clear>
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

  function clearContractSelection() {
    contractSelection.clear();
    renderInventoryViews();
  }

  function createContract() {
    if (contractSelection.size !== 10) {
      return toast("Для контракта нужно выбрать ровно 10 подарков!");
    }

    const selectedItems = inventory.filter(item =>
      contractSelection.has(item.uid)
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

    const candidates = Object.values(allItems).filter(item =>
      Number(item.value) >= minimum
    );

    if (!candidates.length) {
      return toast("Нет подходящей награды для этого контракта!");
    }

    const prize = candidates[Math.floor(Math.random() * candidates.length)];

    const confirmed = window.confirm(
      "Создать контракт?\n\n" +
      "Предметов: 10\n" +
      "Общая стоимость: " + total.toLocaleString("ru-RU") + " монет\n\n" +
      "Ты получишь один подарок стоимостью не менее " +
      minimum.toLocaleString("ru-RU") + " монет.\n\n" +
      "Все выбранные подарки будут обменяны."
    );

    if (!confirmed) return;

    const selectedUids = new Set(selectedItems.map(item => item.uid));

    // Проверяем наличие каждого предмета перед обменом
    if (selectedUids.size !== 10 ||
        inventory.filter(item => selectedUids.has(item.uid)).length !== 10) {
      return toast("Не удалось проверить предметы. Попробуй ещё раз.");
    }

    inventory = inventory.filter(item => !selectedUids.has(item.uid));

    inventory.unshift({
      ...prize,
      uid: "contract_" + Date.now() + "_" + Math.random().toString(36).slice(2, 8),
      obtainedAt: Date.now(),
      fromContract: true
    });

    contractSelection.clear();
    save();
    renderInventoryViews();

    toast("Контракт выполнен! Получен " + prize.name + " 🎉");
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
          <p class="lc-muted">Открой кейс и получи свой первый подарок!</p>
        </div>
      `;
    }

    const total = inventory.reduce(
      (sum, item) => sum + (Number(item.value) || 0), 0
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
            <span class="lc-item-icon">${item.emoji || "🎁"}</span>
            <div class="lc-item-info">
              <b>${escapeHtml(item.name || "Подарок")}</b>
              <small>${escapeHtml(item.rarity || "Обычный")} · ${Number(item.value || 0).toLocaleString("ru-RU")} монет</small>
            </div>
            <button
              class="lc-contract-pick ${isSelected ? "active" : ""}"
              data-contract-pick="${escapeHtml(item.uid || "")}">
              ${isSelected ? "✓" : "Выбрать"}
            </button>
            <button class="lc-sell" data-sell="${escapeHtml(item.uid || "")}">
              Продать
            </button>
          </div>
        `;
      }).join("")}

      <p class="lc-muted">
        Продажа удаляет предмет из инвентаря и начисляет его стоимость.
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

    const tabs = document.querySelectorAll("[data-case-tab='inventory']");
    tabs.forEach(tab => {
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
      const used = localStorage.getItem(STORE.caseDaily) === new Date().toDateString();
      target.innerHTML = caseShopHtml(used);
    }
  }

  // ОТДЕЛЬНЫЙ ЭКРАН ИНВЕНТАРЯ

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
      <p class="lc-muted">Твоя коллекция подарков и NFT</p>
      <div id="standaloneInventory">
        ${inventoryHtml()}
      </div>
      <button class="lc-secondary" style="width:100%;margin-top:15px" data-open-cases>
        🎁 ОТКРЫТЬ КЕЙСЫ
      </button>
    `;

    screen.style.display = "block";
  }

  function choosePrize(caseData) {
    const total = caseData.drops.reduce((sum, entry) => sum + entry[1], 0);
    let roll = Math.random() * total;

    for (const [id, weight] of caseData.drops) {
      roll -= weight;
      if (roll < 0) return allItems[id];
    }

    const fallbackId = caseData.drops[caseData.drops.length - 1][0];
    return allItems[fallbackId];
  }

  function openSelectedCase(caseId) {
    const caseData = cases.find(c => c.id === caseId);
    if (!caseData || caseBusy) return;

    if (caseData.id === "daily" &&
        localStorage.getItem(STORE.caseDaily) === new Date().toDateString()) {
      return toast("Бесплатный кейс уже открыт сегодня!");
    }

    if (coins < caseData.price) {
      return toast("Недостаточно монет!");
    }

    // Списание производится до начала анимации
    if (caseData.price > 0) {
      coins -= caseData.price;
      updateCoins();
    } else {
      localStorage.setItem(STORE.caseDaily, new Date().toDateString());
    }

    caseBusy = true;
    showCaseAnimation(caseData);
  }

  function showCaseAnimation(caseData) {
    const page = $("casePage");
    if (!page) return;

    page.dataset.page = "animation";

    page.innerHTML = `
      <p style="text-align:center;margin:4px 0 8px">${caseData.emoji} ${caseData.name}</p>
      <div class="lc-stage">
        <div id="caseChest" class="lc-chest">${caseData.emoji === "🎁" ? "🎁" : "📦"}</div>
      </div>
      <p id="caseAnimationText" class="lc-result-note">Кейс открывается...</p>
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

    const sequence = Array.from({ length: 42 }, () => {
      const keys = Object.keys(allItems);
      return allItems[keys[Math.floor(Math.random() * keys.length)]];
    });

    sequence[prizeIndex] = prize;

    ribbon.innerHTML = sequence.map(item => `
      <div class="lc-prize-card">
        <span>${item.emoji}</span>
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
          const targetX = -(prizeIndex * cardWidth - viewport / 2 + cardWidth / 2);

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
    const uid = "gift_" + Date.now() + "_" + Math.random().toString(36).slice(2, 8);

    inventory.unshift({
      ...prize,
      uid,
      obtainedAt: Date.now()
    });

    save();

    const label = $("caseAnimationText");
    if (label) {
      label.textContent = prize.nft
        ? "✨ НЕВЕРОЯТНО! NFT!"
        : "🎉 ТВОЙ ВЫИГРЫШ!";
    }

    if ($("caseWinIcon")) $("caseWinIcon").textContent = prize.emoji;
    if ($("caseWinName")) $("caseWinName").textContent = prize.name;

    if ($("caseWinInfo")) {
      $("caseWinInfo").textContent =
        `${prize.rarity} · стоимость при продаже: ${prize.value.toLocaleString("ru-RU")} 🪙`;
    }

    const win = $("caseWin");
    if (win) win.classList.add("show");

    caseBusy = false;
    toast(prize.nft ? "Выпал NFT! 💎" : "Подарок добавлен в инвентарь!");
  }

  // ПРОДАЖА ПОДАРКОВ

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

  // РЕАКЦИЯ

  function reactionGame() {
    reactionReady = false;

    open("⚡ Реакция", `
      <p>Нажми, когда кнопка станет зелёной!</p>
      <button id="reactionButton" style="width:100%;height:140px;background:#222;color:white;font-size:20px">ЖДИ...</button>
      <p id="reactionResult" style="text-align:center">Приготовься!</p>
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

  // ШАХТА / КИРКА

  function mineCooldownMs() {
    return Math.max(1000, 3000 - mineLevel * 250);
  }

  function mineGame() {
    const cooldown = mineCooldownMs();
    const left = Math.max(0, mineReadyAt - Date.now());

    open("⛏️ Шахта", `
      <p>Добывай ресурсы и улучшай кирку!</p>
      <div style="font-size:70px;text-align:center;padding:15px">⛏️</div>
      <p class="game-stat"><span>Сила кирки</span><b>${power}</b></p>
      <p class="game-stat"><span>Награда за удар</span><b>${(power * 5).toLocaleString("ru-RU")} монет</b></p>
      <p class="game-stat"><span>Перезарядка</span><b>${(cooldown / 1000).toFixed(2)} сек.</b></p>
      <p class="game-stat"><span>Уровень улучшения</span><b>${mineLevel}</b></p>
      <button id="gameAction" ${left > 0 ? "disabled" : ""}>
        ${left > 0 ? "ПОДОЖДИ..." : "ДОБЫВАТЬ"}
      </button>
      <p id="mineCooldownText" style="text-align:center">
        ${left > 0 ? "Следующий удар через " + formatTime(left) : "Кирка готова!"}
      </p>
      <button id="upgradeMine">УЛУЧШИТЬ КИРКУ — 5 000 🪙</button>
      <p class="lc-muted">
        Каждое улучшение повышает силу и сокращает перезарядку на 0,25 сек.
        Минимум — 1 секунда.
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

    reward(power * 5);
    toast("Ты добыл ресурсы! ⛏️");

    const button = $("gameAction");
    const label = $("mineCooldownText");

    if (button) {
      button.disabled = true;
      button.textContent = "ПОДОЖДИ...";
    }

    if (label) {
      label.textContent = "Следующий удар через " + formatTime(mineReadyAt - Date.now());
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
    const cost = 5000;

    if (coins < cost) return toast("Для улучшения нужно 5 000 монет!");
    if (mineCooldownMs() <= 1000) return toast("Кирка уже достигла максимальной скорости!");

    coins -= cost;
    power++;
    mineLevel++;

    updateCoins();
    mineGame();
    toast("Кирка улучшена! Перезарядка уменьшена.");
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
      <div class="game-stat"><span>Баланс</span><b><span data-coins>${coins.toLocaleString("ru-RU")}</span> 🪙</b></div>
      <div class="game-stat"><span>Сила кирки</span><b>${power}</b></div>
      <div class="game-stat"><span>Уровень кирки</span><b>${mineLevel}</b></div>
      <div class="game-stat"><span>Предметов в инвентаре</span><b>${inventory.length}</b></div>
      <p>Продолжай играть и собирай достижения!</p>
    `);
  }

  // НИЖНЕЕ МЕНЮ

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

  // ОБРАБОТЧИКИ НАЖАТИЙ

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
      clearContractSelection();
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
    if (nav) {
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

  updateCoins();

  if (localStorage.getItem("daily_bonus") === new Date().toDateString()) {
    const dailyButton = $("dailyBonus");
    if (dailyButton) dailyButton.textContent = "Получено ✓";
  }
})();
