
import os
import asyncio
from aiohttp import web
from telegram import (
    Update, InlineKeyboardButton,
    InlineKeyboardMarkup, LabeledPrice
)
from telegram.ext import (
    Application, CommandHandler,
    PreCheckoutQueryHandler,
    MessageHandler, ContextTypes, filters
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


async def start(update: Update, context: ContextTypes.DEFAULT_TYPE):
    keyboard = [[
        InlineKeyboardButton(
            "🎮 Открыть Lucky Games",
            web_app={"url": WEBAPP_URL}
        )
    ], [
        InlineKeyboardButton("⭐ Магазин", callback_data="shop")
    ]]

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


async def precheckout(update: Update, context: ContextTypes.DEFAULT_TYPE):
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

    if payment.currency != "XTR" or payment.total_amount != price:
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


async def health(request):
    return web.json_response({"ok": True, "app": "Lucky Games"})


async def main():
    init_db()

    application = Application.builder().token(BOT_TOKEN).build()

    application.add_handler(CommandHandler("start", start))
    application.add_handler(CommandHandler("shop", shop))
    application.add_handler(CommandHandler("inventory", inventory))
    application.add_handler(
        PreCheckoutQueryHandler(precheckout)
    )
    application.add_handler(
        MessageHandler(filters.SUCCESSFUL_PAYMENT, successful_payment)
    )
    application.add_handler(
        __import__("telegram.ext", fromlist=["CallbackQueryHandler"])
        .CallbackQueryHandler(buy_item, pattern=r"^buy:")
    )

    await application.initialize()
    await application.start()
    await application.updater.start_polling()

    app = web.Application()
    app.router.add_get("/health", health)

    runner = web.AppRunner(app)
    await runner.setup()

    site = web.TCPSite(runner, "0.0.0.0", PORT)
    await site.start()

    await asyncio.Event().wait()


if __name__ == "__main__":
    asyncio.run(main())

