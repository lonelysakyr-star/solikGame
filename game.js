
(() => {
  "use strict";

  const $ = id => document.getElementById(id);

  const modal = $("modal");
  const content = $("modalContent");

  if (!modal || !content) {
    alert("Ошибка загрузки игрового окна!");
    return;
  }

  const tg = window.Telegram?.WebApp;
  tg?.ready();
  tg?.expand();

  let coins = Number(localStorage.getItem("lucky_coins")) || 500;
  let timer = null;
  let reactionStart = 0;
  let reactionState = "idle";

  const saveCoins = () => {
    localStorage.setItem("lucky_coins", coins);
    $("coins").textContent = coins;
  };

  function toast(message) {
    const el = $("toast");
    el.textContent = message;
    el.classList.add("show");
    setTimeout(() => el.classList.remove("show"), 2000);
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
    clearTimeout(timer);
    reactionState = "idle";
  }

  function button(text, id) {
    return `<button id="${id}">${text}</button>`;
  }

  function startGame(game) {
    switch (game) {
      case "slots":
        open("🎰 Слоты", `
          <p>Попробуй получить комбинацию!</p>
          <div id="slotResult" style="font-size:42px;text-align:center;padding:25px">🍒 ⭐ 🍋</div>
          ${button("Крутить", "spin")}
        `);
        break;

      case "plums":
        open("🍇 Память", `
          <p>Найди одинаковые пары!</p>
          <div id="memoryBoard" class="games-grid" style="margin-top:15px"></div>
        `);
        memory();
        break;

      case "mines":
        open("💎 Кристаллы", `
          <p>Найди спрятанные кристаллы!</p>
          <div id="crystalBoard" class="games-grid" style="margin-top:15px"></div>
        `);
        crystals();
        break;

      case "cases":
        open("🎁 Кейсы", `
          <div id="gift" style="font-size:65px;text-align:center;padding:20px">🎁</div>
          <p>Открой виртуальный подарок!</p>
          ${button("Открыть", "openCase")}
        `);
        break;

      case "rocket":
        open("🚀 Реакция", `
          <p id="reactionText">Нажми старт и дождись зелёного сигнала.</p>
          ${button("Старт", "reaction")}
        `);
        break;

      case "pickaxe":
        open("⛏️ Шахта", `
          <div style="font-size:60px;text-align:center;padding:20px">⛏️</div>
          <p>Добывай бесплатные монеты!</p>
          ${button("Добывать", "mine")}
        `);
        break;

      default:
        toast("Игра не найдена");
    }
  }

  function memory() {
    const symbols = ["🍒","🍇","🍋","🍉","⭐","💎","🍀","🔥"];
    const deck = [...symbols, ...symbols]
      .sort(() => Math.random() - 0.5);

    let first = null;
    let locked = false;
    let found = 0;

    const board = $("memoryBoard");

    board.innerHTML = deck.map((_, i) =>
      `<button data-memory="${i}" style="height:55px;background:#29233f;border-radius:12px;font-size:23px">❔</button>`
    ).join("");

    board.addEventListener("click", e => {
      const cell = e.target.closest("[data-memory]");
      if (!cell || locked || cell.dataset.done || cell === first) return;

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

        if (found === 16) toast("Все пары найдены!");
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

  function crystals() {
    const safe = new Set();

    while (safe.size < 5) {
      safe.add(Math.floor(Math.random() * 16));
    }

    const board = $("crystalBoard");

    board.innerHTML = Array.from({length:16}, (_, i) =>
      `<button data-crystal="${i}" style="height:55px;background:#243752;border-radius:12px;font-size:22px">?</button>`
    ).join("");

    board.addEventListener("click", e => {
      const cell = e.target.closest("[data-crystal]");
      if (!cell || cell.dataset.open) return;

      cell.dataset.open = "1";
      cell.textContent = safe.has(Number(cell.dataset.crystal))
        ? "💎" : "🌫️";
    });
  }

  function reaction() {
    const text = $("reactionText");

    if (reactionState === "idle") {
      reactionState = "waiting";
      text.textContent = "Жди зелёного сигнала...";

      timer = setTimeout(() => {
        if (reactionState !== "waiting") return;
        reactionState = "ready";
        reactionStart = performance.now();
        text.textContent = "🟢 НАЖМИ!";
      }, 1500 + Math.random() * 2500);

    } else if (reactionState === "waiting") {
      clearTimeout(timer);
      reactionState = "idle";
      text.textContent = "Рано! Попробуй ещё раз.";

    } else {
      const result = Math.round(performance.now() - reactionStart);
      reactionState = "idle";
      text.textContent = `Твоя реакция: ${result} мс`;
    }
  }

  // Единый обработчик всех нажатий
  document.addEventListener("click", e => {
    const game = e.target.closest("[data-game]");

    if (game) {
      e.preventDefault();
      startGame(game.dataset.game);
      return;
    }

    const btn = e.target.closest("button");
    if (!btn) return;

    switch (btn.id) {
      case "close":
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
          <p>Декоративные предметы доступны в боте через /shop.</p>
        `);
        break;

      case "daily": {
        const today = new Date().toLocaleDateString();

        if (localStorage.getItem("lucky_daily") === today) {
          toast("Бонус уже получен!");
        } else {
          coins += 50;
          localStorage.setItem("lucky_daily", today);
          saveCoins();
          toast("Получено 50 монет!");
        }
        break;
      }

      case "spin": {
        const symbols = ["🍒","🍇","🍋","⭐","💎"];
        $("slotResult").textContent = Array.from(
          {length:3},
          () => symbols[Math.floor(Math.random() * symbols.length)]
        ).join(" ");
        break;
      }

      case "openCase":
        $("gift").textContent =
          ["👑","🎨","🌈","🧸","🪄"][Math.floor(Math.random() * 5)];
        toast("Подарок открыт!");
        break;

      case "mine": {
        const reward = 5 + Math.floor(Math.random() * 11);
        coins += reward;
        saveCoins();
        toast(`Добыто ${reward} монет!`);
        break;
      }

      case "reaction":
        reaction();
        break;
    }
  });

  modal.addEventListener("click", e => {
    if (e.target === modal) close();
  });

  saveCoins();
  console.log("Lucky Games запущен!");
})();
