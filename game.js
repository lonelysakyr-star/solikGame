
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

  let coins = Number(localStorage.getItem("lucky_coins"));
  if (!Number.isFinite(coins) || coins < 0) coins = 500;

  let power = Number(localStorage.getItem("mine_power")) || 1;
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

  function save() {
    localStorage.setItem("lucky_coins", coins);
    localStorage.setItem("mine_power", power);
  }

  function updateCoins() {
    const el = $("coins");
    if (el) el.textContent = coins;
    save();
  }

  function toast(message) {
    const el = $("toast");
    if (!el) return;
    el.textContent = message;
    el.classList.add("show");
    clearTimeout(toast.timeout);
    toast.timeout = setTimeout(() => el.classList.remove("show"), 2000);
  }

  function reward(amount) {
    coins += amount;
    updateCoins();
    toast("+" + amount + " монет 🪙");
  }

  function open(title, html) {
    clearTimeout(timer);
    currentGame = title;
    content.innerHTML = `<h2>${title}</h2>${html}`;
    modal.classList.add("show");
  }

  function close() {
    clearTimeout(timer);
    currentGame = "";
    reactionReady = false;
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
          <button data-memory="${i}" style="height:65px;font-size:23px;background:#292346">?</button>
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
      $("memoryScore").textContent = `Найдено: ${matched} / 6`;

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

    while (gems.length < 5) {
      const n = Math.floor(Math.random() * 16);
      if (!gems.includes(n)) gems.push(n);
    }

    open("💎 Кристаллы", `
      <p>Найди 5 спрятанных кристаллов!</p>
      <p id="gemScore">Найдено: 0 / 5</p>
      <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px">
        ${Array.from({ length: 16 }, (_, i) => `
          <button data-gem="${i}" style="height:60px;background:#15344a;font-size:23px">?</button>
        `).join("")}
      </div>
    `);
  }

  function gemClick(index) {
    const cell = document.querySelector(`[data-gem="${index}"]`);
    if (!cell || cell.disabled) return;

    cell.disabled = true;

    if (gems.includes(index)) {
      cell.textContent = "💎";
      found++;
      $("gemScore").textContent = `Найдено: ${found} / 5`;
      if (found === 5) reward(80);
    } else {
      cell.textContent = "·";
    }
  }

  // КЕЙСЫ
  function caseGame() {
    open("🎁 Кейсы", `
      <p>Открой подарок и получи случайную награду!</p>
      <div id="gift" style="font-size:85px;text-align:center;padding:20px">🎁</div>
      <p id="giftResult" style="text-align:center">Внутри сюрприз!</p>
      ${actionButton("ОТКРЫТЬ")}
    `);
  }

  function openCase() {
    const btn = $("gameAction");
    if (!btn || btn.disabled) return;
    btn.disabled = true;

    $("gift").textContent = "✨";
    $("giftResult").textContent = "Открываем...";

    timer = setTimeout(() => {
      if (currentGame !== "🎁 Кейсы") return;

      const prize = [10, 20, 30, 50, 100][Math.floor(Math.random() * 5)];
      $("gift").textContent = "🎉";
      $("giftResult").textContent = `Твой приз: ${prize} монет!`;
      reward(prize);

      if ($("gameAction")) $("gameAction").disabled = false;
    }, 900);
  }

  // РЕАКЦИЯ
  function reactionGame() {
    reactionReady = false;

    open("⚡ Реакция", `
      <p>Нажми, когда кнопка станет зелёной!</p>
      <button id="reactionButton" style="width:100%;height:140px;background:#a33c55;font-size:20px">ЖДИ...</button>
      <p id="reactionResult" style="text-align:center">Приготовься!</p>
    `);

    timer = setTimeout(() => {
      if (currentGame !== "⚡ Реакция") return;
      reactionReady = true;
      reactionStart = performance.now();
      $("reactionButton").style.background = "#16a86a";
      $("reactionButton").textContent = "ЖМИ!";
    }, 1500 + Math.random() * 3500);
  }

  function reactionClick() {
    if (!reactionReady) {
      clearTimeout(timer);
      $("reactionResult").textContent = "Слишком рано! Попробуй снова.";
      $("reactionButton").disabled = true;

      timer = setTimeout(() => {
        if (currentGame === "⚡ Реакция") reactionGame();
      }, 1000);
      return;
    }

    reactionReady = false;
    const time = Math.round(performance.now() - reactionStart);
    $("reactionButton").textContent = time + " мс";
    $("reactionButton").disabled = true;
    $("reactionResult").textContent = "Твоя реакция: " + time + " мс";
    reward(time < 400 ? 30 : 10);
  }

  // ШАХТА
  function mineGame() {
    open("⛏️ Шахта", `
      <p>Добывай ресурсы и улучшай кирку!</p>
      <div style="font-size:70px;text-align:center;padding:15px">⛏️</div>
      <p class="game-stat"><span>Сила кирки</span><b>${power}</b></p>
      <p class="game-stat"><span>Награда</span><b>${power * 5} монет</b></p>
      ${actionButton("ДОБЫВАТЬ")}
      <button id="upgradeMine">УЛУЧШИТЬ — ${power * 50} 🪙</button>
    `);
  }

  function dig() {
    reward(power * 5);
    toast("Ты добыл ресурсы! ⛏️");
  }

  function upgrade() {
    const cost = power * 50;
    if (coins < cost) return toast("Не хватает монет!");

    coins -= cost;
    power++;
    updateCoins();
    mineGame();
    toast("Кирка улучшена!");
  }

  // ЕЖЕДНЕВНЫЙ БОНУС
  function dailyBonus() {
    const today = new Date().toDateString();

    if (localStorage.getItem("daily_bonus") === today) {
      return toast("Бонус уже получен!");
    }

    localStorage.setItem("daily_bonus", today);
    reward(50);
    $("dailyBonus").textContent = "Получено ✓";
  }

  // ПРОФИЛЬ
  function profile() {
    open("👤 Профиль", `
      <div class="game-stat"><span>Баланс</span><b>${coins} 🪙</b></div>
      <div class="game-stat"><span>Сила кирки</span><b>${power}</b></div>
      <p>Продолжай играть и собирай достижения!</p>
    `);
  }

  // ВСЕ НАЖАТИЯ ОБРАБАТЫВАЮТСЯ ЗДЕСЬ
  document.addEventListener("click", event => {
    const game = event.target.closest("[data-game]");
    if (game) {
      startGame(game.dataset.game);
      return;
    }

    const mem = event.target.closest("[data-memory]");
    if (mem) {
      memoryClick(Number(mem.dataset.memory));
      return;
    }

    const gem = event.target.closest("[data-gem]");
    if (gem) {
      gemClick(Number(gem.dataset.gem));
      return;
    }

    if (event.target.closest("#gameAction")) {
      if (currentGame === "🎰 Слоты") spin();
      else if (currentGame === "🎁 Кейсы") openCase();
      else if (currentGame === "⛏️ Шахта") dig();
      return;
    }

    if (event.target.closest("#upgradeMine")) {
      upgrade();
      return;
    }

    if (event.target.closest("#reactionButton")) {
      reactionClick();
      return;
    }

    if (event.target.closest("#dailyBonus")) {
      dailyBonus();
      return;
    }

    if (event.target.closest("#close") || event.target === modal) {
      close();
      return;
    }

    const nav = event.target.closest("[data-page]");
    if (nav) {
      document.querySelectorAll(".nav-item").forEach(el =>
        el.classList.remove("active")
      );
      nav.classList.add("active");

      if (nav.dataset.page === "profile") profile();
      else close();
    }
  });

  updateCoins();

  if (localStorage.getItem("daily_bonus") === new Date().toDateString()) {
    $("dailyBonus").textContent = "Получено ✓";
  }
})();
