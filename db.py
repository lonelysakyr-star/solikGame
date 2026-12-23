
import sqlite3
from pathlib import Path


DB_PATH = Path(__file__).with_name("lucky_games.sqlite3")


def connect():
    con = sqlite3.connect(DB_PATH, timeout=30)
    con.execute("PRAGMA foreign_keys = ON")
    return con


def init_db():
    with connect() as con:
        con.execute("""
            CREATE TABLE IF NOT EXISTS purchases (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                telegram_user_id INTEGER NOT NULL,
                item TEXT NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        """)

        con.execute("""
            CREATE TABLE IF NOT EXISTS inventory (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                telegram_user_id INTEGER NOT NULL,
                item TEXT NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                UNIQUE(telegram_user_id, item)
            )
        """)

        con.execute("""
            CREATE TABLE IF NOT EXISTS balances (
                telegram_user_id INTEGER PRIMARY KEY,
                coins INTEGER NOT NULL DEFAULT 0
            )
        """)

        # Реестр обработанных платежей.
        # Один Telegram payment charge ID может быть записан только один раз.
        con.execute("""
            CREATE TABLE IF NOT EXISTS processed_payments (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                telegram_user_id INTEGER NOT NULL,
                charge_id TEXT NOT NULL UNIQUE,
                payload TEXT NOT NULL,
                stars INTEGER NOT NULL,
                coins INTEGER NOT NULL DEFAULT 0,
                item TEXT,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        """)

        con.execute("""
            CREATE INDEX IF NOT EXISTS idx_inventory_user
            ON inventory(telegram_user_id)
        """)

        con.execute("""
            CREATE INDEX IF NOT EXISTS idx_purchases_user
            ON purchases(telegram_user_id)
        """)


def add_stars_purchase(user_id: int, item: str):
    with connect() as con:
        con.execute(
            """
            INSERT INTO purchases (telegram_user_id, item)
            VALUES (?, ?)
            """,
            (user_id, item)
        )

        con.execute(
            """
            INSERT OR IGNORE INTO inventory
            (telegram_user_id, item)
            VALUES (?, ?)
            """,
            (user_id, item)
        )


def get_inventory(user_id: int):
    with connect() as con:
        return con.execute(
            """
            SELECT item
            FROM inventory
            WHERE telegram_user_id = ?
            ORDER BY created_at DESC
            """,
            (user_id,)
        ).fetchall()


def get_coins(user_id: int) -> int:
    with connect() as con:
        row = con.execute(
            """
            SELECT coins
            FROM balances
            WHERE telegram_user_id = ?
            """,
            (user_id,)
        ).fetchone()

        return row[0] if row else 0


def add_coins(user_id: int, amount: int):
    if amount <= 0:
        raise ValueError("Количество монет должно быть больше нуля")

    with connect() as con:
        con.execute(
            """
            INSERT INTO balances (telegram_user_id, coins)
            VALUES (?, ?)
            ON CONFLICT(telegram_user_id)
            DO UPDATE SET coins = coins + excluded.coins
            """,
            (user_id, amount)
        )


def process_payment(
    user_id: int,
    charge_id: str,
    payload: str,
    stars: int,
    coins: int = 0,
    item: str = None,
):
    """
    Атомарная обработка Telegram-платежа.

    Возвращает:
    True  — платёж обработан впервые.
    False — такой платёж уже обрабатывался.
    """

    if not charge_id:
        raise ValueError("Отсутствует Telegram payment charge ID")

    if stars <= 0:
        raise ValueError("Некорректная сумма оплаты")

    if coins < 0:
        raise ValueError("Некорректное количество монет")

    if coins > 0 and item is not None:
        raise ValueError("Платёж не может одновременно выдавать монеты и предмет")

    with connect() as con:
        con.execute("BEGIN IMMEDIATE")

        cursor = con.execute(
            """
            INSERT OR IGNORE INTO processed_payments
            (telegram_user_id, charge_id, payload, stars, coins, item)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (
                user_id,
                charge_id,
                payload,
                stars,
                coins,
                item,
            )
        )

        # Платёж с таким ID уже был обработан.
        if cursor.rowcount == 0:
            return False

        if coins > 0:
            con.execute(
                """
                INSERT INTO balances (telegram_user_id, coins)
                VALUES (?, ?)
                ON CONFLICT(telegram_user_id)
                DO UPDATE SET coins = coins + excluded.coins
                """,
                (user_id, coins)
            )

        if item is not None:
            con.execute(
                """
                INSERT INTO purchases (telegram_user_id, item)
                VALUES (?, ?)
                """,
                (user_id, item)
            )

            con.execute(
                """
                INSERT OR IGNORE INTO inventory
                (telegram_user_id, item)
                VALUES (?, ?)
                """,
                (user_id, item)
            )

        return True


def get_payment_history(user_id: int):
    with connect() as con:
        return con.execute(
            """
            SELECT charge_id, payload, stars, coins, item, created_at
            FROM processed_payments
            WHERE telegram_user_id = ?
            ORDER BY created_at DESC
            """,
            (user_id,)
        ).fetchall()
