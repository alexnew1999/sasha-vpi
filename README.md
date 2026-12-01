# Wargame (React + TS + Neon)

1. `npm i`, скопируйте `.env.example` → `.env` (DATABASE_URL из Neon, JWT_SECRET, MASTER_PASSWORD).
2. Ваши таблицы Players / Cities / Regions остаются как есть. Выполните вручную `server/extras.sql`
   (служебные `game_state` и `orders`). Там же — рекомендуемые PRIMARY KEY и колонки city_owner/city_location (пара numeric)/player_color.
3. Карту положите в `public/map.png`.
4. `npm run dev` → http://localhost:5173

Связь кода со схемой: `server/config.ts`. Новые колонки в таблицах подхватываются автоматически
(кэш схемы 30 с): они появятся в карточке города и в админ-редакторе.
Пароли: поддерживаются и открытый текст, и bcrypt; пароли, заданные через админку, хэшируются.

## Координаты городов
`city_location` — пара numeric в одной колонке (`numeric[]`, значение вида `{1250.35, 830.1}`, либо тип `point`).
По умолчанию это пиксели картинки `public/map.png` (любая точность). Переключатель — `coordSystem` в `server/config.ts`.
Админ может включить «расставлять города кликом»: выбрать город, кликнуть по карте — запишутся точные координаты.
