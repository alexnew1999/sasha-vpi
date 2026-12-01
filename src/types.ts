export type Row = Record<string, any>;
export type TKey = 'players' | 'cities' | 'regions';
export interface Schema {
  tables: Record<TKey, { cols: string[]; key: string }>;
  passwordCol: string; playerColorCol: string; cityOwnerCol: string; cityLocationCol: string; coordSystem: 'pixels' | 'percent';
}
export interface State {
  me: { role: 'player' | 'admin'; player?: string };
  game: { turn: number; status: string; params: Row };
  schema: Schema; players: Row[]; cities: Row[]; regions: Row[]; myOrder: Row | null;
}
