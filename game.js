
(() => {
  "use strict";

  const tg = window.Telegram?.WebApp;
  tg?.ready();
  tg?.expand();

  const $ = (selector) => document.querySelector(selector);

  const modal = $("#modal");
  const content = $("#modalContent");
  const toastBox = $("#toast");
  const coinsBox = $("#coins");

  let coins = Number(localStorage.getItem("lucky_coins") ?? 500);
  let toastTimer;

  const games = {
    slots: {
      title: "🎰 Слоты",
      description: "Попробуй собрать одинаковые символы. Это бесплатная игра без ставок.",
      button: "Крутить"
    },
    plums: {
      title: "🍇 Память",
      description: "Проверь память и найди одинаковые пары.",
      button: "Начать"
    },
    mines: {
      title: "💎 Кристаллы",
      description: "Открывай клетки и ищи красивые кристаллы. Здесь нет ставок.",
      button: "Играть"
    },
    cases: {
      title: "🎁 Кейсы",
      description: "Открывай бесплатные виртуальные подарки.",
      button: "Открыть"
    },
    rocket: {
      title: "🚀 Реакция",
      description: "Проверь свою скорость реакции.",
      button: "Старт"
    },
    pickaxe: {
      title: "⛏️ Шахта",
      description: "Добывай виртуальные ресурсы.",
      button: "Добывать"
    }
  };

  function save() {
    localStorage.setItem("lucky_coins", String(coins));
    coinsBox.textContent = coins;
  }

  function toast(message) {
    toastBox.textContent = message;
    toastBox.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastBox.classList.remove("show");
    }, 2200);
  }

  function openModal(html) {
    content.innerHTML = html;
    modal.classList.remove("hidden");
  }

  function closeModal() {
    modal.classList.add("hidden");
  }

  function button(text, action) {
    return `<button data-action="${action}">${text}</button>`;
  }

  function openGame(name) {
    const game = games[name];
    if (!game) return;

    let extra = "";

    if (name === "slots") {
      extra = `<div id="slotResult" style="font-size:38px;text-align:center;padding:22px">🍒 ⭐ 🍋</div>
        ${button(game.button, "spin")}`;
    } else if (name === "plums") {
      extra = `<div id="memoryBoard" style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-top:15px"></div>`;
    } else if (name === "mines") {
      extra = `<div id="crystalBoard" style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-top:15px"></div>`;
    } else if (name === "cases") {
      extra = `<div id="caseResult" style="font-size:35px;text-align:center;padding:18px">🎁</div>
        ${button(game.button, "open-case")}`;
    } else if (name === "rocket") {
      extra = `<p id="reactionText" style="margin:15px 0">Нажми старт и дождись зелёного сигнала.</p>
        ${button(game.button, "reaction-start")}`;
    } else if (name === "pickaxe") {
      extra = `<div style="font-size:48px;text-align:center;padding:15px">⛏️</div>
        ${button(game.button, "mine")}`;
    }

    openModal(`<h2>${game.title}</h2><p>${game.description}</p>${extra}`);
    if (name === "plums") startMemory();
    if (name === "mines") startCrystals();
  }

  function startMemory() {
    const symbols = ["🍒", "🍇", "🍋", "🍉", "⭐", "💎", "🍀", "🔥"];
    const deck = [...symbols, ...symbols].sort(() => Math.random() - .5);
    let first = null;
    let locked = false;
    let matched = 0;

    $("#memoryBoard").innerHTML = deck.map((_, i) =>
      `<button data-memory="${i}" style="height:55px;background:#29233f;border-radius:12px;font-size:23px">❔</button>`
    ).join("");

    $("#memoryBoard").addEventListener("click", (event) => {
      const cell = event.target.closest("[data-memory]");
      if (!cell || locked || cell.dataset.done) return;

      const index = Number(cell.dataset.memory);
      cell.textContent = deck[index];

      if (first === null) {
        first = cell;
        return;
      }

      const second = cell;
      locked = true;

      if (first.textContent === second.textContent) {
        first.dataset.done = "1";
        second.dataset.done = "1";
        matched += 2;
        first = null;
        locked = false;
        if (matched === deck.length) toast("Все пары найдены!");
      } else {
        const previous = first;
        first = null;
        setTimeout(() => {
          previous.textContent = "❔";
          second.textContent = "❔";
          locked = false;
        }, 650);
      }
    });
  }

  function startCrystals() {
    const board = $("#crystalBoard");
    const safe = new Set();

    while (safe.size < 5) safe.add(Math.floor(Math.random() * 16));

    board.innerHTML = Array.from({length: 16}, (_, i) =>
      `<button data-crystal="${i}" style="height:55px;background:#243752;border-radius:12px;font-size:22px">?</button>`
    ).join("");

    board.addEventListener("click", (event) => {
      const cell = event.target.closest("[data-crystal]");
      if (!cell || cell.dataset.opened) return;
      cell.dataset.opened = "1";
      const index = Number(cell.dataset.crystal);
      cell.textContent = safe.has(index) ? "💎" : "🌫️";
      cell.style.background = safe.has(index) ? "#275a65" : "#343044";
    });
  }

  function spin() {
    const symbols = ["🍒", "🍇", "🍋", "⭐", "💎"];
    const result = Array.from({length: 3}, () =>
      symbols[Math.floor(Math.random() * symbols.length)]
    );
    $("#slotResult").textContent = result.join(" ");
    toast("Комбинация: " + result.join(" "));
  }

  function openCase() {
    const gifts = ["🎨", "🪄", "👑", "🧸", "🌈"];
    $("#caseResult").textContent = gifts[Math.floor(Math.random() * gifts.length)];
    toast("Ты получил виртуальный подарок!");
  }

  let reactionTimeout = null;
  let reactionStarted = false;
  let reactionReady = false;
  let reactionStartTime = 0;

  function startReaction() {
    clearTimeout(reactionTimeout);
    reactionStarted = true;
    reactionReady = false;

    const text = $("#reactionText");
    text.textContent = "Жди зелёный сигнал...";

    reactionTimeout = setTimeout(() => {
      if (!reactionStarted) return;
      reactionReady = true;
      reactionStartTime = performance.now();
      text.textContent = "🟢 ЖМИ СЕЙЧАС!";
    }, 1200 + Math.random() * 2500);
  }

  function reactionClick() {
    if (!reactionStarted) return;
    if (!reactionReady) {
      clearTimeout(reactionTimeout);
      reactionStarted = false;
      $("#reactionText").textContent = "Слишком рано! Попробуй ещё раз.";
      return;
    }

    const time = Math.round(performance.now() - reactionStartTime);
    reactionStarted = false;
    reactionReady = false;
    $("#reactionText").textContent = `Твоя реакция: ${time} мс`;
  }

  function mine() {
    const amount = 5 + Math.floor(Math.random() * 11);
    coins += amount;
    save();
    toast(`Добыто ${amount} бесплатных монет!`);
  }

  function showProfile() {
    openModal(`
      <h2>👤 Аккаунт</h2>
      <p>Твой баланс: 🪙 ${coins}</p>
      <p>Играй и собирай бесплатные награды.</p>
    `);
  }

  function showLeaderboard() {
    openModal(`
      <h2>🏆 Рейтинг</h2>
      <p>Локальный профиль</p>
      <p>Твои монеты: 🪙 ${coins}</p>
      <p>Глобальный рейтинг появится после подключения базы данных.</p>
    `);
  }

  function showShop() {
    openModal(`
      <h2>🛍️ Магазин</h2>
      <p>Здесь можно приобрести декоративные предметы за Telegram Stars.</p>
      <p>Покупки не дают игровых преимуществ и не участвуют в ставках.</p>
      ${button("Перейти в магазин бота", "telegram-shop")}
    `);
  }

  document.addEventListener("click", (event) => {
    const gameButton = event.target.closest("[data-game]");
    if (gameButton) {
      openGame(gameButton.dataset.game);
      return;
    }

    const actionButton = event.target.closest("[data-action]");
    if (actionButton) {
      const action = actionButton.dataset.action;

      if (action === "spin") spin();
      if (action === "open-case") openCase();
      if (action === "reaction-start") startReaction();
      if (action === "mine") mine();
      if (action === "reaction-start") {
        actionButton.textContent = "Жду...";
      }
      if (action === "telegram-shop") {
        tg?.close();
        toast("Открой магазин командой /shop в боте");
      }
      return;
    }

    if (event.target.closest("#daily")) {
      const today = new Date().toISOString().slice(0, 10);
      if (localStorage.getItem("lucky_daily") === today) {
        toast("Бонус уже получен сегодня!");
      } else {
        coins += 50;
        localStorage.setItem("lucky_daily", today);
        save();
        toast("Получено 50 бесплатных монет!");
      }
      return;
    }

    if (event.target.closest("#profile")) {
      showProfile();
      return;
    }

    if (event.target.closest("#leaderboard")) {
      showLeaderboard();
      return;
    }

    if (event.target.closest("#shopBtn")) {
      showShop();
      return;
    }

    if (event.target.closest("#home")) {
      closeModal();
      return;
    }

    if (event.target.closest("#close")) {
      closeModal();
    }
  });

  // Отдельная обработка нажатия в игре на реакцию
  document.addEventListener("click", (event) => {
    if (event.target.closest('[data-action="reaction-start"]') && reactionStarted) {
      if (reactionReady) reactionClick();
    }
  });

  save();
})();
