
import os
import asyncio
import mimetypes
import time

from aiohttp import web
from telegram import (
    Update,
    InlineKeyboardButton,
    InlineKeyboardMarkup,
    LabeledPrice
)
from telegram.ext import (
    Application,
    CommandHandler,
    PreCheckoutQueryHandler,
    MessageHandler,
    CallbackQueryHandler,
    ContextTypes,
    filters
)

from db import init_db, add_stars_purchase, get_inventory


BOT_TOKEN = os.environ["BOT_TOKEN"]
WEBAPP_URL = os.environ["WEBAPP_URL"]
PORT = int(os.getenv("PORT", "8080"))

ITEMS = {
    "gold_potato": ("🥔 Золотая картошка", 5),
    "basement_king": ("👑 Бог подвала", 15),
    "neon_frame": ("💜 Неоновая рамка", 25),
    "alien_skin": ("👽 Скин Инопланетянин", 50),
    "boss_sign": ("🏆 Табличка Я тут главный", 75),
    "rainbow_theme": ("🌈 Радужное оформление", 100),
}

GIFTS_CACHE = {
    "data": None,
    "time": 0
}

STICKER_CACHE = {}
GIFTS_CACHE_SECONDS = 300


# -----------------------------
# TELEGRAM BOT
# -----------------------------

async def start(update: Update, context: ContextTypes.DEFAULT_TYPE):
    keyboard = [
        [
            InlineKeyboardButton(
                "🎮 Открыть Lucky Games",
                web_app={"url": WEBAPP_URL}
            )
        ],
        [
            InlineKeyboardButton(
                "⭐ Магазин",
                callback_data="shop"
            )
        ]
    ]

    await update.message.reply_text(
        "Добро пожаловать в Lucky Games!",
        reply_markup=InlineKeyboardMarkup(keyboard)
    )


async def shop(update: Update, context: ContextTypes.DEFAULT_TYPE):
    keyboard = []

    for item_id, (name, price) in ITEMS.items():
        keyboard.append([
            InlineKeyboardButton(
                f"{name} — {price} ⭐",
                callback_data=f"buy:{item_id}"
            )
        ])

    await update.message.reply_text(
        "⭐ МАГАЗИН LUCKY GAMES\n\nВыбери предмет:",
        reply_markup=InlineKeyboardMarkup(keyboard)
    )


async def buy_item(update: Update, context: ContextTypes.DEFAULT_TYPE):
    query = update.callback_query
    await query.answer()

    item_id = query.data.replace("buy:", "", 1)

    if item_id not in ITEMS:
        return

    name, price = ITEMS[item_id]

    await context.bot.send_invoice(
        chat_id=query.message.chat_id,
        title=name,
        description=f"Косметический предмет для Lucky Games: {name}",
        payload=f"item:{item_id}",
        currency="XTR",
        prices=[LabeledPrice(name, price)],
        provider_token=""
    )


async def precheckout(
    update: Update,
    context: ContextTypes.DEFAULT_TYPE
):
    query = update.pre_checkout_query
    payload = query.invoice_payload

    if not payload.startswith("item:"):
        await query.answer(
            ok=False,
            error_message="Неизвестный товар."
        )
        return

    item_id = payload.split(":", 1)[1]

    if item_id not in ITEMS:
        await query.answer(
            ok=False,
            error_message="Товар больше не доступен."
        )
        return

    await query.answer(ok=True)


async def successful_payment(
    update: Update,
    context: ContextTypes.DEFAULT_TYPE
):
    payment = update.message.successful_payment
    payload = payment.invoice_payload

    if not payload.startswith("item:"):
        return

    item_id = payload.split(":", 1)[1]

    if item_id not in ITEMS:
        return

    name, price = ITEMS[item_id]

    if payment.currency != "XTR":
        return

    if payment.total_amount != price:
        return

    add_stars_purchase(
        update.effective_user.id,
        item_id
    )

    await update.message.reply_text(
        f"⭐ Покупка успешна!\n\n"
        f"{name} добавлен в твой профиль."
    )


async def inventory(update: Update, context: ContextTypes.DEFAULT_TYPE):
    items = get_inventory(update.effective_user.id)

    if not items:
        await update.message.reply_text(
            "Твой инвентарь пока пуст."
        )
        return

    names = [
        ITEMS[item[0]][0]
        for item in items
        if item[0] in ITEMS
    ]

    await update.message.reply_text(
        "🎒 ТВОЙ ИНВЕНТАРЬ\n\n" + "\n".join(names)
    )


# -----------------------------
# TELEGRAM GIFTS API
# -----------------------------

