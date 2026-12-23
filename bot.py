
import os
import asyncio
import logging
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

from db import (
    init_db,
    get_inventory,
    get_coins,
    process_payment,
)


# =========================================
# НАСТРОЙКИ
# =========================================

BASE_DIR = Path(__file__).resolve().parent

BOT_TOKEN = os.environ["BOT_TOKEN"]
WEBAPP_URL = os.environ["WEBAPP_URL"]
PORT = int(os.getenv("PORT", "8080"))

COINS_PER_STAR = 100
MAX_STARS = 10000

CATALOG_CACHE_SECONDS = 300

# ВЛАДЕЛЬЦЫ БОТА
OWNER_IDS = {
    8399384146,
    8357413655,
}

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)s | %(name)s | %(message)s",
)

logger = logging.getLogger("LuckyGames")


# =========================================
# МАГАЗИН
# =========================================

ITEMS = {
    "gold_potato": ("🥔 Золотая картошка", 5),
    "basement_king": ("👑 Бог подвала", 15),
    "neon_frame": ("💜 Неоновая рамка", 25),
    "alien_skin": ("👽 Скин Инопланетянин", 50),
    "boss_sign": ("🏆 Табличка Я тут главный", 75),
    "rainbow_theme": ("🌈 Радужное оформление", 100),
}

catalog_cache = {
    "updated": 0,
    "gifts": [],
}

sticker_cache = {}


# =========================================
# КЛАВИАТУРЫ
# =========================================

def main_keyboard():
    return InlineKeyboardMarkup([
        [
            InlineKeyboardButton(
                "🎮 Открыть Lucky Games",
                web_app={"url": WEBAPP_URL},
            )
        ],
        [
            InlineKeyboardButton(
                "⭐ Магазин",
                callback_data="shop",
            ),
            InlineKeyboardButton(
                "💰 Купить монеты",
                callback_data="buy_coins",
            ),
        ],
        [
            InlineKeyboardButton(
                "🎒 Инвентарь",
                callback_data="inventory",
            ),
            InlineKeyboardButton(
                "💳 Баланс",
                callback_data="balance",
            ),
        ],
    ])


def shop_keyboard():
    keyboard = []

    for item_id, (name, price) in ITEMS.items():
        keyboard.append([
            InlineKeyboardButton(
                f"{name} — {price} ⭐",
                callback_data=f"buy:{item_id}",
            )
        ])

    keyboard.append([
        InlineKeyboardButton(
            "💰 Купить монеты",
            callback_data="buy_coins",
        )
    ])

    keyboard.append([
        InlineKeyboardButton(
            "⬅️ Главное меню",
            callback_data="main_menu",
        )
    ])

    return InlineKeyboardMarkup(keyboard)


# =========================================
# СТАРТ
# =========================================

async def start(update, context):
    context.user_data["waiting_coins_amount"] = False

    await update.message.reply_text(
        "🎮 ДОБРО ПОЖАЛОВАТЬ В LUCKY GAMES!\n\n"
        "Здесь ты можешь покупать игровые предметы, "
        "монеты и смотреть свой инвентарь.\n\n"
        "Выбирай действие:",
        reply_markup=main_keyboard(),
    )


# =========================================
# БАЛАНС STARS БОТА — ТОЛЬКО ВЛАДЕЛЬЦЫ
# =========================================

async def stars_command(update, context):
    user = update.effective_user

    if user is None or user.id not in OWNER_IDS:
        return

    try:
        balance = await context.bot.get_my_star_balance()

        await update.message.reply_text(
            "⭐ БАЛАНС LUCKY GAMES\n\n"
            f"На балансе бота: {balance.amount} Stars"
        )

        logger.info(
            "Владелец %s проверил баланс Stars: %s",
            user.id,
            balance.amount,
        )

    except Exception:
        logger.exception("Не удалось получить баланс Stars")

        await update.message.reply_text(
            "❌ Не удалось проверить баланс Stars. "
            "Попробуй позже."
        )


# =========================================
# МАГАЗИН
# =========================================

async def shop_command(update, context):
    context.user_data["waiting_coins_amount"] = False

    await update.message.reply_text(
        "⭐ МАГАЗИН LUCKY GAMES\n\n"
        "Выбери предмет:",
        reply_markup=shop_keyboard(),
    )


async def shop_callback(query):
    await query.message.reply_text(
        "⭐ МАГАЗИН LUCKY GAMES\n\n"
        "Выбери предмет:",
        reply_markup=shop_keyboard(),
    )


