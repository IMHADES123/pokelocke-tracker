import { useTrainers } from './OwnerFilter';
import { imageSrc } from '../api';

const low = (t) => (t || '').trim().toLowerCase();

// Burbuja de un entrenador: su foto de perfil si subió una, o su inicial sobre su color.
// className decide el tamaño (owner-avatar, profile-avatar, db-av…); color fuerza otro fondo.
export default function TrainerAvatar({ name, className = 'owner-avatar', color, style, title }) {
  const list = useTrainers();
  const t = list.find((x) => low(x.name) === low(name));
  const bg = color || t?.color || '#3a3a48';
  const photo = t?.photo_url;
  return (
    <span
      className={`${className}${photo ? ' has-photo' : ''}`}
      style={{ background: bg, ...style }}
      title={title}
    >
      {photo
        ? <img src={imageSrc(photo)} alt="" loading="lazy" />
        : (name || '?')[0]?.toUpperCase()}
    </span>
  );
}
