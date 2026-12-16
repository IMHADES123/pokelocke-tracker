import LockeTypeSelect from './LockeTypeSelect';
import NavTabs from './NavTabs';
import Icon from './Icon';
import { Link } from 'react-router-dom';
import { getSession, logout } from '../session';
import TrainerAvatar from './TrainerAvatar';
import { useTrainer, shownName } from './OwnerFilter';

export default function Navbar({ lockeTypes = [], activeTypeId, onSelect, onAddType }) {
  const me = getSession()?.trainer;
  const prof = useTrainer(me?.name); // color y foto al día (no los de la sesión guardada)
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
            <Link to="/perfil" className="user-link" title="Mi perfil">
              <TrainerAvatar name={me.name} className="profile-avatar" color={prof?.color || me.color} />
              <span className="user-name">{shownName(prof, me.name)}</span>
            </Link>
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
