import LockeTypeSelect from './LockeTypeSelect';
import NavTabs from './NavTabs';
import Icon from './Icon';
import { getSession, logout } from '../session';

export default function Navbar({ lockeTypes = [], activeTypeId, onSelect, onAddType }) {
  const me = getSession()?.trainer;
  return (
    <header className="navbar">
      <div className="brand">
        <span className="pokeball" />
        <span className="brand-name">PokéLocke<span className="brand-extra"> Tracker</span></span>
      </div>

      <NavTabs />

      <div className="nav-actions">
        {onSelect && (
          <LockeTypeSelect
            lockeTypes={lockeTypes}
            activeTypeId={activeTypeId}
            onSelect={onSelect}
          />
        )}
        {onAddType && (
          <button className="btn-add" onClick={onAddType}>
            + Añadir Tipo de Locke
          </button>
        )}
        {me && (
          <div className="user-chip">
            <span className="profile-avatar" style={{ background: me.color }} title={me.name}>
              {me.name[0]?.toUpperCase()}
            </span>
            <span className="user-name">{me.name}</span>
            <button className="btn-ghost btn-logout" onClick={logout} aria-label="Salir" title="Salir">
              <Icon name="logout" size={16} />
              <span className="logout-text">Salir</span>
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
