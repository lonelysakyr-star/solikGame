
const tg = window.Telegram?.WebApp;
tg?.ready();
tg?.expand();

let coins = Number(localStorage.getItem("solik_coins") || 500);
let inventory = JSON.parse(localStorage.getItem("solik_inventory") || "[]");
let score = Number(localStorage.getItem("solik_score") || 0);

const $ = id => document.getElementById(id);
const modal = $("modal");
const content = $("modalContent");

function save() {
    localStorage.setItem("solik_coins", coins);
    localStorage.setItem("solik_inventory", JSON.stringify(inventory));
    localStorage.setItem("solik_score", score);
    $("coins").textContent = coins;
}

function show(title, html) {
    content.innerHTML = `<h2>${title}</h2>${html}`;
    modal.classList.remove("hidden");
}

function close() {
    modal.classList.add("hidden");
}

function reward(amount) {
    coins += amount;
    score += amount;
    save();
    toast(`+${amount} 🪙`);
}

function toast(message) {
    const el = $("toast");
    el.textContent = message;
    el.classList.add("show");
    setTimeout(() => el.classList.remove("show"), 1800);
}

$("close").onclick = close;

modal.addEventListener("click", e => {
    if (e.target === modal) close();
});

// СЛОТЫ — бесплатная мини-игра
function slots() {
    const symbols = ["🍒", "🍋", "🍇", "⭐", "🍉"];
    const result = Array.from(
        {length: 3},
        () => symbols[Math.floor(Math.random() * symbols.length)]
    );

    const win = result.every(x => x === result[0]);

    show("🎰 Слоты", `
        <div style="font-size:45px;text-align:center;padding:20px">
            ${result.join(" ")}
        </div>
        <p style="text-align:center">
            ${win ? "Отличная комбинация!" : "Попробуй ещё раз!"}
        </p>
        <button id="spin">Крутить снова</button>
    `);

    $("spin").onclick = slots;
}

// СЛИВЫ — поиск одинаковых символов
function plums() {
    const fruits = ["🍒", "🍇", "🍋", "🍉", "🍒", "🍇"];
    fruits.sort(() => Math.random() - 0.5);

    show("🍒 Сливы", `
        <p>Найди две одинаковые ягоды!</p>
        <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px">
        ${fruits.map((f,i) =>
            `<button class="fruit" data-index="${i}" data-fruit="${f}">❔</button>`
        ).join("")}
        </div>
    `);

    let selected = [];
    document.querySelectorAll(".fruit").forEach(btn => {
        btn.onclick = () => {
            if (btn.textContent !== "❔" || selected.length >= 2) return;
            btn.textContent = btn.dataset.fruit;
            selected.push(btn);

            if (selected.length === 2) {
                if (selected[0].dataset.fruit === selected[1].dataset.fruit) {
                    toast("Совпадение!");
                    score += 10;
                    localStorage.setItem("solik_score", score);
                } else {
                    setTimeout(() => {
                        selected.forEach(b => b.textContent = "❔");
                    }, 700);
                }
                selected = [];
            }
        };
    });
}

// МИНЫ — логическая головоломка
function mines() {
    const bombs = new Set();
    while (bombs.size < 5) bombs.add(Math.floor(Math.random() * 25));

    let opened = 0;

    show("💣 Мины", `
        <p>Открой безопасные клетки. Это бесплатная головоломка.</p>
        <div id="mineGrid" style="display:grid;grid-template-columns:repeat(5,1fr);gap:5px">
        ${Array.from({length:25},(_,i) =>
            `<button class="cell" data-cell="${i}">?</button>`
        ).join("")}
        </div>
    `);

    document.querySelectorAll(".cell").forEach(btn => {
        btn.onclick = () => {
            if (btn.disabled) return;
            btn.disabled = true;
            const id = Number(btn.dataset.cell);

            if (bombs.has(id)) {
                btn.textContent = "💣";
                toast("Раунд окончен! Попробуй снова.");
            } else {
                btn.textContent = "💎";
                opened++;
                if (opened === 20) toast("Ты нашёл все безопасные клетки!");
            }
        };
    });
}

