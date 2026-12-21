
(() => {
  "use strict";

  const $ = id => document.getElementById(id);

  const modal = $("modal");
  const content = $("modalContent");

  if (!modal || !content) {
    alert("Ошибка: не найдены элементы приложения. Проверь index.html");
    return;
  }

  const tg = window.Telegram?.WebApp;
  tg?.ready();
  tg?.expand();

  let coins = Number(localStorage.getItem("lucky_coins")) || 500;
  let reactionTimer = null;
  let reactionReady = false;
  let reactionStarted = false;
  let reactionTime = 0;

  function updateCoins() {
    const el = $("coins");
    if (el) el.textContent = coins;
    localStorage.setItem("lucky_coins", coins);
  }

  function notify(text) {
    const toast = $("toast");
    if (!toast) return;
    toast.textContent = text;
    toast.classList.add("show");
    setTimeout(() => toast.classList.remove("show"), 2200);
  }

  function open(title, html) {
    content.innerHTML = `
      <h2>${title}</h2>
      <div style="margin-top:18px">${html}</div>
    `;
    modal.classList.remove("hidden");
  }

  function close() {
    modal.classList.add("hidden");
    clearTimeout(reactionTimer);
    reactionStarted = false;
    reactionReady = false;
  }

  function gameButton(text, id) {
    return `<button id="${id}">${text}</button>`;
  }

  function startGame(name) {
    switch (name) {
      case "slots":
        open("🎰 Слоты", `
          <p>Бесплатная игра с комбинациями!</p>
          <div id="slotResult" style="font-size:42px;text-align:center;padding:25px">🍒 ⭐ 🍋</div>
          ${gameButton("Крутить", "spin")}
        `);
        break;

      case "plums":
        open("🍇 Память", `
          <p>Найди все одинаковые пары!</p>
          <div id="memoryBoard" class="games-grid" style="margin-top:15px"></div>
        `);
        startMemory();
        break;

      case "mines":
        open("💎 Кристаллы", `
          <p>Открывай клетки и находи кристаллы!</p>
          <div id="crystalBoard" class="games-grid" style="margin-top:15px"></div>
        `);
        startCrystals();
        break;

      case "cases":
        open("🎁 Кейсы", `
          <p>Получи случайный виртуальный подарок!</p>
          <div id="gift" style="font-size:55px;text-align:center;padding:20px">🎁</div>
          ${gameButton("Открыть подарок", "openCase")}
        `);
        break;

      case "rocket":
        open("🚀 Реакция", `
          <p id="reactionText">Нажми старт и дождись зелёного сигнала.</p>
          ${gameButton("Старт", "reaction")}
        `);
        break;

      case "pickaxe":
        open("⛏️ Шахта", `
          <div style="font-size:55px;text-align:center;padding:20px">⛏️</div>
          <p>Добывай бесплатные монеты!</p>
          ${gameButton("Добывать", "mine")}
        `);
        break;

      default:
        notify("Игра не найдена");
    }
  }

  function startMemory() {
    const symbols = ["🍒","🍇","🍋","🍉","⭐","💎","🍀","🔥"];
    const deck = [...symbols, ...symbols].sort(() => Math.random() - 0.5);
    let first = null;
    let locked = false;
    let found = 0;

    $("memoryBoard").innerHTML = deck.map((_, i) =>
      `<button data-memory="${i}" style="height:55px;border-radius:12px;background:#29233f;font-size:23px">❔</button>`
    ).join("");

    $("memoryBoard").addEventListener("click", e => {
      const cell = e.target.closest("[data-memory]");
      if (!cell || locked || cell.dataset.done) return;

      const index = Number(cell.dataset.memory);
      cell.textContent = deck[index];

      if (!first) {
        first = cell;
        return;
      }

      const second = cell;
      locked = true;

      if (first.textContent === second.textContent) {
        first.dataset.done = "1";
        second.dataset.done = "1";
        first = null;
        locked = false;
        found += 2;
        if (found === 16) notify("Все пары найдены!");
      } else {
        const previous = first;
        first = null;
        setTimeout(() => {
          previous.textContent = "❔";
          second.textContent = "❔";
          locked = false;
        }, 700);
      }
    });
  }

  function startCrystals() {
    const safe = new Set();
    while (safe.size < 5) {
      safe.add(Math.floor(Math.random() * 16));
    }

    $("crystalBoard").innerHTML = Array.from({length:16}, (_, i) =>
      `<button data-crystal="${i}" style="height:55px;border-radius:12px;background:#243752;font-size:22px">?</button>`
    ).join("");

    $("crystalBoard").addEventListener("click", e => {
      const cell = e.target.closest("[data-crystal]");
      if (!cell || cell.dataset.open) return;

      cell.dataset.open = "1";
      cell.textContent = safe.has(Number(cell.dataset.crystal)) ? "💎" : "🌫️";
    });
  }

  function startReaction() {
    clearTimeout(reactionTimer);
    reactionStarted = true;
    reactionReady = false;

    $("reactionText").textContent = "Жди зелёного сигнала...";

    reactionTimer = setTimeout(() => {
      if (!reactionStarted) return;
      reactionReady = true;
      reactionTime = performance.now();
      $("reactionText").textContent = "🟢 НАЖМИ!";
    }, 1500 + Math.random() * 2500);
  }

  function handleReaction() {
    if (!reactionStarted) return;

    if (!reactionReady) {
      clearTimeout(reactionTimer);
      reactionStarted = false;
      $("reactionText").textContent = "Рано! Попробуй ещё раз.";
      return;
    }

    const result = Math.round(performance.now() - reactionTime);
    reactionStarted = false;
    reactionReady = false;
    $("reactionText").textContent = `Твоя реакция: ${result} мс`;
  }

  // Все нажатия обрабатываются здесь
  document.addEventListener("click", e => {
    const game = e.target.closest("[data-game]");
    if (game) {
      startGame(game.dataset.game);
      return;
    }

    const target = e.target.closest("button");
    if (!target) return;

    switch (target.id) {
      case "close":
        close();
        break;

      case "home":
        close();
        break;

      case "profile":
        open("👤 Аккаунт", `
          <p>Твой баланс: 🪙 ${coins}</p>
          <p>Добро пожаловать в Lucky Games!</p>
        `);
        break;

      case "leaderboard":
        open("🏆 Рейтинг", `
          <p>Твои монеты: ${coins}</p>
          <p>Глобальный рейтинг появится позже.</p>
        `);
        break;

      case "shopBtn":
        open("🛍️ Магазин", `
          <p>Декоративные предметы за Telegram Stars.</p>
          <p>Команда магазина в боте: /shop</p>
        `);
        break;

      case "daily": {
        const today = new Date().toLocaleDateString();
        if (localStorage.getItem("lucky_daily") === today) {
          notify("Бонус уже получен!");
        } else {
          coins += 50;
          localStorage.setItem("lucky_daily", today);
          updateCoins();
          notify("Получено 50 монет!");
        }
        break;
      }

      case "spin": {
        const symbols = ["🍒","🍇","🍋","⭐","💎"];
        $("slotResult").textContent = Array.from({length:3}, () =>
          symbols[Math.floor(Math.random() * symbols.length)]
        ).join(" ");
        break;
      }

      case "openCase":
        $("gift").textContent = ["👑","🎨","🌈","🧸","🪄"][Math.floor(Math.random() * 5)];
        notify("Подарок открыт!");
        break;

      case "mine": {
        const reward = 5 + Math.floor(Math.random() * 11);
        coins += reward;
        updateCoins();
        notify(`Добыто ${reward} монет!`);
        break;
      }

      case "reaction":
        if (!reactionStarted) startReaction();
        else handleReaction();
        break;
    }
  });

  modal.addEventListener("click", e => {
    if (e.target === modal) close();
  });

  updateCoins();
  console.log("Lucky Games запущен!");
})();
