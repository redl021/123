# ДМБ-таймер с мемами (v1.3)

Шуточный таймер до дембеля: обратный отсчёт, статусы (Запах → Дух → Слон → Черпак → Дед → Дембель), темы оформления, свои чекпоинты, мини-игра и квесты для фарма ауры, сравнение прогресса с сослуживцами, 40 мемов, 15 цитат, два виджета рабочего стола (2×2 и 4×1) и автообновление/автосборка через GitHub Releases.

## Состав архива

- `android/` — исходники Android-приложения (WebView + виджеты + обновления, без Gradle).
  - `assets/index.html` — интерфейс v1.3, `assets/fonts/` — встроенные шрифты.
  - `src/ru/dmb/timer/MainActivity.java` — экран и мост `window.Android` (share, saveSettings с темой, checkUpdates, version).
  - `src/ru/dmb/timer/Updater.java` — проверка, загрузка и установка обновлений из GitHub Releases.
  - `src/ru/dmb/timer/DmbWidget.java` — компактный виджет «До дембеля» (2×2) с поддержкой тем.
  - `src/ru/dmb/timer/DmbWidgetWide.java` — широкий виджет «До дембеля» (4×1) с позывным, датой ДМБ и темами.
  - `res/values/config.xml` — репозиторий обновлений (`redl021/123`).
  - `build.sh` — сборка APK.
  - `dmb.keystore` — ключ подписи (пароль `dmbdmb`, alias `dmb`).
- `web/index.html` — веб-версия v1.3.
- `.github/workflows/release.yml` — GitHub Actions workflow для автоматической сборки и публикации APK при пуше тега `v*`.

## Сборка APK

### Вариант 1: Автоматически через GitHub Actions
Залейте содержимое архива в репозиторий `redl021/123` и создайте тег:
```bash
git tag v1.3 && git push origin v1.3
```
GitHub Actions сам соберёт `dmb-timer-1.3.apk`, подпишет его ключом `dmb.keystore` и прикрепит к релизу.

### Вариант 2: Локально
Нужны JDK 17 и Android SDK (`platforms;android-34`, `build-tools;34.0.0`):
```bash
export ANDROID_HOME=/путь/к/sdk
bash android/build.sh
```
