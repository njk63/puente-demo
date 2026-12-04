// Lightweight per-device i18n (MERGE-PLAN step 6, ported from the demo's EN/ES
// setup). The dictionary is keyed by the English string itself, so wrapping a
// literal in t("…") is a drop-in and any untranslated string falls back to English
// gracefully. The choice is per device (localStorage), so a player can read Spanish
// while the projector on another device stays English. Names of organizations and
// places are never translated.
import { create } from "zustand";

export type Lang = "en" | "es";
const KEY = "puente.lang";

// Spanish translations. Interface strings + scenario text (stage names, inject and
// bulletin wording, role-page chrome). Add entries here; missing keys stay English.
const ES: Record<string, string> = {
  // header / scenario bar / chrome
  "Map": "Mapa", "Change role": "Cambiar rol", "Notifications": "Notificaciones",
  "(fictional storm)": "(tormenta ficticia)", "(fictional)": "(ficticia)", "Advisory": "Aviso", "Round": "Ronda", "of": "de", "Landfall": "Toca tierra",
  "Illustrative scenario · fictional storm · no organization has committed to these figures":
    "Escenario ilustrativo · tormenta ficticia · ninguna organización se ha comprometido con estas cifras",
  // module names
  "Home": "Inicio", "Forecast & Alerts": "Pronóstico y alertas", "Needs & Commitments": "Necesidades y compromisos",
  "Logistics & Delivery": "Logística y entrega", "Permits & Access": "Permisos y acceso",
  "Requests & Bulletins": "Solicitudes y boletines", "Key Contacts": "Contactos clave",
  // short phone-tab labels
  "Forecast": "Pronóstico", "Needs": "Necesidades", "Logistics": "Logística", "Permits": "Permisos",
  "Requests": "Solicitudes", "Contacts": "Contactos",
  // group labels
  "Situation": "Situación", "Coordination": "Coordinación", "Operations": "Operaciones",
  "Government": "Gobierno", "Company": "Empresa", "Retail Association": "Asociación de comercio", "NGO": "ONG", "Big Screen": "Pantalla grande",
  // stage names
  "Blue": "Azul", "Green": "Verde", "Yellow": "Amarillo", "Orange": "Naranja", "Red": "Rojo", "After": "Después",
  "held": "en pausa",
  // alert band
  "Category": "Categoría", "landfall in": "toca tierra en", "at landfall": "al tocar tierra",
  "The alert color changed on its own with the official forecast.": "El color de alerta cambió por sí solo con el pronóstico oficial.",
  "You can hold it or advance early.": "Puede mantenerlo o adelantarlo.",
  "Hold at": "Mantener en", "Release hold": "Reanudar", "Advance early": "Adelantar",
  // home sections
  "Since you last looked": "Desde su última visita", "Nothing new since your last visit.": "Nada nuevo desde su última visita.",
  "Needs your action": "Acciones necesarias",
  "You're clear for now. New items appear here as the storm advances.": "Todo en orden por ahora. Aparecerán elementos aquí conforme avance la tormenta.",
  "You're clear here for now. New items appear as the storm advances.": "Todo en orden por ahora. Aparecerán elementos conforme avance la tormenta.",
  "Your view of the map": "Su vista del mapa",
  "The shared map with your sites highlighted and everyone else dimmed.": "El mapa compartido con sus sitios resaltados y los demás atenuados.",
  "Open map →": "Abrir mapa →", "Open map": "Abrir mapa", "Open the Map →": "Abrir el mapa →", "Open the full map →": "Abrir el mapa completo →",
  "Live from partners": "En vivo de los socios", "No partner activity yet.": "Sin actividad de socios aún.",
  "Next hours": "Próximas horas", "Due now": "Pendiente ahora", "The next color sets off": "El siguiente color activa",
  "Nothing scheduled for you before the next color.": "Nada programado para usted antes del siguiente color.",
  "None right now.": "Nada por ahora.", "None.": "Ninguno.", "waiting": "en espera",
  // sources / deadlines
  "from a partner": "de un socio", "AI layer": "capa de IA", "the platform": "la plataforma",
  "Raised by the platform": "Detectado por la plataforma",
  // buttons (actions)
  "Review and approve": "Revisar y aprobar", "Allocate offer": "Asignar oferta", "Approve": "Aprobar", "Deny": "Denegar",
  "Meet": "Cumplir", "Partial": "Parcial", "Cannot": "No puede", "Accept": "Aceptar", "Reject": "Rechazar",
  "Post offer": "Publicar oferta", "Dispatch": "Despachar", "Send": "Enviar", "Send request": "Enviar solicitud",
  "Report shortfall": "Reportar faltante", "Unexpected need": "Necesidad imprevista",
  "Propose reassignment to the EOC": "Proponer reasignación al COE", "Send to the EOC": "Enviar al COE",
  "Choose in Needs & Commitments": "Elegir en Necesidades y compromisos",
  // module purposes + headings
  "Needs (shelters still short:": "Necesidades (refugios aún cortos:",
  "Your commitments": "Sus compromisos", "Commitments": "Compromisos",
  "Your shipments": "Sus envíos", "Shipments": "Envíos",
  "Your requests": "Sus solicitudes", "Bulletins (from the EOC)": "Boletines (del COE)",
  "Key contacts": "Contactos clave", "Waivers": "Exenciones",
  "Move goods (you pick the route and truck; destinations from the approved list)":
    "Mover mercancía (usted elige la ruta y el camión; destinos de la lista aprobada)",
  "Report over-capacity (post an offer)": "Reportar sobrecapacidad (publicar una oferta)",
  "Report a shortfall or an unexpected need": "Reportar un faltante o una necesidad imprevista",
  "Request a waiver or crew pass": "Solicitar una exención o pase de cuadrilla",
  "Post a request (no free chat — typed records only)": "Publicar una solicitud (sin chat libre — solo registros)",
  "Shelter": "Refugio", "Covered": "Cubierto", "Short of": "Falta de", "in about": "en aprox.", "Item": "Artículo", "To": "A", "Due": "Vence",
  "Status / response": "Estado / respuesta", "Status": "Estado", "Check": "Verificación",
  "All shelters are covered.": "Todos los refugios están cubiertos.", "No offers yet.": "Sin ofertas aún.",
  "Nothing moving yet.": "Nada en movimiento aún.", "No bulletins yet.": "Sin boletines aún.",
  "No requests involving you yet.": "Aún no hay solicitudes que le involucren.", "No permit requests.": "Sin solicitudes de permiso.",
  "Still at the opening color.": "Aún en el color inicial.", "Alert-color history": "Historial del color de alerta",
  "The official forecast drives the alert color": "El pronóstico oficial determina el color de alerta",
  "No seat": "Sin asiento", "Go to your role page →": "Ir a su página de rol →",
  // KPI labels + "today"
  "Today:": "Hoy:",
  "shelter needs met before landfall": "necesidades de refugio cubiertas antes de tocar tierra",
  "shelters still short": "refugios aún cortos", "trucks stranded in the core": "camiones varados en el núcleo",
  "open issues assigned to you": "incidencias abiertas asignadas a usted",
  "your pledges released": "sus compromisos liberados", "your offers open": "sus ofertas abiertas",
  "pledges released on time": "compromisos liberados a tiempo", "shortfalls across members": "faltantes entre miembros",
  "offers open": "ofertas abiertas", "incoming deliveries": "entregas entrantes", "receipts to log": "recibos por registrar",
  // role-specific table titles
  "Shelters still short": "Refugios aún cortos", "Your pledges and shipments": "Sus compromisos y envíos",
  "Shortfalls across members": "Faltantes entre miembros", "Incoming deliveries and your shelters": "Entregas entrantes y sus refugios",
  "Exception queue": "Cola de excepciones", "landfall": "toca tierra", "ago": "atrás",
  // stage job lines (§5.2)
  "Get ready. Confirm pledges and receivers.": "Prepárese. Confirme compromisos y receptores.",
  "Move goods toward staging outside the zone.": "Mueva mercancía hacia el acopio fuera de la zona.",
  "Goods into coastal warehouses. Waivers issued.": "Mercancía a bodegas costeras. Exenciones emitidas.",
  "Finish shelter deliveries. Hold everything else outside.": "Termine las entregas a refugios. Mantenga lo demás fuera.",
  "Hold. Everyone shelters, no entry to the zone.": "Alto. Todos a refugio, sin entrada a la zona.",
  "Deliver and verify: water, food, power, then debris.": "Entregue y verifique: agua, comida, energía, luego escombros.",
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
