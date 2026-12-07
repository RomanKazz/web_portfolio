# Роман Казачков · портфолио

Мой учебный сайт о разработке Fortbonk, математическом канале nullwise и пауэрлифтинге. Интерфейс написан на React, сервер работает на Flask.

[Открыть сайт](https://kazachkov.pro/) · [Играть в Magic](https://kazachkov.pro/magic) · [Код маршрута Flask](./app.py#L41-L50)

## Magic

Нажмите **Magic** и войдите через Яндекс ID. Оранжевая точка в конце фамилии станет персонажем. Прыгайте по словам и картинкам, собирайте звёзды и уворачивайтесь от шариков. Flask сохраняет личный рекорд в SQLite.

## Локальный запуск

Из корня репозитория выполните команды с Node.js 22.12+ и Python 3.

```sh
npm ci && npm run build
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
flask --app app run --port 8000
```

Откройте [локальный сайт](http://127.0.0.1:8000). Для входа в игру добавьте в файл `.env` значения `YANDEX_CLIENT_ID` и `YANDEX_CLIENT_SECRET` перед запуском Flask. В настройках приложения Яндекса укажите право `login:info` и Redirect URI `http://127.0.0.1:8000/auth/yandex/callback`. [Яндекс OAuth](https://oauth.yandex.ru/)