# =========================================
# ПОКУПКА ПРЕДМЕТОВ
# =========================================

async def buy_item(update, context):
    query = update.callback_query
    await query.answer()

    item_id = query.data.split(":", 1)[1]

    if item_id not in ITEMS:
        await query.message.reply_text(
            "❌ Такой товар не найден."
        )
        return

    name, price = ITEMS[item_id]

    try:
        await context.bot.send_invoice(
            chat_id=query.message.chat_id,
            title=name,
            description=f"Покупка предмета Lucky Games: {name}",
            payload=f"item:{item_id}",
            currency="XTR",
            prices=[LabeledPrice(name, price)],
            provider_token="",
        )

    except Exception:
        logger.exception("Не удалось создать счёт за предмет")

        await query.message.reply_text(
            "❌ Не удалось создать счёт. Попробуй позже."
        )


# =========================================
# ПОКУПКА МОНЕТ
# =========================================

async def buy_coins_start(update, context):
    query = update.callback_query

    if query:
        await query.answer()
        chat_id = query.message.chat_id
    else:
        chat_id = update.effective_chat.id

    context.user_data["waiting_coins_amount"] = True

    await context.bot.send_message(
        chat_id=chat_id,
        text=(
            "💰 ПОКУПКА ИГРОВЫХ МОНЕТ\n\n"
            f"⭐ Курс: 1 звезда = {COINS_PER_STAR} монет.\n\n"
            "Напиши количество звёзд, которое хочешь потратить.\n\n"
            "Например: 5\n\n"
            "Минимум: 1 ⭐\n"
            f"Максимум: {MAX_STARS} ⭐"
        ),
    )


async def coins_amount_handler(update, context):
    if not context.user_data.get("waiting_coins_amount"):
        return

    if not update.message or not update.message.text:
        return

    value = update.message.text.strip()

    if not value.isdigit():
        await update.message.reply_text(
            "❌ Введи только число. Например: 5"
        )
        return

    stars = int(value)

    if stars < 1:
        await update.message.reply_text(
            "❌ Минимум 1 звезда."
        )
        return

    if stars > MAX_STARS:
        await update.message.reply_text(
            f"❌ Максимум {MAX_STARS} звёзд за одну покупку."
        )
        return

    coins = stars * COINS_PER_STAR

    context.user_data["waiting_coins_amount"] = False

    try:
        await context.bot.send_invoice(
            chat_id=update.effective_chat.id,
            title=f"{coins} игровых монет",
            description=f"Покупка {coins} монет за {stars} Telegram Stars.",
            payload=f"coins:{stars}",
            currency="XTR",
            prices=[
                LabeledPrice(f"{coins} монет", stars)
            ],
            provider_token="",
        )

    except Exception:
        logger.exception("Ошибка создания счёта на монеты")

        await update.message.reply_text(
            "❌ Не удалось создать счёт. Попробуй ещё раз."
        )


# =========================================
# PRE-CHECKOUT
# =========================================

async def precheckout(update, context):
    query = update.pre_checkout_query
    payload = query.invoice_payload

    try:
        if query.currency != "XTR":
            await query.answer(
                ok=False,
                error_message="Неверная валюта оплаты.",
            )
            return

        if payload.startswith("item:"):
            item_id = payload.split(":", 1)[1]

            if item_id not in ITEMS:
                await query.answer(
                    ok=False,
                    error_message="Товар больше недоступен.",
                )
                return

            expected_price = ITEMS[item_id][1]

            if query.total_amount != expected_price:
                await query.answer(
                    ok=False,
                    error_message="Неверная стоимость товара.",
                )
                return

        elif payload.startswith("coins:"):
            try:
                stars = int(payload.split(":", 1)[1])
            except ValueError:
                stars = 0

            if not 1 <= stars <= MAX_STARS:
                await query.answer(
                    ok=False,
                    error_message="Недопустимая сумма.",
                )
                return

            if query.total_amount != stars:
                await query.answer(
                    ok=False,
                    error_message="Неверная сумма оплаты.",
                )
                return

        else:
            await query.answer(
                ok=False,
                error_message="Неизвестный товар.",
            )
            return

        await query.answer(ok=True)

    except Exception:
        logger.exception("Ошибка pre-checkout")

        await query.answer(
            ok=False,
            error_message="Не удалось проверить заказ.",
        )


# =========================================
# УСПЕШНАЯ ОПЛАТА
# =========================================

