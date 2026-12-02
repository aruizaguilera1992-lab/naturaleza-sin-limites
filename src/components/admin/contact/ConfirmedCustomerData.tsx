import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { RefreshCw } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { confirmedCustomer, confirmedPersonalFields, type ConfirmedBooking, type ConfirmedDossier, type PersonalContact } from '@/lib/confirmedCustomer';
import type { DossierParticipant } from '@/lib/activityDossier';

interface Props { contact: PersonalContact; onUse: (fields: { nombre: string; phone: string }) => void }

export function ConfirmedCustomerData({ contact, onUse }: Props) {
  const [bookings, setBookings] = useState<ConfirmedBooking[]>([]);
  const [dossiers, setDossiers] = useState<ConfirmedDossier[]>([]);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const b = await supabase.from('bookings').select('id, contact_id, status').eq('contact_id', contact.id).eq('status', 'confirmada');
        if (b.error) throw b.error;
        if (!alive || !b.data?.length) return;
        const d = await supabase.from('activity_dossiers').select('id, booking_id, status, completed_at, participants').in('booking_id', b.data.map((r) => r.id)).eq('status', 'completado').order('completed_at', { ascending: false });
        if (d.error) throw d.error;
        if (alive) { setBookings(b.data); setDossiers((d.data ?? []) as unknown as ConfirmedDossier[]); }
      } catch { if (alive) setFailed(true); }
    })();
    return () => { alive = false; };
  }, [contact.id]);
  const p: DossierParticipant | null = confirmedCustomer(contact, bookings, dossiers);
  if (failed) return <p role="status" className="text-sm text-muted-foreground">No se pudieron cargar los datos confirmados del dossier.</p>;
  if (!p) return null;
  const fields = confirmedPersonalFields(p);
  const measures = [p.heightCm && `Estatura: ${p.heightCm} cm`, p.weightKg && `Peso: ${p.weightKg} kg`, p.chestCm && `Pecho: ${p.chestCm} cm`, p.waistCm && `Cintura: ${p.waistCm} cm`, p.hipCm && `Cadera: ${p.hipCm} cm`, p.headCm && `Cabeza: ${p.headCm} cm`, p.footEu && `Pie: ${p.footEu} EU`].filter(Boolean).join(' · ');
  const values = [
    ['DNI/NIE o pasaporte', p.docId], ['Fecha de nacimiento', p.birthDate ? p.birthDate.split('-').reverse().join('/') : null],
    ['Contacto de emergencia', p.emergencyName || p.emergencyPhone ? `${p.emergencyName ?? ''} · ${p.emergencyPhone ?? ''}` : null], ['Salud relevante', p.health],
    ['Medidas', measures], ['Neopreno', p.wetsuitSize], ['Escarpín', p.bootieSize],
    ['Tutor/a legal', p.participantType === 'minor' ? p.guardianName : null],
    ['Material y necesidades', [...(p.extras ?? []), p.extrasNote].filter(Boolean).join(' · ')],
  ];
  return <section aria-labelledby="crm-confirmed" className="mt-5 border-t border-border pt-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 id="crm-confirmed" className="font-heading text-sm font-semibold uppercase tracking-wide text-foreground">Datos confirmados para la actividad</h3>
      {fields && <Button type="button" variant="outline" size="sm" onClick={() => onUse(fields)}><RefreshCw className="mr-1 h-4 w-4" />Usar nombre y teléfono confirmados</Button>}
    </div>
    <dl className="mt-3 grid gap-3 sm:grid-cols-2">{values.filter(([, value]) => value).map(([label, value]) => <div key={label}><dt className="text-xs text-muted-foreground">{label}</dt><dd className="mt-1 break-words text-sm text-foreground">{value}</dd></div>)}</dl>
  </section>;
}