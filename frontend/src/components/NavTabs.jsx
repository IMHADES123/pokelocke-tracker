import { useEffect, useRef, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { SECTIONS } from '../sections';
import useOnline from '../useOnline';
import Icon from './Icon';

// Menú "Más": las secciones que no caben en la barra
function MoreMenu({ items, className, label, up }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const { pathname } = useLocation();
  const active = items.some((s) => s.path === pathname);

  useEffect(() => {
    const handler = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  return (
    <div className="more-wrap" ref={ref}>
      <button
        type="button"
        className={`${className} ${active ? 'active' : ''}`}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <span className="nav-ico"><Icon name={up ? 'menu' : 'more'} size={20} /></span>
        <span>{label}</span>
      </button>
      {open && (
        <div className={`more-menu ${up ? 'up' : ''}`}>
          {items.map((s) => (
            <NavLink key={s.path} to={s.path} end className="more-item" onClick={() => setOpen(false)}>
              <Icon name={s.icon} />
              {s.label}
            </NavLink>
          ))}
        </div>
      )}
    </div>
  );
}

// Pestañas con íconos (PC) y barra fija abajo (celular)
export default function NavTabs() {
  const online = useOnline();
  const visible = SECTIONS.filter((s) => online || !s.online);
  const main = visible.filter((s) => s.main);
  const mobile = visible.filter((s) => s.mobile);

  return (
    <>
      <nav className="nav-tabs" aria-label="Secciones">
        {main.map((s) => (
          <NavLink key={s.path} to={s.path} end className="nav-tab">
            <Icon name={s.icon} />
            <span>{s.short}</span>
          </NavLink>
        ))}
        <MoreMenu items={visible.filter((s) => !s.main)} className="nav-tab" label="Más" />
      </nav>

      <nav className="bottom-nav" aria-label="Secciones">
        {mobile.map((s) => (
          <NavLink key={s.path} to={s.path} end className="bottom-tab">
            <span className="nav-ico"><Icon name={s.icon} size={20} /></span>
            <span>{s.short}</span>
          </NavLink>
        ))}
        <MoreMenu items={visible.filter((s) => !s.mobile)} className="bottom-tab" label="Más" up />
      </nav>
    </>
  );
}
