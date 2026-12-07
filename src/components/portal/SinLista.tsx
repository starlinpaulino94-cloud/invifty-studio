/** Lo que se ve cuando la invitación aún no existe (el equipo todavía la está haciendo). */
export default function SinLista() {
  return (
    <div className="bg-white/5 border border-dashed border-white/15 rounded-2xl p-8 text-center">
      <p className="text-white text-sm font-medium">Tu invitación todavía está en manos del equipo</p>
      <p className="text-white/50 text-xs mt-1">En cuanto esté lista podrás cargar tus invitados y organizar tus mesas desde aquí. Te avisamos por WhatsApp.</p>
    </div>
  );
}
