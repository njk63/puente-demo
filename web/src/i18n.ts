// Lightweight per-device i18n (MERGE-PLAN step 6, ported from the demo's EN/ES
// setup). The dictionary is keyed by the English string itself, so wrapping a
// literal in t("…") is a drop-in and any untranslated string falls back to English
// gracefully. The choice is per device (localStorage), so a player can read Spanish
// while the projector on another device stays English. Names of organizations and
// places are never translated.
import { create } from "zustand";

export type Lang = "en" | "es";
const KEY = "puente.lang";

// Spanish translations for the coordination platform. Interface strings + scenario
// text (stage names, role-page chrome, needs module). Add entries here; missing keys
// stay English. Pledge/offer/receipt/commitment and the illustrative badge are gone.
const ES: Record<string, string> = {
  // header / scenario bar / chrome
  "Map": "Mapa", "Change role": "Cambiar rol", "Notifications": "Notificaciones",
  "Advisory": "Aviso", "Landfall": "Toca tierra",
  // module names
  "Home": "Inicio", "Forecast & Alerts": "Pronóstico y alertas", "Needs": "Necesidades",
  "Logistics & Delivery": "Logística y entrega", "Permits & Access": "Permisos y acceso",
  "Requests & Bulletins": "Solicitudes y boletines", "Key Contacts": "Contactos clave",
  // short phone-tab labels
  "Forecast": "Pronóstico", "Logistics": "Logística", "Permits": "Permisos",
  "Requests": "Solicitudes", "Contacts": "Contactos",
  // group labels
  "Situation": "Situación", "Coordination": "Coordinación", "Operations": "Operaciones",
  "Government": "Gobierno", "Company": "Empresa", "NGO": "ONG", "Big Screen": "Pantalla grande",
  // stage names
  "Blue": "Azul", "Green": "Verde", "Yellow": "Amarillo", "Orange": "Naranja", "Red": "Rojo", "After": "Después",
  "held": "en pausa",
  // alert band
  "Category": "Categoría", "landfall in": "toca tierra en", "at landfall": "al tocar tierra",
  "Issued automatically from the official forecast. You can hold it, advance it, or step it down.":
    "Emitido automáticamente desde el pronóstico oficial. Puede mantenerlo, adelantarlo o bajarlo.",
  "Issued from the official forecast.": "Emitido desde el pronóstico oficial.",
  "Hold at": "Mantener en", "Release hold": "Reanudar", "Advance early": "Adelantar",
  // home sections
  "Since you last looked": "Desde su última visita", "Nothing new since your last visit.": "Nada nuevo desde su última visita.",
  "Needs your action": "Acciones necesarias",
  "You're clear for now. New items appear here as the storm advances.": "Todo en orden por ahora. Aparecerán elementos aquí conforme avance la tormenta.",
  "You're clear here for now. New items appear as the storm advances.": "Todo en orden por ahora. Aparecerán elementos conforme avance la tormenta.",
  "Your view of the map": "Su vista del mapa",
  "Open map →": "Abrir mapa →", "Open map": "Abrir mapa", "Open the Map →": "Abrir el mapa →", "Open the full map →": "Abrir el mapa completo →",
  "Live from partners": "En vivo de los socios", "No partner activity yet.": "Sin actividad de socios aún.",
  "Next hours": "Próximas horas", "Due now": "Pendiente ahora", "Next stage recommends": "La siguiente etapa recomienda",
  "Nothing scheduled for you before the next color.": "Nada programado para usted antes del siguiente color.",
  "None right now.": "Nada por ahora.", "None.": "Ninguno.", "waiting": "en espera",
  // sources / deadlines
  "from a partner": "de un socio", "AI layer": "capa de IA", "the platform": "la plataforma",
  "Raised by the platform": "Detectado por la plataforma",
  // buttons (actions) — needs model
  "Approve": "Aprobar", "Deny": "Denegar", "Accept": "Aceptar", "Reject": "Rechazar",
  "Dispatch": "Despachar", "Send": "Enviar", "Send request": "Enviar solicitud", "Send to the EOC": "Enviar al COE",
  "Validate the AI estimate": "Validar la estimación de IA", "Claim": "Reclamar", "Decline": "Rechazar",
  "Issue waivers and crew passes": "Emitir exenciones y pases de cuadrilla",
  "Accept (goods go to the army)": "Aceptar (los bienes van al ejército)",
  "Negotiate (visibility and authorization, no custody)": "Negociar (visibilidad y autorización, sin custodia)",
  "Reject": "Rechazar",
  "Update": "Actualizar", "Release": "Liberar", "Deliver to shelter": "Entregar al refugio", "Deliver all": "Entregar todo",
  "Fill": "Surtir", "Relay": "Retransmitir", "Relay to companies": "Retransmitir a las empresas",
  "Submit a need": "Enviar una necesidad", "Post an EOC need": "Publicar una necesidad del COE",
  "Open in Needs": "Abrir en Necesidades", "Claim all open needs in your zone": "Reclamar todas las necesidades abiertas de su zona",
  "Fill all claimed needs for your items": "Surtir todas las necesidades reclamadas de sus artículos",
  // needs module + tables
  "The AI posts the first estimate. The EOC and NGOs amend it. NGOs claim needs; companies fill them and deliver to the NGO that claimed them. Nothing here is binding.":
    "La IA publica la primera estimación. El COE y las ONG la ajustan. Las ONG reclaman necesidades; las empresas las surten y entregan a la ONG que las reclamó. Nada aquí es vinculante.",
  "Shipments on the move and where goods are going": "Envíos en camino y a dónde va la mercancía",
  "Shelter": "Refugio", "Covered": "Cubierto", "Short of": "Falta de", "in about": "en aprox.", "Item": "Artículo", "To": "A", "Due": "Vence",
  "Status": "Estado", "Check": "Verificación",
  "All shelters are covered.": "Todos los refugios están cubiertos.",
  "Nothing moving yet.": "Nada en movimiento aún.", "No bulletins yet.": "Sin boletines aún.",
  "No requests involving you yet.": "Aún no hay solicitudes que le involucren.", "No permit requests.": "Sin solicitudes de permiso.",
  "Still at the opening color.": "Aún en el color inicial.", "Alert-color history": "Historial del color de alerta",
  "No seat": "Sin asiento", "Go to your role page →": "Ir a su página de rol →",
  // KPI labels (needs model) + "today"
  "Today:": "Hoy:",
  "needs posted": "necesidades publicadas", "needs filled": "necesidades surtidas", "needs unclaimed": "necesidades sin reclamar",
  "shelters still short": "refugios aún cortos", "shelters still short in your zone": "refugios aún cortos en su zona",
  "needs you're filling": "necesidades que está surtiendo", "your deliveries in transit": "sus entregas en tránsito",
  "needs waiting for a supplier": "necesidades esperando proveedor", "company deliveries in transit": "entregas de empresas en tránsito",
  "requests pending at the EOC": "solicitudes pendientes en el COE",
  "open needs in your zone": "necesidades abiertas en su zona", "your claims": "sus reclamaciones", "deliveries coming to you": "entregas que le llegan",
  // role-specific table titles
  "Shelters still short": "Refugios aún cortos", "Incoming deliveries and your shelters": "Entregas entrantes y sus refugios",
  "Needs you're filling": "Necesidades que está surtiendo", "Needs waiting for a supplier": "Necesidades esperando proveedor", "Your zone": "Su zona",
  "Exception queue": "Cola de excepciones", "landfall": "toca tierra", "ago": "atrás",
  // advisory stage lines (REVISION §C short forms)
  "Get ready. Confirm locations.": "Prepárese. Confirme ubicaciones.",
  "Stage goods outside the zone. Claim needs.": "Acopie mercancía fuera de la zona. Reclame necesidades.",
  "Into NGO warehouses. Waivers issued.": "A las bodegas de las ONG. Exenciones emitidas.",
  "Finish shelter deliveries. Hold the rest outside.": "Termine las entregas a refugios. Mantenga lo demás fuera.",
  "Hold. Everyone shelters.": "Alto. Todos a refugio.",
  "Water, food, power, then debris.": "Agua, comida, energía, luego escombros.",
};

interface LangState { lang: Lang; setLang: (l: Lang) => void; }
const initial: Lang = (typeof localStorage !== "undefined" && localStorage.getItem(KEY) === "es") ? "es" : "en";
export const useLang = create<LangState>((set) => ({
  lang: initial,
  setLang: (lang) => { try { localStorage.setItem(KEY, lang); } catch { /* ignore */ } set({ lang }); },
}));

export function tr(s: string, lang: Lang): string { return lang === "es" ? (ES[s] ?? s) : s; }
export function useT() {
  const lang = useLang((s) => s.lang);
  const setLang = useLang((s) => s.setLang);
  return { t: (s: string) => tr(s, lang), lang, setLang };
}
