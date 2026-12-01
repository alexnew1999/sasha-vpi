import { useCallback, useEffect, useState } from 'react';
import { api, getToken, setToken } from './api';
import type { State } from './types';
import Login from './Login';
import MapView from './MapView';
import AdminPanel from './AdminPanel';

export default function App() {
  const [state, setState] = useState<State | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [orderText, setOrderText] = useState('');
  const [msg, setMsg] = useState('');
  const [placing, setPlacing] = useState(false);
  const authed = !!getToken();

  const reload = useCallback(() => api.state().then(s => {
    setState(s);
    setOrderText(t => t || JSON.stringify(s.myOrder ?? {}, null, 1));
  }).catch(() => {}), []);

  useEffect(() => {
    if (!authed) return;
    reload();
    const t = setInterval(reload, 10000);
    return () => clearInterval(t);
  }, [authed, reload]);

  if (!authed) return <Login />;
  if (!state) return <div className="card">Загрузка…</div>;

  const { schema } = state;
  const isAdmin = state.me.role === 'admin';
  const me = state.players.find(p => p[schema.tables.players.key] === state.me.player);
  const city = state.cities.find(c => c[schema.tables.cities.key] === selected);

  const sendOrders = async () => {
    try { await api.saveOrders(JSON.parse(orderText)); setMsg('Приказы сохранены'); } catch (e: any) { setMsg(e.message); }
  };

  const place = (x: number, y: number) => {
    if (!city) return;
    api.patchRow('cities', city[schema.tables.cities.key], { [schema.cityLocationCol]: [x, y] })
      .then(reload).catch((e: any) => alert(e.message));
  };

  return (
    <div className="layout">
      <header>
        <b>Год {state.game.turn}</b> · {state.game.status}
        {me && <span> · {me.player_name}{me.player_country && ` (${me.player_country})`}{me.player_dynasty && ` · ${me.player_dynasty}`}</span>}
        {isAdmin && <span> · АДМИН</span>}
        {/* {isAdmin && (
          <label className="inline">
            <input type="checkbox" checked={placing} onChange={e => setPlacing(e.target.checked)} />
            расставлять города кликом{placing && (city ? ` (выбран: ${city[schema.tables.cities.key]})` : ' — выберите город')}
          </label>
        )} */}
        <button onClick={() => { setToken(null); location.reload(); }}>Выйти</button>
      </header>
      <MapView cities={state.cities} players={state.players} schema={schema} selected={selected} onSelect={setSelected}
        onPlace={isAdmin && placing && city ? place : undefined} />
      <aside>
        {city && (
          <div className="card">
            <h3>{city[schema.tables.cities.key]}</h3>
            {schema.tables.cities.cols.filter(c => c !== schema.tables.cities.key).map(c => (
              <div key={c}><span className="hint">{c}:</span> {String(city[c] ?? '—')}</div>
            ))}
          </div>
        )}
        {/* {isAdmin ? <AdminPanel state={state} reload={reload} /> : (
          <div className="card">
            <h3>Приказы на ход {state.game.turn}</h3>
            <textarea rows={8} value={orderText} onChange={e => setOrderText(e.target.value)} />
            <button onClick={sendOrders}>Сохранить</button>
            {msg && <div className="hint">{msg}</div>}
          </div>
        )} */}
      </aside>
    </div>
  );
}
