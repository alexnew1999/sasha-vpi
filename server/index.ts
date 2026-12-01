import 'dotenv/config';
import express, { Request, Response, NextFunction } from 'express';
import { Pool } from 'pg';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { createHash, timingSafeEqual } from 'crypto';
import { CFG, TKey } from './config';

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const SECRET = process.env.JWT_SECRET!;
const MASTER = process.env.MASTER_PASSWORD!;
const app = express();
app.use(express.json());

const q = (s: string) => '"' + s.replace(/"/g, '""') + '"';
const TABLES = Object.keys(CFG.tables) as TKey[];

// ---------- интроспекция схемы (кэш 30 с) — новые колонки подхватываются сами ----------
type Meta = Record<TKey, { table: string; cols: string[]; types: Record<string, string> }>;
let cache: { at: number; m: Meta } | null = null;
async function meta(): Promise<Meta> {
  if (cache && Date.now() - cache.at < 30_000) return cache.m;
  const m = {} as Meta;
  for (const k of TABLES) {
    const { rows } = await pool.query(
      `SELECT table_name, column_name, data_type FROM information_schema.columns
       WHERE table_schema='public' AND lower(table_name)=lower($1) ORDER BY ordinal_position`, [CFG.tables[k]]);
    if (!rows.length) throw new Error(`Таблица ${CFG.tables[k]} не найдена`);
    m[k] = { table: rows[0].table_name, cols: rows.map(r => r.column_name), types: Object.fromEntries(rows.map(r => [r.column_name, r.data_type])) };
  }
  cache = { at: Date.now(), m };
  return m;
}

// ---------- авторизация ----------
type Claims = { role: 'player' | 'admin'; player?: string };
const sign = (c: Claims) => jwt.sign(c, SECRET, { expiresIn: '12h' });
const auth = (role?: 'admin') => (req: Request, res: Response, next: NextFunction) => {
  try {
    const c = jwt.verify((req.headers.authorization || '').replace('Bearer ', ''), SECRET) as Claims;
    if (role && c.role !== role) return res.status(403).json({ error: 'forbidden' });
    (req as any).claims = c; next();
  } catch { res.status(401).json({ error: 'unauthorized' }); }
};
const wrap = (fn: (req: Request, res: Response) => Promise<any>) => (req: Request, res: Response) =>
  fn(req, res).catch(e => { console.error(e); res.status(500).json({ error: String(e.message) }); });

const sha = (s: string) => createHash('sha256').update(s).digest();
// Поддерживает и bcrypt-хэш ($2...), и пароль «как есть» (пока вы вводите руками)
async function checkPw(stored: string | null, given: string) {
  if (!stored) return false;
  return stored.startsWith('$2') ? bcrypt.compare(given, stored) : timingSafeEqual(sha(stored), sha(given));
}

app.get('/api/players/public', wrap(async (_req, res) => {
  const m = await meta(); const t = m.players;
  const cols = [CFG.keys.players, 'player_country'].filter(c => t.cols.includes(c));
  const { rows } = await pool.query(`SELECT ${cols.map(q).join(',')} FROM ${q(t.table)}`);
  res.json(rows.map(r => ({ name: r[CFG.keys.players], country: r.player_country ?? '' })));
}));

app.post('/api/login', wrap(async (req, res) => {
  const m = await meta(); const t = m.players;
  const { rows } = await pool.query(
    `SELECT ${q(CFG.passwordCol)} AS pw FROM ${q(t.table)} WHERE ${q(CFG.keys.players)}=$1`, [req.body.name]);
  if (!rows[0] || !(await checkPw(rows[0].pw, String(req.body.password ?? ''))))
    return res.status(401).json({ error: 'Неверное имя или пароль' });
  res.json({ token: sign({ role: 'player', player: req.body.name }) });
}));

app.post('/api/admin/login', wrap(async (req, res) => {
  if (!req.body.masterPassword || !timingSafeEqual(sha(MASTER), sha(String(req.body.masterPassword))))
    return res.status(401).json({ error: 'Неверный мастер-пароль' });
  res.json({ token: sign({ role: 'admin' }) });
}));

// ---------- состояние ----------
app.get('/api/state', auth(), wrap(async (req, res) => {
  const c: Claims = (req as any).claims; const m = await meta();
  const data: Record<string, any[]> = {};
  for (const k of TABLES) data[k] = (await pool.query(`SELECT * FROM ${q(m[k].table)}`)).rows;
  data.players.forEach(p => delete p[CFG.passwordCol]);          // пароли никогда не уходят на клиент
  const game = (await pool.query('SELECT * FROM game_state WHERE id=1')).rows[0];
  const myOrder = c.role === 'player'
    ? (await pool.query('SELECT payload FROM orders WHERE player_name=$1 AND turn=$2', [c.player, game.turn])).rows[0]?.payload ?? {}
    : null;
  const schema = {
    tables: Object.fromEntries(TABLES.map(k => [k, { cols: m[k].cols, key: CFG.keys[k] }])),
    passwordCol: CFG.passwordCol, playerColorCol: CFG.playerColorCol, cityOwnerCol: CFG.cityOwnerCol,
    cityLocationCol: CFG.cityLocationCol, coordSystem: CFG.coordSystem,
  };
  res.json({ me: c, game, schema, ...data, myOrder });
}));

app.put('/api/orders', auth(), wrap(async (req, res) => {
  const c: Claims = (req as any).claims;
  if (c.role !== 'player') return res.status(403).json({ error: 'players only' });
  const g = (await pool.query('SELECT turn,status FROM game_state WHERE id=1')).rows[0];
  if (g.status !== 'running') return res.status(409).json({ error: 'Игра на паузе' });
  await pool.query(
    `INSERT INTO orders (player_name,turn,payload) VALUES ($1,$2,$3)
     ON CONFLICT (player_name,turn) DO UPDATE SET payload=EXCLUDED.payload`,
    [c.player, g.turn, JSON.stringify(req.body)]);
  res.json({ ok: true });
}));

// ---------- админ: универсальное редактирование любых таблиц ----------
const tableOf = (req: Request): TKey => {
  const t = req.params.t as TKey;
  if (!TABLES.includes(t)) throw new Error('unknown table');
  return t;
};
async function prep(k: TKey, body: any, mt: Meta[TKey]) {
  const cols = mt.cols;
  const out: Record<string, any> = {};
  for (const [c, v] of Object.entries(body)) {
    if (!cols.includes(c)) continue;                              // только реальные колонки
    const type = mt.types[c];
    let val: any = v === '' ? null : v;
    if (val !== null && typeof val === 'object') {
      // пара чисел → формат колонки: numeric[] => {x,y}, point => (x,y), иначе JSON
      if (Array.isArray(val) && type === 'ARRAY') val = `{${val.join(',')}}`;
      else if (Array.isArray(val) && type === 'point') val = `(${val.join(',')})`;
      else val = JSON.stringify(val);
    } else if (typeof val === 'string' && type === 'ARRAY' && !val.trim().startsWith('{')) {
      val = `{${val.replace(/[()\[\]]/g, '')}}`;                  // "12.5, 40" → {12.5, 40}
    }
    if (k === 'players' && c === CFG.passwordCol) {
      if (!val) continue;                                          // пустой пароль не затирает старый
      if (!String(val).startsWith('$2')) val = await bcrypt.hash(String(val), 10);
    }
    out[c] = val;
  }
  return out;
}

app.patch('/api/admin/:t/:key', auth('admin'), wrap(async (req, res) => {
  const k = tableOf(req); const m = (await meta())[k];
  const d = await prep(k, req.body, m); const keys = Object.keys(d);
  if (!keys.length) return res.json({ ok: true });
  const sets = keys.map((c, i) => `${q(c)}=$${i + 2}`).join(',');
  await pool.query(`UPDATE ${q(m.table)} SET ${sets} WHERE ${q(CFG.keys[k])}=$1`, [req.params.key, ...keys.map(c => d[c])]);
  res.json({ ok: true });
}));

app.post('/api/admin/:t', auth('admin'), wrap(async (req, res) => {
  const k = tableOf(req); const m = (await meta())[k];
  const d = await prep(k, req.body, m); const keys = Object.keys(d);
  await pool.query(
    `INSERT INTO ${q(m.table)} (${keys.map(q).join(',')}) VALUES (${keys.map((_, i) => '$' + (i + 1)).join(',')})`,
    keys.map(c => d[c]));
  res.json({ ok: true });
}));

app.delete('/api/admin/:t/:key', auth('admin'), wrap(async (req, res) => {
  const k = tableOf(req); const m = (await meta())[k];
  await pool.query(`DELETE FROM ${q(m.table)} WHERE ${q(CFG.keys[k])}=$1`, [req.params.key]);
  res.json({ ok: true });
}));

app.patch('/api/admin/game', auth('admin'), wrap(async (req, res) => {
  const { status, turn, params } = req.body;
  await pool.query(
    `UPDATE game_state SET status=COALESCE($1,status), turn=COALESCE($2,turn), params=COALESCE($3,params) WHERE id=1`,
    [status ?? null, turn ?? null, params ? JSON.stringify(params) : null]);
  res.json({ ok: true });
}));

app.get('/api/admin/orders', auth('admin'), wrap(async (_req, res) => {
  res.json((await pool.query(
    'SELECT o.player_name, o.payload FROM orders o JOIN game_state g ON g.turn=o.turn')).rows);
}));

// Завершение хода: вся игровая логика — в resolveTurn()
app.post('/api/admin/end-turn', auth('admin'), wrap(async (_req, res) => {
  const db = await pool.connect();
  try {
    await db.query('BEGIN');
    const g = (await db.query('SELECT * FROM game_state WHERE id=1 FOR UPDATE')).rows[0];
    const orders = (await db.query('SELECT player_name, payload FROM orders WHERE turn=$1', [g.turn])).rows;
    await resolveTurn(db, g, orders);
    await db.query('UPDATE game_state SET turn=turn+1 WHERE id=1');
    await db.query('COMMIT');
    res.json({ turn: g.turn + 1 });
  } catch (e) { await db.query('ROLLBACK'); throw e; } finally { db.release(); }
}));

async function resolveTurn(_db: any, _game: any, _orders: { player_name: string; payload: any }[]) {
  // TODO: правила игры (приросты населения, бои, дипломатия) на основе приказов
}

// app.listen(+(process.env.PORT || 3001), () => console.log('API on', process.env.PORT || 3001));
export { app };

// Importing this module from the Netlify function must not bind a port.
const serverlessRuntime = process.env.NETLIFY || process.env.AWS_LAMBDA_FUNCTION_NAME;
if (!serverlessRuntime) {
  const PORT = process.env.PORT || 3000;
  app.listen(PORT, () => console.log(`Server running on ${PORT}`));
}