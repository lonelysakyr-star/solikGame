
(() => {
  "use strict";

  const $ = id => document.getElementById(id);
  const modal = $("modal");
  const content = $("modalContent");
  const tg = window.Telegram?.WebApp;

  tg?.ready();
  tg?.expand();

  let coins = Number(localStorage.getItem("lucky_coins")) || 500;
  let memoryCards = [];
  let openedCards = [];
  let matched = 0;
  let busy = false;
  let reactionTimer = null;
  let reactionStart = 0;
  let reactionReady = false;
  let crystalCount = 0;
  let minePower = Number(localStorage.getItem("mine_power")) || 1;
  let currentGame = "";

  const save = () => {
    localStorage.setItem("lucky_coins", coins);
    localStorage.setItem("mine_power", minePower);
  };

  function updateCoins() {
    $("coins").textContent = coins;
    save();
  }

  function toast(message) {
    const el = $("toast");
    el.textContent = message;
    el.classList.add("show");
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => el.classList.remove("show"), 2200);
  }

  function reward(amount) {
    coins += amount;
    updateCoins();
    toast("+" + amount + " монет 🪙");
  }

  function open(title, html) {
    content.innerHTML = `<h2>${title}</h2>${html}`;
    modal.classList.add("show");
  }

  function close() {
    modal.classList.remove("show");
    clearTimeout(reactionTimer);
    currentGame = "";
  }

  function button(label, action, id = "actionBtn") {
    return `<button id="${id}">${label}</button>`;
  }

  function startGame(game) {
    currentGame = game;

    const games = {
      slots,
      plums: memory,
      mines: crystals,
      cases,
      rocket: reaction,
      pickaxe: mine
    };

    games[game]?.();
  }

  function slots() {
    open("🎰 Слоты", `
      <p>Нажми кнопку и попробуй собрать комбинацию!</p>
      <div id="slotDisplay" style="font-size:48px;text-align:center;padding:25px">🍒 🍋 🍇</div>
      <p class="game-stat"><span>Стоимость попытки</span><b>10 монет</b></p>
      ${button("КРУТИТЬ", "spin")}
    `);
  }

  function spin() {
    if (coins < 10) return toast("Недостаточно монет!");
    coins -= 10;
    updateCoins();

    const symbols = ["🍒", "🍋", "🍇", "💎", "⭐", "🍀"];
    const display = $("slotDisplay");
    const btn = $("actionBtn");
    btn.disabled = true;

    let ticks = 0;
    const animation = setInterval(() => {
      display.textContent = Array.from({ length: 3 }, () =>
        symbols[Math.floor(Math.random() * symbols.length)]
      ).join(" ");
      ticks++;

      if (ticks >= 12) {
        clearInterval(animation);
        const result = Array.from({ length: 3 }, () =>
          symbols[Math.floor(Math.random() * symbols.length)]
        );
        display.textContent = result.join(" ");

        if (result.every(x => x === result[0])) {
          reward(100);
          toast("ДЖЕКПОТ! 🎉");
        } else if (new Set(result).size === 2) {
          reward(20);
        } else {
          toast("Попробуй ещё раз!");
        }

        if ($("actionBtn")) $("actionBtn").disabled = false;
      }
    }, 100);
  }

  function memory() {
    const icons = ["🍀", "💎", "🔥", "⭐", "🍒", "👑"];
    memoryCards = [...icons, ...icons].sort(() => Math.random() - .5);
    openedCards = [];
    matched = 0;
    busy = false;

    open("🧠 Память", `
      <p>Найди 6 одинаковых пар!</p>
      <div class="game-stat"><span>Найдено пар</span><b id="memoryScore">0 / 6</b></div>
      <div id="memoryGrid" style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px">
        ${memoryCards.map((_, i) => `
          <button data-memory="${i}" style="height:65px;font-size:24px;background:#292346">?</button>
        `).join("")}
      </div>
    `);
  }

  function memoryClick(index) {
    if (busy || openedCards.includes(index)) return;

    const card = document.querySelector(`[data-memory="${index}"]`);
    if (!card || card.textContent !== "?") return;

    card.textContent = memoryCards[index];
    openedCards.push(index);

    if (openedCards.length === 2) {
      const [a, b] = openedCards;

      if (memoryCards[a] === memoryCards[b]) {
        matched++;
        openedCards = [];
        $("memoryScore").textContent = matched + " / 6";

        if (matched === 6) {
          reward(60);
          toast("Все пары найдены! 🏆");
        }
      } else {
        busy = true;
        setTimeout(() => {
          const first = document.querySelector(`[data-memory="${a}"]`);
          const second = document.querySelector(`[data-memory="${b}"]`);
          if (first) first.textContent = "?";
          if (second) second.textContent = "?";
          openedCards = [];
          busy = false;
        }, 750);
      }
    }
  }

  function crystals() {
    crystalCount = 0;

    open("💎 Кристаллы", `
      <p>Найди спрятанные кристаллы в поле!</p>
      <div class="game-stat"><span>Найдено</span><b id="crystalScore">0 / 5</b></div>
      <div id="crystalGrid" style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px">
        ${Array.from({ length: 16 }, (_, i) =>
          `<button data-crystal="${i}" style="height:58px;font-size:23px;background:#15344a">?</button>`
        ).join("")}
      </div>
      <p>Награда за все кристаллы: 80 монет</p>
    `);

    const gems = new Set();
    while (gems.size < 5) gems.add(Math.floor(Math.random() * 16));
    window.crystalGems = gems;
  }

  function crystalClick(index) {
    const cell = document.querySelector(`[data-crystal="${index}"]`);
    if (!cell || cell.disabled) return;

    cell.disabled = true;

    if (window.crystalGems.has(index)) {
      cell.textContent = "💎";
      crystalCount++;
      $("crystalScore").textContent = crystalCount + " / 5";

      if (crystalCount === 5) reward(80);
    } else {
      cell.textContent = "·";
    }
  }

  function cases() {
    const gifts = ["🎁", "🎀", "📦"];
    const gift = gifts[Math.floor(Math.random() * gifts.length)];

    open("🎁 Кейсы", `
      <p>Открой подарок и получи случайную награду!</p>
      <div id="caseGift" style="font-size:90px;text-align:center;padding:20px">${gift}</div>
      <div id="caseResult" style="text-align:center;color:#c3b3ff">Твой сюрприз ждёт!</div>
      ${button("ОТКРЫТЬ", "openCase")}
    `);
  }

  function openCase() {
    const btn = $("actionBtn");
    if (btn.disabled) return;
    btn.disabled = true;

    const prize = [10, 20, 30, 50, 100][Math.floor(Math.random() * 5)];
    $("caseGift").textContent = "✨";
    $("caseResult").textContent = "Открываем...";

    setTimeout(() => {
      if (!modal.classList.contains("show")) return;
      $("caseGift").textContent = "🎉";
      $("caseResult").textContent = "Ты получил " + prize + " монет!";
      reward(prize);
      if ($("actionBtn")) $("actionBtn").disabled = false;
    }, 900);
  }

  function reaction() {
    reactionReady = false;

    open("⚡ Реакция", `
      <p>Нажми кнопку, когда она станет зелёной!</p>
      <button id="reactionBtn" style="width:100%;height:150px;background:#a33c55;font-size:20px">ЖДИ...</button>
      <p id="reactionResult" style="text-align:center">Приготовься!</p>
    `);

    reactionTimer = setTimeout(() => {
      if (currentGame !== "rocket") return;
      reactionReady = true;
      reactionStart = performance.now();
      $("reactionBtn").style.background = "#16a86a";
      $("reactionBtn").textContent = "ЖМИ!";
    }, 1500 + Math.random() * 3500);
  }

  function reactionClick() {
    if (!reactionReady) {
      clearTimeout(reactionTimer);
      $("reactionResult").textContent = "Слишком рано! Попробуй ещё раз.";
      $("reactionBtn").disabled = true;
      setTimeout(() => {
        if (currentGame === "rocket") reaction();
      }, 1000);
      return;
    }

    const time = Math.round(performance.now() - reactionStart);
    reactionReady = false;
    $("reactionBtn").disabled = true;
    $("reactionBtn").textContent = time + " мс";
    $("reactionResult").textContent = "Твоя реакция: " + time + " мс";

    if (time < 400) reward(30);
    else reward(10);
  }

  function mine() {
    open("⛏️ Шахта", `
      <p>Добывай виртуальные ресурсы и улучшай кирку!</p>
      <div style="font-size:65px;text-align:center;padding:15px">⛏️</div>
      <p class="game-stat"><span>Сила кирки</span><b>${minePower}</b></p>
      <p class="game-stat"><span>Награда за добычу</span><b>${minePower * 5} монет</b></p>
      ${button("ДОБЫВАТЬ", "dig")}
      ${button("УЛУЧШИТЬ — " + (minePower * 50) + " 🪙", "upgradeMine", "upgradeBtn")}
    `);
  }

  function dig() {
    reward(minePower * 5);
    $("modalContent").querySelector("p").textContent = "Ты добыл ресурсы! ⛏️";
  }

  function upgradeMine() {
    const cost = minePower * 50;
    if (coins < cost) return toast("Не хватает монет!");

    coins -= cost;
    minePower++;
    updateCoins();
    mine();
    toast("Кирка улучшена!");
  }

  function dailyBonus() {
    const today = new Date().toDateString();
    if (localStorage.getItem("daily_bonus") === today) {
      return toast("Бонус уже получен сегодня!");
    }

    localStorage.setItem("daily_bonus", today);
    reward(50);
    $("dailyBonus").textContent = "Получено ✓";
  }

  function profile() {
    open("👤 Профиль", `
      <div class="game-stat"><span>Твой баланс</span><b>${coins} 🪙</b></div>
      <div class="game-stat"><span>Уровень кирки</span><b>${minePower}</b></div>
      <p>Продолжай играть и открывай новые возможности!</p>
    `);
  }

  document.addEventListener("click", event => {
    const game = event.target.closest("[data-game]");
    if (game) return startGame(game.dataset.game);

    const memoryCard = event.target.closest("[data-memory]");
    if (memoryCard) return memoryClick(Number(memoryCard.dataset.memory));

    const crystal = event.target.closest("[data-crystal]");
    if (crystal) return crystalClick(Number(crystal.dataset.crystal));

    const action = event.target.closest("#actionBtn");
    if (action) {
      if (currentGame === "slots") spin();
      if (currentGame === "cases") openCase();
      if (currentGame === "pickaxe") dig();
    }

    if (event.target.closest("#upgradeBtn")) upgradeMine();

    if (event.target.closest("#reactionBtn")) reactionClick();

    if (event.target.closest("#dailyBonus")) dailyBonus();

    if (event.target.closest("#close") || event.target === modal) close();

    const nav = event.target.closest("[data-page]");
    if (nav) {
      document.querySelectorAll(".nav-item").forEach(item =>
        item.classList.remove("active")
      );
      nav.classList.add("active");

      if (nav.dataset.page === "profile") profile();
      if (nav.dataset.page === "home" || nav.dataset.page === "games") close();
    }
  });

  updateCoins();

  if (localStorage.getItem("daily_bonus") === new Date().toDateString()) {
    $("dailyBonus").textContent = "Получено ✓";
  }
})();
