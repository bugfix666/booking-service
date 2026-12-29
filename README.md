# Ритм — сервис онлайн-записи

Ритм позволяет специалисту опубликовать расписание и принимать записи по персональной ссылке. Специалист задаёт рабочие дни, часы приёма и формат встреч. Клиент открывает календарь, выбирает свободное время и управляет своими записями в личном кабинете.

В репозитории находятся React-приложение, Laravel API, конфигурация PostgreSQL и Redis, обработчик webhook-событий и workflow для сборки и production-развёртывания.

> **Ограничение авторизации.** Сейчас вход подтверждается общим четырёхзначным кодом из конфигурации приложения. SMS не отправляются, а код не подтверждает владение номером телефона. Текущую схему следует считать демонстрационной. Перед публичной эксплуатацией с реальными пользовательскими данными её нужно заменить полноценной аутентификацией.

## Содержание

- [Функции и правила записи](#функции-и-правила-записи)
- [Архитектура и структура репозитория](#архитектура-и-структура-репозитория)
- [Локальный запуск](#локальный-запуск)
- [Переменные окружения](#переменные-окружения)
- [Пользовательские страницы](#пользовательские-страницы)
- [HTTP API](#http-api)
- [Webhook и transactional outbox](#webhook-и-transactional-outbox)
- [Проверки](#проверки)
- [Production-развёртывание](#production-развёртывание)
- [Эксплуатация и восстановление](#эксплуатация-и-восстановление)
- [Ограничения текущей версии](#ограничения-текущей-версии)

## Функции и правила записи

### Кабинет специалиста

Специалист регистрируется по имени, фамилии и номеру телефона, затем настраивает расписание:

- выбирает рабочие дни недели;
- задаёт начало и окончание рабочего времени;
- выбирает индивидуальный или групповой формат;
- для группового формата задаёт вместимость интервала;
- получает персональную ссылку на публичный календарь.

### Кабинет клиента

Клиент входит по номеру телефона и коду, после чего может:

- открыть календарь специалиста по персональной ссылке;
- посмотреть доступные даты и интервалы;
- записаться на свободное время;
- увидеть предстоящие, текущие и прошедшие встречи;
- отменить запись до начала встречи.

Один клиент может просматривать записи у разных специалистов в своём кабинете.

### Правила расписания и бронирования

- Продолжительность интервала — 60 минут. Частичные интервалы не формируются.
- Рабочие дни передаются числами от `0` (воскресенье) до `6` (суббота).
- В индивидуальном формате вместимость равна одному человеку.
- В групповом формате вместимость должна быть не меньше двух человек.
- Повторная запись одного клиента на тот же интервал не допускается.
- Проверка доступности и создание бронирования выполняются в одной транзакции PostgreSQL. Перед проверкой слота репозиторий блокирует соответствующую запись расписания, чтобы параллельные запросы не превысили вместимость.
- Создание записи принимает заголовок `Idempotency-Key` со значением UUID v4. При повторе запроса с тем же ключом и теми же данными подтверждённая запись возвращается повторно. Несовпадающий или уже неактуальный повтор приводит к конфликту `409`.
- Часовой пояс дат и времени задаётся через `APP_TIMEZONE`. В примерах конфигурации используется `Europe/Moscow`.

## Архитектура и структура репозитория

Backend — модульный монолит на Laravel. Основные модули — `Auth` и `Booking`; общие сущности, value objects и HTTP-компоненты находятся в `Shared`. Внутри `Booking` разделены доменная модель, прикладные сценарии, инфраструктура и HTTP-представление.

| Часть | Технологии и назначение |
|---|---|
| Frontend | React 19, TypeScript, Vite 8, Tailwind CSS 4 |
| Backend | PHP 8.4, Laravel 13 |
| Основная база данных | PostgreSQL 19 |
| Кэш, сессии и очереди | Redis 7, Laravel Horizon |
| Доставка событий | `bugfix666/laravel-outbox` |
| Локальная среда PHP | `appscenter/larasuperdock:php8.4-dev` |
| Production proxy | Caddy |
| Контейнеризация | Docker Compose |
| CI/CD | GitHub Actions, GHCR, Blue-Green Action `bugfix666/deploy-laravel-blue-green@v1.0.11` |

Основные каталоги:

```text
.
├── backend/
│   ├── app/
│   │   ├── Modules/
│   │   │   ├── Auth/
│   │   │   └── Booking/
│   │   └── Shared/
│   ├── config/
│   ├── database/migrations/
│   ├── routes/
│   ├── scripts/
│   └── tests/
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   ├── pages/
│   │   ├── styles/
│   │   └── api/
│   ├── scripts/
│   └── tests/
├── infra/
│   ├── Caddyfile.template
│   └── postgres/
├── scripts/
├── .github/workflows/deploy.yml
├── docker-compose.prod.yml
├── .env.example
└── Makefile
```

Корневой `Makefile` управляет локальным запуском и проверками. `backend/Makefile` содержит команды для Laravel, Composer, Docker Compose и миграций. Frontend запускается на хосте через Vite; PHP и Composer на хост устанавливать не требуется — backend работает в контейнерах Larasuperdock.

## Локальный запуск

### Требования

На машине разработчика нужны:

- Docker Engine с Linux-контейнерами и Docker Compose v2. Compose должен поддерживать `up --wait-timeout`;
- Node.js `26.14.0` — версия указана в `.nvmrc` и `frontend/package.json`;
- npm, который входит в установку Node.js;
- Bash, GNU Make, OpenSSL, `curl` и стандартные Linux-утилиты.

Версия pnpm закреплена в `frontend/package.json`: `10.29.3`. Скрипт `scripts/pnpm.sh` запускает эту версию через `npm exec`, поэтому глобальная установка pnpm не нужна.

На Windows используйте Linux/WSL с настроенным доступом к Docker Engine. PowerShell и Windows-контейнеры проектом не поддерживаются.

### Установка и запуск

Если Node.js установлен через nvm:

```bash
nvm install
nvm use
```

Затем из корня репозитория:

```bash
make doctor
make up
```

`make up` повторно проверяет инструменты, устанавливает frontend-зависимости по `frontend/pnpm-lock.yaml`, инициализирует `backend/.env`, подготавливает backend-зависимости, запускает PostgreSQL, применяет миграции, поднимает backend и запускает Vite в фоне.

После запуска доступны:

| Компонент | Адрес |
|---|---|
| Frontend | <http://localhost:5173> |
| Backend API | `http://127.0.0.1:<APP_PORT>/api` |
| Проверка backend | `http://127.0.0.1:<APP_PORT>/up` |

По умолчанию `APP_PORT=80`. Если порт занят, измените `APP_PORT` в `backend/.env` и выполните `make restart`. Порт `8000` зарезервирован скриптами проекта. Vite проксирует `/api` и `/up` на backend, используя `APP_PORT` из `backend/.env`.

### Команды разработки

| Команда | Назначение |
|---|---|
| `make help` | Показать команды корневого Makefile |
| `make doctor` | Проверить Docker, Compose и версии frontend-инструментов |
| `make up` | Запустить backend и frontend |
| `make restart` | Повторить полный запуск и bootstrap |
| `make ps` | Показать состояние backend-контейнеров |
| `make logs` | Следить за логами контейнеров |
| `make logs-file` | Следить за `backend/storage/logs/laravel.log` |
| `make frontend-start` | Запустить Vite при уже работающем backend |
| `make frontend-stop` | Остановить Vite, запущенный скриптом проекта |
| `make down` | Остановить Vite и backend, сохранив Docker volumes |
| `make shell` через `make -C backend shell` | Открыть shell в backend-контейнере |
| `make -C backend artisan ARGS="route:list"` | Выполнить Artisan-команду |

`make down` не удаляет volumes PostgreSQL и Redis. Для полного сброса локального состояния выполните:

```bash
make down
docker compose --env-file backend/.env \
  -f backend/docker-compose.yml down --volumes --remove-orphans
make up
```

Удаление volumes безвозвратно удаляет локальную базу данных и данные Redis. Перед сбросом сохраните нужные данные.

Текущая схема рассчитана на UUID-идентификаторы. Автоматического преобразования старой схемы с ULID и таблицей `auth_sessions` нет. Не удаляйте существующие volumes при обновлении проекта, пока не проверили совместимость базы и не сделали резервную копию.

## Переменные окружения

В проекте используются два независимых файла-примера:

- `backend/.env.example` — локальная среда разработки;
- корневой `.env.example` — конфигурация production-сервера.

При первом локальном запуске `backend/scripts/init-env.sh` создаёт `backend/.env`, если файла ещё нет. Скрипт генерирует `APP_KEY`, пароли PostgreSQL, записывает UID/GID пользователя и создаёт каталоги runtime. Файл получает права `600`. Существующий `.env` не перезаписывается.

### Локальная конфигурация

| Переменная | Назначение | Значение в примере |
|---|---|---|
| `APP_PORT` | Порт backend на хосте | `80` |
| `APP_URL` | URL приложения | `http://localhost:5173` |
| `APP_TIMEZONE` | Часовой пояс | `Europe/Moscow` |
| `AUTH_OTP_CODE` | Демонстрационный код входа | `0000` |
| `BOOKING_CALENDAR_DAYS_AHEAD` | Сколько дней показывать в календаре | `30` |
| `BOOKING_WEBHOOK_URL` | Адрес получателя webhook | пусто |
| `BOOKING_WEBHOOK_SIMULATE` | Имитировать отправку вместо HTTP-запроса | `true` |
| `BOOKING_WEBHOOK_TIMEOUT_SECONDS` | Таймаут HTTP-запроса | `5` |
| `SESSION_DRIVER` | Хранилище сессий | `redis` |
| `SESSION_LIFETIME` | Время жизни сессии в минутах | `10080` |

`AUTH_OTP_CODE=0000` предназначен только для локального демонстрационного запуска. Для другого кода измените `backend/.env` и перезапустите приложение через `make restart`.

Локальная конфигурация webhook должна быть одной из двух:

```dotenv
# Локальная имитация; HTTP-запрос не выполняется.
BOOKING_WEBHOOK_URL=
BOOKING_WEBHOOK_SIMULATE=true
```

Или:

```dotenv
# Реальная доставка на указанный HTTP(S)-адрес.
BOOKING_WEBHOOK_URL=https://example.com/webhooks/booking
BOOKING_WEBHOOK_SIMULATE=false
```

Одновременно задавать URL и включать симуляцию нельзя. Нельзя также отключать симуляцию, оставляя URL пустым.

### Production-конфигурация

Корневой `.env.example` описывает настройки PostgreSQL, Laravel, сессий, webhook и outbox. На сервере рабочий файл находится в `DEPLOY_BASE_DIR/.env` — в текущем workflow это `/www/booking.hidev.app/.env`.

При первой установке Blue-Green Action и Makefile создают общий `.env` с правами `600`. В нём сохраняется общий `APP_KEY` и генерируются отдельные пароли владельца PostgreSQL и роли приложения. Если `AUTH_OTP_CODE` не передан в слот, при первой установке создаётся четырёхзначный код и сохраняется в общем файле. Существующий общий `.env` не перезаписывается.

Production Compose разделяет учётные записи базы:

- `POSTGRES_USER` и `POSTGRES_PASSWORD` используются для административных операций и миграций;
- `APP_DB_USER` и `APP_DB_PASSWORD` используются работающим приложением.

Пароль приложения должен отличаться от пароля владельца базы. Не передавайте пароль владельца в контейнер приложения и не меняйте уже используемые пароли без процедуры обновления PostgreSQL-роли.

`APP_KEY`, параметры PostgreSQL, префиксы Redis и настройки сессий должны оставаться согласованными между слотами. Не генерируйте новый `APP_KEY` для каждого релиза: обе версии приложения используют общие сессии Redis.

В Compose сначала подключается файл слота (`blue/.env` или `green/.env`), затем общий `.env`; значения общего файла имеют приоритет. Поэтому уже сохранённое значение в корневом `.env` может перекрывать значение, переданное через `env_vars`. Например, чтобы изменить код входа, проверьте наличие `AUTH_OTP_CODE` в общем `.env` и изменяйте только эту строку, сохраняя остальные секреты.

Если на сервере уже есть том PostgreSQL или действующий Caddyfile, но отсутствует общий `.env`, автоматическое создание конфигурации прекращается. Восстановите исходные ключи и пароли из резервной копии. Не создавайте новый `.env` с произвольными паролями для существующей базы.

## Пользовательские страницы

| URL | Назначение |
|---|---|
| `/` | Главная страница |
| `/admin` | Регистрация или вход специалиста |
| `/admin/dashboard` | Настройка расписания и ссылка на календарь |
| `/c/:slug` | Публичный календарь специалиста |
| `/client` | Кабинет клиента и список записей |

### Проверка сценария вручную

1. Откройте `/admin` и зарегистрируйте специалиста, указав имя, фамилию и номер телефона.
2. Введите код из `AUTH_OTP_CODE`. В локальной конфигурации по умолчанию это `0000`.
3. В `/admin/dashboard` выберите рабочие дни, время начала и окончания приёма, формат встреч и сохраните расписание.
4. Скопируйте персональную ссылку календаря и откройте её в отдельной вкладке или браузере.
5. Войдите как клиент. При первой регистрации клиента укажите имя и фамилию.
6. Выберите доступную дату и время и подтвердите запись.
7. Перейдите в `/client`, чтобы проверить запись или отменить её до начала встречи.

## HTTP API

Все API-маршруты имеют префикс `/api`. Авторизация построена на Laravel sessions и cookie. Frontend отправляет запросы с `credentials: same-origin` и передаёт CSRF-токен из cookie `XSRF-TOKEN` для запросов, изменяющих данные.

| Метод | Endpoint | Назначение |
|---|---|---|
| `POST` | `/api/auth/admin/register` | Регистрация специалиста |
| `POST` | `/api/auth/admin/login` | Вход специалиста |
| `POST` | `/api/auth/client/login` | Вход клиента или создание его профиля при первом входе |
| `GET` | `/api/admin/me` | Профиль специалиста и текущее расписание |
| `PUT` | `/api/admin/schedule` | Создание или обновление расписания |
| `POST` | `/api/admin/logout` | Выход специалиста |
| `GET` | `/api/calendar/{slug}` | Получение публичного календаря |
| `POST` | `/api/calendar/{slug}/book` | Создание записи |
| `GET` | `/api/client/me` | Профиль клиента |
| `GET` | `/api/client/bookings` | Список записей клиента |
| `POST` | `/api/client/bookings/{id}/cancel` | Отмена записи |
| `POST` | `/api/client/logout` | Выход клиента |

Запрос обновления расписания принимает поля `workingDays`, `startTime`, `endTime`, `format` и для группового формата `maxParticipants`. Значение `format` — `Individual` или `Group`.

Создание записи принимает `date` в формате `YYYY-MM-DD` и `startTime` в формате `HH:mm`. Frontend генерирует UUID v4 и отправляет его в `Idempotency-Key`. Для повторов с тем же ключом backend возвращает ранее созданную подтверждённую запись, если специалист, дата и время совпадают. Если исходная запись отменена или данные повтора отличаются, backend возвращает `409 Conflict`.

Маршруты входа и создания записи ограничены middleware `throttle:10,1`.

## Webhook и transactional outbox

После создания бронирования событие `BookingCreated` записывается в `outbox_messages` в той же транзакции, что и сама запись. HTTP-запрос клиента не ждёт ответа внешней системы. Обработчик outbox отправляет событие отдельно; при временной ошибке доставка повторяется по настройкам `OUTBOX_*`.

Планировщик Laravel запускает:

- `outbox:process --batch-size=50` каждую минуту;
- `outbox:cleanup --days=30` ежедневно в `03:15`.

Для ручной обработки ожидающих событий:

```bash
make -C backend artisan ARGS="outbox:process --batch-size=50"
```

Для реальной отправки задайте:

```dotenv
BOOKING_WEBHOOK_URL=https://example.com/webhooks/booking
BOOKING_WEBHOOK_SIMULATE=false
BOOKING_WEBHOOK_TIMEOUT_SECONDS=5
```

Endpoint должен принимать POST с JSON и возвращать успешный HTTP-статус `2xx`. Запрос содержит:

- `event` — тип события (`BookingCreated` в текущей версии);
- `event_id` и `occurredAt`;
- объект `booking` с идентификатором, датой, временем, статусом и датой создания;
- объект `admin` с идентификатором, именем, названием бизнеса и телефоном;
- объект `client` с идентификатором, именем и телефоном.

Идентификатор события также передаётся в заголовках `X-Webhook-Event-Id` и `Idempotency-Key`. Повторная доставка возможна, поэтому получатель должен обрабатывать один `event_id` только один раз. В payload содержатся персональные данные; используйте проверенный HTTPS-endpoint и соответствующие меры защиты на стороне получателя.

Для локальной демонстрации без внешнего запроса задайте пустой `BOOKING_WEBHOOK_URL` и `BOOKING_WEBHOOK_SIMULATE=true`. Этот режим записывает факт имитации в лог и помечает событие обработанным. Если симуляция выключена, URL должен быть корректным HTTP(S)-адресом.

Основные параметры повторной доставки:

| Переменная | Значение по умолчанию |
|---|---:|
| `OUTBOX_LOCK_STORE` | `redis` |
| `OUTBOX_MESSAGE_LOCK_TIMEOUT` | `120` секунд |
| `OUTBOX_MAX_ATTEMPTS` | `8` |
| `OUTBOX_RETRY_DELAY` | `15` секунд |
| `OUTBOX_RETRY_MAX_DELAY` | `3600` секунд |
| `OUTBOX_RETRY_MULTIPLIER` | `2` |

## Проверки

Полный набор проверок запускается из корня репозитория:

```bash
make test
```

`make test` выполняет проверки конфигурации OTP, PHPUnit, frontend-аудиты, frontend unit-тесты, TypeScript-проверку и production-сборку, браузерные тесты, live-сценарий входа клиента и интеграционные тесты конкурентного бронирования на отдельной PostgreSQL.

Для браузерных тестов требуется Chromium Playwright. Установить браузер и системные зависимости можно так:

```bash
cd frontend
bash ../scripts/pnpm.sh exec playwright install --with-deps chromium
```

На Linux, если зависимости браузера уже установлены, достаточно:

```bash
bash ../scripts/pnpm.sh exec playwright install --only-shell chromium
```

Основные проверки доступны отдельно:

| Команда | Назначение |
|---|---|
| `make lint` | Валидация Composer-файлов и проверка форматирования PHP через Pint |
| `make backend-test` | PHPUnit unit- и feature-тесты |
| `make backend-test-architecture` | Проверка архитектурных границ backend-модулей |
| `make backend-test-concurrency` | Интеграционные тесты конкурентного бронирования и webhook на отдельной PostgreSQL |
| `make backend-audit` | Аудит зафиксированных PHP-зависимостей |
| `make frontend-audit` | Проверки UI-контрактов, CSS, доступности и API proxy |
| `make frontend-test` | Frontend unit-тесты |
| `make frontend-test-ui` | Браузерные UI-тесты в Chromium |
| `make frontend-test-live` | Браузерный сценарий входа клиента с отдельной тестовой PostgreSQL |
| `make frontend-build` | Проверка TypeScript и production-сборка |

`make format` запускает Laravel Pint с исправлением форматирования. `make lint` только проверяет код и не изменяет файлы. `make backend-audit` обращается к источнику advisory-данных и требует сетевого доступа.

Тесты конкурентного бронирования и live-аутентификации используют отдельные временные ресурсы. Они не должны изменять основную локальную базу приложения.

## Production-развёртывание

Workflow находится в [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml). Он запускается при push в ветку `deploy` или вручную через `workflow_dispatch`. Одновременно выполняется только один deployment workflow; новый запуск не отменяет уже идущую выкладку.

### Этапы workflow

1. Подключается к серверу и проверяет каталог релизов и наличие Caddy.
2. Устанавливает Node.js из `.nvmrc`, pnpm `10.29.3`, frontend-зависимости и Chromium.
3. Выполняет `make lint test`.
4. Проверяет сценарий первой и повторной инициализации общего production `.env` и валидность Docker Compose.
5. Собирает backend image из `backend/Dockerfile` и публикует его в GHCR с тегом `run-<run-id>-<attempt>`.
6. Формирует каталог релиза: `frontend/dist`, шаблон Caddy, SQL-скрипт настройки PostgreSQL и файлы контрольных сумм.
7. Загружает каталог релиза через `appleboy/scp-action@v0.1.7` в `DEPLOY_BASE_DIR/releases/<run-id>-<attempt>`.
8. Запускает `bugfix666/deploy-laravel-blue-green@v1.0.11`, который подготавливает слот, запускает backend, выполняет миграции, проверяет приложение и переключает Caddy.

Frontend и backend используют один идентификатор запуска. Конфигурационные файлы и frontend assets проверяются по SHA-256 до переключения трафика.

В текущем workflow `DEPLOY_BASE_DIR` задан в job environment:

```yaml
env:
  DEPLOY_BASE_DIR: /www/booking.hidev.app
```

Этот же путь передаётся загрузчику релиза и Blue-Green Action. При переносе приложения измените путь в workflow и согласуйте его с импортом Caddyfile и правами пользователя деплоя.

### Требования к серверу

Workflow рассчитан на Linux-сервер `linux/amd64`. На нём должны быть установлены:

- Docker Engine и Docker Compose v2;
- Caddy;
- Git и OpenSSH;
- GNU Make, Bash, OpenSSL, `curl`, `tar` и стандартные GNU-утилиты.

Пользователь деплоя должен:

- подключаться по SSH с ключом;
- записывать файлы в `DEPLOY_BASE_DIR` и подкаталог `releases`;
- выполнять Docker-команды;
- выполнять `sudo -n systemctl reload caddy` без запроса пароля.

Каталог релизов создаётся workflow при SSH-проверке. Убедитесь, что пользователь деплоя имеет к нему права записи, а процесс Caddy может читать frontend-файлы и проходить по родительским каталогам.

### SSH-доступ GitHub Actions к серверу

Для CI используйте отдельную пару Ed25519-ключей. Приватный ключ должен быть в формате OpenSSH и без passphrase: используемый Blue-Green Action не принимает passphrase отдельным параметром.

Создайте пару на доверенной рабочей машине:

```bash
ssh-keygen -t ed25519 \
  -C "github-actions:booking-service" \
  -f booking-service-deploy \
  -N ""
```

Получатся два файла:

- `booking-service-deploy` — приватный ключ; его полное содержимое сохраняется в GitHub Secret `SSH_PRIVATE_KEY`;
- `booking-service-deploy.pub` — публичный ключ; его строка добавляется в `authorized_keys` пользователя деплоя на сервере.

На сервере выполните под администратором, указав пользователя из `SSH_USER`:

```bash
DEPLOY_USER=deploy
DEPLOY_HOME="$(getent passwd "$DEPLOY_USER" | cut -d: -f6)"
DEPLOY_GROUP="$(id -gn "$DEPLOY_USER")"

test -n "$DEPLOY_HOME"
sudo install -d -m 700 -o "$DEPLOY_USER" -g "$DEPLOY_GROUP" "$DEPLOY_HOME/.ssh"
sudo touch "$DEPLOY_HOME/.ssh/authorized_keys"
sudo chown "$DEPLOY_USER:$DEPLOY_GROUP" "$DEPLOY_HOME/.ssh/authorized_keys"
sudo chmod 600 "$DEPLOY_HOME/.ssh/authorized_keys"
```

Добавьте публичный ключ одной строкой в `authorized_keys`:

```bash
sudo nano "$DEPLOY_HOME/.ssh/authorized_keys"
sudo chown "$DEPLOY_USER:$DEPLOY_GROUP" "$DEPLOY_HOME/.ssh/authorized_keys"
sudo chmod 600 "$DEPLOY_HOME/.ssh/authorized_keys"
```

Проверьте fingerprint ключа:

```bash
sudo ssh-keygen -lf "$DEPLOY_HOME/.ssh/authorized_keys"
```

На рабочей машине fingerprint приватного ключа можно получить так:

```bash
ssh-keygen -y -f ./booking-service-deploy | ssh-keygen -lf -
```

Отпечатки должны совпадать. В GitHub Secret `SSH_PRIVATE_KEY` вставьте содержимое файла без `.pub`, включая строки `BEGIN` и `END`. Не кодируйте ключ в Base64 и не добавляйте кавычки. Сам приватный ключ не должен попадать в репозиторий или логи.

До запуска workflow проверьте подключение с рабочей машины:

```bash
SSH_HOST=server.example.com
SSH_PORT=22
DEPLOY_USER=deploy

ssh -i ./booking-service-deploy \
  -o IdentitiesOnly=yes \
  -o BatchMode=yes \
  -p "$SSH_PORT" \
  "$DEPLOY_USER@$SSH_HOST" \
  'id -un && test -w /www/booking.hidev.app/releases'
```

### Доступ сервера к приватному GitHub-репозиторию

Blue-Green Action выполняет `git clone` на сервере. Это отдельное соединение: ключ GitHub Actions, который разрешает подключаться к серверу, не даёт серверу доступ к GitHub-репозиторию.

Для сервера создайте отдельный SSH-ключ и добавьте его публичную часть в **Deploy keys** нужного репозитория с правом чтения. Приватный ключ храните в `/home/deploy/.ssh/`; ограничьте права доступа и настройте `~/.ssh/config` для `github.com`. Не используйте для этой задачи приватный ключ из `SSH_PRIVATE_KEY`.

Проверьте доступ от имени пользователя деплоя:

```bash
sudo -u deploy git ls-remote --exit-code \
  git@github.com:OWNER/REPOSITORY.git refs/heads/deploy
```

Команда должна вернуть commit SHA без запроса пароля или интерактивного подтверждения. Подставьте имя реального пользователя и репозитория.

### GHCR и GitHub Actions Secrets

Для публикации образа workflow использует автоматически предоставляемый `GITHUB_TOKEN`. На уровне job уже задано разрешение `packages: write`. Отдельный секрет для публикации не нужен.

При выполнении deployment на сервере Blue-Green Action скачивает приватный образ из GHCR с помощью `GHCR_TOKEN`. Используйте Personal Access Token (classic) пользователя, имеющего доступ к пакету, с разрешением `read:packages`.

В настройках `Settings → Secrets and variables → Actions` репозитория задаются:

| Secret | Назначение |
|---|---|
| `SSH_HOST` | Адрес сервера |
| `SSH_USER` | Пользователь деплоя |
| `SSH_PRIVATE_KEY` | Приватный OpenSSH-ключ пользователя деплоя |
| `SSH_PORT` | SSH-порт; необязателен, по умолчанию `22` |
| `GHCR_TOKEN` | PAT classic для скачивания приватного образа (`read:packages`) |
| `AUTH_OTP_CODE` | Четырёхзначный код входа; если не задан при первой установке, код генерируется и сохраняется на сервере |
| `BOOKING_WEBHOOK_URL` | Адрес получателя webhook; можно не задавать для режима симуляции |
| `BOOKING_WEBHOOK_SIMULATE` | `true` для симуляции или `false` для реальной HTTP-доставки |

В `Settings → Secrets and variables → Actions → Variables` можно задать:

| Variable | Назначение |
|---|---|
| `SSH_HOST_FINGERPRINT` | Проверенный SHA-256 fingerprint host key SSH-сервера |

Если `SSH_HOST_FINGERPRINT` не задан, используемые SSH actions могут не проверять идентичность host key. Для production задайте fingerprint, полученный и проверенный по доверенному каналу. Это fingerprint сервера, а не ключа пользователя `deploy`.

### Конфигурация на сервере и `env_vars`

Текущий workflow передаёт в `env_vars` следующие значения:

```yaml
env_vars: |
  BOOKING_DOMAIN=booking.hidev.app
  APP_URL=https://booking.hidev.app
  AUTH_OTP_CODE=${{ secrets.AUTH_OTP_CODE }}
  BOOKING_WEBHOOK_URL=${{ secrets.BOOKING_WEBHOOK_URL || 'null' }}
  BOOKING_WEBHOOK_SIMULATE=${{ secrets.BOOKING_WEBHOOK_SIMULATE || (secrets.BOOKING_WEBHOOK_URL && 'false' || 'true') }}
```

`env_vars` обновляет переменные в `blue/.env` и `green/.env`. Оно не заменяет общий `DEPLOY_BASE_DIR/.env`, который Compose использует для паролей PostgreSQL и общего `APP_KEY`. Значения общего `.env` имеют приоритет над значениями файлов слотов.

При первой установке Makefile создаёт общий `.env`, если нет существующего PostgreSQL volume и действующего Caddyfile. В файл записываются общий `APP_KEY`, `POSTGRES_PASSWORD` и `APP_DB_PASSWORD`; при необходимости добавляется `AUTH_OTP_CODE`. Файл создаётся с правами `600`.

Для сохранения работы существующей базы не удаляйте и не пересоздавайте общий `.env`. Сделайте резервную копию файла и базы данных. При восстановлении существующей установки используйте исходные пароли PostgreSQL.

В текущем workflow домен `booking.hidev.app` задан непосредственно в `env_vars`. При смене домена согласуйте `BOOKING_DOMAIN`, `APP_URL`, DNS и Caddy.

### Caddy и сетевые порты

Направьте DNS-запись `booking.hidev.app` на сервер и откройте входящие порты `80` и `443`. Системный Caddyfile должен импортировать конфигурацию приложения:

```caddyfile
import /www/booking.hidev.app/Caddyfile
```

Проверьте конфигурацию и перезагрузите Caddy:

```bash
sudo caddy validate --config /etc/caddy/Caddyfile
sudo systemctl reload caddy
```

Внутри сервера слоты доступны только на loopback-интерфейсе:

| Слот | Адрес |
|---|---|
| Blue | `127.0.0.1:8081` |
| Green | `127.0.0.1:8082` |

Caddy направляет `/api/*` в активный backend, отдаёт `/assets/*` из общего каталога static assets, а остальные запросы — из frontend-каталога текущего релиза. `/up` используется внутренними health check контейнера и не проксируется публичным Caddy-конфигом. Не публикуйте порты слотов во внешнюю сеть.

## Эксплуатация и восстановление

### Как проходит Blue-Green deployment

Makefile получает `ENV`, `PORT` и `IMAGE` от Blue-Green Action. Перед запуском нового слота он проверяет:

- что выбранный слот не является текущим;
- что `.current_slot` содержит допустимое имя слота;
- что marker в текущем Caddyfile согласован с активным слотом;
- что в каталоге релиза есть `frontend/index.html`;
- что контрольные суммы конфигурации и frontend-файлов совпадают.

Далее выполняются следующие операции:

1. Подготавливается конфигурация Caddy для неактивного слота.
2. Файлы frontend assets копируются в общий `static/assets`. Если имя asset уже занято файлом с другим содержимым, выкладка останавливается.
3. Compose скачивает backend image. Для некоторых сетевых ошибок предусмотрены повторные попытки.
4. Проверяется конфигурация приложения, запускаются PostgreSQL и Redis, настраиваются роли базы.
5. Выполняются миграции.
6. Запускается backend неактивного слота. Health check проверяет `/up`, Horizon и scheduler; затем выполняется дополнительная проверка PostgreSQL и Redis.
7. Caddy переключает frontend и API на новый слот.
8. Обновляется `.current_slot`, прежний контейнер приложения останавливается.

PostgreSQL, Redis, сессии, очереди и блокировки общие для обоих слотов. При переключении трафика эти сервисы не пересоздаются.

### Проверка состояния

На сервере из `DEPLOY_BASE_DIR`:

```bash
cd /www/booking.hidev.app
cat .current_slot
grep '^# slot:' Caddyfile
sudo caddy validate --config /etc/caddy/Caddyfile

case "$(cat .current_slot)" in
  blue) port=8081 ;;
  green) port=8082 ;;
  *) echo "Invalid .current_slot" >&2; exit 1 ;;
esac
curl -fsS "http://127.0.0.1:${port}/up"
curl -fsSI https://booking.hidev.app/
```

Для проверки контейнеров и логов используйте Docker Compose с конфигурацией соответствующего слота:

```bash
ENV=green docker compose \
  --env-file green/.env \
  --env-file .env \
  -f docker-compose.prod.yml ps
```

Замените `green` на фактическое имя активного или проверяемого слота.

### Откат и ручное восстановление

Если переключение Caddy не удалось, Makefile пытается вернуть предыдущий Caddyfile. Во время ручного восстановления может появиться файл `RECOVERY_REQUIRED`; пока он существует, следующий deployment блокируется.

Перед снятием блокировки:

1. Определите, какой слот фактически обслуживает запросы.
2. Сверьте его с `.current_slot` и строкой `# slot: ...` в Caddyfile.
3. При необходимости восстановите сохранённый `Caddyfile.previous`.
4. Выполните `caddy validate`, перезагрузите Caddy и проверьте сайт и API.
5. Удалите `RECOVERY_REQUIRED` только после того, как активный слот и конфигурация Caddy согласованы.

Миграции базы данных автоматически не откатываются. Перед релизом сохраняйте резервную копию и проверяйте совместимость схемы с обеими версиями приложения.

### Релизы и статические assets

Каталоги `releases/<run-id>-<attempt>` и общий `static/assets` автоматически не очищаются. Старые assets могут запрашиваться страницами, открытыми до переключения релиза. Удаляйте старые релизы и assets отдельной процедурой, учитывая возможность отката и время жизни открытых клиентских страниц.

Теги Docker-образов создаются для каждого запуска workflow. Удаление старых образов и настройка политики хранения GHCR выполняются отдельно.

### Диагностика типичных ошибок

| Сообщение или симптом | Что проверить |
|---|---|
| `Repository not found` при `git clone` на сервере | Deploy Key пользователя `deploy`, SSH config и доступ к ветке `deploy` |
| `denied` при `docker pull` | `GHCR_TOKEN`, его право `read:packages` и доступ пользователя к пакету |
| `Missing or invalid shared APP_KEY` | Значение `APP_KEY` в файле активного слота или общем `.env`; оба слота должны использовать один ключ формата `base64:` и 32 байта после декодирования |
| `Existing deployment without .env` | Восстановить прежний общий `.env` из резервной копии, особенно пароли PostgreSQL |
| `health check failed` | Состояние контейнера, переменные окружения, доступность PostgreSQL/Redis и журналы приложения |
| `RECOVERY_REQUIRED` | Сверить активный слот и Caddyfile, завершить ручное восстановление до следующей выкладки |
| `caddy reload` завершился ошибкой | Проверить системный Caddyfile, импорт файла приложения и права `sudo` пользователя деплоя |

## Ограничения текущей версии

- Код подтверждения общий для приложения и задаётся через `AUTH_OTP_CODE`. SMS-провайдера и индивидуальной проверки владения номером телефона нет.
- Четырёхзначный код не следует использовать как единственный фактор защиты публичного сервиса.
- Webhook передаёт номер телефона клиента и специалиста; получатель должен защищать endpoint и обеспечивать идемпотентность по `event_id`.
- Автоматического отката миграций PostgreSQL нет. Для восстановления базы нужна резервная копия и проверенная процедура возврата.
- Workflow использует `appleboy/scp-action@v0.1.7` для загрузки frontend-статических файлов и конфигурации релиза. Backend доставляется как Docker image из GHCR.

Перед эксплуатацией с реальными клиентами замените демонстрационную авторизацию, настройте фактического получателя webhook, резервное копирование PostgreSQL и проверку доступа к production-секретам.
