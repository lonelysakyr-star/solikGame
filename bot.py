import os
import asyncio
import mimetypes
from io import BytesIO
from pathlib import Path
from time import monotonic

from aiohttp import web

from telegram import (
    Update,
    InlineKeyboardButton,
    InlineKeyboardMarkup,
    LabeledPrice,
)
from telegram.ext import (
    Application,
    CommandHandler,
    CallbackQueryHandler,
    PreCheckoutQueryHandler,
    MessageHandler,
    ContextTypes,
    filters,
)

from db import init_db, add_stars_purchase, get_inventory, get_coins, add_coins


# =====================================
# НАСТРОЙКИ
# =====================================

BASE_DIR = Path(__file__).resolve().parent

BOT_TOKEN = os.environ["BOT_TOKEN"]
WEBAPP_URL = os.environ["WEBAPP_URL"]
PORT = int(os.getenv("PORT", "8080"))

CATALOG_CACHE_SECONDS = 300

catalog_cache = {
    "updated": 0,
    "gifts": [],
}

sticker_cache = {}


# =====================================
# МАГАЗИН TELEGRAM STARS
# =====================================

ITEMS = {
    "gold_potato": ("🥔 Золотая картошка", 5),
    "basement_king": ("👑 Бог подвала", 15),
    "neon_frame": ("💜 Неоновая рамка", 25),
    "alien_skin": ("👽 Скин Инопланетянин", 50),
    "boss_sign": ("🏆 Табличка Я тут главный", 75),
    "rainbow_theme": ("🌈 Радужное оформление", 100),
}

# 1 звезда = 100 монет
COINS_PER_STAR = 100


# =====================================
# TELEGRAM BOT
# =====================================

async def start(update: Update, context: ContextTypes.DEFAULT_TYPE):
    keyboard = [
        [
            InlineKeyboardButton(
                "🎮 Открыть Lucky Games",
                web_app={"url": WEBAPP_URL},
            )
        ],
        [
            InlineKeyboardButton("⭐ Магазин", callback_data="shop"),
            InlineKeyboardButton("💰 Купить монеты", callback_data="buy_coins"),
        ],
    ]

    await update.message.reply_text(
        "Добро пожаловать в Lucky Games!",
        reply_markup=InlineKeyboardMarkup(keyboard),
    )


async def shop(update: Update, context: ContextTypes.DEFAULT_TYPE):
    keyboard = []

    for item_id, (name, price) in ITEMS.items():
        keyboard.append([
            InlineKeyboardButton(
                f"{name} — {price} ⭐",
                callback_data=f"buy:{item_id}",
            )
        ])

    keyboard.append([
        InlineKeyboardButton("💰 Купить монеты", callback_data="buy_coins")
    ])

    await update.message.reply_text(
        "⭐ МАГАЗИН LUCKY GAMES\n\nВыбери предмет:",
        reply_markup=InlineKeyboardMarkup(keyboard),
    )


async def shop_from_callback(query):
    keyboard = []

    for item_id, (name, price) in ITEMS.items():
        keyboard.append([
            InlineKeyboardButton(
                f"{name} — {price} ⭐",
                callback_data=f"buy:{item_id}",
            )
        ])

    keyboard.append([
        InlineKeyboardButton("💰 Купить монеты", callback_data="buy_coins")
    ])

    await query.message.reply_text(
        "⭐ МАГАЗИН LUCKY GAMES\n\nВыбери предмет:",
        reply_markup=InlineKeyboardMarkup(keyboard),
    )


async def buy_item(update: Update, context: ContextTypes.DEFAULT_TYPE):
    query = update.callback_query
    await query.answer()

    if query.data == "shop":
        await shop_from_callback(query)
        return

    if query.data == "buy_coins":
        await buy_coins_start(update, context)
        return

    item_id = query.data.replace("buy:", "", 1)

    if item_id not in ITEMS:
        return

    name, price = ITEMS[item_id]

    await context.bot.send_invoice(
        chat_id=query.message.chat_id,
        title=name,
        description=f"Косметический предмет Lucky Games: {name}",
        payload=f"item:{item_id}",
        currency="XTR",
        prices=[LabeledPrice(name, price)],
        provider_token="",
    )


async def buy_coins_start(update: Update, context: ContextTypes.DEFAULT_TYPE):
    query = update.callback_query
    if query:
        await query.answer()

    context.user_data["waiting_coins_amount"] = True

    text = (
        "💰 Покупка монет\n\n"
        f"Курс: 1⭐ = {COINS_PER_STAR} монет\n\n"
        "Напиши, сколько звёзд хочешь потратить (только число, минимум 1):"
    )

    if query:
        await query.message.reply_text(text)
    else:
        await update.message.reply_text(text)


