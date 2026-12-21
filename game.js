
(() => {
  const tg = window.Telegram?.WebApp;
  tg?.ready();
  tg?.expand();

  const $ = id => document.getElementById(id);
  const modal = $("modal");
  const content = $("modalContent");

  let coins = Number(localStorage.getItem("lucky_coins") || 500);

  function updateCoins() {
    $("coins").textContent = coins;
    localStorage.setItem("lucky_coins", coins);
  }

  function open(title, html) {
    content.innerHTML = `<h2>${title}</h2>${html}`;
    modal.classList.remove("hidden");
  }

  function close() {
    modal.classList.add("hidden");
  }

  function message(text) {
    const toast = $("toast");
    toast.textContent = text;
    toast.classList.add("show");
    setTimeout(() => toast.classList.remove("show"), 2200);
  }

  // Открытие игр
  document.querySelectorAll("[data-game]").forEach(card => {
    card.addEventListener("click", () => {
      const game = card.dataset.game;

      const games = {
        slots: ["🎰 Слоты", `<div class="game-result" id="result">🍒 ⭐ 🍋</div><button id="spin">Крутить</button>`],
        plums: ["🍇 Память", `<p>Найди одинаковые пары!</p><div id="memory" class="games-grid"></div>`],
        mines: ["💎 Кристаллы", `<p>Открывай клетки и ищи кристаллы!</p><div id="board" class="games-grid"></div>`],
        cases: ["🎁 Кейсы", `<div class="game-result" id="gift">🎁</div><button id="case">Открыть подарок</button>`],
        rocket: ["🚀 Реакция", `<p id="reaction">Нажми кнопку, чтобы начать.</p><button id="react">Старт</button>`],
        pickaxe: ["⛏️ Шахта", `<div class="game-result">⛏️</div><button id="mine">Добывать монеты</button>`]
      };

      if (!games[game]) return;
      open(games[game][0], games[game][1]);

      if (game === "plums") startMemory();
      if (game === "mines") startBoard();
    });
  });

  // Слоты
  document.addEventListener("click", e => {
    if (e.target.id === "spin") {
      const symbols = ["🍒", "🍇", "🍋", "⭐", "💎"];
      $("result").textContent = Array.from({length: 3}, () =>
        symbols[Math.floor(Math.random() * symbols.length)]
      ).join(" ");
    }

    if (e.target.id === "case") {
      $("gift").textContent = ["👑", "🎨", "🌈", "🧸", "🪄"][Math.floor(Math.random() * 5)];
      message("Подарок открыт!");
    }

    if (e.target.id === "mine") {
      const reward = Math.floor(Math.random() * 11) + 5;
      coins += reward;
      updateCoins();
      message(`Ты добыл ${reward} монет!`);
    }

    if (e.target.id === "close") close();
    if (e.target === modal) close();
  });

  // Память
  function startMemory() {
    const symbols = ["🍒","🍇","🍋","🍉","⭐","💎","🍀","🔥"];
    const deck = [...symbols, ...symbols].sort(() => Math.random() - .5);
    let first = null;
    let locked = false;
    let found = 0;

    $("memory").innerHTML = deck.map((_, i) =>
      `<button data-pair="${i}" style="height:55px;background:#29233f;border-radius:12px">❔</button>`
    ).join("");

    $("memory").addEventListener("click", e => {
      const cell = e.target.closest("[data-pair]");
      if (!cell || locked || cell.dataset.found) return;

      cell.textContent = deck[Number(cell.dataset.pair)];

      if (!first) {
        first = cell;
        return;
      }

      const second = cell;
      locked = true;

      if (first.textContent === second.textContent) {
        first.dataset.found = "1";
        second.dataset.found = "1";
        found += 2;
        first = null;
        locked = false;
        if (found === 16) message("Все пары найдены!");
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

  // Кристаллы
  function startBoard() {
    const safe = new Set();
    while (safe.size < 5) safe.add(Math.floor(Math.random() * 16));

    $("board").innerHTML = Array.from({length: 16}, (_, i) =>
      `<button data-cell="${i}" style="height:55px;background:#243752;border-radius:12px">?</button>`
    ).join("");

    $("board").addEventListener("click", e => {
      const cell = e.target.closest("[data-cell]");
      if (!cell || cell.dataset.open) return;
      cell.dataset.open = "1";
      cell.textContent = safe.has(Number(cell.dataset.cell)) ? "💎" : "🌫️";
    });
  }

  // Реакция
  let timer;
  let ready = false;
  let started = false;
  let startTime = 0;

  document.addEventListener("click", e => {
    if (e.target.id === "react") {
      clearTimeout(timer);
      ready = false;
      started = true;
      $("reaction").textContent = "Жди зелёного сигнала...";
      e.target.textContent = "Жди...";

      timer = setTimeout(() => {
        if (!started) return;
        ready = true;
        startTime = performance.now();
        $("reaction").textContent = "🟢 ЖМИ!";
        e.target.textContent = "Нажми!";
      }, 1500 + Math.random() * 2500);
    }
  });

  document.addEventListener("click", e => {
    if (e.target.id !== "react" || !started) return;

    if (!ready) {
      clearTimeout(timer);
      started = false;
      $("reaction").textContent = "Рано! Попробуй ещё раз.";
      return;
    }

    $("reaction").textContent =
      `Твоя реакция: ${Math.round(performance.now() - startTime)} мс`;
    started = false;
    ready = false;
  });

  // Навигация
  $("profile").addEventListener("click", () => {
    open("👤 Аккаунт", `<p>Твой баланс: 🪙 ${coins}</p>`);
  });

  $("leaderboard").addEventListener("click", () => {
    open("🏆 Рейтинг", `<p>Твои монеты: ${coins}</p><p>Глобальный рейтинг появится позже.</p>`);
  });

  $("shopBtn").addEventListener("click", () => {
    open("🛍️ Магазин", `<p>Декоративные предметы за Telegram Stars можно приобрести через команду /shop в боте.</p>`);
  });

  $("home").addEventListener("click", close);

  // Ежедневный бонус
  $("daily").addEventListener("click", () => {
    const today = new Date().toLocaleDateString();
    if (localStorage.getItem("lucky_daily") === today) {
      message("Бонус уже получен!");
      return;
    }

    coins += 50;
    localStorage.setItem("lucky_daily", today);
    updateCoins();
    message("Получено 50 монет!");
  });

  updateCoins();
})();
