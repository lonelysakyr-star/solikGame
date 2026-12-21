import os
from aiohttp import web
from telegram import Update, InlineKeyboardButton, InlineKeyboardMarkup, LabeledPrice
from telegram.ext import Application, CommandHandler, PreCheckoutQueryHandler, MessageHandler, ContextTypes, filters
from db import init_db, add_stars_purchase

BOT_TOKEN = os.environ["BOT_TOKEN"]
WEBAPP_URL = os.environ["WEBAPP_URL"]
PORT = int(os.getenv("PORT", "8080"))

async def start(update: Update, context: ContextTypes.DEFAULT_TYPE):
    keyboard = [[InlineKeyboardButton("🎮 Открыть Lucky Games", web_app={"url": WEBAPP_URL})]]
    await update.message.reply_text(
        "Добро пожаловать в Lucky Games!\nИграй за бесплатные игровые монеты и собирай косметические предметы.",
        reply_markup=InlineKeyboardMarkup(keyboard)
    )

async def shop(update: Update, context: ContextTypes.DEFAULT_TYPE):
    # Stars продают только косметический предмет/VIP-оформление, не игровые ставки или шанс на выигрыш.
    await context.bot.send_invoice(
        chat_id=update.effective_chat.id,
        title="Неоновая тема",
        description="Косметическая тема оформления для Lucky Games.",
        payload="cosmetic_neon_theme",
        currency="XTR",
        prices=[LabeledPrice("Неоновая тема", 25)],
        provider_token=""
    )

async def precheckout(update: Update, context: ContextTypes.DEFAULT_TYPE):
    query = update.pre_checkout_query
    if query.invoice_payload != "cosmetic_neon_theme":
        await query.answer(ok=False, error_message="Неизвестный товар.")
        return
    await query.answer(ok=True)

async def successful_payment(update: Update, context: ContextTypes.DEFAULT_TYPE):
    payment = update.message.successful_payment
    if payment.invoice_payload == "cosmetic_neon_theme":
        add_stars_purchase(update.effective_user.id, "neon_theme")
        await update.message.reply_text("⭐ Спасибо! Неоновая тема добавлена в твой профиль.")

async def health(request):
    return web.json_response({"ok": True, "app": "Lucky Games"})

async def main():
    init_db()
    application = Application.builder().token(BOT_TOKEN).build()
    application.add_handler(CommandHandler("start", start))
    application.add_handler(CommandHandler("shop", shop))
    application.add_handler(PreCheckoutQueryHandler(precheckout))
    application.add_handler(MessageHandler(filters.SUCCESSFUL_PAYMENT, successful_payment))
    await application.initialize()
    await application.start()
    await application.updater.start_polling()

    app = web.Application()
    app.router.add_get("/health", health)
    runner = web.AppRunner(app)
    await runner.setup()
    site = web.TCPSite(runner, "0.0.0.0", PORT)
    await site.start()
    print(f"Health server running on port {PORT}")
    # Keep process alive while polling and HTTP server run.
    import asyncio
    await asyncio.Event().wait()

if __name__ == "__main__":
    import asyncio
    asyncio.run(main())