async def coins_amount_handler(update: Update, context: ContextTypes.DEFAULT_TYPE):
    if not context.user_data.get("waiting_coins_amount"):
        return

    text = update.message.text.strip()

    if not text.isdigit():
        await update.message.reply_text("Нужно написать число. Например: 5")
        return

    stars = int(text)

    if stars < 1:
        await update.message.reply_text("Минимум 1 звезда.")
        return

    if stars > 10000:
        await update.message.reply_text("Слишком много. Максимум 10000 ⭐ за раз.")
        return

    context.user_data["waiting_coins_amount"] = False

    coins = stars * COINS_PER_STAR

    await context.bot.send_invoice(
        chat_id=update.effective_chat.id,
        title=f"{coins} игровых монет",
        description=f"Покупка {coins} монет за {stars}⭐",
        payload=f"coins:{stars}",
        currency="XTR",
        prices=[LabeledPrice(f"{coins} монет", stars)],
        provider_token="",
    )


async def precheckout(update: Update, context: ContextTypes.DEFAULT_TYPE):
    query = update.pre_checkout_query
    payload = query.invoice_payload

    if payload.startswith("item:"):
        item_id = payload.split(":", 1)[1]

        if item_id not in ITEMS:
            await query.answer(ok=False, error_message="Товар больше не доступен.")
            return

        expected_price = ITEMS[item_id][1]

        if query.currency != "XTR" or query.total_amount != expected_price:
            await query.answer(ok=False, error_message="Неверная стоимость.")
            return

        await query.answer(ok=True)
        return

    if payload.startswith("coins:"):
        try:
            stars = int(payload.split(":", 1)[1])
        except ValueError:
            await query.answer(ok=False, error_message="Ошибка.")
            return

        if query.currency != "XTR" or query.total_amount != stars:
            await query.answer(ok=False, error_message="Неверная сумма.")
            return

        await query.answer(ok=True)
        return

    await query.answer(ok=False, error_message="Неизвестный товар.")


async def successful_payment(update: Update, context: ContextTypes.DEFAULT_TYPE):
    payment = update.message.successful_payment
    payload = payment.invoice_payload

    if payload.startswith("item:"):
        item_id = payload.split(":", 1)[1]

        if item_id not in ITEMS:
            return

        name, price = ITEMS[item_id]

        if payment.currency != "XTR" or payment.total_amount != price:
            return

        add_stars_purchase(update.effective_user.id, item_id)

        await update.message.reply_text(
            f"⭐ Покупка успешна!\n\n{name} добавлен в твой профиль."
        )
        return

    if payload.startswith("coins:"):
        try:
            stars = int(payload.split(":", 1)[1])
        except ValueError:
            return

        if payment.currency != "XTR" or payment.total_amount != stars:
            return

        coins = stars * COINS_PER_STAR
        add_coins(update.effective_user.id, coins)

        balance = get_coins(update.effective_user.id)

        await update.message.reply_text(
            f"⭐ Покупка успешна!\n\n"
            f"Начислено: {coins} монет\n"
            f"Твой баланс: {balance} монет"
        )


async def inventory_command(update: Update, context: ContextTypes.DEFAULT_TYPE):
    items = get_inventory(update.effective_user.id)

    if not items:
        await update.message.reply_text("Твой инвентарь пока пуст.")
        return

    names = [
        ITEMS[item[0]][0]
        for item in items
        if item[0] in ITEMS
    ]

    await update.message.reply_text(
        "🎒 ТВОЙ ИНВЕНТАРЬ\n\n" + "\n".join(names)
    )


async def balance_command(update: Update, context: ContextTypes.DEFAULT_TYPE):
    coins = get_coins(update.effective_user.id)
    await update.message.reply_text(f"💰 Твой баланс: {coins} монет")


# =====================================
# КАТАЛОГ TELEGRAM GIFTS
# =====================================

def sticker_kind(sticker):
    if sticker.is_video:
        return "video"
    if sticker.is_animated:
        return "animated"
    return "static"


async def get_catalog(bot, force=False):
    now = monotonic()

    if (
        not force
        and catalog_cache["gifts"]
        and now - catalog_cache["updated"] < CATALOG_CACHE_SECONDS
    ):
        return catalog_cache["gifts"]

    gifts = await bot.get_available_gifts()

    result = []

    for gift in gifts.gifts:
        sticker = gift.sticker

        result.append({
            "id": str(gift.id),
            "name": "Подарок Telegram",
            "stars": int(gift.star_count),
            "emoji": sticker.emoji or "🎁",
            "total_count": gift.total_count,
            "remaining_count": gift.remaining_count,
            "upgrade_stars": gift.upgrade_star_count,
            "sticker_url": f"/api/gifts/{gift.id}/sticker",
            "sticker_type": sticker_kind(sticker),
        })

    catalog_cache["gifts"] = result
    catalog_cache["updated"] = now

    return result


