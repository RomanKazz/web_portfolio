import json
import os
import secrets
import sqlite3
from contextlib import closing, contextmanager
from pathlib import Path
from urllib.parse import urlencode

import click
import requests
from flask import Flask, redirect, request, send_from_directory, session
from jinja2.utils import htmlsafe_json_dumps

POINTS_PER_STAR = 100  # Existing records and older clients store points.

ROOT = Path(__file__).resolve().parent
app = Flask(__name__, static_folder=None)
callback = os.getenv("YANDEX_REDIRECT_URI", "http://127.0.0.1:8000/auth/yandex/callback")
app.config.update(
    SECRET_KEY=os.getenv("FLASK_SECRET_KEY") or secrets.token_hex(32),
    SESSION_COOKIE_SAMESITE="Lax",
    SESSION_COOKIE_SECURE=callback.startswith("https://"),
)
client_id = os.getenv("YANDEX_CLIENT_ID")
client_secret = os.getenv("YANDEX_CLIENT_SECRET")


def magic_prompt(message):
    session["magic_message"] = message
    return redirect("/magic")


@app.after_request
def private_pages(response):
    if request.path in ("/", "/index.html") or request.path.startswith(("/magic", "/auth/")):
        response.headers["Cache-Control"] = "no-store"
        response.headers["Referrer-Policy"] = "no-referrer"
    return response


@app.get("/magic")
def magic():
    info = auth_session()
    if info["authenticated"]:
        info["course"] = json.loads((ROOT / "templates/descent.json").read_text())
    if request.accept_mimetypes.best_match(["text/html", "application/json"]) == "application/json":
        return info
    state = f'<script type="application/json" id="magic-session">{htmlsafe_json_dumps(info)}</script>'
    html = (ROOT / "dist/index.html").read_text()
    return html.replace("</head>", state + "</head>", 1)


@app.get("/magic/level")
def level():
    if not session.get("user"):
        return {"error": "login_required"}, 401
    return send_from_directory(ROOT / "templates", "descent.json")


@contextmanager
def magic_db():
    path = Path(os.getenv("MAGIC_RECORD_DB", Path(app.instance_path) / "records.sqlite3"))
    path.parent.mkdir(parents=True, exist_ok=True)
    with closing(sqlite3.connect(path)) as db, db:
        db.execute("CREATE TABLE IF NOT EXISTS records (user_id TEXT PRIMARY KEY, score INTEGER NOT NULL)")
        db.execute("""CREATE TABLE IF NOT EXISTS magic_players (
                          user_id TEXT PRIMARY KEY,
                          display_name TEXT,
                          first_login TEXT NOT NULL,
                          last_login TEXT NOT NULL
                      )""")
        yield db


def account_best(user_id, score=None):
    with magic_db() as db:
        if score is not None:
            db.execute("""INSERT INTO records VALUES (?, ?) ON CONFLICT(user_id)
                          DO UPDATE SET score = MAX(records.score, excluded.score)""", (user_id, score))
        row = db.execute("SELECT score FROM records WHERE user_id = ?", (user_id,)).fetchone()
    return row[0] if row else 0


@app.cli.command("magic-players")
def list_magic_players():
    """Show Magic sign-ins and records for the server operator."""
    with magic_db() as db:
        rows = db.execute("""SELECT display_name, first_login, last_login, score
                             FROM magic_players LEFT JOIN records USING (user_id)
                             ORDER BY last_login DESC, user_id""").fetchall()
    players = [
        {"name": name, "firstLoginUtc": first, "lastLoginUtc": last,
         "bestStars": score // POINTS_PER_STAR if score is not None else None}
        for name, first, last, score in rows
    ]
    click.echo(json.dumps(players, ensure_ascii=False, indent=2))


@app.post("/magic/record")
def save_record():
    user = session.get("user")
    if not user:
        return {"error": "login_required"}, 401
    expected = session.get("logout_token")
    supplied = request.headers.get("X-Session-Token", "")
    if not expected or not secrets.compare_digest(expected.encode(), supplied.encode()):
        return {"error": "invalid_session"}, 403
    data = request.get_json(silent=True)
    score = data.get("score") if isinstance(data, dict) else None
    if isinstance(data, dict) and "stars" in data:
        stars = data["stars"]
        score = stars * POINTS_PER_STAR if type(stars) is int else None
    if type(score) is not int or not 0 <= score <= 2**53 - 1 or score % POINTS_PER_STAR:
        return {"error": "invalid_score"}, 400
    best = account_best(user["id"], score)
    return {"best": best, "bestStars": best // POINTS_PER_STAR}


@app.get("/auth/session")
def auth_session():
    return {
        "authenticated": bool(session.get("user")),
        "bestStars": account_best(session["user"]["id"]) // POINTS_PER_STAR if session.get("user") else None,
        "configured": bool(client_id and client_secret),
        "message": session.pop("magic_message", None),
        "logoutToken": session.get("logout_token"),
    }


@app.get("/auth/yandex")
def login():
    if not client_id or not client_secret:
        return magic_prompt("Для входа ещё нужно настроить Яндекс ID.")
    state = secrets.token_urlsafe(32)
    session["state"] = state
    params = dict(client_id=client_id, redirect_uri=callback, response_type="code",
                  scope="login:info", state=state)
    return redirect("https://oauth.yandex.ru/authorize?" + urlencode(params))


@app.get("/auth/yandex/callback")
def finish_login():
    expected = session.pop("state", None)
    if not expected or not secrets.compare_digest(expected.encode(), request.args.get("state", "").encode()):
        return magic_prompt("Сессия входа истекла. Попробуйте ещё раз.")
    if not request.args.get("code"):
        return magic_prompt("Вход отменён.")
    try:
        token = requests.post("https://oauth.yandex.ru/token", timeout=10,
                              auth=(client_id, client_secret),
                              data={"grant_type": "authorization_code", "code": request.args["code"]})
        token.raise_for_status()
        profile = requests.get("https://login.yandex.ru/info", timeout=10,
                               headers={"Authorization": "OAuth " + token.json()["access_token"]})
        profile.raise_for_status()
        data = profile.json()
        user = {"id": data["id"], "name": data.get("display_name") or data["login"]}
    except (requests.RequestException, ValueError, KeyError, TypeError):
        return magic_prompt("Не удалось завершить вход через Яндекс. Попробуйте ещё раз.")
    with magic_db() as db:
        db.execute("""INSERT INTO magic_players (user_id, display_name, first_login, last_login)
                      VALUES (?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
                      ON CONFLICT(user_id) DO UPDATE SET
                          display_name = excluded.display_name,
                          last_login = excluded.last_login""", (user["id"], data.get("display_name")))
    session.clear()
    session["user"] = user
    session["logout_token"] = secrets.token_urlsafe(32)
    return redirect("/magic")


@app.post("/auth/logout")
def logout():
    expected = session.get("logout_token")
    if not expected or not secrets.compare_digest(expected.encode(), request.form.get("token", "").encode()):
        return magic_prompt("Обновите страницу и повторите выход.")
    session.clear()
    return redirect("/")


@app.get("/")
@app.get("/index.html")
def home():
    if "magic" in request.args:
        return redirect("/magic")
    return send_from_directory(ROOT / "dist", "index.html")


@app.get("/<path:asset>")
def portfolio(asset):
    return send_from_directory(ROOT / "dist", asset)
