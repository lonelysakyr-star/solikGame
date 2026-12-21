import sqlite3
from pathlib import Path

DB_PATH = Path(__file__).with_name("lucky_games.sqlite3")


def init_db():
    with sqlite3.connect(DB_PATH) as con:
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


def add_stars_purchase(user_id: int, item: str):
    with sqlite3.connect(DB_PATH) as con:
        con.execute(
            "INSERT INTO purchases (telegram_user_id, item) VALUES (?, ?)",
            (user_id, item)
        )

        con.execute(
            """INSERT OR IGNORE INTO inventory
            (telegram_user_id, item) VALUES (?, ?)""",
            (user_id, item)
        )


def get_inventory(user_id: int):
    with sqlite3.connect(DB_PATH) as con:
        return con.execute(
            "SELECT item FROM inventory WHERE telegram_user_id = ?",
            (user_id,)
        ).fetchall()