async def gifts_api(request):
    telegram_app = request.app["telegram_app"]

    try:
        gifts = await get_catalog(telegram_app.bot)

        return web.json_response({
            "ok": True,
            "source": "Telegram Bot API",
            "catalog_scope": "Gifts available to this bot",
            "count": len(gifts),
            "gifts": gifts,
        })

    except Exception:
        return web.json_response({
            "ok": False,
            "error": "Не удалось получить каталог Telegram.",
            "gifts": [],
        }, status=502)


async def gift_sticker(request):
    telegram_app = request.app["telegram_app"]
    gift_id = request.match_info["gift_id"]

    try:
        gifts = await get_catalog(telegram_app.bot)

        gift = next(
            (item for item in gifts if item["id"] == gift_id),
            None,
        )

        if gift is None:
            raise web.HTTPNotFound(text="Подарок не найден")

        available = await telegram_app.bot.get_available_gifts()

        original = next(
            (item for item in available.gifts if str(item.id) == gift_id),
            None,
        )

        if original is None:
            raise web.HTTPNotFound(text="Подарок больше недоступен")

        file_id = original.sticker.file_id

        if file_id not in sticker_cache:
            telegram_file = await telegram_app.bot.get_file(file_id)

            buffer = BytesIO()
            await telegram_file.download_to_memory(out=buffer)
            buffer.seek(0)

            file_path = telegram_file.file_path or ""
            content_type = (
                mimetypes.guess_type(file_path)[0]
                or "application/octet-stream"
            )

            sticker_cache[file_id] = (
                buffer.getvalue(),
                content_type,
            )

        body, content_type = sticker_cache[file_id]

        return web.Response(
            body=body,
            content_type=content_type,
            headers={
                "Cache-Control": "public, max-age=3600",
                "X-Content-Type-Options": "nosniff",
            },
        )

    except web.HTTPException:
        raise

    except Exception:
        return web.json_response({
            "ok": False,
            "error": "Не удалось загрузить стикер.",
        }, status=502)


# =====================================
# WEB-СЕРВЕР
# =====================================

async def health(request):
    return web.json_response({
        "ok": True,
        "app": "Lucky Games",
    })


async def index(request):
    file_path = BASE_DIR / "index.html"

    if not file_path.exists():
        return web.Response(
            text="Не найден index.html",
            status=404,
        )

    return web.FileResponse(file_path)


async def static_file(request):
    filename = request.match_info["filename"]

    allowed_files = {
        "style.css",
        "game.js",
        "favicon.ico",
    }

    if filename not in allowed_files:
        raise web.HTTPNotFound()

    file_path = BASE_DIR / filename

    if not file_path.is_file():
        raise web.HTTPNotFound()

    return web.FileResponse(file_path)


# =====================================
# ЗАПУСК
# =====================================

async def main():
    init_db()

    telegram_app = (
        Application.builder()
        .token(BOT_TOKEN)
        .build()
    )

    telegram_app.add_handler(CommandHandler("start", start))
    telegram_app.add_handler(CommandHandler("shop", shop))
    telegram_app.add_handler(CommandHandler("inventory", inventory_command))
    telegram_app.add_handler(CommandHandler("balance", balance_command))

    telegram_app.add_handler(
        CallbackQueryHandler(
            buy_item,
            pattern=r"^(buy:|shop\( |buy_coins \))",
        )
    )

    telegram_app.add_handler(
        PreCheckoutQueryHandler(precheckout)
    )

    telegram_app.add_handler(
        MessageHandler(
            filters.SUCCESSFUL_PAYMENT,
            successful_payment,
        )
    )

    telegram_app.add_handler(
        MessageHandler(
            filters.TEXT & \~filters.COMMAND,
            coins_amount_handler,
        )
    )

    await telegram_app.initialize()
    await telegram_app.start()
    await telegram_app.updater.start_polling()

    web_app = web.Application()
    web_app["telegram_app"] = telegram_app

    web_app.router.add_get("/", index)
    web_app.router.add_get("/index.html", index)
    web_app.router.add_get("/health", health)

    web_app.router.add_get("/api/gifts", gifts_api)
    web_app.router.add_get(
        "/api/gifts/{gift_id}/sticker",
        gift_sticker,
    )

    web_app.router.add_get("/{filename}", static_file)

    runner = web.AppRunner(web_app)
    await runner.setup()

    site = web.TCPSite(
        runner,
        "0.0.0.0",
        PORT,
    )

    await site.start()

    print(f"Lucky Games запущен на порту {PORT}")

    try:
        await asyncio.Event().wait()
    finally:
        await runner.cleanup()
        await telegram_app.updater.stop()
        await telegram_app.stop()
        await telegram_app.shutdown()


if __name__ == "__main__":
    asyncio.run(main())
