import { useEffect, useState } from 'react';
import { getTrainers, login } from '../api';
import { saveSession } from '../session';
import TrainerAvatar from '../components/TrainerAvatar';

// Pantalla de entrada: eliges tu perfil y pones tu contraseña.
// La primera vez que entras, esa contraseña queda guardada como la tuya.
export default function Login({ onLogin }) {
  const [trainers, setTrainers] = useState([]);
  const [picked, setPicked] = useState(null);
  const [password, setPassword] = useState('');
  const [accessKey, setAccessKey] = useState('');
  const [needsKey, setNeedsKey] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    getTrainers().then(setTrainers).catch((e) => setError(e.message));
  }, []);

  const first = picked && !picked.has_password;

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const data = await login({ name: picked.name, password, access_key: accessKey });
      saveSession(data);
      onLogin(data);
    } catch (err) {
      if (/clave de acceso/i.test(err.message)) setNeedsKey(true);
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login">
      <div className="login-card">
        <div className="brand login-brand">
          <span className="pokeball" />
          <span className="brand-name">PokéLocke Tracker</span>
        </div>
        <p className="muted">¿Quién va a jugar?</p>

        <div className="login-profiles">
          {trainers.map((t) => (
            <button
              key={t.id}
              type="button"
              className={`profile ${picked?.id === t.id ? 'active' : ''}`}
              style={{ '--profile': t.color }}
              onClick={() => { setPicked(t); setError(''); setPassword(''); }}
            >
              <TrainerAvatar name={t.name} className="profile-avatar" />
              <span>{t.name}</span>
            </button>
          ))}
        </div>

        {picked && (
          <form className="form" onSubmit={submit}>
            <label>
              {first ? 'Crea tu contraseña (mínimo 4 caracteres)' : 'Contraseña'}
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoFocus
                required
                minLength={first ? 4 : undefined}
                autoComplete={first ? 'new-password' : 'current-password'}
              />
            </label>
            {first && needsKey && (
              <label>
                Clave de acceso de la app (solo esta vez)
                <input type="password" value={accessKey} onChange={(e) => setAccessKey(e.target.value)} required />
              </label>
            )}
            {error && <p className="error">{error}</p>}
            <button className="btn-primary" type="submit" disabled={busy}>
              {busy ? 'Entrando…' : `Entrar como ${picked.name}`}
            </button>
          </form>
        )}
        {!picked && error && <p className="error">{error}</p>}
      </div>
    </div>
  );
}
