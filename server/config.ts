// Единственное место, где код «знает» про вашу схему. Остальное читается из БД динамически.
export const CFG = {
  tables: { players: 'Players', cities: 'Cities', regions: 'Regions' },   // регистр не важен
  keys: { players: 'player_name', cities: 'city_name', regions: 'region_name' }, // ключ строки (лучше сделать PRIMARY KEY)
  passwordCol: 'player_password',
  // Необязательные колонки — появятся в игре, когда вы их добавите в таблицы:
  playerColorCol: 'player_color',   // цвет игрока на карте (#rrggbb)
  cityOwnerCol: 'city_owner',       // player_name владельца города
  // Позиция города — ПАРА numeric в одной колонке: тип numeric[] ({x,y}) или point.
  cityLocationCol: 'city_location',
  // 'pixels' — координаты в пикселях картинки public/map.png (любая точность, напр. 1250.35);
  // 'percent' — 0..100 от размера карты.
  coordSystem: 'pixels' as 'pixels' | 'percent',
};
export type TKey = keyof typeof CFG.tables;
