# ADR 0013 — UI-шрифты в репозитории вместо `next/font/google`

**Статус:** принято · 2026-12-01

## Контекст

Сборка на Vercel (Next 16.3, Turbopack) периодически падала внутри загрузчика
`next/font/google`: 15 ошибок «Can't resolve `@vercel/turbopack-next/internal/font/google/font`» /
«next/font/google queries have exactly one entry». Превью PR #25 упало, пересборка того же
коммита прошла — то есть падение не зависит от кода, а от того, как в этот раз ответил
Google Fonts. Тот же класс поломки уже ловили в contento (там загрузчик падал на ссылках
`fonts.gstatic.com/l/font?kit=…` без расширения) и вылечили self-host'ом.

## Варианты

1. Оставить `next/font/google`, перезапускать упавшие сборки руками.
2. `next/font/google` + `--webpack` вместо Turbopack.
3. Положить шрифты в репозиторий и подключать через `next/font/local`.

## Решение

Вариант 3. Три семейства (Unbounded, Golos Text, JetBrains Mono) лежат в `src/app/fonts/`
по одному переменному woff2 на каждое: subset latin + cyrillic + cyrillic-ext + валюта,
ось веса обрезана до используемых диапазонов (400–600, 400–900, 400–500). Источник —
`google/fonts` на закреплённом коммите; версии, контрольные суммы, шаги сборки и тексты
OFL-1.1 — в `src/app/fonts/LICENSES.json` и рядом. CSS-переменные `--font-unbounded`,
`--font-golos`, `--font-jetbrains` не меняются, `globals.css` и компоненты не тронуты.
`fonts.test.ts` не даёт вернуть `next/font/google` в layout и сверяет файлы с записями.

## Последствия

- Сборке не нужна сеть для шрифтов: флак исчезает, сборка детерминирована.
- +170 КБ в репозитории; при обновлении шрифта — пересобрать woff2 по шагам из LICENSES.json
  и обновить sha256.
- Пропуски глифов те же, что были у Google-версий (нет Ғ Қ Ҳ в Unbounded/JetBrains, нет ʻ в
  Golos/JetBrains) — рендерятся системным фолбэком, как и раньше.
- Шрифты шаблонов `/sites` (Onest, Oswald, Cormorant) этим ADR не затронуты — они и так
  лежат в `public/templates/fonts`.
