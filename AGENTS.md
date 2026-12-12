# Sellgar OTP service

- Рабочая ветка `development`, выпуск `master`. Исходники, зависимости и тесты — `code/`.
- Самостоятельный сервис подтверждений. Только две бизнес-команды RabbitMQ:
  `{ cmd: 'otp.issue' }` и `{ cmd: 'otp.verify' }`. Бизнес-HTTP принадлежит gateway;
  сервис имеет только операционный `GET /health`, как остальные backend services.
- PostgreSQL `otp_srv` — источник истины. `requestId` — случайные 32 байта base64url,
  отдельные от внутреннего bigint identity. UUID записи наружу не выдаётся.
- Нет зависимости от Identity, моделей пользователей, сессий и бизнес-FSM потребителя.
  Потребитель хранит связь операции с requestId и проверяет её до применения результата.
- Пользователь явно отложил SMS/email-доставку. Здесь нет отправителя, платного
  провайдера, тестового backdoor, выдачи кода в RMQ-ответе или логирования кодов.
  Без доставки сервис не является готовым регистрационным процессом.
- Код хранится как HMAC-SHA256 с отдельным OTP_HMAC_KEY, связанным с requestId.
  Не заменять keyed MAC обычным хешем шестизначного кода. HMAC key — только Secret.
- Проверка/погашение/счётчики атомарны. Порядок блокировок: recipient, затем challenge.
  Нельзя терять неверные попытки, принимать два успешных check или сбрасывать
  общий бюджет неудач новой выдачей. Временные проверки берут время PostgreSQL.
- Миграции явные, synchronize/migrationsRun выключены. Никакой очистки рабочих
  таблиц в тестах: случайные PostgreSQL-схемы, отдельная интеграционная opt-in команда.
- CI/Helm по общему `delivery-v0.7.0`, один существующий organization runner.
  Values/ConfigMap принадлежат сервису, CNPG/Secrets — infrastructure.
- Проверки: unit, format:check, build, PostgreSQL + RMQ integration, Helm render,
  Docker application/migration и runtime smoke. Деплой подтверждается готовой
  репликой, digest, миграцией и командой через RabbitMQ, а не наличием YAML.
