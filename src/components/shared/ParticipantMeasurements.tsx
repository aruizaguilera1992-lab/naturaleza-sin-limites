import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { suggestBootie, suggestWetsuit, type DossierParticipant } from '@/lib/activityDossier';

export interface ParticipantMeasurementsProps {
  participant: DossierParticipant;
  index: number;
  update: (key: keyof DossierParticipant, value: string) => void;
  attach: (file: File) => void;
  uploading: boolean;
  canyoning?: boolean;
  equipmentOnly?: boolean;
}

export function ParticipantMeasurements({ participant: p, index, update, attach, uploading, canyoning = false, equipmentOnly = false }: ParticipantMeasurementsProps) {
  const measure = (key: 'minorAge' | 'heightCm' | 'weightKg' | 'waistCm' | 'headCm' | 'chestCm' | 'hipCm' | 'footEu', label: string, unit: string) => (
    <label className="block text-sm text-foreground">{label}
      <div className="mt-1 flex items-center gap-2"><Input type="number" min={key === 'minorAge' ? 0 : 0.1} max={key === 'minorAge' ? 17 : undefined} step={key === 'minorAge' ? 1 : 'any'} className="min-w-0 bg-background" value={p[key] ?? ''} onChange={(e) => update(key, e.target.value)} /><span className="text-muted-foreground">{unit}</span></div>
    </label>
  );
  const wetsuit = canyoning ? suggestWetsuit(p) : null;
  const bootie = canyoning ? suggestBootie(p.footEu) : null;
  return <div className="mt-4 space-y-4 border-t border-border pt-4">
    <fieldset><legend className="mb-2 text-sm font-medium text-foreground">Tipo de participante</legend>
      <div className="flex flex-wrap gap-x-5 gap-y-2">
        <label className="flex items-center gap-2 text-sm text-foreground"><input type="radio" name={`participant-type-${index}`} checked={p.participantType === 'adult'} onChange={() => update('participantType', 'adult')} />Adulto (18 años o más)</label>
        <label className="flex items-center gap-2 text-sm text-foreground"><input type="radio" name={`participant-type-${index}`} checked={p.participantType === 'minor'} onChange={() => update('participantType', 'minor')} />Menor de 18 años</label>
      </div>
    </fieldset>
    {canyoning && <div><label htmlFor={`wetsuit-table-${index}`} className="block text-sm text-foreground">Tabla de neopreno SELAND</label>
      <Select value={p.sizeGroup || undefined} onValueChange={(value) => update('sizeGroup', value)}>
        <SelectTrigger id={`wetsuit-table-${index}`} className="mt-1"><SelectValue placeholder="Elige tabla" /></SelectTrigger>
        <SelectContent><SelectItem value="nino">Niño</SelectItem><SelectItem value="hombre">Hombre</SelectItem><SelectItem value="mujer">Mujer</SelectItem></SelectContent>
      </Select>
    </div>}
    <div className="grid gap-4 sm:grid-cols-2">
      {p.participantType === 'minor' && measure('minorAge', 'Edad, solo si es menor', 'años')}
      {!equipmentOnly && measure('heightCm', 'Estatura sin calzado', 'cm')}
      {!equipmentOnly && measure('weightKg', 'Peso aproximado sin equipo', 'kg')}
      {canyoning && measure('chestCm', 'Contorno de pecho', 'cm')}
      {measure('waistCm', 'Contorno de cintura a la altura del ombligo', 'cm')}
      {canyoning && measure('hipCm', 'Contorno de cadera', 'cm')}
      {measure('headCm', 'Contorno de cabeza justo por encima de las cejas', 'cm')}
      {canyoning && measure('footEu', 'Número de pie', 'EU')}
    </div>
    {canyoning && (wetsuit || bootie) && <div className="space-y-1 text-sm text-primary">
      {wetsuit && <p>Neopreno SELAND sugerido: <strong>{wetsuit}</strong></p>}
      {bootie && <p>Escarpín SELAND sugerido: <strong>{bootie}</strong></p>}
    </div>}
    <p className="text-sm text-muted-foreground">{canyoning ? 'Mide pecho, cintura, cadera y cabeza con una cinta flexible, sin apretar. El día de la actividad comprobaremos el ajuste del neopreno, los escarpines, el casco y el arnés.' : 'Mide la cintura y la cabeza con una cinta flexible, sin apretar. El día de la actividad comprobaremos el ajuste del casco y del arnés.'}</p>
    {p.participantType === 'minor' && <div className="space-y-3">
      <label className="block text-sm text-foreground">Nombre y apellidos de la madre, padre o tutor/a legal<Input className="mt-1 bg-background" value={p.guardianName ?? ''} maxLength={120} onChange={(e) => update('guardianName', e.target.value)} /></label>
      <label className="block text-sm text-foreground">Participación de menores: adjunta la autorización firmada de la madre, padre o tutor/a legal.
        <Input type="file" className="mt-2 h-auto bg-background file:mr-3 file:text-foreground" accept="application/pdf,image/jpeg,image/png" disabled={uploading} onChange={(e) => { const file = e.target.files?.[0]; if (file) attach(file); e.target.value = ''; }} />
      </label>
      <p className="text-xs text-muted-foreground">PDF, JPG o PNG · máximo 5 MB · documento privado.</p>
      {uploading && <p role="status" className="text-sm text-primary">Adjuntando autorización…</p>}
      {p.authorization && <p className="break-words text-sm text-primary" role="status">Autorización adjunta: {p.authorization.name}</p>}
    </div>}
  </div>;
}