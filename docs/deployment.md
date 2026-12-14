# Доставка OTP

Контракт: `unit → build → publish → migrate → deploy` через общие reusable
workflows инфраструктуры `delivery-v0.7.0`. Development deploy запускается push
в `development`; `master` хранит production workflow для ручного продвижения
проверенного digest. Как у остальных сервисов, кандидат готовится через временную release/* ветку;
постоянные ветки — development/master. В этой задаче временные ветки не создаются.
Новых runner нет.

Docker targets: `tests` (format + unit), `application`, `migration`.
Миграции применяются отдельной Job до Deployment. Runtime — UID 1000,
read-only filesystem, без Kubernetes API token, без Ingress, HTTP health 8080.
Репозиторий не содержит secrets, `.env` или учетных данных доставки.

Helm release `otp-service`, image `ghcr.io/sellgar/sellgar.otp.service`.
Сервис хранит `helm/values.app.yaml` и `helm/dev/values.yaml`; ConfigMap содержит
несекретные настройки. Credentials поступают из `otp-database` (username/password),
`otp-auth` (hmac-key), `rabbitmq-default-user`. Pull — существующий `ghcr-pull`.

В dev включён `OTP_DEVELOPMENT_MODE=true`: проверка принимает сгенерированный код
или `000000`, сохраняя срок действия, однократность и лимиты попыток. Общий default
остаётся `false`; production values этот режим не включают.

Платформенная подготовка в infrastructure:

1. Сохранить созданную пользователем БД `otp_srv`; проверить ее владельца и таблицы
   до применения CNPG-конфигурации. Не пересоздавать базу.
2. `ansible/secrets.yml --tags otp`: создаёт только отсутствующие `otp-database`
   и `otp-auth`, не ротирует существующие. Сначала syntax/check.
3. CNPG-конфигурация добавляет роль `otp_srv` без superuser и Database с retain.
   Если база уже принадлежит другой роли, согласовать передачу владения; автоматическая
   смена владельца существующих пользовательских объектов в задачу не входит.
4. Подключить только этот репозиторий к существующей runner group; сохранить
   остальные selected repositories. Требовать approval workflows всех внешних
   contributors до предоставления доступа к self-hosted runner.
5. Проверить unit/build/publish/migrate/deploy, migrations, digest и health.
   Доставку SMS/email не считать работающей: она явно отложена пользователем.

Production values намеренно не заполнены: prod-контур ещё не введён в эксплуатацию,
dev-доступы в него не подставляются. Первый rollout требует работающей dev-VM.