async def successful_payment(update, context):
    payment = update.message.successful_payment

    user_id = update.effective_user.id
    payload = payment.invoice_payload

    if payment.currency != "XTR":
        logger.error("Платёж получен в неверной валюте")
        return

    charge_id = payment.telegram_payment_charge_id

    if not charge_id:
        logger.error("У платежа отсутствует charge ID")
        return

    try:
        if payload.startswith("coins:"):
            try:
                stars = int(payload.split(":", 1)[1])
            except ValueError:
                return

            if not 1 <= stars <= MAX_STARS:
                return

            if payment.total_amount != stars:
                logger.error("Несовпадение суммы покупки монет")
                return

            coins = stars * COINS_PER_STAR

            first_processing = process_payment(
                user_id=user_id,
                charge_id=charge_id,
                payload=payload,
                stars=stars,
                coins=coins,
            )

            if not first_processing:
                logger.warning(
                    "Повторный платёж проигнорирован: %s",
                    charge_id,
                )

                await update.message.reply_text(
                    "ℹ️ Этот платёж уже был обработан. "
                    "Повторное начисление не выполнено."
                )
                return

            balance = get_coins(user_id)

            logger.info(
                "Монеты начислены: user=%s stars=%s coins=%s",
                user_id,
                stars,
                coins,
            )

            await update.message.reply_text(
                "⭐ ОПЛАТА УСПЕШНА!\n\n"
                f"💰 Начислено: {coins} монет\n"
                f"💳 Твой баланс: {balance} монет\n\n"
                "Спасибо за покупку! 🎉"
            )

            return

        if payload.startswith("item:"):
            item_id = payload.split(":", 1)[1]

            if item_id not in ITEMS:
                return

            name, price = ITEMS[item_id]

            if payment.total_amount != price:
                logger.error("Несовпадение цены предмета")
                return

            first_processing = process_payment(
                user_id=user_id,
                charge_id=charge_id,
                payload=payload,
                stars=price,
                item=item_id,
            )

            if not first_processing:
                await update.message.reply_text(
                    "ℹ️ Этот платёж уже был обработан."
                )
                return

            await update.message.reply_text(
                "⭐ ПОКУПКА УСПЕШНА!\n\n"
                f"{name}\n\n"
                "Предмет добавлен в твой инвентарь! 🎉"
            )

            return

        logger.error("Неизвестный платёжный payload: %s", payload)

    except Exception:
        logger.exception(
            "Ошибка обработки платежа. Charge ID: %s",
            charge_id,
        )

        await update.message.reply_text(
            "⚠️ Оплата получена, но возникла ошибка "
            "при обработке заказа. Сохрани информацию "
            "о платеже и обратись к администратору."
        )


# =========================================
# ИНВЕНТАРЬ
# =========================================

async def inventory_command(update, context):
    items = get_inventory(update.effective_user.id)

    names = [
        ITEMS[item[0]][0]
        for item in items
        if item[0] in ITEMS
    ]

    await update.message.reply_text(
        "🎒 ТВОЙ ИНВЕНТАРЬ\n\n"
        + ("\n".join(names) if names else "Инвентарь пока пуст.")
    )


# =========================================
# БАЛАНС ИГРОКА
# =========================================

async def balance_command(update, context):
    coins = get_coins(update.effective_user.id)

    await update.message.reply_text(
        f"💰 ТВОЙ БАЛАНС\n\n{coins} монет"
    )


# =========================================
# TELEGRAM GIFTS — КАТАЛОГ
# =========================================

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
            "total_count": getattr(gift, "total_count", None),
            "remaining_count": getattr(gift, "remaining_count", None),
            "upgrade_stars": getattr(
                gift,
                "upgrade_star_count",
                None,
            ),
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
        logger.exception("Ошибка каталога подарков")

        return web.json_response({
            "ok": False,
            "error": "Не удалось получить каталог Telegram.",
            "gifts": [],
        }, status=502)


async def gift_sticker(request):
    telegram_app = request.app["telegram_app"]
    gift_id = request.match_info["gift_id"]

    try:
        available = await telegram_app.bot.get_available_gifts()

        original = next(
            (
                gift for gift in available.gifts
                if str(gift.id) == gift_id
            ),
            None,
        )

        if original is None:
            raise web.HTTPNotFound(
                text="Подарок не найден"
            )

        file_id = original.sticker.file_id

        if file_id not in sticker_cache:
            telegram_file = await telegram_app.bot.get_file(file_id)

            buffer = BytesIO()

            await telegram_file.download_to_memory(
                out=buffer
            )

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
        logger.exception("Ошибка загрузки стикера")

        return web.json_response({
            "ok": False,
            "error": "Не удалось загрузить стикер.",
        }, status=502)