// КЕЙСЫ — бесплатные косметические предметы
function cases() {
    const prizes = ["🥔 Золотая картошка", "👑 Корона", "💜 Неоновая рамка"];

    show("📦 Бесплатный кейс", `
        <p>Открой бесплатный кейс и получи предмет!</p>
        <button id="openCase">Открыть кейс</button>
    `);

    $("openCase").onclick = () => {
        const prize = prizes[Math.floor(Math.random() * prizes.length)];
        if (!inventory.includes(prize)) inventory.push(prize);
        localStorage.setItem("solik_inventory", JSON.stringify(inventory));

        show("🎁 Твой предмет", `
            <h3>${prize}</h3>
            <p>Предмет добавлен в коллекцию!</p>
            <button id="again">Ещё раз</button>
        `);

        $("again").onclick = cases;
    };
}

// РАКЕТКА — игра на реакцию
function rocket() {
    show("🚀 Ракетка", `
        <p>Нажми кнопку как можно быстрее!</p>
        <button id="launch">ЗАПУСТИТЬ 🚀</button>
    `);

    $("launch").onclick = () => {
        const start = Date.now();
        show("🚀 Полёт!", `
            <p>Ракетка летит! Нажми кнопку!</p>
            <button id="catch">ПОЙМАТЬ</button>
        `);

        $("catch").onclick = () => {
            const time = Date.now() - start;
            show("🏆 Результат", `
                <h3>${time} мс</h3>
                <p>${time < 500 ? "Отличная реакция!" : "Попробуй быстрее!"}</p>
                <button id="retry">Ещё раз</button>
            `);
            $("retry").onclick = rocket;
        };
    };
}

// КИРКА — добыча ресурсов
function pickaxe() {
    let mined = 0;

    show("⛏️ Шахта", `
        <p>Нажимай на кирку и добывай ресурсы!</p>
        <div style="font-size:45px;text-align:center">💎</div>
        <h3 id="mined">Добыто: 0</h3>
        <button id="mine">⛏️ Добывать</button>
    `);

    $("mine").onclick = () => {
        mined++;
        $("mined").textContent = `Добыто: ${mined}`;
        if (mined % 10 === 0) {
            reward(5);
            toast("Бонус шахтёра: 5 монет!");
        }
    };
}

const games = {slots, plums, mines, cases, rocket, pickaxe};

document.querySelectorAll(".game").forEach(btn => {
    btn.addEventListener("click", () => {
        const game = games[btn.dataset.game];
        if (game) game();
    });
});

// БОНУС ДНЯ
$("daily").onclick = () => {
    const today = new Date().toDateString();

    if (localStorage.getItem("solik_daily") === today) {
        toast("Бонус уже получен!");
        return;
    }

    localStorage.setItem("solik_daily", today);
    reward(50);
    toast("Бонус дня: 50 монет!");
};

// МАГАЗИН
$("shopBtn").onclick = () => {
    show("⭐ Магазин", `
        <p>Косметические предметы Lucky Games</p>
        <p>Для покупки за Stars открой чат с ботом и отправь /shop.</p>
        <button id="closeShop">Понятно</button>
    `);
    $("closeShop").onclick = close;
};

// ПРОФИЛЬ
$("profile").onclick = () => {
    show("♙ Профиль", `
        <h3>🪙 Монеты: ${coins}</h3>
        <h3>🏆 Очки: ${score}</h3>
        <h3>🎒 Коллекция</h3>
        <p>${inventory.length ? inventory.join("<br>") : "Пока пусто"}</p>
    `);
};

// ТОП
$("leaderboard").onclick = () => {
    show("♛ Топ игроков", `
        <p>Твои очки: ${score}</p>
        <p>Таблица рекордов появится после подключения общей базы игроков.</p>
    `);
};

save();
