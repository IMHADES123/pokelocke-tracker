import { useEffect, useState } from 'react';
import { getLockeTypes, getLockesFull, createLockeType } from '../api';
import Navbar from '../components/Navbar';
import LockeHeader from '../components/LockeHeader';
import ChampionCard from '../components/ChampionCard';
import Modal from '../components/Modal';
import LockeTypeForm from '../components/LockeTypeForm';
import OwnerFilter, { passes } from '../components/OwnerFilter';

function LockeSection({ locke }) {
  const [open, setOpen] = useState(false);
  // En un Duallocke cada entrenador tiene su propio Hall de la Fama
  const halls = [locke.trainer, locke.trainer2].filter(Boolean).map((t) => ({
    trainer: t,
    champions: locke.champions.filter(
      (c) => (c.trainer || locke.trainer).toLowerCase() === t.toLowerCase()
    ),
  }));

  return (
    <section>
      <LockeHeader locke={locke} open={open} onToggle={() => setOpen(!open)} />
      {open && (
        <main className="content">
          {halls.map(({ trainer, champions }) => (
            <div key={trainer}>
              <h2>{halls.length > 1 ? `Hall de la Fama de ${trainer}` : 'Hall de la Fama'}</h2>
              <div className="grid">
                {champions.map((c) => <ChampionCard key={c.id} champion={c} />)}
              </div>
              {champions.length === 0 && (
                <p className="muted">Aún no hay campeones.</p>
              )}
            </div>
          ))}
        </main>
      )}
    </section>
  );
}

export default function Mostrar() {
  const [lockeTypes, setLockeTypes] = useState([]);
  const [activeTypeId, setActiveTypeId] = useState(null);
  const [lockes, setLockes] = useState([]);
  const [error, setError] = useState('');
  const [owner, setOwner] = useState('all');

  useEffect(() => {
    getLockeTypes()
      .then((t) => {
        setLockeTypes(t);
        if (t.length) setActiveTypeId(t[0].id);
      })
      .catch((e) => setError(e.message));
  }, []);

  // Un solo endpoint devuelve todos los lockes del tipo con sus campeones
  useEffect(() => {
    if (!activeTypeId) return;
    let cancelled = false;
    getLockesFull(activeTypeId)
      .then((full) => { if (!cancelled) setLockes(full); })
      .catch((e) => setError(e.message));
    return () => { cancelled = true; };
  }, [activeTypeId]);

  const [typeModal, setTypeModal] = useState(false);

  const saveType = async (data) => {
    try {
      const t = await createLockeType(data);
      setLockeTypes((prev) => [...prev, t]);
      setActiveTypeId(t.id);
      setTypeModal(false);
      setError('');
    } catch (e) {
      setError(e.message);
    }
  };

  const shown = lockes.filter((l) => passes(owner, l.trainer, l.trainer2));

  return (
    <>
      <Navbar
        lockeTypes={lockeTypes}
        activeTypeId={activeTypeId}
        onSelect={setActiveTypeId}
        onAddType={() => setTypeModal(true)}
      />
      <div className="owner-bar"><OwnerFilter value={owner} onChange={setOwner} /></div>
      {error && <p className="error">⚠ {error}</p>}

      {shown.length === 0 && !error && (
        <p className="empty">No hay lockes de este tipo todavía. Créalos en “Administrar”.</p>
      )}

      {shown.map((locke) => (
        <LockeSection key={locke.id} locke={locke} />
      ))}

      {typeModal && (
        <Modal title="Nuevo tipo de locke" onClose={() => setTypeModal(false)}>
          <LockeTypeForm onSave={saveType} onCancel={() => setTypeModal(false)} />
        </Modal>
      )}
    </>
  );
}