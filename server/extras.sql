-- Две служебные таблицы (ход игры и приказы). Выполните вручную в Neon SQL Editor.
CREATE TABLE IF NOT EXISTS game_state (
  id INT PRIMARY KEY DEFAULT 1,
  turn INT NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'running',   -- running | paused | finished
  params JSONB NOT NULL DEFAULT '{}'
);
INSERT INTO game_state (id) VALUES (1) ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS orders (
  player_name TEXT NOT NULL,
  turn INT NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}',
  PRIMARY KEY (player_name, turn)
);

-- Рекомендуется (для надёжной адресации строк и привязки на карте):
-- ALTER TABLE "Players" ADD PRIMARY KEY (player_name);
-- ALTER TABLE "Cities"  ADD PRIMARY KEY (city_name);
-- ALTER TABLE "Regions" ADD PRIMARY KEY (region_name);
-- ALTER TABLE "Cities"  ADD COLUMN city_owner varchar;
-- Позиция города — пара numeric {x,y} (в пикселях картинки map.png). Колонка numeric одним числом не подходит:
-- ALTER TABLE "Cities" DROP COLUMN city_location;
-- ALTER TABLE "Cities" ADD COLUMN city_location numeric[];   -- пример значения: '{1250.35, 830.1}'
-- ALTER TABLE "Players" ADD COLUMN player_color varchar;
