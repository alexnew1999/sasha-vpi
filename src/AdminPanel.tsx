import { useState } from 'react';
import { api } from './api';
import type { Row, State, TKey } from './types';

const TITLES: Record<TKey, string> = { players: 'Игроки', cities: 'Города', regions: 'Регионы' };

export default function AdminPanel({ state, reload }: { state: State; reload: () => void }) {
  const [tab, setTab] = useState<TKey>('players');
  const [msg, setMsg] = useState('');
  const run = async (fn: () => Promise<unknown>) => {
    try { await fn(); setMsg('Сохранено'); reload(); } catch (e: any) { setMsg(e.message); }
  };
  return (
    <div className="card">
      <h3>Админ-панель</h3>
      <button className="danger" onClick={() => confirm(`Завершить ход ${state.game.turn}?`) && run(api.endTurn)}>
        Завершить ход {state.game.turn}
      </button>
      <label>Статус игры
        <select value={state.game.status} onChange={e => run(() => api.patchGame({ status: e.target.value }))}>
          <option value="running">идёт</option><option value="paused">пауза</option><option value="finished">завершена</option>
        </select>
      </label>
      <div className="tabs">
        {(Object.keys(TITLES) as TKey[]).map(t => (
          <button key={t} className={t === tab ? 'on' : ''} onClick={() => setTab(t)}>{TITLES[t]}</button>
        ))}
      </div>
      <TableEditor key={tab} t={tab} state={state} rows={state[tab]} run={run} />
      {msg && <div className="hint">{msg}</div>}
    </div>
  );
}

function TableEditor({ t, state, rows, run }: { t: TKey; state: State; rows: Row[]; run: (f: () => Promise<unknown>) => void }) {
  const { cols, key } = state.schema.tables[t];
  const pw = t === 'players' ? state.schema.passwordCol : null;
  const [draft, setDraft] = useState<Row>({});
  return (
    <div className="editor">
      {rows.map(r => (
        <details key={r[key]}>
          <summary>{r[key]}</summary>
          {cols.map(c => (
            <Cell key={c} label={c === pw ? `${c} (новый)` : c} value={c === pw ? '' : r[c] ?? ''}
              onSave={v => run(() => api.patchRow(t, r[key], { [c]: v }))} />
          ))}
          <button className="danger" onClick={() => confirm(`Удалить ${r[key]}?`) && run(() => api.delRow(t, r[key]))}>Удалить</button>
        </details>
      ))}
      <details>
        <summary>+ Добавить</summary>
        {cols.map(c => (
          <label key={c}>{c}<input value={draft[c] ?? ''} onChange={e => setDraft({ ...draft, [c]: e.target.value })} /></label>
        ))}
        <button onClick={() => run(async () => { await api.addRow(t, draft); setDraft({}); })}>Добавить</button>
      </details>
    </div>
  );
}

function Cell({ label, value, onSave }: { label: string; value: unknown; onSave: (v: string) => void }) {
  const [v, setV] = useState(String(value));
  return (
    <label>{label}
      <input value={v} onChange={e => setV(e.target.value)} onBlur={() => v !== String(value) && onSave(v)} />
    </label>
  );
}
