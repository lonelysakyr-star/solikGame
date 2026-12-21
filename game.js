const tg = window.Telegram.WebApp;
tg.ready();
tg.expand();

let coins = Number(localStorage.getItem("solik_coins")) || 0;

function updateCoins() {
    localStorage.setItem("solik_coins", coins);
    const balance = document.getElementById("balance");
    if (balance) balance.textContent = coins;
}

async function buyCoins(amount, stars) {
    alert("Покупка " + amount + " монет за " + stars + " ⭐");

    // Покупку через Stars подключим через Telegram Bot API
}

window.buyCoins = buyCoins;

updateCoins();
