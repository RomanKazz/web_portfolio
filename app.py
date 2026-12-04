import os
import secrets
from pathlib import Path
from urllib.parse import urlencode

import requests
from flask import Flask, redirect, render_template, request, send_from_directory, session, url_for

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


def magic_page(message=None, status=200):
    return render_template("magic.html", user=session.get("user"), message=message,
                           configured=bool(client_id and client_secret)), status


@app.after_request
def private_pages(response):
    if request.path.startswith(("/magic", "/auth/")):
        response.headers["Cache-Control"] = "no-store"
        response.headers["Referrer-Policy"] = "no-referrer"
    return response


@app.get("/magic")
def magic():
    return magic_page()


@app.get("/auth/yandex")
def login():
    if not client_id or not client_secret:
        return magic_page("Для входа ещё нужно настроить Яндекс ID.", 503)
    state = secrets.token_urlsafe(32)
    session["state"] = state
    params = dict(client_id=client_id, redirect_uri=callback, response_type="code",
                  scope="login:info", state=state)
    return redirect("https://oauth.yandex.ru/authorize?" + urlencode(params))


@app.get("/auth/yandex/callback")
def finish_login():
    expected = session.pop("state", None)
    if not expected or not secrets.compare_digest(expected.encode(), request.args.get("state", "").encode()):
        return magic_page("Сессия входа истекла. Попробуйте ещё раз.", 400)
    if not request.args.get("code"):
        return magic_page("Вход отменён.")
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
        return magic_page("Не удалось завершить вход через Яндекс. Попробуйте ещё раз.", 502)
    session.clear()
    session["user"] = user
    session["logout_token"] = secrets.token_urlsafe(32)
    return redirect(url_for("magic"))


@app.post("/auth/logout")
def logout():
    expected = session.get("logout_token")
    if not expected or not secrets.compare_digest(expected.encode(), request.form.get("token", "").encode()):
        return magic_page("Обновите страницу и повторите выход.", 400)
    session.clear()
    return redirect(url_for("magic"))


@app.get("/")
@app.get("/<path:asset>")
def portfolio(asset="index.html"):
    return send_from_directory(ROOT / "dist", asset)