async def load_gifts(bot):
    now = time.time()

    if (
        GIFTS_CACHE["data"] is not None
        and now - GIFTS_CACHE["time"] < GIFTS_CACHE_SECONDS
    ):
        return GIFTS_CACHE["data"]

    result = await bot.get_available_gifts()

    gifts = []

    for gift in result.gifts:
        sticker = gift.sticker

        gifts.append({
            "id": gift.id,
            "name": f"Telegram Gift {gift.id}",
            "stars": gift.star_count,
            "coins": gift.star_count,
            "emoji": sticker.emoji,
            "sticker_type": (
                "video" if sticker.is_video
                else "animated" if sticker.is_animated
                else "static"
            ),
            "sticker_url": (
                "/api/gift-sticker?file_id=" + gift.id
            ),
            "upgrade_stars": gift.upgrade_star_count,
            "total_count": gift.total_count,
            "remaining_count": gift.remaining_count
        })

    data = {
        "ok": True,
        "source": "Telegram Bot API",
        "catalog_scope": "Gifts available to this bot",
        "price_rule": "1 Star = 1 Lucky Games coin",
        "count": len(gifts),
        "gifts": gifts
    }

    GIFTS_CACHE["data"] = data
    GIFTS_CACHE["time"] = now

    return data


async def gifts_api(request):
    try:
        bot = request.app["telegram_bot"]
        data = await load_gifts(bot)

        return web.json_response(data)

    except Exception as error:
        print("GIFTS API ERROR:", repr(error))

        return web.json_response({
            "ok": False,
            "error": "Не удалось загрузить подарки Telegram."
        }, status=502)


# -----------------------------
# GIFT STICKER FILE API
# -----------------------------

async def gift_sticker_api(request):
    gift_id = request.query.get("file_id", "")

    if not gift_id:
        return web.json_response({
            "ok": False,
            "error": "Не указан file_id."
        }, status=400)

    bot = request.app["telegram_bot"]

    try:
        data = await load_gifts(bot)

        gift = next(
            (
                item for item in data["gifts"]
                if item["id"] == gift_id
            ),
            None
        )

        if gift is None:
            return web.json_response({
                "ok": False,
                "error": "Подарок не найден."
            }, status=404)

        # Получаем оригинальный file_id из Telegram повторно
        telegram_gifts = await bot.get_available_gifts()

        original = next(
            (
                item for item in telegram_gifts.gifts
                if item.id == gift_id
            ),
            None
        )

        if original is None:
            return web.json_response({
                "ok": False,
                "error": "Стикер не найден."
            }, status=404)

        file_id = original.sticker.file_id

        if file_id in STICKER_CACHE:
            body, content_type = STICKER_CACHE[file_id]

            return web.Response(
                body=body,
                content_type=content_type,
                headers={
                    "Cache-Control": "public, max-age=3600"
                }
            )

        telegram_file = await bot.get_file(file_id)

        file_bytes = await telegram_file.download_as_bytearray()

        filename = telegram_file.file_path or ""
        content_type = (
            mimetypes.guess_type(filename)[0]
            or "application/octet-stream"
        )

        body = bytes(file_bytes)

        STICKER_CACHE[file_id] = (
            body,
            content_type
        )

        return web.Response(
            body=body,
            content_type=content_type,
            headers={
                "Cache-Control": "public, max-age=3600"
            }
        )

    except Exception as error:
        print("STICKER API ERROR:", repr(error))

        return web.json_response({
            "ok": False,
            "error": "Не удалось загрузить стикер."
        }, status=502)


# -----------------------------
# HEALTH CHECK
# -----------------------------

async def health(request):
    return web.json_response({
        "ok": True,
        "app": "Lucky Games"
    })


# -----------------------------
# SERVER
# -----------------------------

async def main():
    init_db()

    application = (
        Application.builder()
        .token(BOT_TOKEN)
        .build()
    )

    application.add_handler(
        CommandHandler("start", start)
    )

    application.add_handler(
        CommandHandler("shop", shop)
    )

    application.add_handler(
        CommandHandler("inventory", inventory)
    )

    application.add_handler(
        PreCheckoutQueryHandler(precheckout)
    )

    application.add_handler(
        MessageHandler(
            filters.SUCCESSFUL_PAYMENT,
            successful_payment
        )
    )

    application.add_handler(
        CallbackQueryHandler(
            buy_item,
            pattern=r"^buy:"
        )
    )

    await application.initialize()
    await application.start()
    await application.updater.start_polling()

    app = web.Application()

    app["telegram_bot"] = application.bot

    app.router.add_get(
        "/health",
        health
    )

    app.router.add_get(
        "/api/gifts",
        gifts_api
    )

    app.router.add_get(
        "/api/gift-sticker",
        gift_sticker_api
    )

    runner = web.AppRunner(app)
    await runner.setup()

    site = web.TCPSite(
        runner,
        "0.0.0.0",
        PORT
    )

    await site.start()

    print("Lucky Games server started!")

    await asyncio.Event().wait()


if __name__ == "__main__":
    asyncio.run(main())
