import { EMAIL_BRAND as B, escapeEmail as esc } from "./bookingEmail.ts";

export interface DossierEmailInput {
  activity: string; date?: string | null; link: string; needs: string[]; rules: string[];
  scheduleRows?: string; whatsappGroup?: string | null; canyoning?: boolean; testNotice?: boolean;
}

// Shared dossier email layout: large logo header, clear sections, big CTA.
export function renderDossierEmail(d: DossierEmailInput): string {
  const list = (items: string[]) => items.map((x) => `<tr><td valign="top" style="padding:0 10px 10px 0;color:${B.orange};font-size:18px;line-height:1.5">&#10003;</td><td style="padding:0 0 10px;font-size:17px;line-height:1.5;color:${B.ink}">${esc(String(x))}</td></tr>`).join("");
  const section = (title: string, items: string[]) => items.length ? `<tr><td style="padding:0 24px 20px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${B.surface};border-radius:10px"><tr><td style="padding:20px 22px"><h2 style="margin:0 0 14px;font-size:20px;line-height:1.3;color:${B.ink}">${esc(title)}</h2><table role="presentation" cellpadding="0" cellspacing="0">${list(items)}</table></td></tr></table></td></tr>` : "";
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Pasos a seguir</title></head><body style="margin:0;padding:0;background:#ffffff;font-family:Arial,Helvetica,sans-serif;color:${B.ink}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:20px 8px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;border-collapse:collapse;border:1px solid ${B.line};border-radius:12px;overflow:hidden">
<tr><td align="center" bgcolor="${B.dark}" style="padding:32px 24px;border-bottom:5px solid ${B.orange}"><img src="${B.logo}" alt="Naturaleza Sin Límites" width="200" style="display:block;width:200px;height:auto;margin:0 auto 16px;border:0"><div style="font-size:28px;font-weight:bold;line-height:1.2;color:#ffffff;letter-spacing:0.5px">NATURALEZA <span style="color:${B.orange}">SIN LÍMITES</span></div><div style="font-size:15px;margin-top:8px;color:#dddddd">Aventura en Málaga · Andalucía</div></td></tr>
${d.testNotice ? `<tr><td style="padding:20px 24px 0"><p style="margin:0;padding:10px 14px;background:#FFF3CD;border-radius:8px;font-size:14px">Correo de prueba · datos ficticios</p></td></tr>` : ""}
<tr><td style="padding:28px 24px 20px"><p style="margin:0 0 6px;font-size:14px;font-weight:bold;letter-spacing:2px;text-transform:uppercase;color:${B.orange}">Pasos a seguir</p><h1 style="margin:0;font-size:28px;line-height:1.25;color:${B.ink}">${esc(d.activity)}</h1>${d.date ? `<p style="margin:8px 0 0;font-size:17px;color:${B.muted}">${esc(d.date)}</p>` : ""}<p style="margin:16px 0 0;font-size:17px;line-height:1.6">¡Ya casi está! Aquí tienes lo que necesitas saber para preparar tu actividad.</p></td></tr>
${d.whatsappGroup ? `<tr><td style="padding:0 24px 20px"><a href="${esc(d.whatsappGroup)}" style="display:inline-block;background:#25D366;color:#ffffff;padding:14px 22px;border-radius:8px;text-decoration:none;font-weight:bold;font-size:17px">Unirme al grupo de WhatsApp</a></td></tr>` : ""}
${d.scheduleRows ? `<tr><td style="padding:0 24px 20px"><h2 style="margin:0 0 10px;font-size:20px">Cómo será el día</h2><table role="presentation" cellpadding="0" cellspacing="0" style="font-size:16px;line-height:1.5">${d.scheduleRows}</table></td></tr>` : ""}
${section("Qué necesitas", d.needs)}${section("Normas de participación", d.rules)}
<tr><td style="padding:8px 24px 28px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:2px solid ${B.orange};border-radius:10px"><tr><td style="padding:22px"><h2 style="margin:0 0 10px;font-size:20px">Último paso: tu ficha de participación</h2><p style="margin:0 0 18px;font-size:17px;line-height:1.6">Rellena una ficha por cada participante con sus medidas para preparar el equipo${d.canyoning ? " (neopreno y escarpines incluidos)" : ""}. Si hay menores, adjunta la autorización firmada.</p><a href="${esc(d.link)}" style="display:inline-block;background:${B.orange};color:#ffffff;padding:16px 28px;border-radius:8px;text-decoration:none;font-weight:bold;font-size:18px">Completar ficha</a></td></tr></table></td></tr>
<tr><td style="padding:20px 24px;border-top:1px solid ${B.line};font-size:14px;line-height:1.7;color:${B.muted}">¿Dudas? <a href="${B.whatsapp}" style="color:${B.ink};font-weight:bold">WhatsApp +34 685 60 95 42</a><br>Si el botón no funciona, copia este enlace: <span style="word-break:break-all">${esc(d.link)}</span></td></tr>
</table></td></tr></table></body></html>`;
}
