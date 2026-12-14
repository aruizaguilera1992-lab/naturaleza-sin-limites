import { Link } from "react-router-dom";
import { ArrowRight, UserRound } from "lucide-react";

export function AccountInvitation({ compact = false }: { compact?: boolean }) {
  return (
    <aside className={`rounded-xl border border-primary/35 bg-primary/10 text-left ${compact ? "p-4" : "p-5"}`} aria-label="Mi cuenta">
      <div className="flex items-start gap-3">
        <UserRound className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
        <div>
          <p className="font-heading text-sm font-bold text-foreground">Lleva tus aventuras contigo</p>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
            Crea tu perfil voluntario en Mi cuenta. Podrás pedir la vinculación con tus reservas; no es obligatorio para reservar y no te suscribe a comunicaciones comerciales.
          </p>
          <Link to="/mi-cuenta" className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-md font-semibold text-primary hover:text-foreground">
            Ir a Mi cuenta <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </aside>
  );
}
