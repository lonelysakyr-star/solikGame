
(() => {
  "use strict";

  const $ = id => document.getElementById(id);
  const modal = $("modal");
  const content = $("modalContent");

  if (!modal || !content) return;

  const tg = window.Telegram?.WebApp;
  tg?.ready();
  tg?.expand();

  let coins = Number(localStorage.getItem("lucky_coins")) || 500;
  let bestReaction = Number(localStorage.getItem("lucky_reaction")) || 0;
  let currentTimer = null;
  let reactionState = "idle";
  let reactionStart = 0;
  let mineLevel = Number(localStorage.getItem("lucky_mine_level")) || 1;
  let minePower = Number(localStorage.getItem("lucky_mine_power")) || 1;
  let memoryTimer = null;

  const save = () => {
    localStorage.setItem("lucky_coins", coins);
    $("coins").textContent = coins;
  };

  function toast(message) {
    const el = $("toast");
    el.textContent = message;
    el.classList.add("show");
    setTimeout(() => el.classList.remove("show"), 2200);
  }

  function reward(amount) {
    coins += amount;
    save();
    toast(`🪙 +${amount} монет!`);
  }

  function open(title, html) {
    clearTimeout(currentTimer);
    content.innerHTML = `<h2>${title}</h2>${html}`;
    modal.classList.remove("hidden");
  }

  function close() {
    modal.classList.add("hidden");
    clearTimeout(currentTimer);
    clearInterval(memoryTimer);
    reactionState = "idle";
  }

  const btn = (text, id, extra = "primary") =>
    `<button class="${extra}" id="${id}">${text}</button>`;

  function stats(left, right) {
    return `<div class="game-stat"><span>${left}</span><b>${right}</b></div>`;
  }

  // ГЛАВНОЕ МЕНЮ
  function decorateMenu() {
    if ($("menuStats")) return;

    const section = document.querySelector(".section");
    if (!section) return;

    const panel = document.createElement("div");
    panel.id = "menuStats";
    panel.style.cssText =
      "display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:15px";

    panel.innerHTML = `
      <div class="game-stat">🪙 Баланс <b id="menuCoins">${coins}</b></div>
      <div class="game-stat">🏆 Рекорд <b>${bestReaction || "—"}</b></div>
    `;

    section.insertBefore(panel, section.querySelector(".games-grid"));
  }

  // СЛОТЫ
  function slots() {
    open("🎰 МЕГА СЛОТЫ", `
      <p>Запускай барабаны и собирай комбинации!</p>
      <div id="slotResult" class="game-result">🍒 ⭐ 🍋</div>
      ${stats("Лучшая комбинация", "3 одинаковых")}
      ${btn("🎰 КРУТИТЬ БАРАБАНЫ", "spin")}
      <p id="slotMessage" style="text-align:center;margin-top:12px"></p>
    `);
  }

  function spin() {
    const symbols = ["🍒","🍋","🍇","⭐","💎","7️⃣","🍀"];
    const result = Array.from({length:3}, () =>
      symbols[Math.floor(Math.random() * symbols.length)]
    );

    const display = $("slotResult");
    const message = $("slotMessage");
    const spinButton = $("spin");

    spinButton.disabled = true;
    display.textContent = "🎲 🎲 🎲";

    let ticks = 0;

    const animation = setInterval(() => {
      display.textContent = Array.from({length:3}, () =>
        symbols[Math.floor(Math.random() * symbols.length)]
      ).join(" ");

      ticks++;

      if (ticks >= 9) {
        clearInterval(animation);
        display.textContent = result.join(" ");
        spinButton.disabled = false;

        if (result[0] === result[1] && result[1] === result[2]) {
          reward(100);
          message.textContent = "🔥 ДЖЕКПОТ! Три одинаковых!";
        } else if (
          result[0] === result[1] ||
          result[1] === result[2] ||
          result[0] === result[2]
        ) {
          reward(20);
          message.textContent = "✨ Отлично! Пара совпала!";
        } else {
          message.textContent = "Попробуй ещё раз!";
        }
      }
    }, 100);
  }

  // ПАМЯТЬ
  function memory() {
    const symbols = ["🍒","🍇","🍋","🍉","⭐","💎"];
    const deck = [...symbols, ...symbols].sort(() => Math.random() - .5);

    let first = null;
    let locked = false;
    let moves = 0;
    let found = 0;
    let seconds = 0;

    open("🧠 МАСТЕР ПАМЯТИ", `
      <p>Открывай карточки и находи одинаковые символы.</p>
      <div id="memoryStats"></div>
      <div id="memoryBoard" class="games-grid"></div>
    `);

    const board = $("memoryBoard");

    function update() {
      $("memoryStats").innerHTML = stats("Ходы", moves) +
        stats("Найдено пар", `${found}/6`) +
        stats("Время", `${seconds} сек.`);
    }

    board.innerHTML = deck.map((_, i) =>
      `<button data-memory="${i}">❔</button>`
    ).join("");

    update();

    memoryTimer = setInterval(() => {
      seconds++;
      if ($("memoryStats")) update();
    }, 1000);

    board.addEventListener("click", e => {
      const cell = e.target.closest("[data-memory]");
      if (!cell || locked || cell.dataset.done || cell === first) return;

      cell.textContent = deck[Number(cell.dataset.memory)];
      moves++;

      if (!first) {
        first = cell;
        update();
        return;
      }

      const second = cell;
      locked = true;

      if (first.textContent === second.textContent) {
        first.dataset.done = "1";
        second.dataset.done = "1";
        first = null;
        locked = false;
        found++;
        update();

        if (found === 6) {
          clearInterval(memoryTimer);
          reward(Math.max(20, 100 - moves * 3));
          toast("🏆 Все пары найдены!");
        }
      } else {
        const previous = first;
        first = null;

        setTimeout(() => {
          if (!document.body.contains(second)) return;
          previous.textContent = "❔";
          second.textContent = "❔";
          locked = false;
        }, 750);

        update();
      }
    });
  }

  // КРИСТАЛЛЫ
  function crystals() {
    let found = 0;
    let attempts = 0;
    const gems = new Set();

    while (gems.size < 5) {
      gems.add(Math.floor(Math.random() * 16));
    }

    open("💎 КРИСТАЛЛЬНАЯ ДОЛИНА", `
      <p>Найди 5 спрятанных кристаллов на поле!</p>
      <div id="crystalStats"></div>
      <div id="crystalBoard" class="games-grid"></div>
      ${btn("🔄 Новое поле", "newCrystals", "secondary")}
    `);

    const board = $("crystalBoard");

    function update() {
      $("crystalStats").innerHTML =
        stats("Кристаллы", `${found}/5`) +
        stats("Открыто клеток", attempts);
    }

    function render() {
      board.innerHTML = Array.from({length:16}, (_, i) =>
        `<button data-crystal="${i}">?</button>`
      ).join("");
    }

    render();
    update();

    board.addEventListener("click", e => {
      const cell = e.target.closest("[data-crystal]");
      if (!cell || cell.dataset.open) return;

      cell.dataset.open = "1";
      attempts++;

      if (gems.has(Number(cell.dataset.crystal))) {
        cell.textContent = "💎";
        found++;
        cell.style.background = "linear-gradient(135deg,#187b8e,#253c72)";
        toast("✨ Кристалл найден!");

        if (found === 5) {
          reward(75);
          toast("🏆 Все кристаллы найдены!");
        }
      } else {
        cell.textContent = "🌫️";
      }

      update();
    });

    $("newCrystals").addEventListener("click", () => {
      close();
      crystals();
    });
  }

  // КЕЙСЫ
  function cases() {
    open("🎁 МИСТИЧЕСКИЕ КЕЙСЫ", `
      <p>Открывай бесплатные подарки и собирай коллекцию!</p>
      <div id="gift" class="big-game">🎁</div>
      <div id="caseMessage" style="text-align:center"></div>
      ${btn("✨ ОТКРЫТЬ ПОДАРОК", "openCase")}
      <div id="collection" style="margin-top:18px"></div>
    `);

    const collection = JSON.parse(
      localStorage.getItem("lucky_collection") || "[]"
    );

    function showCollection() {
      $("collection").innerHTML =
        `<p>Твоя коллекция:</p><div style="font-size:25px;margin-top:10px">${collection.join(" ") || "Пока пусто"}</div>`;
    }

    showCollection();
  }

  function openCase() {
    const gift = $("gift");
    const message = $("caseMessage");
    const button = $("openCase");

    const gifts = [
      {icon:"👑", name:"Корона", reward:50},
      {icon:"🌈", name:"Радуга", reward:35},
      {icon:"🧸", name:"Мишка", reward:20},
      {icon:"💎", name:"Алмаз", reward:75},
      {icon:"🪄", name:"Волшебная палочка", reward:40},
      {icon:"🔥", name:"Огненный знак", reward:30}
    ];

    button.disabled = true;
    gift.textContent = "🎁";
    message.textContent = "Открываем подарок...";

    let count = 0;

    const animation = setInterval(() => {
      gift.textContent = ["🎁","✨","🎁","⭐"][count % 4];
      count++;

      if (count >= 10) {
        clearInterval(animation);

        const item = gifts[Math.floor(Math.random() * gifts.length)];
        gift.textContent = item.icon;
        message.textContent = `Ты получил: ${item.name}!`;

        const collection = JSON.parse(
          localStorage.getItem("lucky_collection") || "[]"
        );

        collection.push(item.icon);
        localStorage.setItem("lucky_collection", JSON.stringify(collection));

        reward(item.reward);
        $("collection").innerHTML =
          `<p>Твоя коллекция:</p><div style="font-size:25px;margin-top:10px">${collection.join(" ")}</div>`;

        button.disabled = false;
      }
    }, 130);
  }

  // РЕАКЦИЯ
  function rocket() {
    open("🚀 ТЕСТ РЕАКЦИИ", `
      <p>Нажми старт. Дождись сигнала и нажми как можно быстрее!</p>
      <div id="reactionText" class="game-result">⚡</div>
      <div id="reactionInfo"></div>
      ${btn("НАЧАТЬ", "reaction")}
    `);

    $("reactionInfo").innerHTML =
      stats("Твой рекорд", bestReaction ? `${bestReaction} мс` : "Нет рекорда");
  }

  function reaction() {
    const text = $("reactionText");
    const button = $("reaction");

    if (reactionState === "idle") {
      reactionState = "waiting";
      text.textContent = "🟡 ЖДИ...";
      button.textContent = "ЖДУ...";

      currentTimer = setTimeout(() => {
        if (reactionState !== "waiting") return;

        reactionState = "ready";
        reactionStart = performance.now();
        text.textContent = "🟢 ЖМИ!";
        button.textContent = "НАЖМИ СЕЙЧАС!";
        button.style.background = "linear-gradient(135deg,#6dffb0,#16a36a)";
      }, 1500 + Math.random() * 3000);

    } else if (reactionState === "waiting") {
      clearTimeout(currentTimer);
      reactionState = "idle";
      text.textContent = "❌ Слишком рано!";
      button.textContent = "ПОПРОБОВАТЬ ЕЩЁ";
      button.style.background = "";

    } else {
      const result = Math.round(performance.now() - reactionStart);

      reactionState = "idle";
      text.textContent = `${result} мс`;
      button.textContent = "ЕЩЁ РАЗ";
      button.style.background = "";

      if (!bestReaction || result < bestReaction) {
        bestReaction = result;
        localStorage.setItem("lucky_reaction", bestReaction);
        toast("🏆 Новый рекорд!");
        reward(50);
      } else {
        reward(10);
      }

      $("reactionInfo").innerHTML =
        stats("Твой рекорд", `${bestReaction} мс`);
    }
  }

  // ШАХТА
  function pickaxe() {
    open("⛏️ ЛЕГЕНДАРНАЯ ШАХТА", `
      <p>Добывай ресурсы, улучшай кирку и открывай новые уровни!</p>
      <div id="mineStats"></div>
      <div id="mineAnimation" class="big-game">⛏️</div>
      ${btn("⛏️ ДОБЫВАТЬ", "mine")}
      ${btn("⬆️ УЛУЧШИТЬ КИРКУ", "upgradeMine", "secondary")}
    `);

    updateMine();
  }

  function updateMine() {
    $("mineStats").innerHTML =
      stats("Уровень шахты", mineLevel) +
      stats("Сила кирки", minePower) +
      stats("Баланс", `${coins} 🪙`);
  }

  function mine() {
    const animation = $("mineAnimation");
    animation.style.transform = "rotate(-30deg) scale(1.2)";

    setTimeout(() => {
      if (animation.isConnected) animation.style.transform = "";
    }, 180);

    const amount = (5 + Math.floor(Math.random() * 10)) * minePower;
    reward(amount);

    mineLevel = Math.min(100, mineLevel + 1);
    localStorage.setItem("lucky_mine_level", mineLevel);

    updateMine();
  }

  function upgradeMine() {
    const price = minePower * 100;

    if (coins < price) {
      toast(`Нужно ещё ${price - coins} монет`);
      return;
    }

    coins -= price;
    minePower++;
    localStorage.setItem("lucky_mine_power", minePower);
    save();
    updateMine();
    toast("⚡ Кирка улучшена!");
  }

  // ЗАПУСК ВСЕХ КНОПОК
  document.addEventListener("click", e => {
    const game = e.target.closest("[data-game]");

    if (game) {
      const games = {
        slots,
        plums: memory,
        mines: crystals,
        cases,
        rocket,
        pickaxe
      };

      games[game.dataset.game]?.();
      return;
    }

    const target = e.target.closest("button");
    if (!target) return;

    switch (target.id) {
      case "close":
      case "home":
        close();
        break;

      case "profile":
        open("👤 ТВОЙ ПРОФИЛЬ", `
          <div class="big-game">🧑‍🚀</div>
          ${stats("Монеты", coins)}
          ${stats("Рекорд реакции", bestReaction ? `${bestReaction} мс` : "Нет")}
          ${stats("Уровень шахты", mineLevel)}
          ${stats("Сила кирки", minePower)}
        `);
        break;

      case "leaderboard":
        open("🏆 ТАБЛИЦА РЕКОРДОВ", `
          ${stats("Твой баланс", coins)}
          ${stats("Рекорд реакции", bestReaction ? `${bestReaction} мс` : "Нет")}
          <p>Глобальный рейтинг появится в следующем обновлении!</p>
        `);
        break;

      case "shopBtn":
        open("🛍️ МАГАЗИН", `
          <div class="big-game">✨</div>
          <p>Здесь будут украшения, темы и предметы для твоего профиля.</p>
          <p>Магазин бота: /shop</p>
        `);
        break;

      case "daily": {
        const today = new Date().toLocaleDateString();

        if (localStorage.getItem("lucky_daily") === today) {
          toast("Бонус уже получен!");
        } else {
          localStorage.setItem("lucky_daily", today);
          reward(50);
        }
        break;
      }

      case "spin":
        spin();
        break;

      case "openCase":
        openCase();
        break;

      case "reaction":
        reaction();
        break;

      case "mine":
        mine();
        break;

      case "upgradeMine":
        upgradeMine();
        break;
    }
  });

  modal.addEventListener("click", e => {
    if (e.target === modal) close();
  });

  save();
  decorateMenu();
  console.log("Lucky Games PRO запущен!");
})();
