# Отдельные Node.js и pnpm для Lilaxy

Для пользователя `lilaxy-deploy` устанавливаются Node.js 24 и pnpm 11.25.0 в `/srv/lilaxy/runtime`. Системный Node.js и окружение другого сайта не меняются. Один путь используется обновлениями по SSH и службой `lilaxy`, работающей от пользователя `lilaxy`.

Окружение находится вне `/home`, чтобы сохранить `ProtectHome=true`. Обновления не зависят от `.bashrc`, nvm другого пользователя или системного `/usr/bin/node`.

## Однократная установка на Ubuntu/Debian

Пользователи `lilaxy-deploy` и `lilaxy`, каталоги релизов, база данных и `/etc/lilaxy.env` должны быть уже настроены. Нужны bash, curl, tar, xz и flock. Выполняйте команды на сервере из папки с распакованным новым архивом проекта:

```sh
sudo install -d -o lilaxy-deploy -g lilaxy-deploy -m 755 /srv/lilaxy/runtime
sudo -u lilaxy-deploy -H bash deploy/setup-runtime.sh
sudo -u lilaxy-deploy /srv/lilaxy/runtime/current/bin/node --version
sudo -u lilaxy-deploy env PATH=/srv/lilaxy/runtime/current/bin:/usr/local/bin:/usr/bin:/bin /srv/lilaxy/runtime/current/bin/pnpm --version
sudo -u lilaxy /srv/lilaxy/runtime/current/bin/node --version
```

Ожидаются Node.js v24.x и pnpm 11.25.0. Последняя команда проверяет, что пользователь службы может запустить Node.js. Скрипт устанавливает nvm v0.40.3 в отдельный каталог и не меняет профили пользователей. Загрузки и установка npm-пакетов выполняются от `lilaxy-deploy`, без sudo внутри скрипта. Повторный запуск может обновить Node.js в пределах ветки 24: не запускайте его одновременно с публикацией приложения.

Источники: [nvm](https://github.com/nvm-sh/nvm), [установка pnpm](https://pnpm.io/installation).

## Подключить окружение к обновлению и запуску сайта

```sh
sudo install -m 755 deploy/release.sh /usr/local/bin/lilaxy-deploy
sudo install -m 644 deploy/lilaxy.service /etc/systemd/system/lilaxy.service
sudo systemctl daemon-reload
```

Если вы меняли службу вручную, перенесите в неё новые `Environment=PATH=...` и `ExecStart=...`, сохранив собственные настройки. nginx, сертификаты и базу менять не требуется. `daemon-reload` не перезапускает сайты. Службу `lilaxy` перезапустит следующий выпуск.

После установки отправьте обновлённые файлы новым коммитом в main. При обычном обновлении установленный скрипт использует `/srv/lilaxy/runtime/current/bin` и перезапускает только службу `lilaxy`. GitHub по-прежнему отправляет архив по SSH; секреты менять не нужно.

Изменение скриптов и службы в репозитории не устанавливает их на сервер автоматически: команды `sudo install` выше выполняются вручную при переходе на это окружение.

## Домены в Lilaxy 1.3.5

- `lilaxy.com` и `www.lilaxy.com` отдают главную страницу. Старый адрес регистрации перенаправляет на поддомен приложения.
- `app.lilaxy.com` открывает вход или сохранённую сессию. После входа приложение переходит на `/@username`.
- Локально `/` открывает приложение, а `/welcome` показывает главную страницу.

Добавьте DNS-запись `app.lilaxy.com` для того же сервера и выпустите для неё TLS-сертификат. Настройте HTTPS-проксирование всех трёх имён к одному процессу Lilaxy. Шаблон `nginx.conf` показывает настройки прокси. Сайт работает за Cloudflare: скопируйте `cloudflare-realip.conf` в `/etc/nginx/snippets/` и подключите его в каждом блоке Lilaxy, иначе ограничение попыток входа будет считать адреса Cloudflare вместо адресов посетителей. Проверьте существующие блоки HTTPS через `sudo nginx -T`, чтобы Certbot и рабочая конфигурация обслуживали каждое имя один раз.

В `/etc/lilaxy.env` укажите:

```dotenv
APP_ORIGIN=https://lilaxy.com
APP_ADDITIONAL_ORIGINS=https://www.lilaxy.com,https://app.lilaxy.com
SESSION_COOKIE_DOMAIN=lilaxy.com
```

В режиме HTTPS сервер разрешает запросы с `https://app.lilaxy.com`, даже если в старом файле `.env` основным адресом указан `lilaxy.com` или `www.lilaxy.com`, а поддомен ещё отсутствует в списке. Для других доменов список задаётся явно.

Перезапустите Lilaxy и выполните `sudo nginx -t && sudo systemctl reload nginx`. Общая HTTPS-cookie позволяет перенести сессию с основного домена на поддомен. Используйте общую cookie с доверенными поддоменами.

При запуске сервер создаёт новые таблицы профилей и приглашений. Существующие аккаунты получают временный адрес вида `/@user-…` до выбора своего имени. Для старой базы администратор БД применяет миграцию [server/migrations/001-display-name.sql](../server/migrations/001-display-name.sql).

Проверьте главную страницу на обоих именах, вход на поддомене, `/api/health` и приглашение между двумя тестовыми аккаунтами.

## Ошибки

- `Lilaxy runtime missing`: выполните установку окружения и проверки выше.
- pnpm всё ещё видит Node.js 18: проверьте, что `/usr/local/bin/lilaxy-deploy` заменён новым `deploy/release.sh`. Команда `node -v` без указанного пути может по-прежнему показывать системную версию — это допустимо.
- `Release already exists`: прежняя неудачная попытка могла создать папку релиза. Отправьте новый коммит, чтобы получить новый идентификатор. Каталоги старых релизов автоматически не удаляются.