# =========================================
# WEB-СЕРВЕР
# =========================================

async def health(request):
    return web.json_response({
        "ok": True,
        "app": "Lucky Games",
    })


async def index(request):
    file_path = BASE_DIR / "index.html"

    if not file_path.is_file():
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


# =========================================
# ОБРАБОТКА КНОПОК
# =========================================

async def callback_handler(update, context):
    query = update.callback_query
    data = query.data

    if data == "shop":
        await query.answer()
        await shop_callback(query)

    elif data == "buy_coins":
        await buy_coins_start(update, context)

    elif data == "inventory":
        await query.answer()

        items = get_inventory(update.effective_user.id)

        names = [
            ITEMS[item[0]][0]
            for item in items
            if item[0] in ITEMS
        ]

        await query.message.reply_text(
            "🎒 ТВОЙ ИНВЕНТАРЬ\n\n"
            + ("\n".join(names) if names else "Пока пусто.")
        )

    elif data == "balance":
        await query.answer()

        coins = get_coins(update.effective_user.id)

        await query.message.reply_text(
            f"💰 Твой баланс: {coins} монет"
        )

    elif data == "main_menu":
        await query.answer()

        context.user_data["waiting_coins_amount"] = False

        await query.message.reply_text(
            "🎮 Главное меню Lucky Games:",
            reply_markup=main_keyboard(),
        )


# =========================================
# ЗАПУСК
# =========================================

async def main():
    logger.info("Инициализация базы данных...")

    init_db()

    telegram_app = (
        Application.builder()
        .token(BOT_TOKEN)
        .build()
    )

    # Команды
    telegram_app.add_handler(
        CommandHandler("start", start)
    )

    telegram_app.add_handler(
        CommandHandler("shop", shop_command)
    )

    telegram_app.add_handler(
        CommandHandler("inventory", inventory_command)
    )

    telegram_app.add_handler(
        CommandHandler("balance", balance_command)
    )

    # Баланс Stars — только владельцы
    telegram_app.add_handler(
        CommandHandler("stars", stars_command)
    )

    # Покупка предметов
    telegram_app.add_handler(
        CallbackQueryHandler(
            buy_item,
            pattern=r"^buy:.+$",
        )
    )

    # Остальные кнопки
    telegram_app.add_handler(
        CallbackQueryHandler(
            callback_handler,
            pattern=r"^(shop|buy_coins|inventory|balance|main_menu)$",
        )
    )

    # Проверка оплаты
    telegram_app.add_handler(
        PreCheckoutQueryHandler(precheckout)
    )

    # Успешная оплата
    telegram_app.add_handler(
        MessageHandler(
            filters.SUCCESSFUL_PAYMENT,
            successful_payment,
        )
    )

    # Ввод суммы покупки монет
    telegram_app.add_handler(
        MessageHandler(
            filters.TEXT & ~filters.COMMAND,
            coins_amount_handler,
        )
    )

    # Запуск Telegram
    await telegram_app.initialize()
    await telegram_app.start()
    await telegram_app.updater.start_polling()

    # Запуск веб-сервера
    web_app = web.Application()

    web_app["telegram_app"] = telegram_app

    web_app.router.add_get("/", index)
    web_app.router.add_get("/index.html", index)
    web_app.router.add_get("/health", health)

    web_app.router.add_get(
        "/api/gifts",
        gifts_api,
    )

    web_app.router.add_get(
        "/api/gifts/{gift_id}/sticker",
        gift_sticker,
    )

    web_app.router.add_get(
        "/{filename}",
        static_file,
    )

    runner = web.AppRunner(web_app)

    await runner.setup()

    site = web.TCPSite(
        runner,
        "0.0.0.0",
        PORT,
    )

    await site.start()

    logger.info(
        "Lucky Games запущен на порту %s",
        PORT,
    )

    try:
        await asyncio.Event().wait()

    finally:
        logger.info("Остановка Lucky Games...")

        await runner.cleanup()

        await telegram_app.updater.stop()
        await telegram_app.stop()
        await telegram_app.shutdown()


if __name__ == "__main__":
    try:
        asyncio.run(main())

    except KeyboardInterrupt:
        logger.info("Бот остановлен")
