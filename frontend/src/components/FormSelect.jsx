// Selector de forma; solo aparece si la especie tiene más de una
export default function FormSelect({ forms, form, onChange }) {
  if (!forms.length) return null;
  return (
    <label>Forma
      <select value={form} onChange={(e) => onChange(e.target.value)}>
        {forms.map((o) => <option key={o.name} value={o.name}>{o.label}</option>)}
      </select>
    </label>
  );
}
