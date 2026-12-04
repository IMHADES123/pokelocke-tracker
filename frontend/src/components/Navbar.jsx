import LockeTypeSelect from './LockeTypeSelect';
import SectionSelect from './SectionSelect';
import { getSession, logout } from '../session';

export default function Navbar({ lockeTypes = [], activeTypeId, onSelect, onAddType }) {
  const me = getSession()?.trainer;
  return (
    <header className="navbar">
      <div className="brand">
        <span className="pokeball" />
        <span className="brand-name">PokéLocke Tracker</span>
      </div>

      <div className="nav-actions">
        {onSelect && (
          <LockeTypeSelect
            lockeTypes={lockeTypes}
            activeTypeId={activeTypeId}
            onSelect={onSelect}
          />
        )}
        <SectionSelect />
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
            <span>{me.name}</span>
            <button className="btn-ghost" onClick={logout}>Salir</button>
          </div>
        )}
      </div>
    </header>
  );
}