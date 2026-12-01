import { useEffect, useState } from 'react';
import { api, setToken } from './api';

export default function Login() {
  const [admin, setAdmin] = useState(false);
  const [players, setPlayers] = useState<{ id: number; name: string; country: string }[]>([]);
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => { api.publicPlayers().then(p => { setPlayers(p); if (p[0]) setName(p[0].name); }).catch(() => {}); }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const { token } = admin ? await api.adminLogin(password) : await api.login(name, password);
      setToken(token); location.reload();
    } catch (e: any) { setErr(e.message); }
  };

  return (
    <form className="card login" onSubmit={submit}>
      <h2>{admin ? 'Вход администратора' : 'Вход игрока'}</h2>
      {!admin && (
        <select value={name} onChange={e => setName(e.target.value)}>
          {players.map(p => <option key={p.name} value={p.name}>{p.name}{p.country && ` — ${p.country}`}</option>)}
        </select>
      )}
      <input type="password" autoFocus placeholder={admin ? 'Мастер-пароль' : 'Пароль'} value={password} onChange={e => setPassword(e.target.value)} />
      {err && <div className="err">{err}</div>}
      <button>Войти</button>
      <a href="#" onClick={e => { e.preventDefault(); setAdmin(!admin); setErr(''); }}>
        {admin ? '← Я игрок' : 'Я администратор'}
      </a>
    </form>
  );
}
