import React, { useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@supabase/supabase-js";
import ciudadEscenaImg from "./assets/ciudad.webp";
import continentImg from "./assets/continente.webp";
/* El terreno cercano reutiliza el continente para no superar el límite de tamaño */
const terrainImg = continentImg;
/* Sin muñecos en movimiento: los sprites de ciudadanos se retiraron de la escena.
   Las peticiones viven en el panel Voces de la Ciudad, sin figuras caminando. */
const campesinoA = "", campesinoB = "", panaderaA = "", panaderaB = "";
const herreroA = "", herreroB = "", comercianteA = "", comercianteB = "";
const guardiaA = "", guardiaB = "", ninoA = "", ninoB = "";
const ancianaA = "", ancianaB = "", lenadorA = "", lenadorB = "";
import imgPrincipal from "./assets/edificio_principal.webp";
import imgHerreria from "./assets/edificio_herreria.webp";
import imgMolino from "./assets/edificio_molino.webp";
import imgCuartel from "./assets/edificio_cuartel.webp";
import imgArqueria from "./assets/edificio_arqueria.webp";
import imgEstablo from "./assets/edificio_establo.webp";
import imgMercado from "./assets/edificio_mercado.webp";
import imgAserradero from "./assets/edificio_aserradero.webp";
import imgCantera from "./assets/edificio_cantera.webp";
import imgMina from "./assets/edificio_mina.webp";
import imgAcademia from "./assets/edificio_academia.webp";
import imgTaller from "./assets/edificio_taller_asedio.webp";
import imgArmeria from "./assets/edificio_armeria.webp";
import imgAlmacen from "./assets/edificio_almacen.webp";
import imgBastion from "./assets/edificio_bastion.webp";
import imgGranja from "./assets/edificio_granja.webp";
import imgHospital from "./assets/edificio_hospital.webp";
import imgIglesia from "./assets/edificio_iglesia.webp";
import imgCerveceria from "./assets/edificio_cerveceria.webp";
import imgGateria from "./assets/edificio_gateria.webp";
/* Gatos y ratas ya no se dibujan moviéndose: solo números en Salud y Ánimo. */
const gatoA = "", gatoB = "", rataA = "", rataB = "";
/* La escena de la capital SOLO se usa en Ciudad/portal/héroe.
   El Mundo dibuja su propio terreno orgánico con gradientes y biomas:
   nunca debe reutilizar la imagen de la ciudad (esa era la falla). */
const cityImg = ciudadEscenaImg;
const legionesImg = imgCuartel;
const forjaImg = imgHerreria;
const BUILDING_IMG: Record<string, string> = {
  castle: imgPrincipal, forge: imgHerreria, molino: imgMolino, barracks: imgCuartel,
  archery: imgArqueria, stable: imgEstablo, market: imgMercado, wood: imgAserradero,
  cantera: imgCantera, stone: imgCantera, onimine: imgMina, academy: imgAcademia,
  siegeworks: imgTaller, armory: imgArmeria, warehouse: imgAlmacen, bastion: imgBastion, farm: imgGranja,
  hospital: imgHospital, iglesia: imgIglesia, cerveceria: imgCerveceria, gateria: imgGateria,
};

/* ============================================================
   IMPERIO DE BLOQUES: REINOS SALVAJES
   Despliegue propio: GitHub + Vercel + Supabase.
   Fase 1: cuentas privadas con Supabase Auth.
   Perfil publico en player_profiles y estado privado en
   player_states, protegido por RLS con auth.uid().
   Sin variables de entorno guarda en este navegador.
   Nunca uses la clave secret/service_role en el cliente.
   ============================================================ */
const MARCH_TIME_SCALE = 60; // 1 minuto real = 1 hora de juego (servidor x1)

type Res = { wood: number; clay: number; iron: number; food: number; gold: number };
type UnitDef = { id: string; name: string; icon: string; atk: number; def: number; hp: number; speed: number; cap: number; cost: Partial<Res>; eat: number; cat: string; train: number; counter: string };
type UnitUp = { arma: number; armadura: number; disciplina: number };
type TrainJob = { id: string; unitId: string; qty: number; done: number; startedAt: number; perMs: number; costPaid: Partial<Res> };
type ResearchJob = { id: string; kind: "unit" | "global"; unitId?: string; path: string; level: number; label: string; startedAt: number; finishAt: number; costPaid: Partial<Res> };
type Civ = { id: string; name: string; icon: string; desc: string; units: UnitDef[] };
type March = { id: string; mission: string; tx: number; ty: number; label: string; troops: Record<string, number>; merchants: number; cargo: Res; withHero: boolean; departAt: number; arriveAt: number; durMs: number; phase: "ida" | "vuelta"; loot?: Res; note?: string; fromCity?: string; toCity?: string; brigade?: boolean; helpJobId?: string };
type Village = { id: string; name: string; x: number; y: number };
type ReportCat = "Batallas" | "Ataques" | "Construcción" | "Mejoras" | "Entrenamiento" | "Ciudadanos" | "Salud" | "Mundo";
type RacionId = "media" | "normal" | "generosa" | "doble";
type SaludState = { ratas: number; enfermos: number; gatos: number; cerveza: number; racion: RacionId; emigrados: number; rataGrave?: boolean; brote?: boolean; hospitalDesbordado?: boolean };
type Report = { id: string; at: number; title: string; body: string; kind: string; cat?: ReportCat; read?: boolean; x?: number; y?: number; building?: string; cityId?: string };
type SpotB = { type: string; level: number; inner?: number[] };
type BuildJob = { id: string; kind: "build" | "upgrade" | "inner" | "wall" | "wallUpgrade" | "wallInner"; spot?: number; wall?: number; type: string; target: number; innerIdx?: number; label: string; startedAt: number; finishAt: number; costPaid: Partial<Res> };
type GameState = {
  resources: Res; troops: Record<string, number>;
  spots: (null | SpotB)[]; walls: number[];
  tray?: SpotB[]; buildQueue?: BuildJob[]; wallInner?: number[][];
  villages: Village[]; activeVillage: string;
  marches: March[]; reports: Report[];
  hero: { name: string; look: string; level: number; xp: number; path: string; equip: Record<string, string>; inventory: string[]; mount: string };
  dragonStage: number; claimedQuests: string[]; cleared: string[]; explored: string[];
  waveIn: number; stats: { marches: number; battles: number; wins: number; founded: number; suministros?: number };
  happiness?: number; buffs?: ActiveBuff[]; petitions?: Petition[]; petitionNextAt?: number;
  salud?: SaludState;
  seasonStart?: number; lastSeason?: number;
  lastTick: number;
  upgrades: Record<string, UnitUp>; research: Record<string, number>;
  trainQueue: TrainJob[]; researchQueue: ResearchJob[];
  /* Ciudades independientes: la activa vive en los campos de arriba y
     cada ciudad inactiva guarda aquí su estado completo propio. */
  cityStates?: Record<string, CitySnapshot>;
  heroCity?: string;
  supplyRoutes?: SupplyRoute[];
  lastFounded?: { id: string; name: string; at: number } | null;
};
type CitySnapshot = {
  resources: Res; troops: Record<string, number>;
  spots: (null | SpotB)[]; walls: number[];
  tray: SpotB[]; buildQueue: BuildJob[]; wallInner: number[][];
  trainQueue: TrainJob[];
  happiness: number; buffs: ActiveBuff[]; petitions: Petition[]; petitionNextAt: number;
  salud: SaludState; waveIn: number;
};
type SupplyRoute = { id: string; fromId: string; toId: string; res: keyof Res; min: number; active: boolean; lastSentAt?: number; nextAt: number };
type Governor = { id: string; username: string; governor: string; email: string; civ: string; civLocked: boolean; power: number; castleLevel: number; dragonStage: number; state: GameState };
/* ===== Ciudad viva: buffs temporales y peticiones ciudadanas ===== */
type BuffKind = "produccion" | "comida" | "defensa" | "ataque" | "construccion" | "entrenamiento" | "investigacion" | "marcha" | "comercio" | "consumo";
type ActiveBuff = { id: string; name: string; icon: string; kind: BuffKind; pct: number; until: number; durMin: number };
type Petition = {
  id: string; tpl: string; name: string; role: string; district: string; text: string; title: string;
  reqKind: "entregar" | "edificio" | "interna" | "entrenar" | "investigar" | "suministro";
  res?: Partial<Res>; building?: string; target?: number; baseline?: number; unitIds?: string[]; reqLabel: string;
  buffId: string; buffName: string; buffIcon: string; buffKind: BuffKind; buffPct: number; buffMin: number;
  happy: number; expiresAt: number; createdAt: number; postponedUntil?: number;
};

const RES_META: { k: keyof Res; name: string; icon: string }[] = [
  { k: "wood", name: "Madera", icon: "🪵" }, { k: "clay", name: "Barro/Piedra", icon: "🧱" },
  { k: "iron", name: "Hierro", icon: "⛏️" }, { k: "food", name: "Comida", icon: "🌾" }, { k: "gold", name: "Oro", icon: "🪙" },
];
const emptyRes = (): Res => ({ wood: 0, clay: 0, iron: 0, food: 0, gold: 0 });

/* ===== Estaciones, épocas, felicidad, buffs y peticiones ===== */
const SEASON_MS = 8 * 60 * 1000;
const SEASONS = [
  { id: "primavera", name: "Primavera de Siembra", icon: "🌸", effect: "+20% comida", food: 1.2, comercio: 1, defensa: 1 },
  { id: "verano", name: "Verano de Vías", icon: "☀️", effect: "+15% comercio y velocidad de caravanas", food: 1, comercio: 1.15, defensa: 1 },
  { id: "otono", name: "Otoño de Cosecha", icon: "🍂", effect: "+25% comida y +10% madera", food: 1.25, comercio: 1, defensa: 1 },
  { id: "invierno", name: "Invierno de Brasa", icon: "❄️", effect: "−10% comida pero +15% defensa", food: 0.9, comercio: 1, defensa: 1.15 },
];
function seasonInfo(st: GameState, now = Date.now()) {
  const start = st.seasonStart ?? now;
  const cycle = Math.max(0, Math.floor((now - start) / SEASON_MS));
  const idx = cycle % 4;
  const endsIn = Math.max(0, Math.ceil((start + (cycle + 1) * SEASON_MS - now) / 1000));
  return { idx, season: SEASONS[idx], endsIn };
}
function eraInfo(castleLvl: number) {
  if (castleLvl >= 10) return { idx: 3, name: "Era de Estelafilo", icon: "✨" };
  if (castleLvl >= 6) return { idx: 2, name: "Era de Piraferro", icon: "🔥" };
  if (castleLvl >= 3) return { idx: 1, name: "Era de Onifilo", icon: "💎" };
  return { idx: 0, name: "Era de Cendra", icon: "🌑" };
}
/* ===== Salud y ánimo: ratas/gatos, gripe/hospital, iglesia, cerveza, raciones ===== */
const RACIONES: { id: RacionId; name: string; icon: string; mult: number; happy: number; salud: number; prod: number; crecimiento: number; desc: string }[] = [
  { id: "media", name: "Media ración", icon: "🥄", mult: 0.5, happy: -14, salud: -12, prod: 0.9, crecimiento: -8, desc: "Ahorra comida, pero la gente pasa hambre: baja felicidad, salud y producción." },
  { id: "normal", name: "Ración normal", icon: "🍞", mult: 1, happy: 0, salud: 0, prod: 1, crecimiento: 0, desc: "Lo justo para vivir y trabajar sin quejas." },
  { id: "generosa", name: "Ración generosa", icon: "🍲", mult: 1.5, happy: 9, salud: 7, prod: 1.06, crecimiento: 6, desc: "Platos llenos: más ánimo, salud y ritmo de trabajo." },
  { id: "doble", name: "Doble ración", icon: "🍗", mult: 2, happy: 16, salud: 12, prod: 1.12, crecimiento: 12, desc: "Banquete diario: felicidad y salud altas, si las reservas aguantan." },
];
function racionOf(st: GameState) { return RACIONES.find(r => r.id === (st.salud?.racion ?? "normal")) ?? RACIONES[1]; }
function saludOf(st: GameState): SaludState {
  return st.salud ?? { ratas: 12, enfermos: 0, gatos: 2, cerveza: 0, racion: "normal", emigrados: 0 };
}
function ensureSalud(s: GameState): SaludState {
  if (!s.salud) s.salud = { ratas: 12, enfermos: 0, gatos: 2, cerveza: 0, racion: "normal", emigrados: 0 };
  return s.salud;
}
function poblacionOf(st: GameState) { return Math.max(20, 40 + buildingCount(st) * 18 + castleLevel(st) * 25 + troopCount(st) - Math.round(saludOf(st).emigrados)); }
function hospitalCoverage(st: GameState) { const lvl = bLevel(st, "hospital"); return lvl * 350 + innerSum(st, "hospital", 0) * 40; }
function hospitalBeds(st: GameState) { const lvl = bLevel(st, "hospital"); return lvl === 0 ? 0 : 25 + 35 * lvl + innerSum(st, "hospital", 1) * 8; }
function hospitalNeededLevel(st: GameState) { return Math.max(1, Math.ceil(poblacionOf(st) / 350)); }
function catCapacity(st: GameState) { const lvl = bLevel(st, "gateria"); return lvl === 0 ? 3 : 6 + lvl * 6 + innerSum(st, "gateria", 0) * 2; }
function beerProduction(st: GameState) { const lvl = bLevel(st, "cerveceria"); return lvl === 0 ? 0 : lvl * 0.22 * (1 + innerSum(st, "cerveceria", 0) * 0.08 + innerSum(st, "cerveceria", 1) * 0.06); }
function beerConsumption(st: GameState) { return poblacionOf(st) * 0.00055; }
function feOf(st: GameState) { const lvl = bLevel(st, "iglesia"); return Math.min(100, lvl * 18 + innerSum(st, "iglesia", 1) * 4 + innerSum(st, "iglesia", 0) * 2); }
function rationFoodPerSec(st: GameState, racion = racionOf(st)) { return poblacionOf(st) * 0.0015 * racion.mult; }
function happinessSources(st: GameState): { label: string; val: number }[] {
  const sal = saludOf(st); const pop = poblacionOf(st);
  const iglesia = bLevel(st, "iglesia") * 4 + innerSum(st, "iglesia", 1) * 1.2 + innerSum(st, "iglesia", 2) * 1;
  const cervezaOk = bLevel(st, "cerveceria") > 0 && sal.cerveza > beerConsumption(st) * 60;
  const cerveza = bLevel(st, "cerveceria") === 0 ? 0 : cervezaOk ? 4 + bLevel(st, "cerveceria") * 1.5 + innerSum(st, "cerveceria", 1) * 0.6 : -5;
  const consuelo = Math.min(0.6, feOf(st) / 160); // la iglesia amortigua plagas y gripe
  const out: { label: string; val: number }[] = [
    { label: `${racionOf(st).icon} Ración: ${racionOf(st).name}`, val: racionOf(st).happy },
    { label: "⛪ Iglesia de la Aurora", val: Math.round(iglesia) },
    { label: bLevel(st, "cerveceria") === 0 ? "🍺 Sin cervecería" : cervezaOk ? "🍺 Cerveza en bodega" : "🍺 ¡Sin cerveza! La bodega está vacía", val: Math.round(cerveza) },
    { label: "💬 Peticiones cumplidas y ambiente", val: Math.max(-15, Math.min(20, Math.round((st.happiness ?? 65) - 65))) },
    { label: `🐀 Ratas (infestación ${Math.round(sal.ratas)}/100)`, val: -Math.round((sal.ratas / 100) * 18 * (1 - consuelo)) },
    { label: `🤧 Enfermos de gripe (${fmt(sal.enfermos)} de ${fmt(pop)})`, val: -Math.round(Math.min(1, sal.enfermos / Math.max(1, pop)) * 45 * (1 - consuelo)) },
  ];
  if (st.resources.food <= 1) out.push({ label: "🌾 Hambruna: sin comida guardada", val: -18 });
  return out;
}
function happinessOf(st: GameState) {
  const total = 55 + happinessSources(st).reduce((a, s) => a + s.val, 0);
  return Math.max(0, Math.min(100, Math.round(total)));
}
function happinessMult(st: GameState) { return 0.9 + (happinessOf(st) / 100) * 0.25; }
function activeBuffs(st: GameState, now = Date.now()) { return (st.buffs ?? []).filter(b => b.until > now); }
function buffMult(st: GameState, kind: BuffKind, now = Date.now()) {
  return activeBuffs(st, now).filter(b => b.kind === kind).reduce((a, b) => a * (1 + b.pct / 100), 1);
}
function buffTimeMult(st: GameState, kind: BuffKind) { return 1 / Math.max(0.4, buffMult(st, kind)); }
const BUFF_KIND_LABEL: Record<BuffKind, string> = {
  produccion: "producción", comida: "comida", defensa: "defensa", ataque: "ataque",
  construccion: "velocidad de construcción", entrenamiento: "velocidad de entrenamiento",
  investigacion: "velocidad de investigación", marcha: "velocidad de marcha",
  comercio: "comercio y caravanas", consumo: "consumo de comida",
};
const DISTRICTS = ["Distrito de la Plaza", "Distrito del Río", "Distrito de las Fraguas", "Distrito de los Graneros", "Distrito de las Vías", "Distrito de la Muralla", "Distrito de los Talleres", "Distrito de las Casas Altas"];
const CITIZEN_NAMES = ["Mira", "Tomasín", "Alba", "Ruy", "Sabela", "Iker", "Nerea", "Bruno", "Lúa", "Casilda", "Anxo", "Vera", "Hugo", "Marina", "Teo", "Iria", "Gonzalo", "Aitana", "León", "Ondina"];
type PetitionTpl = {
  id: string; title: string; role: string; text: string; seasons: string[]; minEra: number;
  reqKind: Petition["reqKind"]; res?: Partial<Res>; building?: string; buildingAlt?: string; unitIds?: string[]; n?: number;
  buffName: string; buffIcon: string; buffKind: BuffKind; buffPct: number; buffMin: number; happy: number;
};
const PETITION_TPLS: PetitionTpl[] = [
  { id: "pan", title: "Pan para la plaza", role: "Panadera", text: "El horno comunal se quedó sin harina y la plaza huele a nada. Trae comida y amaso para todo el barrio.", seasons: ["invierno", "otono"], minEra: 0, reqKind: "entregar", res: { food: 200 }, buffName: "Pan caliente", buffIcon: "🍞", buffKind: "produccion", buffPct: 15, buffMin: 10, happy: 6 },
  { id: "lena", title: "Leña antes del frío", role: "Leñador", text: "Las noches ya muerden. Con madera de sobra apilo troncos junto a cada puerta y nadie pasa frío.", seasons: ["invierno", "otono"], minEra: 0, reqKind: "entregar", res: { wood: 220 }, buffName: "Hogares encendidos", buffIcon: "🪵", buffKind: "defensa", buffPct: 15, buffMin: 10, happy: 6 },
  { id: "herramientas", title: "Herramientas nuevas", role: "Herrero", text: "Mis tenazas están melladas y el yunque canta desafinado. Mejora la herrería o tráeme hierro bueno.", seasons: ["primavera", "verano", "otono", "invierno"], minEra: 0, reqKind: "edificio", building: "forge", res: { iron: 180 }, buffName: "Fragua despierta", buffIcon: "🔨", buffKind: "construccion", buffPct: 20, buffMin: 10, happy: 6 },
  { id: "fiesta", title: "Fiesta de la cosecha", role: "Campesina", text: "Si pones comida y unas monedas, colgamos guirnaldas y la ciudad entera baila hasta la muralla.", seasons: ["otono", "verano"], minEra: 0, reqKind: "entregar", res: { food: 260, gold: 60 }, buffName: "Fiesta de la cosecha", buffIcon: "🎉", buffKind: "produccion", buffPct: 18, buffMin: 12, happy: 10 },
  { id: "patrulla", title: "Patrulla en la muralla", role: "Soldado", text: "De noche se oyen lobos tras el río. Entrena infantería nueva y la muralla dormirá tranquila.", seasons: ["invierno", "primavera"], minEra: 0, reqKind: "entrenar", unitIds: ["ligera", "pesada"], n: 10, buffName: "Muralla vigilada", buffIcon: "🛡️", buffKind: "defensa", buffPct: 18, buffMin: 12, happy: 6 },
  { id: "semillas", title: "Semillas de siembra", role: "Campesino", text: "La tierra está blanda y pide semilla. Mejora la granja o el molino y verás brotar el distrito.", seasons: ["primavera"], minEra: 0, reqKind: "edificio", building: "farm", buildingAlt: "molino", buffName: "Siembra bendita", buffIcon: "🌱", buffKind: "comida", buffPct: 22, buffMin: 12, happy: 7 },
  { id: "caravana", title: "Caravana segura", role: "Comerciante", text: "Mis mulas conocen cada piedra del camino. Levanta el mercado o envía un suministro y las vías serán nuestras.", seasons: ["verano"], minEra: 0, reqKind: "suministro", building: "market", buffName: "Vías seguras", buffIcon: "🐪", buffKind: "marcha", buffPct: 15, buffMin: 12, happy: 6 },
  { id: "tejados", title: "Tejados reparados", role: "Carpintera", text: "Tres casas gotean sobre la cuna de los críos. Madera y piedra, y dejo los tejados como escudos.", seasons: ["primavera", "otono"], minEra: 0, reqKind: "entregar", res: { wood: 180, clay: 160 }, buffName: "Casas secas", buffIcon: "🏠", buffKind: "produccion", buffPct: 12, buffMin: 10, happy: 9 },
  { id: "armas", title: "Armas para la guardia", role: "Guardia", text: "La guardia afila palos, gobernante. Investiga en la forja y empuñaremos acero de verdad.", seasons: ["verano", "invierno"], minEra: 0, reqKind: "investigar", building: "forge", buffName: "Acero nuevo", buffIcon: "⚔️", buffKind: "ataque", buffPct: 15, buffMin: 12, happy: 6 },
  { id: "libros", title: "Libros para la academia", role: "Maestra", text: "Mis alumnos copian el mismo mapa desde hace un mes. Sube la academia y llegarán libros de verdad.", seasons: ["primavera", "otono"], minEra: 0, reqKind: "edificio", building: "academy", buffName: "Mentes despiertas", buffIcon: "📚", buffKind: "investigacion", buffPct: 25, buffMin: 12, happy: 7 },
  { id: "interior", title: "Un rincón mejor", role: "Albañil", text: "Ese edificio funciona, sí, pero por dentro pide cariño. Desarrolla una de sus mejoras internas.", seasons: ["primavera", "verano", "otono", "invierno"], minEra: 0, reqKind: "interna", building: "castle", buffName: "Oficio fino", buffIcon: "🔨", buffKind: "construccion", buffPct: 15, buffMin: 10, happy: 6 },
  { id: "arqueros", title: "Ojos en las torres", role: "Vigía", text: "Desde la torre se ve venir todo… si hay quien mire. Entrena tiradoras para las almenas.", seasons: ["verano"], minEra: 1, reqKind: "entrenar", unitIds: ["tiradora"], n: 8, buffName: "Torres con ojos", buffIcon: "🏹", buffKind: "defensa", buffPct: 20, buffMin: 14, happy: 6 },
  { id: "caballos", title: "Caballos descansados", role: "Caballeriza", text: "Los caballos resoplan cansados. Mejora el establo y galoparán como viento de verano.", seasons: ["verano", "primavera"], minEra: 1, reqKind: "edificio", building: "stable", buffName: "Crines al viento", buffIcon: "🐎", buffKind: "marcha", buffPct: 18, buffMin: 14, happy: 6 },
  { id: "banquete", title: "Banquete de la era", role: "Cocinera mayor", text: "La ciudad ha crecido y merece mesa larga. Comida y oro, y cocino para tres distritos.", seasons: ["otono", "invierno"], minEra: 2, reqKind: "entregar", res: { food: 500, gold: 150 }, buffName: "Banquete mayor", buffIcon: "🍲", buffKind: "produccion", buffPct: 25, buffMin: 18, happy: 12 },
  { id: "legion", title: "Legión de la era", role: "Capitana", text: "Los estandartes nuevos piden manos. Entrena una leva seria y la ciudad se sentirá invencible.", seasons: ["primavera", "verano", "otono", "invierno"], minEra: 2, reqKind: "entrenar", unitIds: ["ligera", "pesada", "tiradora", "cab_rapida"], n: 25, buffName: "Estandartes altos", buffIcon: "🚩", buffKind: "ataque", buffPct: 22, buffMin: 18, happy: 8 },
  { id: "granero", title: "Granero contra el invierno", role: "Guardiana del grano", text: "Si el granero canta lleno, el invierno no asusta. Desarrolla una mejora interna de la granja o el molino.", seasons: ["otono", "invierno"], minEra: 1, reqKind: "interna", building: "farm", buildingAlt: "molino", buffName: "Granero lleno", buffIcon: "🌾", buffKind: "consumo", buffPct: -20, buffMin: 15, happy: 8 },
  { id: "doble_racion", title: "Doble ración en la fiesta", role: "Cocinera", text: "Es fiesta y el barrio pide doble ración: platos llenos hoy y mañana trabajamos el doble. Mira si tus reservas lo aguantan.", seasons: ["otono", "invierno", "verano"], minEra: 0, reqKind: "entregar", res: { food: 350 }, buffName: "Barrigas llenas", buffIcon: "🍗", buffKind: "produccion", buffPct: 18, buffMin: 14, happy: 10 },
  { id: "gatos_ratas", title: "Gatos contra las ratas", role: "Guardiana del grano", text: "Las ratas roen los sacos por la noche. Levanta la Gatería de Cazadores y los gatos patrullarán granjas y almacenes.", seasons: ["primavera", "verano", "otono", "invierno"], minEra: 0, reqKind: "edificio", building: "gateria", buffName: "Caza de ratas", buffIcon: "🐱", buffKind: "comida", buffPct: 15, buffMin: 14, happy: 7 },
  { id: "hospital_gripe", title: "Un hospital para la gripe", role: "Curandera", text: "Cuando llega la gripe, cada casa se apaña sola. Un Hospital de Vías con camas cuidaría a toda la ciudad.", seasons: ["invierno", "otono"], minEra: 0, reqKind: "edificio", building: "hospital", buffName: "Ciudad cuidada", buffIcon: "🏥", buffKind: "produccion", buffPct: 14, buffMin: 14, happy: 8 },
  { id: "bendicion", title: "Bendición de la Aurora", role: "Sacristana", text: "Una iglesia con su campana daría consuelo en plagas y fiestas para celebrar. La gente lo pide en la plaza.", seasons: ["primavera", "verano"], minEra: 0, reqKind: "edificio", building: "iglesia", buffName: "Consuelo de la Aurora", buffIcon: "⛪", buffKind: "defensa", buffPct: 14, buffMin: 14, happy: 9 },
  { id: "cerveza_fiesta", title: "Cerveza para la cosecha", role: "Tabernero", text: "Sin cervecería no hay brindis que valga. Levanta la Cervecería de Brasa y la moral sube sola.", seasons: ["otono", "verano"], minEra: 0, reqKind: "edificio", building: "cerveceria", buffName: "Brindis de brasa", buffIcon: "🍺", buffKind: "produccion", buffPct: 16, buffMin: 14, happy: 9 },
];
function researchTotal(st: GameState) {
  return RESEARCH.reduce((a, r) => a + resOf(st, r.id), 0)
    + Object.values(st.upgrades ?? {}).reduce((a, u) => a + u.arma + u.armadura + u.disciplina, 0);
}
function makePetition(st: GameState, now = Date.now()): Petition {
  const era = eraInfo(castleLevel(st));
  const season = seasonInfo(st, now).season;
  const used = new Set((st.petitions ?? []).map(p => p.tpl));
  const pool = PETITION_TPLS.filter(t => t.minEra <= era.idx);
  const fresh = pool.filter(t => !used.has(t.id));
  const candidates = fresh.length ? fresh : pool;
  const weighted: PetitionTpl[] = [];
  candidates.forEach(t => { const w = t.seasons.includes(season.id) ? 3 : 1; for (let i = 0; i < w; i++) weighted.push(t); });
  const tpl = weighted[Math.floor(Math.random() * weighted.length)] ?? PETITION_TPLS[0];
  const eraMult = [1, 1.6, 2.4, 3.5][era.idx];
  const buffScale = 1 + era.idx * 0.25;
  const usedNames = new Set((st.petitions ?? []).map(p => p.name));
  const names = CITIZEN_NAMES.filter(n => !usedNames.has(n));
  const name = names[Math.floor(Math.random() * names.length)] ?? "Mira";
  const p: Petition = {
    id: `pet${now}-${Math.random().toString(36).slice(2, 7)}`, tpl: tpl.id, name, role: tpl.role,
    district: DISTRICTS[Math.floor(Math.random() * DISTRICTS.length)], text: tpl.text, title: tpl.title,
    reqKind: tpl.reqKind, reqLabel: "",
    buffId: tpl.id, buffName: tpl.buffName, buffIcon: tpl.buffIcon, buffKind: tpl.buffKind,
    buffPct: Math.round(tpl.buffPct * buffScale), buffMin: Math.round(tpl.buffMin * (1 + era.idx * 0.3)),
    happy: tpl.happy, createdAt: now, expiresAt: now + (12 + era.idx * 2) * 60 * 1000,
  };
  const scaleRes = (r: Partial<Res>) => { const o: Partial<Res> = {}; (Object.keys(r) as (keyof Res)[]).forEach(k => { o[k] = Math.round((r[k] ?? 0) * eraMult / 10) * 10; }); return o; };
  if (tpl.id === "herramientas" && bLevel(st, "forge") >= 2) {
    p.reqKind = "entregar"; p.res = scaleRes(tpl.res ?? { iron: 180 });
    p.reqLabel = `Entregar ${costText(p.res)} a la herrería`;
  } else if (tpl.id === "caravana" && bLevel(st, "market") < 1) {
    p.reqKind = "edificio"; p.building = "market"; p.target = 1;
    p.reqLabel = "Construir el Mercado (nivel 1)";
  } else if (tpl.reqKind === "entregar") {
    p.res = scaleRes(tpl.res ?? {}); p.reqLabel = `Entregar ${costText(p.res)}`;
  } else if (tpl.reqKind === "edificio") {
    const opts = [tpl.building!, tpl.buildingAlt].filter(Boolean) as string[];
    const type = opts.sort((a, b) => bLevel(st, b) - bLevel(st, a))[0];
    p.building = type; p.target = bLevel(st, type) + 1;
    p.reqLabel = bLevel(st, type) === 0 ? `Construir ${BUILDINGS[type].name} (nivel 1)` : `Subir ${BUILDINGS[type].name} a nivel ${p.target}`;
  } else if (tpl.reqKind === "interna") {
    const opts = [tpl.building!, tpl.buildingAlt].filter(Boolean) as string[];
    const built = opts.filter(t => bLevel(st, t) > 0);
    const type = (built.length ? built : opts)[0];
    p.building = type; p.baseline = innerSum(st, type); p.target = p.baseline + 1;
    p.reqLabel = bLevel(st, type) === 0
      ? `Construir ${BUILDINGS[type].name} y desarrollar una mejora interna`
      : `Desarrollar una mejora interna de ${BUILDINGS[type].name}`;
  } else if (tpl.reqKind === "entrenar") {
    p.unitIds = tpl.unitIds; p.baseline = (tpl.unitIds ?? []).reduce((a, id) => a + (st.troops[id] ?? 0), 0);
    p.target = Math.round((tpl.n ?? 10) * (1 + era.idx * 0.5));
    p.reqLabel = `Entrenar ${p.target} unidades nuevas (${(tpl.unitIds ?? []).map(id => ({ ligera: "inf. ligera", pesada: "inf. pesada", tiradora: "tiradoras", cab_rapida: "cab. rápida" } as Record<string, string>)[id] ?? id).join(", ")})`;
  } else if (tpl.reqKind === "investigar") {
    p.building = tpl.building; p.baseline = researchTotal(st); p.target = 1 + (era.idx >= 2 ? 1 : 0);
    p.reqLabel = `Completar ${p.target} investigación${p.target > 1 ? "es" : ""} (forja, armería, academia o mejoras de unidad)`;
  } else if (tpl.reqKind === "suministro") {
    p.building = tpl.building; p.baseline = st.stats.suministros ?? 0; p.target = 1;
    p.reqLabel = "Enviar 1 suministro con caravanas (desde el Mapa o Fortalezas)";
  }
  return p;
}
function ensurePetitions(s: GameState, now = Date.now()) {
  if (!Array.isArray(s.petitions)) s.petitions = [];
  if (now < (s.petitionNextAt ?? 0)) return;
  const activas = () => s.petitions!.filter(p => (p.postponedUntil ?? 0) <= now).length;
  while (activas() < 3 && s.petitions.length < 6) s.petitions.push(makePetition(s, now));
}
/* ¿Conviene lo que pide la población? Evaluación con tus reservas y necesidades */
function petitionEval(st: GameState, p: Petition): { label: "Conviene" | "Dudoso" | "No conviene"; reason: string; color: string } {
  const sal = saludOf(st);
  if (p.reqKind === "entregar" && p.res) {
    const parts = RES_META.filter(m => (p.res?.[m.k] ?? 0) > 0);
    const worst = Math.max(...parts.map(m => (p.res?.[m.k] ?? 0) / Math.max(1, st.resources[m.k])));
    const falta = parts.find(m => st.resources[m.k] < (p.res?.[m.k] ?? 0));
    if (falta) return { label: "No conviene", reason: `No tienes ${falta.icon} ${falta.name} suficiente (${fmt(st.resources[falta.k])} de ${fmt(p.res?.[falta.k] ?? 0)}): pospón o rechaza.`, color: "#ff8a7a" };
    if (p.tpl === "doble_racion" && st.resources.food < 1200) return { label: "No conviene", reason: `Con ${fmt(st.resources.food)} de comida guardada, la doble ración te deja la despensa temblando.`, color: "#ff8a7a" };
    if (worst > 0.45) return { label: "Dudoso", reason: "Te cuesta casi la mitad de alguna reserva; el buff es bueno, pero quedas justo.", color: "#ffd970" };
    return { label: "Conviene", reason: `Coste asumible con tus reservas y buff de ${p.buffMin} min más +${p.happy} de felicidad.`, color: "#4ade80" };
  }
  const need: Record<string, [boolean, string]> = {
    gateria: [sal.ratas >= 35, `las ratas van por ${Math.round(sal.ratas)}/100`],
    hospital: [sal.enfermos > 5 || poblacionOf(st) > hospitalCoverage(st), sal.enfermos > 5 ? `hay ${fmt(sal.enfermos)} enfermos` : `tu población (${fmt(poblacionOf(st))}) supera la cobertura (${fmt(hospitalCoverage(st))})`],
    iglesia: [happinessOf(st) < 60, `la felicidad va por ${happinessOf(st)}/100`],
    cerveceria: [happinessOf(st) < 65, `la felicidad va por ${happinessOf(st)}/100 y la cerveza la sube`],
  };
  const n = p.building ? need[p.building] : undefined;
  if (n?.[0]) return { label: "Conviene", reason: `Te hace falta de verdad: ${n[1]}.`, color: "#4ade80" };
  if (p.reqKind === "edificio" && p.building && missingDeps(st, p.building, p.target ?? 1).length)
    return { label: "Dudoso", reason: `Antes necesitas: ${depText(st, p.building, p.target ?? 1)}.`, color: "#ffd970" };
  return { label: "Dudoso", reason: "No urge ahora mismo; posponerla no castiga casi nada.", color: "#ffd970" };
}
function petitionProgress(st: GameState, p: Petition): { cur: number; goal: number; done: boolean; label: string } {
  if (p.reqKind === "entregar") {
    const parts = RES_META.filter(m => (p.res?.[m.k] ?? 0) > 0);
    const cur = parts.reduce((a, m) => a + Math.min(st.resources[m.k], p.res?.[m.k] ?? 0), 0);
    const goal = parts.reduce((a, m) => a + (p.res?.[m.k] ?? 0), 0);
    return { cur: Math.floor(cur), goal, done: canPay(st.resources, p.res ?? {}), label: parts.map(m => `${m.icon} ${fmt(Math.min(st.resources[m.k], p.res?.[m.k] ?? 0))}/${fmt(p.res?.[m.k] ?? 0)}`).join(" · ") };
  }
  if (p.reqKind === "edificio") {
    const cur = bLevel(st, p.building ?? "castle");
    return { cur, goal: p.target ?? 1, done: cur >= (p.target ?? 1), label: `${BUILDINGS[p.building ?? "castle"]?.name ?? ""} nivel ${cur}/${p.target ?? 1}` };
  }
  if (p.reqKind === "interna") {
    const cur = Math.max(0, innerSum(st, p.building ?? "castle") - (p.baseline ?? 0));
    return { cur, goal: 1, done: cur >= 1, label: `Mejoras internas nuevas ${cur}/1` };
  }
  if (p.reqKind === "entrenar") {
    const total = (p.unitIds ?? []).reduce((a, id) => a + (st.troops[id] ?? 0), 0);
    const cur = Math.max(0, total - (p.baseline ?? 0));
    return { cur, goal: p.target ?? 10, done: cur >= (p.target ?? 10), label: `Unidades nuevas ${cur}/${p.target ?? 10}` };
  }
  if (p.reqKind === "investigar") {
    const cur = Math.max(0, researchTotal(st) - (p.baseline ?? 0));
    return { cur, goal: p.target ?? 1, done: cur >= (p.target ?? 1), label: `Investigaciones completadas ${cur}/${p.target ?? 1}` };
  }
  const cur = Math.max(0, (st.stats.suministros ?? 0) - (p.baseline ?? 0));
  return { cur, goal: 1, done: cur >= 1, label: `Suministros enviados ${cur}/1` };
}
function applyPetitionBuff(s: GameState, p: Petition, now = Date.now()) {
  if (!Array.isArray(s.buffs)) s.buffs = [];
  s.buffs = s.buffs.filter(b => b.until > now);
  const durMs = p.buffMin * 60 * 1000;
  const existing = s.buffs.find(b => b.id === p.buffId);
  if (existing) {
    existing.pct = Math.max(existing.pct, p.buffPct);
    existing.until = Math.min(now + durMs * 2, Math.max(existing.until, now) + durMs);
    existing.durMin = p.buffMin;
  } else {
    s.buffs.push({ id: p.buffId, name: p.buffName, icon: p.buffIcon, kind: p.buffKind, pct: p.buffPct, until: now + durMs, durMin: p.buffMin });
  }
}

/* Velocidades base servidor x1 (casillas/hora):
   Catapultas 3 · Arietes 4 · Pretorianos/Colonos 5 · Inf. media 6 · Inf. rápida 7
   Cab. pesada 10 · Comerciante Germano 12 · Cab./Comerciante rápido 16
   Rayo de Teutates 19 · Comerciante Galo 24 */
function mkUnits(names: string[], merchantSpeed: number, merchantCap: number, bias: number): UnitDef[] {
  void bias;
  const base: Omit<UnitDef, "name">[] = [
    { id: "ligera", icon: "🗡️", atk: 34, def: 24, hp: 90, speed: 7, cap: 25, cost: { wood: 60, clay: 30, iron: 45, food: 30 }, eat: 1, cat: "Infantería ligera", train: 8, counter: "Tiradoras" },
    { id: "pesada", icon: "🛡️", atk: 58, def: 80, hp: 175, speed: 5, cap: 15, cost: { wood: 95, clay: 85, iron: 140, food: 60 }, eat: 2, cat: "Infantería pesada", train: 14, counter: "Caballería rápida" },
    { id: "tiradora", icon: "🏹", atk: 64, def: 28, hp: 82, speed: 6, cap: 15, cost: { wood: 100, clay: 40, iron: 55, food: 40 }, eat: 1, cat: "Tiradora", train: 10, counter: "Infantería pesada" },
    { id: "cab_rapida", icon: "🐎", atk: 90, def: 42, hp: 132, speed: 16, cap: 70, cost: { wood: 125, clay: 70, iron: 115, food: 95 }, eat: 3, cat: "Caballería rápida", train: 16, counter: "Tiradoras" },
    { id: "cab_pesada", icon: "♞", atk: 126, def: 94, hp: 225, speed: 10, cap: 45, cost: { wood: 185, clay: 145, iron: 210, food: 145 }, eat: 4, cat: "Caballería pesada", train: 24, counter: "Infantería ligera" },
    { id: "asedio", icon: "🪨", atk: 155, def: 30, hp: 165, speed: 3, cap: 0, cost: { wood: 430, clay: 270, iron: 240, food: 120 }, eat: 5, cat: "Asedio", train: 40, counter: "Murallas y edificios" },
    { id: "fundadora", icon: "🧭", atk: 6, def: 14, hp: 125, speed: 5, cap: 40, cost: { wood: 400, clay: 400, iron: 300, food: 400 }, eat: 2, cat: "Fundadora", train: 45, counter: "Funda fortalezas" },
    { id: "caravana", icon: "🐪", atk: 3, def: 10, hp: 105, speed: merchantSpeed, cap: merchantCap, cost: { wood: 145, clay: 105, iron: 60, food: 85 }, eat: 1, cat: "Caravana", train: 20, counter: "Transporta recursos" },
  ];
  return base.map((u, i) => ({ ...u, name: names[i] }));
}
const CIVS: Civ[] = [
  { id: "romanos", name: "Romanos", icon: "🦅", desc: "Corazas de ónice: +12% defensa de todas sus unidades.", units: mkUnits(["Filovía de Cendra", "Onicoraza de Virel", "Saetumbra de Laris", "Velípero de Aurex", "Ferrumonte de Karn", "Quebramuro de Thalven", "Sembravía de Orun", "Auravía de Selk"], 16, 500, 0) },
  { id: "germanos", name: "Germanos", icon: "🪓", desc: "Furia del bosque: +15% ataque de infantería; caravana lenta de gran carga.", units: mkUnits(["Hachabruna de Fenral", "Lobocoraza de Skarn", "Arcofrío de Ruvik", "Galopiniebla de Morfen", "Colmillomonte de Bragn", "Tronamadera de Halvik", "Raízviva de Vaskar", "Truequebruno de Ulfen"], 12, 1000, 0) },
  { id: "galos", name: "Galos", icon: "🌿", desc: "Viento verde: +10% velocidad de marcha y la caravana más veloz (24/h).", units: mkUnits(["Hojaveloz de Brenal", "Roblecoraza de Druval", "Saetabosque de Nemal", "Rayoverde de Celvar", "Jabalimonte de Karnel", "Piedratrueno de Belvar", "Semillalibre de Orval", "Carroalado de Fenval"], 24, 750, 0) },
  { id: "valyrios", name: "Valyrios", icon: "🐉", desc: "Fuego antiguo: +6% ataque total y +20% daño de asedio.", units: mkUnits(["Filopira de Zhaevon", "Onidraco de Vaelith", "Flechabrasa de Rhaevon", "Alaveloz de Qhaevon", "Garramonte de Draevon", "Fuegoquebranto de Maevon", "Cenizasemilla de Ovaevon", "Oroalado de Laevon"], 16, 600, 0) },
  { id: "nortenos", name: "Norteños", icon: "🐺", desc: "Escarcha y juramento: +10% defensa y −25% consumo de comida.", units: mkUnits(["Escarchafilo de Norvhal", "Murocoraza de Threnval", "Arcohielo de Sylvarn", "Galopihielo de Rynvar", "Ursomonte de Bjarnval", "Quebrahielo de Kraevan", "Hogarfrío de Eldvarn", "Pielavía de Sorvhan"], 16, 550, 0) },
  { id: "dothraki", name: "Dothraki", icon: "🐴", desc: "Crines al viento: +15% ataque y +8% velocidad de caballería.", units: mkUnits(["Filopampa de Khaevan", "Corazapampa de Droevan", "Saetagalopa de Vaeskar", "Vientocrin de Jhavaen", "Truenocrin de Morvaen", "Lanzacuerda de Qorvaen", "Tiendavía de Aravaen", "Crinavía de Selvaen"], 16, 650, 0) },
  { id: "inmaculados", name: "Inmaculados", icon: "🛡️", desc: "Silencio perfecto: +12% defensa y −10% tiempo de entrenamiento.", units: mkUnits(["Filosilencio de Naevon", "Corazasilencio de Thaevon", "Saetasilencio de Vunath", "Pasosilencio de Kelath", "Montequieto de Sorath", "Quebrasilencio de Pyath", "Raízquieta de Ulath", "Víaquieta de Zhaath"], 16, 500, 0) },
  { id: "dornienses", name: "Dornienses", icon: "☀️", desc: "Sol y arena: +18% ataque de tiradoras.", units: mkUnits(["Filosol de Solvaen", "Corazasol de Arenvaen", "Saetasol de Mirvaen", "Arenaveloz de Zafiraen", "Solmonte de Rhaevaen", "Piedrasol de Khaevaen", "Raízarena de Ulvaen", "Arenavía de Dunaevon"], 16, 600, 0) },
];
/* Identidad, materiales y ramas de investigación global */
const WEAPON_MATERIALS = ["Umbronce", "Cendracero", "Onifilo", "Piraferro", "Estelafilo", "Estelafilo"];
const ARMOR_MATERIALS = ["Brumocuero", "Mallacendra", "Placaonice", "Corazapira", "Égidaestela", "Égidaestela"];
const RESEARCH: { id: string; name: string; icon: string; building: string; effect: string }[] = [
  { id: "filos", name: "Filos de la Forja", icon: "⚔️", building: "forge", effect: "+4% ataque total por nivel" },
  { id: "corazas", name: "Corazas de la Armería", icon: "🛡️", building: "armory", effect: "+4% defensa por nivel" },
  { id: "ritmo", name: "Ritmo de Marcha", icon: "🥁", building: "academy", effect: "+3% velocidad de marcha por nivel" },
  { id: "adiestramiento", name: "Adiestramiento Veloz", icon: "⏱️", building: "academy", effect: "−5% tiempo de entrenamiento por nivel" },
  { id: "quebranto", name: "Quebranto de Asedio", icon: "🪨", building: "siegeworks", effect: "+6% daño de asedio por nivel" },
  { id: "herradura", name: "Herradura Alada", icon: "🐎", building: "stable", effect: "+4% ataque y velocidad de caballería por nivel" },
  { id: "ojo", name: "Ojo de Saeta", icon: "🎯", building: "archery", effect: "+5% ataque de tiradoras por nivel" },
  { id: "muro", name: "Muro Vivo", icon: "🧱", building: "castle", effect: "+4% defensa en tu ciudad por nivel" },
];
const UNIT_PATHS = [
  { id: "arma" as const, name: "Arma", icon: "⚔️", building: "forge", effect: "+6% ataque por nivel" },
  { id: "armadura" as const, name: "Armadura", icon: "🛡️", building: "armory", effect: "+6% defensa y +2% vida por nivel" },
  { id: "disciplina" as const, name: "Disciplina", icon: "🎖️", building: "academy", effect: "−4% tiempo de entrenamiento y +2% velocidad por nivel" },
];
const TRAIN_BUILDING: Record<string, string> = { ligera: "barracks", pesada: "barracks", tiradora: "archery", cab_rapida: "stable", cab_pesada: "stable", asedio: "siegeworks", fundadora: "barracks", caravana: "market" };

type BDef = { name: string; icon: string; desc: string; cost: Partial<Res>; cat: string; unique?: boolean; secs: number; req?: string };
const BUILDINGS: Record<string, BDef> = {
  castle: { name: "Edificio Principal", icon: "🏰", desc: "Corazón de la ciudad: oro, defensa, tope de investigación y velocidad de construcción.", cost: { wood: 400, clay: 500, iron: 300, food: 200 }, cat: "Apoyo", unique: true, secs: 60 },
  barracks: { name: "Cuartel", icon: "⚔️", desc: "Entrena infantería y fundadoras; a Nv.2 desbloquea la infantería pesada.", cost: { wood: 220, clay: 160, iron: 120, food: 80 }, cat: "Militar", secs: 25 },
  archery: { name: "Campo de Arquería", icon: "🏹", desc: "Entrena tiradoras entre blancos de tiro; cada nivel las acelera y potencia.", cost: { wood: 260, clay: 120, iron: 100, food: 80 }, cat: "Militar", secs: 25 },
  stable: { name: "Establo", icon: "🐎", desc: "Entrena caballería; cada nivel la acelera y potencia.", cost: { wood: 300, clay: 180, iron: 160, food: 160 }, cat: "Militar", secs: 30 },
  farm: { name: "Granja", icon: "🌾", desc: "Campo de trigo y granero: +1,6 de comida/s por nivel. Repetible.", cost: { wood: 140, clay: 120, iron: 60, food: 40 }, cat: "Producción", secs: 15 },
  molino: { name: "Molino de Trigo", icon: "🌾", desc: "Aspas y muelas: +1,2 de comida/s por nivel y potencia tus granjas. Repetible.", cost: { wood: 240, clay: 160, iron: 80, food: 60 }, cat: "Producción", secs: 22 },
  wood: { name: "Aserradero", icon: "🪵", desc: "Rueda y sierra: +1,5 de madera/s por nivel. Repetible.", cost: { wood: 80, clay: 120, iron: 60, food: 60 }, cat: "Producción", secs: 15 },
  cantera: { name: "Cantera", icon: "🪨", desc: "Grúa y bloques: +1,3 de barro/piedra/s por nivel. Repetible.", cost: { wood: 160, clay: 80, iron: 80, food: 80 }, cat: "Producción", secs: 18 },
  market: { name: "Mercado", icon: "⚖️", desc: "Puestos y toldos: intercambio, caravanas y oro. Único.", cost: { wood: 240, clay: 200, iron: 120, food: 100 }, cat: "Apoyo", unique: true, secs: 28 },
  forge: { name: "Herrería", icon: "🔥", desc: "Fragua, chimenea y yunque: investiga armas y pone el tope de Arma por unidad. Única.", cost: { wood: 320, clay: 260, iron: 340, food: 120 }, cat: "Mejoras", unique: true, secs: 35 },
  armory: { name: "Armería de Égidas", icon: "🛡️", desc: "Armaduras y escudos: investiga armaduras y pone el tope de Armadura. Única.", cost: { wood: 300, clay: 300, iron: 300, food: 120 }, cat: "Mejoras", unique: true, secs: 35 },
  academy: { name: "Academia de Ritmo", icon: "🥁", desc: "Disciplina, ritmo de marcha y adiestramiento. Única.", cost: { wood: 280, clay: 220, iron: 160, food: 180 }, cat: "Mejoras", unique: true, secs: 35 },
  siegeworks: { name: "Taller de Quebrantos", icon: "🪨", desc: "Ballista y ariete en construcción: entrena y potencia el asedio. Único.", cost: { wood: 420, clay: 320, iron: 280, food: 140 }, cat: "Militar", unique: true, secs: 45, req: "Herrería 3, Aserradero 3 y Academia 1" },
  onimine: { name: "Mina de Onifilo", icon: "💎", desc: "Bocamina y vagoneta: +1,4 de hierro/s por nivel. Repetible.", cost: { wood: 220, clay: 200, iron: 120, food: 100 }, cat: "Producción", secs: 22 },
  warehouse: { name: "Almacén de Vías", icon: "📦", desc: "Sacos, cajas y rampa: +4.000 de capacidad por nivel. Repetible.", cost: { wood: 300, clay: 260, iron: 120, food: 100 }, cat: "Apoyo", secs: 25 },
  hospital: { name: "Hospital de Vías", icon: "🏥", desc: "Camas y atención contra la gripe: cubre 350 habitantes y 25+35 camas por nivel. Único; súbelo al crecer la población.", cost: { wood: 340, clay: 300, iron: 140, food: 160 }, cat: "Apoyo", unique: true, secs: 35 },
  iglesia: { name: "Iglesia de la Aurora", icon: "⛪", desc: "Felicidad estable, consuelo en plagas y gripe, fiestas y moral defensiva. Única.", cost: { wood: 280, clay: 380, iron: 100, food: 100 }, cat: "Apoyo", unique: true, secs: 32 },
  cerveceria: { name: "Cervecería de Brasa", icon: "🍺", desc: "Convierte comida en cerveza: la bodega llena sube felicidad y moral; vacía, baja el ánimo. Única.", cost: { wood: 300, clay: 220, iron: 160, food: 220 }, cat: "Apoyo", unique: true, secs: 30 },
  gateria: { name: "Gatería de Cazadores", icon: "🐱", desc: "Casa y capacidad para gatos cazadores que combaten la plaga de ratas. Única.", cost: { wood: 220, clay: 140, iron: 60, food: 160 }, cat: "Apoyo", unique: true, secs: 24 },
};
const BUILD_CATS = ["Producción", "Militar", "Mejoras", "Apoyo"];
/* ===== Leyenda corta, dependencias y ruta guiada ===== */
const CAT_COLOR: Record<string, string> = { "Producción": "#4ade80", "Militar": "#ff3355", "Mejoras": "#c084fc", "Apoyo": "#f5b544" };
function catColorOf(type: string) { return type === "bastion" ? "#60a5fa" : CAT_COLOR[BUILDINGS[type]?.cat ?? ""] ?? "#ffd970"; }
const BUILDING_LEGEND: Record<string, { ofrece: string; mejora: string; requiere: string; desbloquea: string }> = {
  castle: { ofrece: "gobierno, población y tope de niveles", mejora: "desbloquea eras y edificios", requiere: "edificios de la ruta según nivel", desbloquea: "todo el progreso" },
  farm: { ofrece: "comida base", mejora: "más comida y población", requiere: "Edificio Principal 1", desbloquea: "Molino y Cuartel" },
  molino: { ofrece: "convierte trigo en pan y baja consumo", mejora: "comida y bonus a granjas", requiere: "Granja 1", desbloquea: "Principal 3" },
  wood: { ofrece: "madera", mejora: "más madera", requiere: "Principal 1", desbloquea: "Cantera y Arquería" },
  cantera: { ofrece: "piedra", mejora: "más piedra y muros", requiere: "Aserradero 1", desbloquea: "Almacén, Mina y Bastiones" },
  onimine: { ofrece: "hierro", mejora: "más hierro", requiere: "Cantera 1", desbloquea: "Herrería y Armería" },
  warehouse: { ofrece: "guardar más recursos", mejora: "capacidad", requiere: "Cantera 1", desbloquea: "Mercado y Principal 3" },
  barracks: { ofrece: "infantería y defensa", mejora: "entrenamiento más rápido", requiere: "Principal 2 y Granja 2", desbloquea: "Arquería, Establo y Bastiones" },
  archery: { ofrece: "tiradoras", mejora: "ataque y entrenamiento", requiere: "Cuartel 1 y Aserradero 2", desbloquea: "defensa a distancia" },
  stable: { ofrece: "caballería", mejora: "velocidad y ataque montado", requiere: "Cuartel 2 y Granja 3", desbloquea: "caravanas rápidas" },
  forge: { ofrece: "armas e investigación de filos", mejora: "ataque de todas las unidades", requiere: "Mina 1 y Aserradero 2", desbloquea: "Armería, Academia y Taller" },
  armory: { ofrece: "armaduras", mejora: "defensa de todas las unidades", requiere: "Herrería 2 y Mina 2", desbloquea: "Principal 5" },
  academy: { ofrece: "disciplina e investigación", mejora: "entrenamiento y marcha", requiere: "Principal 3 y Herrería 1", desbloquea: "Taller de Quebrantos" },
  market: { ofrece: "intercambio y caravanas", mejora: "capacidad y velocidad comercial", requiere: "Almacén 1 y Principal 2", desbloquea: "suministros entre ciudades" },
  siegeworks: { ofrece: "asedio", mejora: "daño contra muros", requiere: "Herrería 3, Aserradero 3 y Academia 1", desbloquea: "conquistar aldeas fuertes" },
  bastion: { ofrece: "defensa de muralla", mejora: "defensa de ciudad", requiere: "Cantera 2 y Cuartel 1", desbloquea: "resistir oleadas" },
  hospital: { ofrece: "camas y atención contra gripe y enfermedades", mejora: "más camas, cobertura y curación rápida", requiere: "Principal 2 y Molino 1", desbloquea: "crecer población sin brotes graves" },
  iglesia: { ofrece: "felicidad, consuelo en plagas y fiestas", mejora: "más felicidad y moral defensiva", requiere: "Principal 2 y Cantera 1", desbloquea: "peticiones de fiesta y bendición" },
  cerveceria: { ofrece: "cerveza que sube felicidad y moral", mejora: "más producción con menos trigo", requiere: "Molino 2 y Almacén 1", desbloquea: "fiesta de la cosecha mayor" },
  gateria: { ofrece: "casa y capacidad para gatos que combaten ratas", mejora: "más gatos y caza eficaz", requiere: "Granja 1 y Almacén 1", desbloquea: "controlar plagas de ratas" },
};
type Dep = { type: string; level: number };
const BUILD_DEPS: Record<string, Dep[]> = {
  farm: [{ type: "castle", level: 1 }], molino: [{ type: "farm", level: 1 }],
  wood: [{ type: "castle", level: 1 }], cantera: [{ type: "wood", level: 1 }],
  onimine: [{ type: "cantera", level: 1 }], warehouse: [{ type: "cantera", level: 1 }],
  barracks: [{ type: "castle", level: 2 }, { type: "farm", level: 2 }],
  archery: [{ type: "barracks", level: 1 }, { type: "wood", level: 2 }],
  stable: [{ type: "barracks", level: 2 }, { type: "farm", level: 3 }],
  forge: [{ type: "onimine", level: 1 }, { type: "wood", level: 2 }],
  armory: [{ type: "forge", level: 2 }, { type: "onimine", level: 2 }],
  academy: [{ type: "castle", level: 3 }, { type: "forge", level: 1 }],
  market: [{ type: "warehouse", level: 1 }, { type: "castle", level: 2 }],
  siegeworks: [{ type: "forge", level: 3 }, { type: "wood", level: 3 }, { type: "academy", level: 1 }],
  bastion: [{ type: "cantera", level: 2 }, { type: "barracks", level: 1 }],
  hospital: [{ type: "castle", level: 2 }, { type: "molino", level: 1 }],
  iglesia: [{ type: "castle", level: 2 }, { type: "cantera", level: 1 }],
  cerveceria: [{ type: "molino", level: 2 }, { type: "warehouse", level: 1 }],
  gateria: [{ type: "farm", level: 1 }, { type: "warehouse", level: 1 }],
};
const CASTLE_UP_DEPS: Record<number, Dep[]> = {
  2: [{ type: "farm", level: 1 }, { type: "wood", level: 1 }],
  3: [{ type: "molino", level: 1 }, { type: "barracks", level: 1 }, { type: "warehouse", level: 1 }],
  4: [{ type: "forge", level: 1 }, { type: "market", level: 1 }],
  5: [{ type: "armory", level: 1 }, { type: "academy", level: 1 }, { type: "stable", level: 1 }],
};
function depsFor(type: string, target: number): Dep[] {
  if (type === "castle") return CASTLE_UP_DEPS[target] ?? (target > 5 ? [{ type: "armory", level: target - 4 }, { type: "academy", level: target - 4 }, { type: "siegeworks", level: Math.max(1, target - 5) }] : []);
  return BUILD_DEPS[type] ?? [];
}
function missingDeps(st: GameState, type: string, target: number): (Dep & { have: number })[] {
  const miss = depsFor(type, target).map(d => ({ ...d, have: bLevel(st, d.type) })).filter(d => d.have < d.level);
  if (type !== "castle" && target > castleLevel(st) + 2)
    miss.push({ type: "castle", level: target - 2, have: castleLevel(st) });
  return miss;
}
function depText(st: GameState, type: string, target: number) {
  return missingDeps(st, type, target).map(d => `${BUILDINGS[d.type].name} nivel ${d.level} (tienes ${d.have})`).join(" · ");
}
const RES_SOURCE: Record<keyof Res, string> = {
  wood: "Aserradero o saqueos", clay: "Cantera o saqueos", iron: "Mina de Onifilo o saqueos",
  food: "Granja, Molino o saqueos", gold: "Edificio Principal, Mercado y misiones",
};
type RouteStep = { type: string; target: number; chapter: string; why: string; reward: string };
const ROUTE_STEPS: RouteStep[] = [
  { type: "farm", target: 1, chapter: "Capítulo 1 · Supervivencia", why: "Sin comida nadie come: es lo primero que sostiene a tu gente y a tus tropas.", reward: "🌾 Comida constante" },
  { type: "molino", target: 1, chapter: "Capítulo 1 · Supervivencia", why: "Aprovecha ese trigo: lo convierte en pan y baja el consumo de la ciudad.", reward: "🍞 Más comida y menos consumo" },
  { type: "wood", target: 1, chapter: "Capítulo 1 · Supervivencia", why: "Todo se construye con madera: sin aserradero, cada edificio siguiente se frena.", reward: "🪵 Madera constante" },
  { type: "cantera", target: 1, chapter: "Capítulo 1 · Supervivencia", why: "La piedra sostiene lo demás: almacenes, minas y murallas nacen de la cantera.", reward: "🧱 Piedra constante" },
  { type: "castle", target: 2, chapter: "Capítulo 2 · Orden", why: "Con comida y madera en marcha, el gobierno crece y desbloquea el Cuartel y el Mercado.", reward: "🏰 Nuevos edificios y más tope" },
  { type: "farm", target: 2, chapter: "Capítulo 2 · Orden", why: "El Cuartel pide Granja 2: primero alimentas a los soldados que vas a entrenar.", reward: "🌾 Comida para la guarnición" },
  { type: "warehouse", target: 1, chapter: "Capítulo 2 · Orden", why: "Para no perder recursos cuando la producción llena tus depósitos.", reward: "📦 +4.000 de capacidad" },
  { type: "gateria", target: 1, chapter: "Capítulo 2 · Orden", why: "Con granja y almacén llenos llegan las ratas: los gatos cazadores protegen tu comida.", reward: "🐱 Gatos contra la plaga de ratas" },
  { type: "iglesia", target: 1, chapter: "Capítulo 2 · Orden", why: "La gente necesita consuelo y fiestas: la iglesia sube la felicidad y la moral defensiva.", reward: "⛪ Felicidad y consuelo" },
  { type: "hospital", target: 1, chapter: "Capítulo 2 · Orden", why: "Antes de que la población crezca: el hospital cubre 350 habitantes por nivel contra la gripe.", reward: "🏥 Camas y cobertura sanitaria" },
  { type: "onimine", target: 1, chapter: "Capítulo 2 · Orden", why: "El hierro es la llave de las armas: sin mina no hay Herrería.", reward: "⛏️ Hierro constante" },
  { type: "barracks", target: 1, chapter: "Capítulo 2 · Orden", why: "Ya comes y produces: ahora toca defenderte con infantería propia.", reward: "⚔️ Infantería y fundadoras" },
  { type: "wood", target: 2, chapter: "Capítulo 3 · Poder", why: "La Herrería y la Arquería piden Aserradero 2: refuerza la madera antes de forjar.", reward: "🪵 Más madera" },
  { type: "forge", target: 1, chapter: "Capítulo 3 · Poder", why: "Armas mejores para todas tus unidades: el salto de poder más claro.", reward: "🔥 Investigación de filos" },
  { type: "archery", target: 1, chapter: "Capítulo 3 · Poder", why: "Las tiradoras cubren a tu infantería y defienden las murallas desde lejos.", reward: "🏹 Tiradoras" },
  { type: "barracks", target: 2, chapter: "Capítulo 3 · Poder", why: "El Establo pide Cuartel 2 y de paso desbloqueas la infantería pesada.", reward: "🛡️ Infantería pesada" },
  { type: "farm", target: 3, chapter: "Capítulo 3 · Poder", why: "Los caballos comen mucho: Granja 3 antes de abrir el Establo.", reward: "🌾 Comida para la caballería" },
  { type: "stable", target: 1, chapter: "Capítulo 3 · Poder", why: "Caballería rápida para saquear lejos y volver antes de que reaccionen.", reward: "🐎 Caballería" },
  { type: "market", target: 1, chapter: "Capítulo 3 · Poder", why: "Intercambia lo que sobra y mueve caravanas entre tus ciudades.", reward: "⚖️ Comercio y caravanas" },
  { type: "molino", target: 2, chapter: "Capítulo 3 · Poder", why: "La Cervecería pide Molino 2: harina de sobra antes de convertir trigo en cerveza.", reward: "🌾 Más comida" },
  { type: "cerveceria", target: 1, chapter: "Capítulo 3 · Poder", why: "Cerveza en bodega, aldeanos felices: sube felicidad y moral si no se vacía.", reward: "🍺 Felicidad y moral" },
  { type: "castle", target: 3, chapter: "Capítulo 4 · Imperio", why: "Molino, Cuartel y Almacén ya están: el gobierno sube y abre la Academia.", reward: "🏰 Era y topes nuevos" },
  { type: "forge", target: 2, chapter: "Capítulo 4 · Imperio", why: "La Armería pide Herrería 2: primero armas serias, luego armaduras serias.", reward: "🔥 Filos de nivel 2" },
  { type: "onimine", target: 2, chapter: "Capítulo 4 · Imperio", why: "La Armería también pide Mina 2: más hierro para más corazas.", reward: "⛏️ Más hierro" },
  { type: "armory", target: 1, chapter: "Capítulo 4 · Imperio", why: "Armaduras para todas tus unidades: aguantan más en cada batalla.", reward: "🛡️ Investigación de corazas" },
  { type: "academy", target: 1, chapter: "Capítulo 4 · Imperio", why: "Disciplina: entrenas y marchas más rápido, y se abre el Taller de Quebrantos.", reward: "🥁 Ritmo y disciplina" },
  { type: "wood", target: 3, chapter: "Capítulo 4 · Imperio", why: "El asedio consume troncos enormes: Aserradero 3 antes del Taller.", reward: "🪵 Madera de asedio" },
  { type: "forge", target: 3, chapter: "Capítulo 4 · Imperio", why: "El Taller pide Herrería 3: piezas de metal a la altura de un ariete.", reward: "🔥 Filos de nivel 3" },
  { type: "siegeworks", target: 1, chapter: "Capítulo 4 · Imperio", why: "Con asedio rompes murallas y conquistas aldeas fuertes.", reward: "🪨 Unidades de asedio" },
  { type: "cantera", target: 2, chapter: "Capítulo 4 · Imperio", why: "Los Bastiones piden Cantera 2: piedra de sobra para la muralla.", reward: "🧱 Más piedra" },
  { type: "bastion", target: 1, chapter: "Capítulo 4 · Imperio", why: "Tu primer bastión: la muralla empieza a resistir oleadas de verdad.", reward: "🧱 +120 de defensa" },
  { type: "fundar", target: 2, chapter: "Capítulo 4 · Imperio", why: "Con ciudad, ejército y asedio, funda tu segunda fortaleza en el Mapa.", reward: "👑 Segunda ciudad" },
];
function stepDone(st: GameState, s: RouteStep) {
  if (s.type === "fundar") return st.villages.length >= s.target;
  if (s.type === "bastion") return st.walls.some(w => w >= s.target);
  return bLevel(st, s.type) >= s.target;
}
function nextRouteStep(st: GameState) {
  const idx = ROUTE_STEPS.findIndex(s => !stepDone(st, s));
  return idx < 0 ? null : { step: ROUTE_STEPS[idx], idx };
}
function reportCat(r: Report): ReportCat {
  if (r.cat) return r.cat;
  const t = `${r.title} ${r.body}`.toLowerCase();
  if (t.includes("oleada") || t.includes("ataque recibido") || t.includes("hambruna")) return "Ataques";
  if (t.includes("victoria en") || t.includes("derrota en") || t.includes("batalla")) return "Batallas";
  if (t.includes("entrenamiento listo") || t.includes("entrenamiento completado")) return "Entrenamiento";
  if (t.includes("rata") || t.includes("gripe") || t.includes("hospital") || t.includes("brote") || t.includes("plaga") || t.includes("enferm")) return "Salud";
  if (t.includes("petición")) return "Ciudadanos";
  if (t.includes("investigación") || t.includes("mejora de unidad") || t.includes("mejora interna")) return "Mejoras";
  if (t.includes("obra terminada") || t.includes("edificio construido") || t.includes("edificio mejorado") || t.includes("bastión")) return "Construcción";
  return "Mundo";
}
function relTime(at: number, now: number) {
  const sec = Math.max(0, Math.floor((now - at) / 1000));
  if (sec < 60) return "ahora mismo";
  if (sec < 3600) return `hace ${Math.floor(sec / 60)} min`;
  if (sec < 86400) return `hace ${Math.floor(sec / 3600)} h`;
  return `hace ${Math.floor(sec / 86400)} días`;
}
/* Mejoras internas de cada edificio (3 por edificio, niveles 0-5) */
const INNER: Record<string, { name: string; effect: string }[]> = {
  castle: [{ name: "Sala del Consejo", effect: "−5% tiempo de construcción por nivel" }, { name: "Atalaya Mayor", effect: "+60 defensa de ciudad por nivel" }, { name: "Cámara del Tesoro", effect: "+800 capacidad de almacenamiento por nivel" }],
  forge: [{ name: "Fragua Mayor", effect: "+2% ataque total por nivel" }, { name: "Yunque de Onifilo", effect: "−6% tiempo de investigar armas por nivel" }, { name: "Fuelles de Brasa", effect: "+3% ataque de asedio e infantería pesada por nivel" }],
  molino: [{ name: "Aspas Aladas", effect: "+10% comida de este molino por nivel" }, { name: "Muelas de Piedra Viva", effect: "+4% comida de todas tus granjas por nivel" }, { name: "Horno de Pan", effect: "−3% consumo de comida de tropas por nivel" }],
  farm: [{ name: "Canales de Riego", effect: "+8% comida de esta granja por nivel" }, { name: "Semilla Dorada", effect: "+6% comida de esta granja por nivel" }, { name: "Granero de Campo", effect: "+500 capacidad por nivel" }],
  barracks: [{ name: "Patio de Armas", effect: "−4% tiempo de entrenamiento de infantería por nivel" }, { name: "Instructor Veterano", effect: "+3% ataque de infantería por nivel" }, { name: "Armero Interno", effect: "+3% defensa de infantería por nivel" }],
  archery: [{ name: "Blancos Móviles", effect: "−4% tiempo de entrenamiento de tiradoras por nivel" }, { name: "Cuerdas de Seda", effect: "+3% ataque de tiradoras por nivel" }, { name: "Torre de Tiro", effect: "+40 defensa de ciudad por nivel" }],
  stable: [{ name: "Herraduras Ligeras", effect: "+2% velocidad de caballería por nivel" }, { name: "Pienso de Guerra", effect: "+3% ataque de caballería por nivel" }, { name: "Picadero Mayor", effect: "−4% tiempo de entrenamiento de caballería por nivel" }],
  market: [{ name: "Puestos Nuevos", effect: "+0,05 oro/s por nivel" }, { name: "Caravanas Ligeras", effect: "+4% capacidad y +2% velocidad de caravana por nivel" }, { name: "Gremio de Vías", effect: "+5 recursos al intercambiar 100 por nivel" }],
  wood: [{ name: "Sierra Circular", effect: "+8% madera de este aserradero por nivel" }, { name: "Rueda Veloz", effect: "+6% madera de este aserradero por nivel" }, { name: "Secadero de Troncos", effect: "+400 capacidad por nivel" }],
  cantera: [{ name: "Grúa Mayor", effect: "+8% piedra de esta cantera por nivel" }, { name: "Cinceles de Onifilo", effect: "+6% piedra de esta cantera por nivel" }, { name: "Vagonetas de Piedra", effect: "+400 capacidad por nivel" }],
  onimine: [{ name: "Galerías Profundas", effect: "+8% hierro de esta mina por nivel" }, { name: "Ventilación de Brasa", effect: "+6% hierro de esta mina por nivel" }, { name: "Fundición Menor", effect: "+0,03 oro/s por nivel" }],
  academy: [{ name: "Biblioteca de Guerra", effect: "−6% tiempo de investigación por nivel" }, { name: "Doctrina Viva", effect: "−2% tiempo de entrenamiento total por nivel" }, { name: "Sala de Mapas", effect: "+2% velocidad de marcha por nivel" }],
  siegeworks: [{ name: "Grúa de Asedio", effect: "−4% tiempo de entrenamiento de asedio por nivel" }, { name: "Madera Curada", effect: "+4% daño de asedio por nivel" }, { name: "Ingenieros de Muro", effect: "+50 defensa de ciudad por nivel" }],
  armory: [{ name: "Estanterías de Acero", effect: "+2% defensa total por nivel" }, { name: "Taller de Corazas", effect: "−6% tiempo de investigar armaduras por nivel" }, { name: "Pulido de Égidas", effect: "+40 defensa de ciudad por nivel" }],
  warehouse: [{ name: "Estibas Altas", effect: "+800 capacidad por nivel" }, { name: "Bóveda Seca", effect: "+600 capacidad por nivel" }, { name: "Registro de Cargas", effect: "+4% capacidad de caravanas por nivel" }],
  bastion: [{ name: "Almenas Reforzadas", effect: "+40 defensa de ciudad por nivel" }, { name: "Ballesta de Muro", effect: "+35 defensa de ciudad por nivel" }, { name: "Calderos de Brasa", effect: "+30 defensa de ciudad por nivel" }],
  hospital: [{ name: "Sala de Hierbas", effect: "+40 habitantes de cobertura por nivel" }, { name: "Camas de Lino", effect: "+8 camas por nivel" }, { name: "Aislamiento de Brasa", effect: "curación de enfermos con cama +25% más rápida por nivel" }],
  iglesia: [{ name: "Campana Clara", effect: "+2 de fe por nivel y consuelo en plagas" }, { name: "Coro de la Aurora", effect: "+1,2 felicidad y +4 de fe por nivel" }, { name: "Comedor de Peregrinos", effect: "+1 felicidad por nivel" }],
  cerveceria: [{ name: "Cubas de Cobre", effect: "+8% producción de cerveza por nivel" }, { name: "Lúpulo Dorado", effect: "+6% cerveza y +0,6 felicidad por nivel" }, { name: "Bodega Fresca", effect: "−8% comida convertida por cerveza por nivel" }],
  gateria: [{ name: "Tejado de Siesta", effect: "+2 de capacidad de gatos por nivel" }, { name: "Cuencos de Pescado", effect: "gatos cazan +15% más eficaz por nivel" }, { name: "Entrenador de Cazadores", effect: "gatos cazan +20% más eficaz por nivel" }],
};
function innerOf(b: SpotB | null | undefined): number[] { const a = b?.inner ?? []; return [a[0] ?? 0, a[1] ?? 0, a[2] ?? 0]; }
function innerSum(st: GameState, type: string, idx?: number): number {
  return st.spots.reduce((acc, s) => s?.type === type ? acc + (idx === undefined ? innerOf(s).reduce((x, y) => x + y, 0) : innerOf(s)[idx]) : acc, 0);
}
function wallInnerOf(st: GameState, i: number): number[] { const a = st.wallInner?.[i] ?? []; return [a[0] ?? 0, a[1] ?? 0, a[2] ?? 0]; }
function buildingCount(st: GameState) { return st.spots.filter(Boolean).length; }
function buildSecs(st: GameState, type: string, target: number) {
  const base = (BUILDINGS[type]?.secs ?? 25) * (target === 1 ? 1 : 0.7 + target * 0.45);
  return Math.max(5, Math.round(base * Math.pow(0.95, innerSum(st, "castle", 0)) * buffTimeMult(st, "construccion")));
}
function innerCost(type: string, target: number): Partial<Res> {
  const base = BUILDINGS[type]?.cost ?? { wood: 200, clay: 200, iron: 150, food: 100 };
  const out: Partial<Res> = {};
  (Object.keys(base) as (keyof Res)[]).forEach(k => { out[k] = Math.round((base[k] ?? 0) * 0.45 * target); });
  out.gold = 25 * target;
  return out;
}
function enqueueBuild(s: GameState, job: Omit<BuildJob, "id" | "startedAt" | "finishAt">, secs: number) {
  if (!s.buildQueue) s.buildQueue = [];
  const last = s.buildQueue[s.buildQueue.length - 1];
  const startedAt = last ? Math.max(Date.now(), last.finishAt) : Date.now();
  s.buildQueue.push({ ...job, id: `b${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, startedAt, finishAt: startedAt + secs * 1000 });
}
const VILLAGE_INNER_SPOTS = 25;
const WALL_SLOTS = 8;
const ITEMS: Record<string, { name: string; icon: string; slot: string; bonus: string; atk: number; def: number; price: number }> = {
  helm1: { name: "Yelmo de Obsidiana", icon: "⛑️", slot: "helm", bonus: "+8 defensa", atk: 0, def: 8, price: 180 },
  armor1: { name: "Coraza de Escamas de Dragón", icon: "🦺", slot: "armor", bonus: "+16 defensa", atk: 0, def: 16, price: 340 },
  banner1: { name: "Estandarte Fuego y Sangre", icon: "🚩", slot: "banner", bonus: "+10 ataque y defensa", atk: 10, def: 10, price: 300 },
  weapon1: { name: "Espada de Acero Valyrio", icon: "🗡️", slot: "weapon", bonus: "+22 ataque", atk: 22, def: 0, price: 420 },
  boots1: { name: "Botas del Camino Real", icon: "🥾", slot: "boots", bonus: "+6 ataque, marcha ágil", atk: 6, def: 4, price: 160 },
  helm2: { name: "Corona de Hierro y Rubíes", icon: "👑", slot: "helm", bonus: "+14 ataque y defensa", atk: 14, def: 14, price: 650 },
};
const AUCTION_MOUNTS = [
  { id: "m1", name: "Corcel de Guerra", icon: "🐎", price: 250, desc: "+10% velocidad de marcha" },
  { id: "m2", name: "Destrero Negro", icon: "♞", price: 520, desc: "+10% velocidad, +10 ataque del héroe" },
  { id: "m3", name: "Semental Dothraki", icon: "🐴", price: 800, desc: "+10% velocidad, porte legendario" },
];
const PATHS = [
  { id: "conqueror", name: "Conquistador", icon: "🔥", desc: "+15% velocidad de ataque y +10% ataque." },
  { id: "warden", name: "Guardián", icon: "🛡️", desc: "+20% defensa de la capital y las tropas." },
  { id: "maester", name: "Maestre", icon: "📜", desc: "+15% producción y +50% XP del héroe." },
];
const DRAGON = ["🥚 Huevo Valyrio", "🐣 Cría de Dragón", "🐲 Dragón Joven", "🐉 Dragón Adulto"];
const DRAGON_COST = [300, 700, 1500];
const ROYAL_QUESTS = [
  { id: "q1", name: "Sube el Edificio Principal a nivel 3", icon: "🏰", reward: { gold: 200, wood: 300 } as Partial<Res> },
  { id: "q2", name: "Reúne 60 tropas en la guarnición", icon: "⚔️", reward: { gold: 250, food: 400 } as Partial<Res> },
  { id: "q3", name: "Envía 3 marchas al Mapa Mundial", icon: "🗺️", reward: { gold: 300, iron: 300 } as Partial<Res> },
  { id: "q4", name: "Gana 2 batallas", icon: "🔥", reward: { gold: 450 } as Partial<Res> },
  { id: "q5", name: "Funda una segunda fortaleza", icon: "👑", reward: { gold: 700, wood: 600, clay: 600 } as Partial<Res> },
  { id: "q6", name: "Despierta al Dragón (etapa 1+)", icon: "🐉", reward: { gold: 600 } as Partial<Res> },
];
const FOUND_COST: Res = { wood: 750, clay: 750, iron: 500, food: 750, gold: 0 };
const SQL_TEXT = `-- ============================================================
-- IMPERIO DE BLOQUES · FASE 1: CUENTAS PRIVADAS
-- Ejecutar completo en Supabase > SQL Editor > Run
-- ============================================================

create extension if not exists pgcrypto;

-- Perfil publico: lo que otros jugadores podran ver en ranking y mapa.
-- No guarda recursos, tropas ni estado privado.
create table if not exists public.player_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null check (username ~ '^[A-Za-z0-9_]{3,24}$'),
  governor text not null check (char_length(governor) between 2 and 40),
  civ text not null,
  power bigint not null default 0,
  castle_level int not null default 1,
  dragon_stage int not null default 0,
  capital_x int not null,
  capital_y int not null,
  hero_name text not null default 'Heroe sin nombre',
  hero_level int not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists player_profiles_username_lower_idx
  on public.player_profiles (lower(username));
create unique index if not exists player_profiles_capital_idx
  on public.player_profiles (capital_x, capital_y);
create index if not exists player_profiles_power_idx
  on public.player_profiles (power desc);

-- Estado privado: recursos, tropas, edificios, ciudades y reportes.
-- Solo el dueno autenticado puede leerlo o cambiarlo.
create table if not exists public.player_states (
  player_id uuid primary key references public.player_profiles(id) on delete cascade,
  state jsonb not null,
  updated_at timestamptz not null default now()
);

-- Historial de batallas. En la fase 2 se usara para PvP real.
create table if not exists public.battles (
  id bigint generated always as identity primary key,
  attacker_id uuid references public.player_profiles(id) on delete set null,
  defender_id uuid references public.player_profiles(id) on delete set null,
  attacker text not null default '',
  defender text not null default '',
  x int not null default 0,
  y int not null default 0,
  result text not null default '',
  loot jsonb not null default '{}'::jsonb,
  losses jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.player_profiles enable row level security;
alter table public.player_states enable row level security;
alter table public.battles enable row level security;

grant select on public.player_profiles to anon, authenticated;
grant insert, update on public.player_profiles to authenticated;
grant select, insert, update on public.player_states to authenticated;
grant select, insert on public.battles to authenticated;
grant usage, select on sequence public.battles_id_seq to authenticated;

drop policy if exists "perfiles lectura publica" on public.player_profiles;
create policy "perfiles lectura publica"
  on public.player_profiles for select
  to anon, authenticated
  using (true);

drop policy if exists "perfil crear propio" on public.player_profiles;
create policy "perfil crear propio"
  on public.player_profiles for insert
  to authenticated
  with check (auth.uid() = id);

drop policy if exists "perfil actualizar propio" on public.player_profiles;
create policy "perfil actualizar propio"
  on public.player_profiles for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

drop policy if exists "estado leer propio" on public.player_states;
create policy "estado leer propio"
  on public.player_states for select
  to authenticated
  using (auth.uid() = player_id);

drop policy if exists "estado crear propio" on public.player_states;
create policy "estado crear propio"
  on public.player_states for insert
  to authenticated
  with check (auth.uid() = player_id);

drop policy if exists "estado actualizar propio" on public.player_states;
create policy "estado actualizar propio"
  on public.player_states for update
  to authenticated
  using (auth.uid() = player_id)
  with check (auth.uid() = player_id);

drop policy if exists "batallas leer autenticados" on public.battles;
create policy "batallas leer autenticados"
  on public.battles for select
  to authenticated
  using (true);

drop policy if exists "batallas crear propias" on public.battles;
create policy "batallas crear propias"
  on public.battles for insert
  to authenticated
  with check (auth.uid() = attacker_id);

-- Cerrar el antiguo guardado compartido. No se borran los datos viejos,
-- pero ya nadie podra leerlos ni cambiarlos desde el navegador.
do $$
begin
  if to_regclass('public.game_records') is not null then
    execute 'drop policy if exists "game_records lectura" on public.game_records';
    execute 'drop policy if exists "game_records crear" on public.game_records';
    execute 'drop policy if exists "game_records actualizar" on public.game_records';
    execute 'revoke all on public.game_records from anon, authenticated';
  end if;
end $$;
`;

function hash2(x: number, y: number) { let h = (x * 374761393 + y * 668265263) ^ 0x5bf03635; h = (h ^ (h >> 13)) * 1274126177; return Math.abs(h ^ (h >> 16)); }
const RIVAL_NAMES = ["Casa Karstark", "Casa Bolton", "Casa Frey", "Casa Greyjoy", "Casa Lannister", "Casa Baratheon", "Casa Tyrell", "Casa Martell", "Casa Arryn", "Casa Tully"];
const WILD_TYPES = [{ name: "Bosque Salvaje", icon: "🌲" }, { name: "Guarida de Lobos", icon: "🐺" }, { name: "Ruinas Valyrias", icon: "🏚️" }, { name: "Campamento Salvaje", icon: "⛺" }, { name: "Mina Abandonada", icon: "⛏️" }, { name: "Pantano Oscuro", icon: "🌫️" }];
type Tile = { x: number; y: number; kind: "propia" | "rival" | "salvaje" | "vacio" | "liberado"; name: string; icon: string; level: number; power: number; defense: number; loot: Res };
function tileAt(x: number, y: number, st: GameState): Tile {
  const own = st.villages.find(v => v.x === x && v.y === y);
  if (own) return { x, y, kind: "propia", name: own.name, icon: "🏰", level: castleLevel(cityViewState(st, own.id)), power: 0, defense: 0, loot: emptyRes() };
  const h = hash2(x, y);
  const key = `${x},${y}`;
  if (st.cleared.includes(key)) return { x, y, kind: "liberado", name: "Bloque Liberado", icon: "🏳️", level: 0, power: 0, defense: 0, loot: emptyRes() };
  if (h % 17 === 0) {
    const lvl = 2 + (h % 8);
    return { x, y, kind: "rival", name: RIVAL_NAMES[h % RIVAL_NAMES.length], icon: "🏯", level: lvl, power: lvl * 420 + (h % 300), defense: lvl * 900, loot: { wood: lvl * 220, clay: lvl * 200, iron: lvl * 160, food: lvl * 180, gold: lvl * 45 } };
  }
  if (h % 3 !== 0) {
    const t = WILD_TYPES[h % WILD_TYPES.length]; const lvl = 1 + (h % 10);
    return { x, y, kind: "salvaje", name: t.name, icon: t.icon, level: lvl, power: lvl * 260, defense: lvl * 520, loot: { wood: lvl * 150, clay: lvl * 110, iron: lvl * 90, food: lvl * 130, gold: lvl * 22 } };
  }
  return { x, y, kind: "vacio", name: "Bloque Vacío", icon: "·", level: 0, power: 0, defense: 0, loot: emptyRes() };
}
function castleLevel(st: GameState) { return st.spots[0]?.level ?? 1; }
function unlockedSlots(st: GameState) { void st; return VILLAGE_INNER_SPOTS; }
function production(st: GameState): Res {
  const p = emptyRes(); const mult = st.hero.path === "maester" ? 1.15 : 1;
  const farmBonus = 1 + innerSum(st, "molino", 1) * 0.04;
  for (const s of st.spots) {
    if (!s) continue;
    const inn = innerOf(s);
    if (s.type === "farm") p.food += 1.6 * s.level * (1 + inn[0] * 0.08 + inn[1] * 0.06) * farmBonus;
    if (s.type === "molino") p.food += 1.2 * s.level * (1 + inn[0] * 0.10);
    if (s.type === "wood") p.wood += 1.5 * s.level * (1 + inn[0] * 0.08 + inn[1] * 0.06);
    if (s.type === "cantera") p.clay += 1.3 * s.level * (1 + inn[0] * 0.08 + inn[1] * 0.06);
    if (s.type === "stone") { p.clay += 1.2 * s.level; p.iron += 0.9 * s.level; }
    if (s.type === "onimine") { p.iron += 1.4 * s.level * (1 + inn[0] * 0.08 + inn[1] * 0.06); p.gold += inn[2] * 0.03; }
    if (s.type === "castle") p.gold += 0.12 * s.level;
    if (s.type === "market") p.gold += 0.1 * s.level + inn[0] * 0.05;
  }
  const season = seasonInfo(st).season;
  const sal = saludOf(st);
  const sickFrac = Math.min(1, sal.enfermos / Math.max(1, poblacionOf(st)));
  const drunk = sal.cerveza > beerConsumption(st) * 3600 * 6 ? 0.96 : 1; // bodega rebosante: borrachera leve
  const happyM = happinessMult(st) * (1 - sickFrac * 0.6) * racionOf(st).prod * drunk;
  const prodM = buffMult(st, "produccion");
  (Object.keys(p) as (keyof Res)[]).forEach(k => {
    let v = p[k] * mult * happyM * prodM;
    if (k === "food") v *= season.food * buffMult(st, "comida");
    if (k === "wood" && season.id === "otono") v *= 1.1;
    if (k === "gold") v *= season.comercio * buffMult(st, "comercio");
    p[k] = Math.round(v * 100) / 100;
  });
  return p;
}
function civOf(id: string) { return CIVS.find(c => c.id === id) ?? CIVS[0]; }
function troopCount(st: GameState) { return Object.values(st.troops).reduce((a, b) => a + b, 0); }
function bLevel(st: GameState, type: string) { return st.spots.reduce((a, s) => (s?.type === type ? Math.max(a, s.level) : a), 0); }
function upOf(st: GameState, unitId: string): UnitUp { return st.upgrades?.[unitId] ?? { arma: 0, armadura: 0, disciplina: 0 }; }
function resOf(st: GameState, id: string) { return st.research?.[id] ?? 0; }
function storageCap(st: GameState) {
  let cap = 6000 + castleLevel(st) * 1000 + innerSum(st, "castle", 2) * 800;
  for (const s of st.spots) {
    if (!s) continue; const inn = innerOf(s);
    if (s.type === "warehouse") cap += s.level * 4000 + inn[0] * 800 + inn[1] * 600;
    if (s.type === "farm") cap += inn[2] * 500;
    if (s.type === "wood" || s.type === "cantera") cap += inn[2] * 400;
  }
  return cap;
}
type Eff = { atk: number; def: number; hp: number; speed: number; cap: number; eat: number; train: number };
function effUnit(st: GameState, civ: Civ, u: UnitDef): Eff {
  const up = upOf(st, u.id);
  const inf = u.id === "ligera" || u.id === "pesada";
  const cab = u.id === "cab_rapida" || u.id === "cab_pesada";
  let atkM = (1 + up.arma * 0.06 + resOf(st, "filos") * 0.04 + innerSum(st, "forge", 0) * 0.02) * buffMult(st, "ataque");
  let defM = 1 + up.armadura * 0.06 + resOf(st, "corazas") * 0.04 + innerSum(st, "armory", 0) * 0.02;
  let speedM = (1 + up.disciplina * 0.02 + resOf(st, "ritmo") * 0.03 + innerSum(st, "academy", 2) * 0.02) * buffMult(st, "marcha");
  let eatM = (1 - innerSum(st, "molino", 2) * 0.03) * buffMult(st, "consumo");
  let trainM = Math.pow(0.96, up.disciplina) * Math.pow(0.95, resOf(st, "adiestramiento")) * Math.pow(0.98, innerSum(st, "academy", 1)) * buffTimeMult(st, "entrenamiento")
    * (1 + Math.min(1, saludOf(st).enfermos / Math.max(1, poblacionOf(st))) * 0.8); // la gripe frena el entrenamiento
  if (inf) { atkM *= 1 + innerSum(st, "barracks", 1) * 0.03; defM *= 1 + innerSum(st, "barracks", 2) * 0.03; trainM *= Math.pow(0.96, innerSum(st, "barracks", 0)); }
  if (u.id === "tiradora") { atkM *= 1 + innerSum(st, "archery", 1) * 0.03; trainM *= Math.pow(0.96, innerSum(st, "archery", 0)); }
  if (cab) { atkM *= 1 + innerSum(st, "stable", 1) * 0.03; speedM *= 1 + innerSum(st, "stable", 0) * 0.02; trainM *= Math.pow(0.96, innerSum(st, "stable", 2)); }
  if (u.id === "asedio" || u.id === "pesada") atkM *= 1 + innerSum(st, "forge", 2) * 0.03;
  if (u.id === "asedio") { atkM *= 1 + innerSum(st, "siegeworks", 1) * 0.04; trainM *= Math.pow(0.96, innerSum(st, "siegeworks", 0)); }
  if (civ.id === "romanos") defM *= 1.12;
  if (civ.id === "germanos" && inf) atkM *= 1.15;
  if (civ.id === "galos") speedM *= 1.1;
  if (civ.id === "valyrios") { atkM *= 1.06; if (u.id === "asedio") atkM *= 1.2; }
  if (civ.id === "nortenos") { defM *= 1.1; eatM *= 0.75; }
  if (civ.id === "dothraki" && cab) { atkM *= 1.15; speedM *= 1.08; }
  if (civ.id === "inmaculados") { defM *= 1.12; trainM *= 0.9; }
  if (civ.id === "dornienses" && u.id === "tiradora") atkM *= 1.18;
  if (u.id === "asedio") atkM *= 1 + resOf(st, "quebranto") * 0.06 + Math.max(0, bLevel(st, "siegeworks") - 1) * 0.04;
  if (cab) { atkM *= (1 + resOf(st, "herradura") * 0.04) * (1 + Math.max(0, bLevel(st, "stable") - 1) * 0.03); speedM *= 1 + resOf(st, "herradura") * 0.04; }
  if (u.id === "tiradora") atkM *= (1 + resOf(st, "ojo") * 0.05) * (1 + Math.max(0, bLevel(st, "archery") - 1) * 0.03);
  const trainBuildingLvl = bLevel(st, TRAIN_BUILDING[u.id]);
  if (trainBuildingLvl > 1) trainM *= Math.pow(0.94, trainBuildingLvl - 1);
  let cap = u.cap;
  if (u.id === "caravana") { const ml = bLevel(st, "market"); cap = Math.round(u.cap * (1 + Math.max(0, ml - 1) * 0.08 + innerSum(st, "market", 1) * 0.04 + innerSum(st, "warehouse", 2) * 0.04)); speedM *= (1 + Math.max(0, ml - 1) * 0.02 + innerSum(st, "market", 1) * 0.02) * seasonInfo(st).season.comercio * buffMult(st, "comercio"); }
  return {
    atk: Math.round(u.atk * atkM), def: Math.round(u.def * defM),
    hp: Math.round(u.hp * (1 + up.armadura * 0.02)),
    speed: Math.round(u.speed * speedM * 10) / 10, cap,
    eat: Math.round(u.eat * eatM * 100) / 100,
    train: Math.max(2, Math.round(u.train * trainM * 10) / 10),
  };
}
function totalBonusText(st: GameState) {
  const upSum = Object.values(st.upgrades ?? {}).reduce((a, u) => a + u.arma + u.armadura + u.disciplina, 0);
  const resSum = RESEARCH.reduce((a, r) => a + resOf(st, r.id), 0);
  return `⚔️ Ataque +${resOf(st, "filos") * 4}% · 🛡️ Defensa +${resOf(st, "corazas") * 4}% · 🥁 Velocidad +${resOf(st, "ritmo") * 3}% · ⏱️ Entrenamiento −${resOf(st, "adiestramiento") * 5}% · niveles de investigación ${resSum} · mejoras de unidad ${upSum}`;
}
function foodUse(st: GameState, civ: Civ) { return civ.units.reduce((a, u) => a + (st.troops[u.id] ?? 0) * effUnit(st, civ, u).eat, 0) * 0.02; }
function defensePower(st: GameState, civ: Civ) {
  const base = civ.units.reduce((a, u) => a + (st.troops[u.id] ?? 0) * effUnit(st, civ, u).def, 0);
  const walls = st.walls.reduce((a, b, i) => a + (b > 0 ? b * 120 + wallInnerOf(st, i)[0] * 40 + wallInnerOf(st, i)[1] * 35 + wallInnerOf(st, i)[2] * 30 : 0), 0);
  const innerDef = innerSum(st, "castle", 1) * 60 + innerSum(st, "archery", 2) * 40 + innerSum(st, "siegeworks", 2) * 50 + innerSum(st, "armory", 2) * 40;
  const moral = 1 + bLevel(st, "iglesia") * 0.02 + (saludOf(st).cerveza > beerConsumption(st) * 60 ? 0.03 : 0);
  return Math.round((base + walls + innerDef + castleLevel(st) * 250) * (st.hero.path === "warden" ? 1.2 : 1) * (1 + resOf(st, "muro") * 0.04) * buffMult(st, "defensa") * seasonInfo(st).season.defensa * moral);
}
function powerOf(st: GameState, civ: Civ) {
  const army = civ.units.reduce((a, u) => { const e = effUnit(st, civ, u); return a + (st.troops[u.id] ?? 0) * (e.atk + e.def) / 8; }, 0);
  const resSum = RESEARCH.reduce((a, r) => a + resOf(st, r.id), 0);
  const upSum = Object.values(st.upgrades ?? {}).reduce((a, u) => a + u.arma + u.armadura + u.disciplina, 0);
  const otras = Object.values(st.cityStates ?? {}).reduce((a, snap) =>
    a + snap.spots.reduce((x, b) => x + (b ? b.level * 90 : 0), 0)
    + Object.values(snap.troops).reduce((x, n) => x + n * 3, 0), 0);
  return Math.round(army + castleLevel(st) * 500 + st.villages.length * 800 + st.dragonStage * 1500 + st.hero.level * 200 + defensePower(st, civ) / 4 + resSum * 120 + upSum * 80 + otras);
}
function scaleCost(cost: Partial<Res>, mult: number): Partial<Res> {
  const out: Partial<Res> = {}; RES_META.forEach(m => { const v = Math.round((cost[m.k] ?? 0) * mult); if (v) out[m.k] = v; }); return out;
}
function unitUpCost(u: UnitDef, targetLevel: number): Partial<Res> {
  const c = scaleCost(u.cost, 2.2 * targetLevel); c.gold = 60 * targetLevel; c.iron = (c.iron ?? 0) + 120 * targetLevel; return c;
}
function researchCost(targetLevel: number): Partial<Res> {
  return { wood: 220 * targetLevel, clay: 200 * targetLevel, iron: 260 * targetLevel, food: 120 * targetLevel, gold: 50 * targetLevel };
}
function buildingEffect(type: string, lvl: number): string {
  if (lvl <= 0) return "Sin construir";
  switch (type) {
    case "castle": return `Tope de investigación global ${Math.min(10, lvl + 2)} · 🪙 +${(0.12 * lvl).toFixed(2)}/s · defensa +${lvl * 250}`;
    case "barracks": return `Infantería y fundadoras −${(lvl - 1) * 6}% tiempo${lvl >= 2 ? " · pesada desbloqueada" : " · pesada bloqueada (Nv.2)"}`;
    case "archery": return `Tiradoras −${(lvl - 1) * 6}% tiempo y +${(lvl - 1) * 3}% ataque · tope Ojo de Saeta ${lvl}`;
    case "stable": return `Caballería −${(lvl - 1) * 6}% tiempo y +${(lvl - 1) * 3}% ataque · tope Herradura Alada ${lvl}`;
    case "farm": return `🌾 Comida +${(1.6 * lvl).toFixed(1)}/s (antes de mejoras internas y molinos)`;
    case "molino": return `🌾 Comida +${(1.2 * lvl).toFixed(1)}/s y potencia las granjas con sus mejoras`;
    case "wood": return `🪵 Madera +${(1.5 * lvl).toFixed(1)}/s (antes de mejoras internas)`;
    case "cantera": return `🧱 Barro/piedra +${(1.3 * lvl).toFixed(1)}/s (antes de mejoras internas)`;
    case "stone": return `🧱 +${(1.2 * lvl).toFixed(1)}/s · ⛏️ +${(0.9 * lvl).toFixed(1)}/s`;
    case "market": return `Caravanas +${(lvl - 1) * 8}% capacidad y +${(lvl - 1) * 2}% velocidad · 🪙 +${(0.1 * lvl).toFixed(2)}/s`;
    case "forge": return `Tope de Filos y de Arma por unidad: nivel ${lvl} · materiales hasta ${WEAPON_MATERIALS[Math.min(5, lvl)]}`;
    case "armory": return `Tope de Corazas y de Armadura por unidad: nivel ${lvl} · materiales hasta ${ARMOR_MATERIALS[Math.min(5, lvl)]}`;
    case "academy": return `Tope de Disciplina, Ritmo y Adiestramiento: nivel ${lvl}`;
    case "siegeworks": return `Asedio −${(lvl - 1) * 6}% tiempo y +${(lvl - 1) * 4}% daño · tope Quebranto ${lvl}`;
    case "onimine": return `⛏️ Hierro +${(1.4 * lvl).toFixed(1)}/s (antes de mejoras internas)`;
    case "warehouse": return `Capacidad +${fmt(lvl * 4000)} recursos (más mejoras internas)`;
    case "bastion": return `Defensa de ciudad +${lvl * 120} (más mejoras internas)`;
    case "hospital": return `🏥 Cubre ${lvl * 350} habitantes · ${25 + 35 * lvl} camas (más mejoras internas)`;
    case "iglesia": return `⛪ Felicidad +${lvl * 4} · fe ${lvl * 18}/100 · moral defensiva +${lvl * 2}%`;
    case "cerveceria": return `🍺 Produce ${(lvl * 0.22).toFixed(2)} de cerveza/s convirtiendo comida (más mejoras internas)`;
    case "gateria": return `🐱 Capacidad para ${6 + lvl * 6} gatos cazadores contra las ratas`;
    default: return BUILDINGS[type]?.desc ?? "";
  }
}
/* ================= CIUDADES INDEPENDIENTES =================
   La ciudad activa usa los campos principales del estado (todo el juego
   existente funciona tal cual dentro de ella). Cada ciudad inactiva guarda
   su propio snapshot completo: recursos, edificios, colas, salud, ración,
   peticiones, buffs y guarnición. Al cambiar se intercambian los campos. */
function snapshotOf(s: GameState): CitySnapshot {
  return structuredClone({
    resources: s.resources, troops: s.troops, spots: s.spots, walls: s.walls,
    tray: s.tray ?? [], buildQueue: s.buildQueue ?? [], wallInner: s.wallInner ?? [],
    trainQueue: s.trainQueue ?? [], happiness: s.happiness ?? 65,
    buffs: s.buffs ?? [], petitions: s.petitions ?? [], petitionNextAt: s.petitionNextAt ?? 0,
    salud: saludOf(s), waveIn: s.waveIn ?? 600,
  });
}
function applySnapshot(s: GameState, snap: CitySnapshot) {
  const c = structuredClone(snap);
  s.resources = c.resources; s.troops = c.troops; s.spots = c.spots; s.walls = c.walls;
  s.tray = c.tray; s.buildQueue = c.buildQueue; s.wallInner = c.wallInner;
  s.trainQueue = c.trainQueue; s.happiness = c.happiness; s.buffs = c.buffs;
  s.petitions = c.petitions; s.petitionNextAt = c.petitionNextAt; s.salud = c.salud; s.waveIn = c.waveIn;
}
function freshCitySnapshot(garrison: Record<string, number> = {}): CitySnapshot {
  const spots: (null | SpotB)[] = Array.from({ length: VILLAGE_INNER_SPOTS }, () => null);
  spots[0] = { type: "castle", level: 1, inner: [0, 0, 0] };
  return {
    resources: { wood: 1900, clay: 1700, iron: 1100, food: 2000, gold: 350 },
    troops: { ligera: 0, pesada: 0, tiradora: 0, cab_rapida: 0, cab_pesada: 0, asedio: 0, fundadora: 0, caravana: 2, ...garrison },
    spots, walls: [0, 0, 0, 0, 0, 0, 0, 0], tray: [], buildQueue: [],
    wallInner: Array.from({ length: WALL_SLOTS }, () => [0, 0, 0]),
    trainQueue: [], happiness: 65, buffs: [], petitions: [], petitionNextAt: 0,
    salud: { ratas: 10, enfermos: 0, gatos: 2, cerveza: 0, racion: "normal", emigrados: 0 },
    waveIn: 600,
  };
}
function ensureCities(s: GameState) {
  if (!s.cityStates || typeof s.cityStates !== "object") s.cityStates = {};
  if (!Array.isArray(s.villages) || !s.villages.length) s.villages = [{ id: "v1", name: "Capital de Obsidiana", x: 0, y: 0 }];
  if (!s.villages.some(v => v.id === s.activeVillage)) s.activeVillage = s.villages[0].id;
  /* Migración: las ciudades ya fundadas en partidas existentes se vuelven
     administrables con su estado inicial, sin tocar la ciudad activa. */
  s.villages.forEach(v => {
    if (v.id !== s.activeVillage && !s.cityStates![v.id]) s.cityStates![v.id] = freshCitySnapshot();
  });
  delete s.cityStates[s.activeVillage];
  if (!s.heroCity || !s.villages.some(v => v.id === s.heroCity)) s.heroCity = s.activeVillage;
  if (!Array.isArray(s.supplyRoutes)) s.supplyRoutes = [];
}
function switchCity(s: GameState, id: string) {
  ensureCities(s);
  if (id === s.activeVillage || !s.villages.some(v => v.id === id)) return;
  s.cityStates![s.activeVillage] = snapshotOf(s);
  const snap = s.cityStates![id] ?? freshCitySnapshot();
  delete s.cityStates![id];
  applySnapshot(s, snap);
  s.activeVillage = id;
  ensureSalud(s); ensurePetitions(s);
}
function cityViewState(s: GameState, id: string): GameState {
  if (id === s.activeVillage) return s;
  const snap = s.cityStates?.[id];
  if (!snap) return s;
  return { ...s, ...structuredClone(snap), activeVillage: id };
}
function withCity(s: GameState, id: string, fn: (view: GameState) => void) {
  ensureCities(s);
  if (id === s.activeVillage) { fn(s); return; }
  const view = cityViewState(s, id);
  fn(view);
  s.cityStates![id] = snapshotOf(view);
}
function creditCity(s: GameState, id: string, res: Partial<Res>) {
  withCity(s, id, v => { v.resources = gain(v.resources, res); });
}
function troopsToCity(s: GameState, id: string, troops: Record<string, number>) {
  withCity(s, id, v => { Object.entries(troops).forEach(([u, n]) => { if (n > 0) v.troops[u] = (v.troops[u] ?? 0) + n; }); });
}
function netFoodOf(view: GameState, civ: Civ) {
  return production(view).food - foodUse(view, civ) - rationFoodPerSec(view) - (saludOf(view).ratas / 100) * 0.35;
}
function cityAlerts(view: GameState, civ: Civ): string[] {
  const sal = saludOf(view); const out: string[] = [];
  if (view.resources.food <= 1 && netFoodOf(view, civ) < 0) out.push("🌾 Hambruna");
  else if (netFoodOf(view, civ) < 0) out.push("🌾 Comida en déficit");
  if (sal.ratas >= 65) out.push(`🐀 Plaga de ratas ${Math.round(sal.ratas)}/100`);
  else if (sal.ratas >= 40) out.push(`🐀 Ratas ${Math.round(sal.ratas)}/100`);
  if (sal.enfermos > 5) out.push(`🤧 Gripe: ${fmt(sal.enfermos)} enfermos`);
  if (happinessOf(view) < 40) out.push(`😟 Felicidad ${happinessOf(view)}/100`);
  if (castleLevel(view) >= 8) out.push(`⚠️ Oleada en ${Math.floor((view.waveIn ?? 600) / 60)}:${String((view.waveIn ?? 600) % 60).padStart(2, "0")}`);
  return out;
}
/* Simulación de 1 segundo para una ciudad que no estás administrando:
   produce, consume, enferma, construye y entrena igual que la activa. */
function simulateInactiveCity(s: GameState, civ: Civ, id: string, now: number) {
  const village = s.villages.find(v => v.id === id);
  if (!village || !s.cityStates?.[id]) return;
  const view = cityViewState(s, id);
  view.buffs = (view.buffs ?? []).filter(b => b.until > now);
  const sal = ensureSalud(view);
  const pop = poblacionOf(view);
  const granjas = view.spots.filter(b => b && (b.type === "farm" || b.type === "molino" || b.type === "warehouse")).length;
  const atraccion = 0.008 + Math.min(0.02, (view.resources.food / Math.max(1, storageCap(view))) * 0.02) + granjas * 0.003;
  const caza = sal.gatos * (0.011 + bLevel(view, "gateria") * 0.003) * (1 + innerSum(view, "gateria", 1) * 0.15 + innerSum(view, "gateria", 2) * 0.2);
  sal.ratas = Math.max(0, Math.min(100, sal.ratas + atraccion - caza));
  if (sal.ratas >= 65 && !sal.rataGrave) {
    sal.rataGrave = true;
    s.reports.unshift({ id: `r${now}ratas${id}`, at: now, title: `🐀 Plaga de ratas grave en ${village.name}`, body: `La infestación llega a ${Math.round(sal.ratas)}/100 en ${village.name}: roen su comida y baja su felicidad. Entra en la ciudad o envíale ayuda.`, kind: "alerta", cat: "Salud", cityId: id });
  }
  if (sal.rataGrave && sal.ratas <= 20) sal.rataGrave = false;
  const cobertura = hospitalCoverage(view);
  const sinCobertura = Math.max(0, 1 - cobertura / Math.max(1, pop));
  if (sal.enfermos < 1) {
    sal.enfermos = 0;
    if (sal.brote) {
      sal.brote = false; sal.hospitalDesbordado = false;
      s.reports.unshift({ id: `r${now}gripeok${id}`, at: now, title: `🏥 Brote de gripe controlado en ${village.name}`, body: `Ya no quedan enfermos en ${village.name}.`, kind: "victoria", cat: "Salud", cityId: id });
    }
    const riesgo = 0.00045 * (sal.ratas > 50 ? 2.2 : sal.ratas > 30 ? 1.5 : 1) * (sal.racion === "media" ? 2 : sal.racion === "doble" ? 0.55 : 1) * (1 + sinCobertura * 2.2);
    if (Math.random() < riesgo) {
      sal.enfermos = Math.max(6, Math.round(pop * (0.04 + Math.random() * 0.06)));
      sal.brote = true;
      s.reports.unshift({ id: `r${now}gripe${id}`, at: now, title: `🤧 Brote de gripe en ${village.name}`, body: `${fmt(sal.enfermos)} enfermos en ${village.name}. Camas de su hospital: ${hospitalBeds(view)}. Población ${fmt(pop)}, su hospital cubre ${fmt(cobertura)}: necesita nivel ${hospitalNeededLevel(view)}.`, kind: "alerta", cat: "Salud", cityId: id });
    }
  } else {
    const camas = hospitalBeds(view);
    const atendidos = Math.min(sal.enfermos, camas);
    const sinCama = sal.enfermos - atendidos;
    const cura = atendidos * 0.009 * (1 + innerSum(view, "hospital", 2) * 0.25) + sinCama * 0.0016;
    const contagio = sal.enfermos * 0.0011 * (1 + sinCobertura * 1.6) * (sal.ratas > 50 ? 1.5 : 1);
    sal.enfermos = Math.max(0, Math.min(pop * 0.6, sal.enfermos - cura + contagio));
  }
  const prodCerveza = beerProduction(view);
  if (prodCerveza > 0 && view.resources.food > 50) {
    view.resources.food = Math.max(0, view.resources.food - prodCerveza * 0.8 * Math.max(0.4, 1 - innerSum(view, "cerveceria", 2) * 0.08));
    sal.cerveza = Math.min(4000, sal.cerveza + prodCerveza);
  }
  sal.cerveza = Math.max(0, sal.cerveza - Math.min(sal.cerveza, beerConsumption(view)));
  view.resources.food = Math.max(0, view.resources.food - rationFoodPerSec(view) - (sal.ratas / 100) * 0.35 - sal.gatos * 0.004);
  const prod = production(view);
  const capRes = storageCap(view);
  RES_META.forEach(m => { view.resources[m.k] = m.k === "gold" ? view.resources[m.k] + prod[m.k] : Math.min(Math.max(view.resources[m.k], capRes), view.resources[m.k] + prod[m.k]); });
  view.resources.food -= foodUse(view, civ);
  if (view.resources.food <= 0) {
    view.resources.food = 0;
    if (prod.food - foodUse(view, civ) < 0 && troopCount(view) > 0) {
      const ids = civ.units.map(u => u.id).filter(u => (view.troops[u] ?? 0) > 0);
      if (ids.length && Math.random() < 0.5) {
        const uid = ids[Math.floor(Math.random() * ids.length)];
        view.troops[uid] -= 1;
        if (Math.random() < 0.2) s.reports.unshift({ id: `r${now}hambre${id}`, at: now, title: `🌾 ¡Hambruna en ${village.name}!`, body: `Sin comida en ${village.name}, un ${civ.units.find(u => u.id === uid)?.name} ha muerto de hambre. Aunque otra ciudad tenga de sobra, esta subsiste con lo suyo: envíale comida con el mercado.`, kind: "alerta", cat: "Salud", cityId: id });
      }
    }
  }
  if (!view.trainQueue) view.trainQueue = [];
  while (view.trainQueue.length) {
    const job = view.trainQueue[0];
    const should = Math.min(job.qty, Math.max(0, Math.floor((now - job.startedAt) / job.perMs)));
    if (should > job.done) { view.troops[job.unitId] = (view.troops[job.unitId] ?? 0) + (should - job.done); job.done = should; }
    if (job.done >= job.qty) {
      view.trainQueue.shift();
      const un = civ.units.find(u => u.id === job.unitId);
      s.reports.unshift({ id: `r${now}t${job.id}`, at: now, title: `⚔️ Entrenamiento completado en ${village.name}: ${un?.name ?? job.unitId}`, body: `${job.qty}× ${un?.name ?? job.unitId} se unen a la guarnición de ${village.name} (ahora ${view.troops[job.unitId] ?? 0}).`, kind: "victoria", cat: "Entrenamiento", cityId: id });
      continue;
    }
    break;
  }
  if (!view.buildQueue) view.buildQueue = [];
  if (!view.tray) view.tray = [];
  if (!view.wallInner) view.wallInner = Array.from({ length: WALL_SLOTS }, () => [0, 0, 0]);
  while (view.buildQueue.length && view.buildQueue[0].finishAt <= now) {
    const job = view.buildQueue.shift()!;
    if (job.kind === "build" && job.spot !== undefined) {
      if (!view.spots[job.spot]) view.spots[job.spot] = { type: job.type, level: 1, inner: [0, 0, 0] };
      else view.tray.push({ type: job.type, level: 1, inner: [0, 0, 0] });
    } else if (job.kind === "upgrade" && job.spot !== undefined && view.spots[job.spot]) view.spots[job.spot]!.level = job.target;
    else if (job.kind === "inner" && job.spot !== undefined && view.spots[job.spot] && job.innerIdx !== undefined) {
      const inn = innerOf(view.spots[job.spot]); inn[job.innerIdx] = job.target; view.spots[job.spot]!.inner = inn;
    } else if (job.kind === "wall" && job.wall !== undefined) view.walls[job.wall] = Math.max(1, view.walls[job.wall]);
    else if (job.kind === "wallUpgrade" && job.wall !== undefined) view.walls[job.wall] = job.target;
    else if (job.kind === "wallInner" && job.wall !== undefined && job.innerIdx !== undefined) {
      const inn = wallInnerOf(view, job.wall); inn[job.innerIdx] = job.target; view.wallInner[job.wall] = inn;
    }
    s.reports.unshift({ id: `r${now}c${job.id}`, at: now, title: `🏗️ Obra terminada en ${village.name}: ${job.label}`, body: `${job.label} ya está en pie en ${village.name}.`, kind: "victoria", cat: job.kind === "inner" || job.kind === "wallInner" ? "Mejoras" : "Construcción", building: job.type, cityId: id });
  }
  if (!Array.isArray(view.petitions)) view.petitions = [];
  const expired = view.petitions.filter(p => p.expiresAt <= now);
  if (expired.length) {
    view.petitions = view.petitions.filter(p => p.expiresAt > now);
    view.happiness = Math.max(0, (view.happiness ?? 65) - 4 * expired.length);
    view.petitionNextAt = now + 15000;
  }
  ensurePetitions(view, now);
  if (castleLevel(view) >= 8) {
    view.waveIn = (view.waveIn ?? 600) - 1;
    if (view.waveIn <= 0) {
      view.waveIn = 600;
      const atk = 2600 + castleLevel(view) * 300; const def = defensePower(view, civ);
      const win = def >= atk;
      if (!win) {
        civ.units.map(u => u.id).filter(u => (view.troops[u] ?? 0) > 3).forEach(u => { view.troops[u] = Math.max(0, view.troops[u] - Math.ceil(view.troops[u] * 0.12)); });
        view.resources = pay(view.resources, { wood: 300, food: 300, gold: 100 });
      }
      s.reports.unshift({ id: `r${now}w${id}`, at: now, title: win ? `🛡️ Oleada rechazada en ${village.name}` : `🔥 Oleada IA: ${village.name} sufre`, body: win ? `La oleada (ataque ${fmt(atk)}) se estrelló contra la defensa de ${village.name} (${fmt(def)}).` : `La oleada (ataque ${fmt(atk)}) superó la defensa de ${village.name} (${fmt(def)}): pérdidas del 12% y botín robado.`, kind: win ? "victoria" : "derrota", cat: "Ataques", cityId: id });
    }
  }
  s.cityStates![id] = snapshotOf(view);
}
/* Rutas de suministro recurrentes: mantienen un mínimo en destino */
function processSupplyRoutes(s: GameState, civ: Civ, now: number) {
  (s.supplyRoutes ?? []).forEach(route => {
    if (!route.active || now < route.nextAt) return;
    const from = s.villages.find(v => v.id === route.fromId);
    const to = s.villages.find(v => v.id === route.toId);
    if (!from || !to || from.id === to.id) { route.nextAt = now + 60000; return; }
    const destView = cityViewState(s, to.id);
    const need = Math.floor(route.min - destView.resources[route.res]);
    if (need <= 0) { route.nextAt = now + 60000; return; }
    const originView = cityViewState(s, from.id);
    const marketLvl = bLevel(originView, "market");
    const capacity = 400 + marketLvl * 600;
    const surplus = Math.floor(originView.resources[route.res] - route.min);
    const amount = Math.min(need, capacity, surplus);
    const merchant = civ.units.find(u => u.id === "caravana")!;
    const perCaravan = Math.max(1, effUnit(originView, civ, merchant).cap);
    const caravans = Math.max(1, Math.ceil(amount / perCaravan));
    if (amount < 50 || (originView.troops.caravana ?? 0) < caravans) { route.nextAt = now + 60000; return; }
    const cargo = emptyRes(); cargo[route.res] = amount;
    const dist = Math.hypot(to.x - from.x, to.y - from.y);
    const speed = Math.max(1, effUnit(originView, civ, merchant).speed);
    const durMs = Math.max(4000, (dist / speed) * 3600 / MARCH_TIME_SCALE * 1000);
    withCity(s, from.id, v => { v.resources = pay(v.resources, cargo); v.troops.caravana = Math.max(0, (v.troops.caravana ?? 0) - caravans); });
    s.stats.marches += 1; s.stats.suministros = (s.stats.suministros ?? 0) + 1;
    s.marches.push({ id: `m${now}ruta${route.id}`, mission: "Suministrar", tx: to.x, ty: to.y, label: to.name, troops: { caravana: caravans }, merchants: caravans, cargo, withHero: false, departAt: now, arriveAt: now + durMs, durMs, phase: "ida", fromCity: from.id, toCity: to.id });
    route.lastSentAt = now;
    route.nextAt = now + 3 * 60 * 1000;
    s.reports.unshift({ id: `r${now}ruta${route.id}`, at: now, title: `🐪 Ruta de suministro: ${from.name} → ${to.name}`, body: `Caravana automática con ${costText(cargo)} para mantener el mínimo de ${fmt(route.min)} en ${to.name}.`, kind: "info", cat: "Mundo", cityId: from.id });
  });
}

/* Migración de partidas antiguas: tropas por rol, campos nuevos y siembra de edificios */
function normalizeState(raw: GameState): GameState {
  const s = raw as GameState & Record<string, unknown>;
  const t = (s.troops ?? {}) as Record<string, number>;
  const migrated: Record<string, number> = {
    ligera: (t.ligera ?? 0) + (t.inf_fast ?? 0),
    pesada: (t.pesada ?? 0) + (t.inf_mid ?? 0) + (t.pretorian ?? 0),
    tiradora: (t.tiradora ?? 0) + (t.archer ?? 0),
    cab_rapida: (t.cab_rapida ?? 0) + (t.cav ?? 0),
    cab_pesada: (t.cab_pesada ?? 0) + (t.cav_heavy ?? 0),
    asedio: (t.asedio ?? 0) + (t.ram ?? 0) + (t.catapult ?? 0),
    fundadora: (t.fundadora ?? 0) + (t.colonist ?? 0),
    caravana: (t.caravana ?? 0) + (t.merchant ?? 0),
  };
  s.troops = migrated;
  if (!s.upgrades) s.upgrades = {};
  if (!s.research) s.research = {};
  if (!Array.isArray(s.trainQueue)) s.trainQueue = [];
  if (!Array.isArray(s.researchQueue)) s.researchQueue = [];
  if (!Array.isArray(s.tray)) s.tray = [];
  if (!Array.isArray(s.buildQueue)) s.buildQueue = [];
  if (!Array.isArray(s.wallInner)) s.wallInner = Array.from({ length: WALL_SLOTS }, () => [0, 0, 0]);
  if (Array.isArray(s.spots)) {
    /* Partidas antiguas conservan sus edificios; solo se normaliza el tipo
       combinado cantera/mina y se añaden mejoras internas a cero. */
    s.spots = s.spots.map(sp => sp ? { type: sp.type === "stone" ? "cantera" : sp.type, level: sp.level, inner: innerOf(sp) } : null);
    while (s.spots.length < VILLAGE_INNER_SPOTS) s.spots.push(null);
    if (!s.spots[0]) s.spots[0] = { type: "castle", level: 1, inner: [0, 0, 0] };
  }
  if (!Array.isArray(s.walls) || s.walls.length !== WALL_SLOTS) s.walls = Array.from({ length: WALL_SLOTS }, (_, i) => s.walls?.[i] ?? 0);
  if (typeof s.happiness !== "number") s.happiness = 65;
  if (!Array.isArray(s.buffs)) s.buffs = [];
  s.buffs = s.buffs.filter(b => b && b.until > Date.now());
  if (!Array.isArray(s.petitions)) s.petitions = [];
  if (typeof s.seasonStart !== "number") s.seasonStart = Date.now();
  if (typeof s.lastSeason !== "number") s.lastSeason = seasonInfo(s).idx;
  if (!s.stats) s.stats = { marches: 0, battles: 0, wins: 0, founded: 0 };
  if (typeof s.stats.suministros !== "number") s.stats.suministros = 0;
  ensureSalud(s);
  ensurePetitions(s);
  ensureCities(s);
  /* Al volver tras cerrar: cada ciudad produjo y consumió lo suyo
     (máximo 8 horas), sin mezclar inventarios entre ciudades. */
  {
    const elapsed = Math.min(8 * 3600, Math.max(0, (Date.now() - (s.lastTick ?? Date.now())) / 1000));
    if (elapsed > 90) {
      const civApprox = CIVS[0];
      s.villages.forEach(v => {
        withCity(s, v.id, view => {
          const prod = production(view);
          const capRes = storageCap(view);
          RES_META.forEach(m => {
            const delta = prod[m.k] * elapsed;
            view.resources[m.k] = m.k === "gold" ? view.resources[m.k] + delta : Math.min(Math.max(view.resources[m.k], capRes), view.resources[m.k] + delta);
          });
          const eaten = (foodUse(view, civApprox) + rationFoodPerSec(view) + (saludOf(view).ratas / 100) * 0.35) * elapsed;
          view.resources.food = Math.max(0, view.resources.food - eaten);
        });
      });
    }
    s.lastTick = Date.now();
  }
  (s.marches ?? []).forEach(m => {
    const mt = m.troops as Record<string, number>;
    const conv: Record<string, number> = {};
    const map: Record<string, string> = { inf_fast: "ligera", inf_mid: "pesada", pretorian: "pesada", archer: "tiradora", cav: "cab_rapida", cav_heavy: "cab_pesada", ram: "asedio", catapult: "asedio", colonist: "fundadora", merchant: "caravana" };
    Object.entries(mt ?? {}).forEach(([k, v]) => { const nk = map[k] ?? k; conv[nk] = (conv[nk] ?? 0) + v; });
    m.troops = conv;
  });
  return s;
}
function seedState(): GameState {
  /* Inicio desde cero: SOLO el Edificio Principal en el centro.
     Los 24 slots interiores y los 8 de muralla empiezan libres. */
  const spots: GameState["spots"] = Array.from({ length: VILLAGE_INNER_SPOTS }, () => null);
  spots[0] = { type: "castle", level: 1, inner: [0, 0, 0] };
  const s: GameState = {
    resources: { wood: 5600, clay: 5200, iron: 4000, food: 5600, gold: 1400 },
    troops: { ligera: 36, pesada: 10, tiradora: 20, cab_rapida: 10, cab_pesada: 0, asedio: 0, fundadora: 1, caravana: 4 },
    spots, walls: [0, 0, 0, 0, 0, 0, 0, 0],
    tray: [], buildQueue: [], wallInner: Array.from({ length: WALL_SLOTS }, () => [0, 0, 0]),
    villages: [{ id: "v1", name: "Capital de Obsidiana", x: 0, y: 0 }], activeVillage: "v1",
    marches: [], reports: [{ id: "r0", at: Date.now(), title: "👑 Tu ciudad empieza desde cero", body: "Solo se alza el Edificio Principal. Toca cualquier slot libre y construye donde quieras: primero una Granja o un Molino, un Aserradero y una Cantera; después Cuartel y Herrería.", kind: "info" }],
    hero: { name: "Héroe sin nombre", look: "🐉", level: 1, xp: 0, path: "conqueror", equip: { weapon: "weapon1" }, inventory: ["helm1", "boots1"], mount: "" },
    dragonStage: 0, claimedQuests: [], cleared: [], explored: [], waveIn: 600,
    stats: { marches: 0, battles: 0, wins: 0, founded: 0, suministros: 0 }, lastTick: Date.now(),
    upgrades: {}, research: {}, trainQueue: [], researchQueue: [],
    happiness: 65, buffs: [], petitions: [], petitionNextAt: 0, seasonStart: Date.now(), lastSeason: 0,
    salud: { ratas: 12, enfermos: 0, gatos: 2, cerveza: 0, racion: "normal", emigrados: 0 },
    cityStates: {}, heroCity: "v1", supplyRoutes: [], lastFounded: null,
  };
  ensurePetitions(s);
  return s;
}

/* ---------- Guardado: Supabase privado; local solo en localhost ---------- */
const cleanEnv = (value: string | undefined) => value?.trim().replace(/^['"]|['"]$/g, "") || undefined;
const SUPABASE_URL = cleanEnv(import.meta.env.VITE_SUPABASE_URL as string | undefined);
const SUPABASE_ANON_KEY = cleanEnv(import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined);
const SUPABASE_URL_OK = !!SUPABASE_URL && /^https:\/\/[^/]+\.supabase\.co\/?$/.test(SUPABASE_URL);
const SUPABASE_KEY_OK = !!SUPABASE_ANON_KEY && SUPABASE_ANON_KEY.length >= 30;
const supabase = SUPABASE_URL_OK && SUPABASE_KEY_OK
  ? createClient(SUPABASE_URL!.replace(/\/$/, ""), SUPABASE_ANON_KEY!)
  : null;
const IS_LOCALHOST = ["localhost", "127.0.0.1", "::1"].includes(window.location.hostname);
const LOCAL_DEV_MODE = !supabase && IS_LOCALHOST;
const PRIVATE_ACCOUNTS_BLOCKED = !supabase && !IS_LOCALHOST;
const ENV_DIAGNOSTIC = [
  { name: "VITE_SUPABASE_URL", ok: SUPABASE_URL_OK },
  { name: "VITE_SUPABASE_ANON_KEY", ok: SUPABASE_KEY_OK },
];
const CLOUD_MODE = supabase ? "Supabase privado" : LOCAL_DEV_MODE ? "Desarrollo local" : "Configuración incompleta";
type LocalRecord = { id: string; value: unknown };
const LOCAL_KEY = "imperio_de_bloques_records_v1";
/* Correccion fase 1.1: en produccion nunca se muestran cuentas locales
   viejas como si estuvieran abiertas. Se retira ese guardado del navegador. */
if (PRIVATE_ACCOUNTS_BLOCKED) {
  try { localStorage.removeItem(LOCAL_KEY); } catch { /* navegador sin almacenamiento */ }
}
function loadLocalRecords(): Record<string, LocalRecord[]> {
  try { return JSON.parse(localStorage.getItem(LOCAL_KEY) || "{}") as Record<string, LocalRecord[]>; }
  catch { return {}; }
}
function saveLocalRecords(data: Record<string, LocalRecord[]>) {
  localStorage.setItem(LOCAL_KEY, JSON.stringify(data));
}
function newRecordId() {
  return globalThis.crypto?.randomUUID?.() ?? `rec-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}
async function api(action: string, args: Record<string, unknown>) {
  const collection = String(args.collection || "");
  const all = loadLocalRecords();
  const list = all[collection] ?? [];
  if (action === "records.list") return { records: list };
  if (action === "records.create") {
    const id = newRecordId();
    all[collection] = [...list, { id, value: args.value }];
    saveLocalRecords(all);
    return { id };
  }
  if (action === "records.replace") {
    const id = String(args.id || "");
    const exists = list.some(r => r.id === id);
    all[collection] = exists ? list.map(r => r.id === id ? { id, value: args.value } : r) : [...list, { id, value: args.value }];
    saveLocalRecords(all);
    return { id };
  }
  throw new Error(`Accion no soportada: ${action}`);
}

type AuthUser = { id: string; email: string };
type FoundingData = { username: string; governor: string; civ: string };
type PublicProfile = {
  id: string; username: string; governor: string; civ: string;
  power: number; castle_level: number; dragon_stage: number;
  capital_x: number; capital_y: number; hero_name?: string; hero_level?: number;
};
function authErrorText(error: unknown): string {
  const msg = error instanceof Error ? error.message : String(error || "Error desconocido");
  const low = msg.toLowerCase();
  if (low.includes("invalid login credentials")) return "Correo o contraseña incorrectos.";
  if (low.includes("email not confirmed")) return "Tu correo aún no está confirmado. Revisa tu bandeja de entrada y el spam.";
  if (low.includes("user already registered") || low.includes("already been registered")) return "Ese correo ya tiene una cuenta. Entra desde Acceder o recupera tu contraseña.";
  if (low.includes("password should be") || low.includes("weak password")) return "La contraseña es muy débil. Usa al menos 8 caracteres.";
  if (low.includes("rate limit") || low.includes("too many")) return "Demasiados intentos seguidos. Espera un minuto y vuelve a probar.";
  if (low.includes("player_profiles") || low.includes("player_states") || low.includes("schema cache")) return "Falta ejecutar el SQL de la fase 1 en Supabase o la tabla aún no se refrescó. Ejecuta supabase.sql completo y recarga.";
  if (low.includes("duplicate key") && low.includes("username")) return "Ese usuario ya gobierna un imperio. Elige otro usuario.";
  return msg;
}
function publicGovernor(p: PublicProfile): Governor {
  const state = seedState();
  state.resources = emptyRes();
  state.troops = {};
  state.villages = [{ id: `capital-${p.id}`, name: `Capital de ${p.governor}`, x: p.capital_x, y: p.capital_y }];
  state.activeVillage = state.villages[0].id;
  state.hero.name = p.hero_name || "Héroe sin nombre";
  state.hero.level = p.hero_level || 1;
  return {
    id: p.id, username: p.username, governor: p.governor, email: "", civ: p.civ,
    civLocked: true, power: Number(p.power || 0), castleLevel: p.castle_level || 1,
    dragonStage: p.dragon_stage || 0, state,
  };
}
function profileSummary(g: Governor) {
  const capital = g.state.villages[0] ?? { x: 0, y: 0 };
  return {
    governor: g.governor, civ: g.civ, power: Math.floor(g.power),
    castle_level: g.castleLevel, dragon_stage: g.dragonStage,
    capital_x: capital.x, capital_y: capital.y,
    hero_name: g.state.hero?.name ?? "Héroe sin nombre",
    hero_level: g.state.hero?.level ?? 1,
    updated_at: new Date().toISOString(),
  };
}
function randomCapitalCoords() {
  let x = 0; let y = 0;
  while (Math.abs(x) < 25 && Math.abs(y) < 25) {
    x = Math.floor(Math.random() * 701) - 350;
    y = Math.floor(Math.random() * 701) - 350;
  }
  return { x, y };
}

const btn = "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 font-bold text-sm transition active:scale-95 disabled:opacity-40";
const btnBlood = `${btn} bg-[var(--blood)] text-white hover:bg-[var(--blood2)] border border-[#ff8a7a55]`;
const btnGold = `${btn} bg-[var(--gold)] text-black hover:bg-[var(--gold2)]`;
const btnGhost = `${btn} bg-[#ffffff10] text-[var(--bone)] border border-[var(--line)] hover:bg-[#ffffff1c]`;
const panel = "rounded-2xl border border-[var(--line)] bg-[var(--panel)] shadow-[0_10px_40px_rgba(0,0,0,.55)]";
const inputCls = "w-full rounded-lg bg-black/50 border border-[var(--line)] px-3 py-2 text-[var(--bone)] outline-none focus:border-[var(--gold)]";
const fmt = (n: number) => Math.floor(n).toLocaleString("es-ES");
const costText = (c: Partial<Res>) => RES_META.filter(m => (c[m.k] ?? 0) > 0).map(m => `${m.icon} ${fmt(c[m.k] ?? 0)}`).join("  ") || "Gratis";
function canPay(r: Res, c: Partial<Res>) { return RES_META.every(m => r[m.k] >= (c[m.k] ?? 0)); }
function pay(r: Res, c: Partial<Res>): Res { const n = { ...r }; RES_META.forEach(m => { n[m.k] = Math.max(0, n[m.k] - (c[m.k] ?? 0)); }); return n; }
function gain(r: Res, c: Partial<Res>): Res { const n = { ...r }; RES_META.forEach(m => { n[m.k] += c[m.k] ?? 0; }); return n; }

export default function App() {
  const [cloud, setCloud] = useState<"cargando" | "conectado" | "local">("cargando");
  const [governors, setGovernors] = useState<Governor[]>([]);
  const [me, setMe] = useState<Governor | null>(null);
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [needsProfile, setNeedsProfile] = useState(false);
  const [authRecovery, setAuthRecovery] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authMessage, setAuthMessage] = useState("");
  const [view, setView] = useState("capital");
  const [mapFocus, setMapFocus] = useState<{ x: number; y: number; n: number } | null>(null);
  const goView = (v: string, x?: number, y?: number) => {
    if (v === "mapa" && x !== undefined && y !== undefined) setMapFocus({ x, y, n: Date.now() });
    setView(v);
  };
  const [toast, setToast] = useState<{ msg: string; err?: boolean } | null>(null);
  const [cityMenu, setCityMenu] = useState(false);
  const [helpTarget, setHelpTarget] = useState<{ fromId: string; toId: string; n: number } | null>(null);
  const [now, setNow] = useState(Date.now());
  const stateRef = useRef<GameState | null>(null);
  const meRef = useRef<Governor | null>(null);
  const dirtyRef = useRef(false);
  const toastTimer = useRef<number>(0);
  const authUserRef = useRef<AuthUser | null>(null);
  const loadingEmpireRef = useRef<string | null>(null);

  const showToast = (msg: string, err = false) => {
    setToast({ msg, err }); window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 4200);
  };

  useEffect(() => { stateRef.current = me?.state ?? null; meRef.current = me; }, [me]);
  useEffect(() => { authUserRef.current = authUser; }, [authUser]);

  const loadGovernors = async () => {
    try {
      if (supabase) {
        const { data, error } = await supabase
          .from("player_profiles")
          .select("id,username,governor,civ,power,castle_level,dragon_stage,capital_x,capital_y,hero_name,hero_level")
          .order("power", { ascending: false })
          .limit(200);
        if (error) throw error;
        const list = ((data ?? []) as PublicProfile[]).map(publicGovernor);
        setGovernors(list); setCloud("conectado"); return list;
      }
      if (!LOCAL_DEV_MODE) {
        try { localStorage.removeItem(LOCAL_KEY); } catch { /* sin almacenamiento */ }
        setGovernors([]); setCloud("local"); return [];
      }
      const data = await api("records.list", { collection: "gobernantes" });
      const list: Governor[] = (data.records ?? []).map((r: { id: string; value: Governor }) => ({ ...r.value, id: r.id, state: normalizeState(r.value.state) }));
      setGovernors(list); setCloud("local"); return list;
    } catch { setCloud("local"); return []; }
  };

  const createProfileForUser = async (user: AuthUser, founding: FoundingData): Promise<Governor> => {
    if (!supabase) throw new Error("Supabase no está configurado.");
    const username = founding.username.trim();
    const governor = founding.governor.trim();
    const civ = CIVS.some(c => c.id === founding.civ) ? founding.civ : CIVS[0].id;
    if (!/^[A-Za-z0-9_]{3,24}$/.test(username)) throw new Error("El usuario debe tener 3 a 24 caracteres: letras, números o guión bajo.");
    if (governor.length < 2) throw new Error("Escribe un Nombre de Gobernante (mínimo 2 letras).");
    for (let attempt = 0; attempt < 14; attempt++) {
      const coords = randomCapitalCoords();
      const state = seedState();
      state.villages = [{ id: "v1", name: "Capital de Obsidiana", x: coords.x, y: coords.y }];
      state.activeVillage = "v1";
      const gov: Governor = {
        id: user.id, username, governor, email: user.email, civ, civLocked: true,
        power: powerOf(state, civOf(civ)), castleLevel: 1, dragonStage: 0, state,
      };
      const { error } = await supabase.from("player_profiles").insert({
        id: user.id, username, ...profileSummary(gov),
      });
      if (error) {
        const msg = error.message.toLowerCase();
        if (msg.includes("capital") || msg.includes("player_profiles_capital")) continue;
        throw new Error(authErrorText(error));
      }
      const { error: stateError } = await supabase.from("player_states").insert({ player_id: user.id, state });
      if (stateError) throw new Error(authErrorText(stateError));
      return gov;
    }
    throw new Error("No se encontró un bloque libre para tu capital. Inténtalo otra vez.");
  };

  const loadMyEmpire = async (user: AuthUser, metadata: Record<string, unknown> = {}) => {
    if (!supabase || loadingEmpireRef.current === user.id) return;
    loadingEmpireRef.current = user.id;
    setAuthBusy(true);
    try {
      const { data: profile, error } = await supabase
        .from("player_profiles")
        .select("id,username,governor,civ,power,castle_level,dragon_stage,capital_x,capital_y,hero_name,hero_level")
        .eq("id", user.id)
        .maybeSingle();
      if (error) throw error;
      if (!profile) {
        const founding: FoundingData = {
          username: String(metadata.username ?? ""),
          governor: String(metadata.governor ?? ""),
          civ: String(metadata.civ ?? "valyrios"),
        };
        if (founding.username && founding.governor) {
          try {
            const gov = await createProfileForUser(user, founding);
            setMe(gov); setNeedsProfile(false); setAuthMessage("");
            setGovernors(prev => [...prev.filter(g => g.id !== gov.id), { ...gov, email: "" }]);
            showToast(`🐉 Imperio fundado en (${gov.state.villages[0].x}|${gov.state.villages[0].y})`);
            return;
          } catch (e) {
            setNeedsProfile(true);
            setAuthMessage(authErrorText(e));
            return;
          }
        }
        setNeedsProfile(true);
        setAuthMessage("Tu cuenta ya existe. Ahora funda tu imperio eligiendo gobernante, usuario y civilización.");
        return;
      }
      const p = profile as PublicProfile;
      const { data: stateRow, error: stateError } = await supabase
        .from("player_states")
        .select("state")
        .eq("player_id", user.id)
        .maybeSingle();
      if (stateError) throw stateError;
      let state: GameState;
      if (stateRow?.state) {
        state = normalizeState(stateRow.state as GameState);
      } else {
        state = seedState();
        state.villages = [{ id: "v1", name: "Capital de Obsidiana", x: p.capital_x, y: p.capital_y }];
        state.activeVillage = "v1";
        const { error: insertError } = await supabase.from("player_states").insert({ player_id: user.id, state });
        if (insertError) throw insertError;
      }
      const gov: Governor = {
        id: p.id, username: p.username, governor: p.governor, email: user.email, civ: p.civ,
        civLocked: true, power: powerOf(state, civOf(p.civ)), castleLevel: castleLevel(state),
        dragonStage: state.dragonStage, state,
      };
      setMe(gov); setNeedsProfile(false); setAuthMessage(""); setCloud("conectado");
      setGovernors(prev => [...prev.filter(g => g.id !== gov.id), { ...gov, email: "" }]);
    } catch (e) {
      setAuthMessage(authErrorText(e));
      setCloud("local");
    } finally {
      loadingEmpireRef.current = null;
      setAuthBusy(false);
    }
  };

  const handleSession = async (session: any, event?: string) => {
    const user = session?.user;
    if (!user) {
      setAuthUser(null); setMe(null); setNeedsProfile(false); setAuthRecovery(false);
      void loadGovernors();
      return;
    }
    const au: AuthUser = { id: user.id, email: user.email ?? "" };
    setAuthUser(au);
    if (event === "PASSWORD_RECOVERY") {
      setAuthRecovery(true); setMe(null);
      setAuthMessage("Escribe tu nueva contraseña para recuperar tu cuenta.");
      return;
    }
    await loadMyEmpire(au, (user.user_metadata ?? {}) as Record<string, unknown>);
  };

  useEffect(() => {
    void loadGovernors();
    if (!supabase) { setCloud("local"); return; }
    let alive = true;
    supabase.auth.getSession().then(({ data }) => { if (alive) void handleSession(data.session); });
    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      window.setTimeout(() => { if (alive) void handleSession(session, event); }, 0);
    });
    return () => { alive = false; listener.subscription.unsubscribe(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loginPrivate = async (email: string, password: string) => {
    if (!supabase) return;
    setAuthBusy(true); setAuthMessage("");
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setAuthBusy(false);
    if (error) setAuthMessage(authErrorText(error));
  };
  const registerPrivate = async (founding: FoundingData & { email: string; password: string }) => {
    if (!supabase) return;
    setAuthBusy(true); setAuthMessage("");
    const { data, error } = await supabase.auth.signUp({
      email: founding.email.trim(),
      password: founding.password,
      options: {
        data: { username: founding.username.trim(), governor: founding.governor.trim(), civ: founding.civ },
        emailRedirectTo: window.location.origin,
      },
    });
    setAuthBusy(false);
    if (error) { setAuthMessage(authErrorText(error)); return; }
    if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      setAuthMessage("Ese correo ya tiene una cuenta. Entra desde Acceder o recupera tu contraseña.");
      return;
    }
    if (!data.session) {
      setAuthMessage("Cuenta creada. Revisa tu correo y confirma tu cuenta; luego vuelve aquí y entra desde Acceder. Tu gobernante y civilización ya quedaron guardados.");
    } else {
      setAuthMessage("Cuenta creada. Fundando tu imperio…");
    }
  };
  const completeProfile = async (founding: FoundingData) => {
    if (!authUser) return;
    setAuthBusy(true); setAuthMessage("");
    try {
      const gov = await createProfileForUser(authUser, founding);
      setMe(gov); setNeedsProfile(false);
      setGovernors(prev => [...prev.filter(g => g.id !== gov.id), { ...gov, email: "" }]);
      showToast(`🐉 Imperio fundado en (${gov.state.villages[0].x}|${gov.state.villages[0].y})`);
    } catch (e) {
      setAuthMessage(authErrorText(e));
    } finally { setAuthBusy(false); }
  };
  const resetPassword = async (email: string) => {
    if (!supabase) return;
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) {
      setAuthMessage("Escribe primero tu correo para enviarte la recuperación.");
      return;
    }
    setAuthBusy(true);
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: window.location.origin });
    setAuthBusy(false);
    setAuthMessage(error ? authErrorText(error) : "Si ese correo tiene cuenta, te enviamos un enlace para crear una contraseña nueva.");
  };
  const updatePassword = async (password: string) => {
    if (!supabase || !authUser) return;
    setAuthBusy(true); setAuthMessage("");
    const { error } = await supabase.auth.updateUser({ password });
    setAuthBusy(false);
    if (error) { setAuthMessage(authErrorText(error)); return; }
    setAuthRecovery(false);
    showToast("🔐 Contraseña actualizada");
    await loadMyEmpire(authUser);
  };
  const logout = async () => {
    setAuthBusy(true);
    try {
      await saveCloud();
      if (supabase) await supabase.auth.signOut({ scope: "local" });
    } catch {
      /* Aunque falle la red, la sesion se cierra en esta pantalla. */
    } finally {
      setMe(null); setAuthUser(null); setNeedsProfile(false); setAuthRecovery(false); setAuthMessage("");
      if (PRIVATE_ACCOUNTS_BLOCKED) {
        try { localStorage.removeItem(LOCAL_KEY); } catch { /* sin almacenamiento */ }
        setGovernors([]);
      }
      setAuthBusy(false);
      void loadGovernors();
      showToast("🔐 Sesión cerrada");
    }
  };
  const enterLocal = (g: Governor) => {
    if (!LOCAL_DEV_MODE) return;
    setMe({ ...g, state: normalizeState(structuredClone(g.state)) });
    setView("capital");
    showToast(`👑 Bienvenido, ${g.governor}`);
  };
  const registerLocal = async (gov: Governor) => {
    if (!LOCAL_DEV_MODE) return;
    try {
      const rec = await api("records.create", { collection: "gobernantes", value: { username: gov.username, governor: gov.governor, email: gov.email, civ: gov.civ, civLocked: true, power: gov.power, castleLevel: 1, dragonStage: 0, state: gov.state } });
      const full = { ...gov, id: rec.id };
      setGovernors(prev => [...prev, full]); setMe(full);
      showToast("🐉 Imperio fundado en este navegador");
    } catch {
      setMe(gov);
      showToast("🐉 Imperio fundado en modo local");
    }
  };

  const setState = (fn: (s: GameState) => GameState) => {
    setMe(prev => {
      if (!prev) return prev;
      const ns = fn(structuredClone(prev.state));
      dirtyRef.current = true;
      return { ...prev, state: ns, power: powerOf(ns, civOf(prev.civ)), castleLevel: castleLevel(ns), dragonStage: ns.dragonStage };
    });
  };

  const saveCloud = async () => {
    const g = meRef.current; if (!g) return;
    try {
      if (supabase) {
        const user = authUserRef.current;
        if (!user || user.id !== g.id) return;
        const { error: stateError } = await supabase.from("player_states").upsert({
          player_id: g.id, state: g.state, updated_at: new Date().toISOString(),
        });
        if (stateError) throw stateError;
        const { error: profileError } = await supabase.from("player_profiles")
          .update(profileSummary(g)).eq("id", g.id);
        if (profileError) throw profileError;
      } else if (LOCAL_DEV_MODE) {
        await api("records.replace", { collection: "gobernantes", id: g.id, value: { username: g.username, governor: g.governor, email: g.email, civ: g.civ, civLocked: true, power: g.power, castleLevel: g.castleLevel, dragonStage: g.dragonStage, state: g.state } });
      } else {
        return;
      }
      dirtyRef.current = false;
      setGovernors(prev => {
        const pub = { ...g, email: supabase ? "" : g.email };
        return prev.some(x => x.id === g.id) ? prev.map(x => x.id === g.id ? pub : x) : [...prev, pub];
      });
    } catch { /* se reintenta en el siguiente guardado */ }
  };
  useEffect(() => {
    const t = window.setInterval(() => { if (dirtyRef.current) saveCloud(); }, 6000);
    return () => window.clearInterval(t);
  }, [cloud]);

  /* ---------- Tick: economía, hambruna, oleadas, marchas ---------- */
  useEffect(() => {
    const t = window.setInterval(() => {
      setNow(Date.now());
      const g = meRef.current; if (!g) return;
      const civ = civOf(g.civ);
      setState(s => {
        const tNow = Date.now();
        ensureCities(s);
        s.lastTick = tNow;
        if (typeof s.happiness !== "number") s.happiness = 65;
        if (!Array.isArray(s.buffs)) s.buffs = [];
        s.buffs = s.buffs.filter(b => b.until > tNow);
        if (typeof s.seasonStart !== "number") s.seasonStart = tNow;
        const sIdx = seasonInfo(s, tNow).idx;
        if (typeof s.lastSeason !== "number") s.lastSeason = sIdx;
        if (sIdx !== s.lastSeason) {
          s.lastSeason = sIdx;
          const sn = SEASONS[sIdx];
          s.reports.unshift({ id: `r${tNow}season`, at: tNow, title: `${sn.icon} Nueva estación: ${sn.name}`, body: `La ciudad entra en ${sn.name}: ${sn.effect}. Las peticiones de los ciudadanos se tiñen de la estación.`, kind: "info" });
        }
        if (!Array.isArray(s.petitions)) s.petitions = [];
        const expired = s.petitions.filter(p => p.expiresAt <= tNow);
        if (expired.length) {
          s.petitions = s.petitions.filter(p => p.expiresAt > tNow);
          s.happiness = Math.max(0, s.happiness - 4 * expired.length);
          s.petitionNextAt = tNow + 15000;
          expired.forEach(p => s.reports.unshift({ id: `r${tNow}exp${p.id}`, at: tNow, title: `💬 Petición caducada: ${p.title}`, body: `${p.name} (${p.role}) se cansó de esperar. La felicidad de la ciudad baja un poco; pronto llegará otra petición.`, kind: "alerta" }));
        }
        ensurePetitions(s, tNow);
        /* ===== Salud y ánimo (1 tick = 1 s) ===== */
        {
          const sal = ensureSalud(s);
          const pop = poblacionOf(s);
          const seasonId = SEASONS[sIdx].id;
          // Ratas: crecen con comida guardada, granjas y almacenes; los gatos las cazan
          const granjas = s.spots.filter(b => b && (b.type === "farm" || b.type === "molino" || b.type === "warehouse")).length;
          const atraccion = 0.008 + Math.min(0.02, (s.resources.food / Math.max(1, storageCap(s))) * 0.02) + granjas * 0.003;
          const caza = sal.gatos * (0.011 + bLevel(s, "gateria") * 0.003) * (1 + innerSum(s, "gateria", 1) * 0.15 + innerSum(s, "gateria", 2) * 0.2);
          sal.ratas = Math.max(0, Math.min(100, sal.ratas + atraccion - caza));
          if (sal.ratas >= 65 && !sal.rataGrave) {
            sal.rataGrave = true;
            s.reports.unshift({ id: `r${tNow}ratas`, at: tNow, title: "🐀 Plaga de ratas grave", body: `La infestación llega a ${Math.round(sal.ratas)}/100: roen tu comida, bajan la felicidad y sube el riesgo de gripe. Adopta gatos (tienes ${sal.gatos}/${catCapacity(s)}) y levanta la Gatería de Cazadores.`, kind: "alerta", cat: "Salud" });
          }
          if (sal.rataGrave && sal.ratas <= 20) {
            sal.rataGrave = false;
            s.reports.unshift({ id: `r${tNow}ratasok`, at: tNow, title: "🐱 Plaga de ratas controlada", body: `Los gatos han hecho su trabajo: infestación en ${Math.round(sal.ratas)}/100. La comida vuelve a estar a salvo.`, kind: "victoria", cat: "Salud" });
          }
          // Gripe: brotes según estación, ratas, ración y cobertura
          const cobertura = hospitalCoverage(s);
          const sinCobertura = Math.max(0, 1 - cobertura / Math.max(1, pop));
          if (sal.enfermos < 1) {
            sal.enfermos = 0;
            if (sal.brote) {
              sal.brote = false; sal.hospitalDesbordado = false;
              s.reports.unshift({ id: `r${tNow}gripeok`, at: tNow, title: "🏥 Brote de gripe controlado", body: `Ya no quedan enfermos en la ciudad. Cobertura del hospital: ${fmt(cobertura)} de ${fmt(pop)} habitantes.`, kind: "victoria", cat: "Salud" });
            }
            let riesgo = 0.00045 * (seasonId === "invierno" ? 3.2 : seasonId === "otono" ? 1.6 : 1)
              * (sal.ratas > 50 ? 2.2 : sal.ratas > 30 ? 1.5 : 1)
              * (sal.racion === "media" ? 2 : sal.racion === "doble" ? 0.55 : 1)
              * (1 + sinCobertura * 2.2);
            if (Math.random() < riesgo) {
              sal.enfermos = Math.max(6, Math.round(pop * (0.04 + Math.random() * 0.06)));
              sal.brote = true;
              s.reports.unshift({ id: `r${tNow}gripe`, at: tNow, title: "🤧 Brote de gripe en la ciudad", body: `${fmt(sal.enfermos)} enfermos (${Math.round((sal.enfermos / pop) * 100)}% de la población). Camas del hospital: ${hospitalBeds(s)}. ${cobertura < pop ? `Tu hospital cubre ${fmt(cobertura)} de ${fmt(pop)} habitantes: necesitas nivel ${hospitalNeededLevel(s)} para abastecer toda la ciudad.` : "Tu hospital cubre a toda la población."}`, kind: "alerta", cat: "Salud" });
            }
          } else {
            const camas = hospitalBeds(s);
            const atendidos = Math.min(sal.enfermos, camas);
            const sinCama = sal.enfermos - atendidos;
            const curaRapida = atendidos * 0.009 * (1 + innerSum(s, "hospital", 2) * 0.25 + innerSum(s, "hospital", 0) * 0.08);
            const curaLenta = sinCama * 0.0016;
            const contagio = sal.enfermos * 0.0011 * (1 + sinCobertura * 1.6) * (sal.ratas > 50 ? 1.5 : 1) * (seasonId === "invierno" ? 1.4 : 1);
            sal.enfermos = Math.max(0, Math.min(pop * 0.6, sal.enfermos - curaRapida - curaLenta + contagio));
            if (sinCama > 0 && !sal.hospitalDesbordado) {
              sal.hospitalDesbordado = true;
              s.reports.unshift({ id: `r${tNow}hosp`, at: tNow, title: "🏥 Hospital desbordado", body: `Hay ${fmt(sal.enfermos)} enfermos y solo ${camas} camas: ${fmt(sinCama)} se curan lento en casa. Población ${fmt(pop)}, tu hospital cubre ${fmt(cobertura)}: necesitas nivel ${hospitalNeededLevel(s)} para abastecer toda la ciudad.`, kind: "alerta", cat: "Salud" });
            }
            if (sinCama <= 0) sal.hospitalDesbordado = false;
            if (sal.enfermos / pop > 0.18 && sinCama > 0 && Math.random() < 0.01) {
              const seVan = 1 + Math.floor(Math.random() * 3);
              sal.emigrados += seVan;
              s.happiness = Math.max(0, (s.happiness ?? 65) - 1);
              s.reports.unshift({ id: `r${tNow}emig`, at: tNow, title: "🚶 Emigración por la gripe", body: `${seVan} habitantes se marchan buscando una ciudad con hospital que les atienda. Sube el Hospital de Vías a nivel ${hospitalNeededLevel(s)}.`, kind: "alerta", cat: "Salud" });
            }
          }
          // Cervecería: convierte comida en cerveza; la población la consume
          const prodCerveza = beerProduction(s);
          if (prodCerveza > 0 && s.resources.food > 50) {
            const costeComida = prodCerveza * 0.8 * Math.max(0.4, 1 - innerSum(s, "cerveceria", 2) * 0.08);
            s.resources.food = Math.max(0, s.resources.food - costeComida);
            sal.cerveza = Math.min(4000, sal.cerveza + prodCerveza);
          }
          sal.cerveza = Math.max(0, sal.cerveza - Math.min(sal.cerveza, beerConsumption(s)));
          // Consumo de la población: ración + ratas que roen + mantenimiento de gatos
          s.resources.food = Math.max(0, s.resources.food - rationFoodPerSec(s) - (sal.ratas / 100) * 0.35 - sal.gatos * 0.004);
        }
        const prod = production(s);
        const use = foodUse(s, civ);
        const capRes = storageCap(s);
        RES_META.forEach(m => { s.resources[m.k] = m.k === "gold" ? s.resources[m.k] + prod[m.k] : Math.min(Math.max(s.resources[m.k], capRes), s.resources[m.k] + prod[m.k]); });
        /* Colas: entrenamiento (unidad a unidad) e investigación */
        if (!s.trainQueue) s.trainQueue = [];
        if (!s.researchQueue) s.researchQueue = [];
        if (!s.upgrades) s.upgrades = {};
        if (!s.research) s.research = {};
        while (s.trainQueue.length) {
          const job = s.trainQueue[0];
          const should = Math.min(job.qty, Math.max(0, Math.floor((Date.now() - job.startedAt) / job.perMs)));
          if (should > job.done) { s.troops[job.unitId] = (s.troops[job.unitId] ?? 0) + (should - job.done); job.done = should; }
          if (job.done >= job.qty) {
            s.trainQueue.shift();
            const un = civ.units.find(u => u.id === job.unitId);
            s.reports.unshift({ id: `r${Date.now()}t${job.id}`, at: Date.now(), title: `⚔️ Entrenamiento completado: ${un?.name ?? job.unitId}`, body: `${job.qty}× ${un?.name ?? job.unitId} se unen a tu guarnición (ahora ${s.troops[job.unitId] ?? 0}).`, kind: "victoria", cat: "Entrenamiento" });
            continue;
          }
          break;
        }
        if (!s.buildQueue) s.buildQueue = [];
        if (!s.tray) s.tray = [];
        if (!s.wallInner) s.wallInner = Array.from({ length: WALL_SLOTS }, () => [0, 0, 0]);
        while (s.buildQueue.length && s.buildQueue[0].finishAt <= Date.now()) {
          const job = s.buildQueue.shift()!;
          if (job.kind === "build" && job.spot !== undefined) {
            if (!s.spots[job.spot]) s.spots[job.spot] = { type: job.type, level: 1, inner: [0, 0, 0] };
            else s.tray.push({ type: job.type, level: 1, inner: [0, 0, 0] });
          } else if (job.kind === "upgrade" && job.spot !== undefined && s.spots[job.spot]) {
            s.spots[job.spot]!.level = job.target;
          } else if (job.kind === "inner" && job.spot !== undefined && s.spots[job.spot] && job.innerIdx !== undefined) {
            const inn = innerOf(s.spots[job.spot]); inn[job.innerIdx] = job.target; s.spots[job.spot]!.inner = inn;
          } else if (job.kind === "wall" && job.wall !== undefined) {
            s.walls[job.wall] = Math.max(1, s.walls[job.wall]);
          } else if (job.kind === "wallUpgrade" && job.wall !== undefined) {
            s.walls[job.wall] = job.target;
          } else if (job.kind === "wallInner" && job.wall !== undefined && job.innerIdx !== undefined) {
            const inn = wallInnerOf(s, job.wall); inn[job.innerIdx] = job.target; s.wallInner[job.wall] = inn;
          }
          const doneTitle = job.kind === "build" ? `🏗️ Edificio construido: ${job.label}`
            : job.kind === "upgrade" ? `⬆️ Edificio mejorado: ${job.label}`
            : job.kind === "wall" ? `🧱 Bastión construido: ${job.label}`
            : job.kind === "wallUpgrade" ? `🧱 Bastión mejorado: ${job.label}`
            : `🔨 Mejora interna completada: ${job.label}`;
          s.reports.unshift({ id: `r${Date.now()}c${job.id}`, at: Date.now(), title: doneTitle, body: `${job.label} ya está en pie en tu ciudad. ${job.type !== "bastion" ? buildingEffect(job.type, job.kind === "inner" || job.kind === "wallInner" ? bLevel(s, job.type) : job.target) : buildingEffect("bastion", job.target)}`, kind: "victoria", cat: job.kind === "inner" || job.kind === "wallInner" ? "Mejoras" : "Construcción", building: job.type });
        }
        while (s.researchQueue.length && s.researchQueue[0].finishAt <= Date.now()) {
          const job = s.researchQueue.shift()!;
          if (job.kind === "global") s.research[job.path] = job.level;
          else if (job.unitId) { const cur = s.upgrades[job.unitId] ?? { arma: 0, armadura: 0, disciplina: 0 }; cur[job.path as keyof UnitUp] = job.level; s.upgrades[job.unitId] = cur; }
          s.reports.unshift({ id: `r${Date.now()}i${job.id}`, at: Date.now(), title: job.kind === "unit" ? `⭐ Mejora de unidad completada: ${job.label}` : `🔬 Investigación completada: ${job.label}`, body: `${job.label} alcanza el nivel ${job.level}. ${totalBonusText(s)}`, kind: "victoria", cat: "Mejoras" });
        }
        s.resources.food -= use;
        let famine = false;
        if (s.resources.food <= 0) {
          s.resources.food = 0;
          if (prod.food - use < 0 && troopCount(s) > 0) {
            famine = true;
            if (Math.random() < 0.03) s.happiness = Math.max(0, (s.happiness ?? 65) - 1);
            const ids = civ.units.map(u => u.id).filter(id => (s.troops[id] ?? 0) > 0);
            if (ids.length && Math.random() < 0.5) {
              const id = ids[Math.floor(Math.random() * ids.length)];
              s.troops[id] -= 1;
              if (Math.random() < 0.25) s.reports.unshift({ id: `r${Date.now()}`, at: Date.now(), title: "🌾 ¡Hambruna!", body: `Sin comida y con déficit, un ${civ.units.find(u => u.id === id)?.name} ha muerto de hambre. Sube granjas o saquea comida.`, kind: "alerta" });
            }
          }
        }
        void famine;
        if (castleLevel(s) >= 8) {
          s.waveIn -= 1;
          if (s.waveIn <= 0) {
            s.waveIn = 600;
            const atk = 2600 + castleLevel(s) * 300; const def = defensePower(s, civ);
            const win = def >= atk;
            if (!win) { const ids = civ.units.map(u => u.id).filter(id => (s.troops[id] ?? 0) > 3); ids.forEach(id => { s.troops[id] = Math.max(0, s.troops[id] - Math.ceil(s.troops[id] * 0.12)); }); s.resources = pay(s.resources, { wood: 300, food: 300, gold: 100 }); }
            s.reports.unshift({ id: `r${Date.now()}w`, at: Date.now(), title: win ? "🛡️ Oleada rechazada" : "🔥 Oleada IA: la capital sufre", body: win ? `La oleada salvaje (ataque ${fmt(atk)}) se estrelló contra tu defensa (${fmt(def)}).` : `La oleada (ataque ${fmt(atk)}) superó tu defensa (${fmt(def)}): pérdidas del 12% y botín robado.`, kind: win ? "victoria" : "derrota" });
          }
        }
        /* Las demás ciudades viven su vida: producción, consumo, hambruna,
           plagas, gripe, obras y entrenamiento con sus propios recursos. */
        s.villages.forEach(v => { if (v.id !== s.activeVillage) simulateInactiveCity(s, civ, v.id, tNow); });
        processSupplyRoutes(s, civ, tNow);
        s.reports.forEach(r => { if (!r.cityId) r.cityId = s.activeVillage; });
        s.reports = s.reports.slice(0, 80);
        return s;
      });
      resolveMarches();
    }, 1000);
    return () => window.clearInterval(t);
  }, []);

  const recordBattle = async (defender: string, x: number, y: number, result: string, loot: Res, losses: Record<string, number>) => {
    try {
      if (supabase) {
        const user = authUserRef.current;
        if (!user) return;
        await supabase.from("battles").insert({
          attacker_id: user.id, defender_id: null,
          attacker: meRef.current?.governor ?? "", defender, x, y, result, loot, losses,
        });
      } else if (LOCAL_DEV_MODE) {
        await api("records.create", { collection: "batallas", value: { attacker: meRef.current?.governor ?? "", defender, x, y, result, loot, losses, at: Date.now() } });
      }
    } catch { /* historial opcional */ }
  };

  const resolveMarches = () => {
    const g = meRef.current; if (!g) return;
    const civ = civOf(g.civ); const tNow = Date.now();
    const due = g.state.marches.filter(m => m.arriveAt <= tNow);
    if (!due.length) return;
    due.forEach(m => {
      if (m.phase === "vuelta") {
        setState(s => {
          ensureCities(s);
          const homeId = m.fromCity && s.villages.some(v => v.id === m.fromCity) ? m.fromCity : s.activeVillage;
          const homeName = s.villages.find(v => v.id === homeId)?.name ?? "tu ciudad";
          troopsToCity(s, homeId, m.troops);
          if (m.loot) creditCity(s, homeId, m.loot);
          if (m.withHero) s.heroCity = homeId;
          s.marches = s.marches.filter(x => x.id !== m.id);
          s.reports.unshift({ id: `r${Date.now()}${m.id}`, at: Date.now(), title: `🏰 Regreso a ${homeName}: ${m.mission}`, body: `${m.note ?? "La marcha ha vuelto a casa."}${m.loot && RES_META.some(r => (m.loot?.[r.k] ?? 0) > 0) ? ` Botín para ${homeName}: ${costText(m.loot)}.` : ""}`, kind: "info", cityId: homeId });
          return s;
        });
        showToast(`🏰 Una marcha ha regresado: ${m.mission}`);
        return;
      }
      // Llegada (ida)
      const st = stateRef.current ?? g.state;
      const tile = tileAt(m.tx, m.ty, st);
      const atkBase = civ.units.reduce((a, u) => a + (m.troops[u.id] ?? 0) * effUnit(st, civ, u).atk, 0);
      const heroAtk = m.withHero ? 40 + st.hero.level * 12 + Object.values(st.hero.equip).reduce((a, id) => a + (ITEMS[id]?.atk ?? 0), 0) : 0;
      const atk = Math.round((atkBase + heroAtk) * (st.hero.path === "conqueror" ? 1.1 : 1) * (st.dragonStage === 3 && m.withHero ? 1.25 : 1));
      const startReturn = (survivors: Record<string, number>, loot: Res, note: string) => {
        setState(s => {
          const mm = s.marches.find(x => x.id === m.id); if (!mm) return s;
          mm.phase = "vuelta"; mm.troops = survivors; mm.loot = loot; mm.note = note;
          mm.departAt = Date.now(); mm.arriveAt = Date.now() + mm.durMs;
          return s;
        });
      };
      if (m.mission === "Explorar") {
        setState(s => { if (!s.explored.includes(`${m.tx},${m.ty}`)) s.explored.push(`${m.tx},${m.ty}`); s.hero.xp += 15; return s; });
        startReturn(m.troops, emptyRes(), `Exploración de (${m.tx}|${m.ty}): ${tile.name} nivel ${tile.level}, defensa exacta ${fmt(tile.defense)}.`);
        showToast(`🧭 Exploración completada en (${m.tx}|${m.ty})`);
      } else if (m.mission === "Fundar") {
        const name = `Fortaleza ${["del Alba", "de Ceniza", "del Cuervo", "de Sal", "del Viento", "de Piedra"][st.villages.length % 6]} ${st.villages.length}`;
        const newId = `v${Date.now()}`;
        setState(s => {
          ensureCities(s);
          s.villages.push({ id: newId, name, x: m.tx, y: m.ty });
          /* Ciudad nueva administrable: solo su Edificio Principal nivel 1,
             slots libres, recursos iniciales modestos y media escolta de
             guarnición. Subsiste con lo suyo desde el primer día. */
          const garrison: Record<string, number> = {};
          Object.entries(m.troops).forEach(([id, n]) => { if (id !== "fundadora") garrison[id] = Math.ceil(n / 2); });
          s.cityStates![newId] = freshCitySnapshot(garrison);
          s.lastFounded = { id: newId, name, at: Date.now() };
          s.stats.founded += 1; s.hero.xp += 60;
          s.reports.unshift({ id: `r${Date.now()}f`, at: Date.now(), title: `👑 ¡Nueva ciudad fundada: ${name}!`, body: `${name} se alza en (${m.tx}|${m.ty}) con su Edificio Principal nivel 1, recursos iniciales propios y media escolta de guarnición. Entra a administrarla: necesita su Granja, su Aserradero y su Cantera, o envíale recursos desde otra ciudad con el mercado.`, kind: "victoria", cityId: newId });
          return s;
        });
        const surv = { ...m.troops }; delete surv.fundadora;
        Object.keys(surv).forEach(k => { surv[k] = Math.floor(surv[k] / 2); });
        startReturn(surv, emptyRes(), `Fundación completada en (${m.tx}|${m.ty}); media escolta regresa.`);
        showToast("👑 ¡Nueva fortaleza fundada!");
      } else if (m.mission === "Suministrar") {
        setState(s => {
          ensureCities(s);
          const destId = m.toCity && s.villages.some(v => v.id === m.toCity) ? m.toCity : s.villages.find(v => v.x === m.tx && v.y === m.ty)?.id ?? s.activeVillage;
          const destName = s.villages.find(v => v.id === destId)?.name ?? m.label;
          const originId = m.fromCity && s.villages.some(v => v.id === m.fromCity) ? m.fromCity : s.activeVillage;
          const originName = s.villages.find(v => v.id === originId)?.name ?? "tu ciudad";
          creditCity(s, destId, m.cargo);
          if (m.brigade) withCity(s, destId, v => {
            if (!Array.isArray(v.buffs)) v.buffs = [];
            v.buffs = v.buffs.filter(b => b.id !== "brigada" && b.until > Date.now());
            v.buffs.push({ id: "brigada", name: "Brigada de constructores", icon: "👷", kind: "construccion", pct: 30, until: Date.now() + 12 * 60 * 1000, durMin: 12 });
          });
          if (m.helpJobId) withCity(s, destId, v => {
            const job = (v.buildQueue ?? []).find(j => j.id === m.helpJobId);
            if (job) job.finishAt = Date.now() + Math.max(1000, (job.finishAt - Date.now()) * 0.4);
          });
          if (m.withHero) s.heroCity = destId;
          s.reports.unshift({ id: `r${Date.now()}s`, at: Date.now(), title: `🐪 Caravana llegada a ${destName}`, body: `Suministros de ${originName} entregados en ${destName}: ${costText(m.cargo)}.${m.brigade ? " La brigada de constructores da +30% de velocidad de construcción durante 12 min." : ""}${m.helpJobId ? " La ayuda acelera la obra en curso elegida." : ""} Las carretas regresan a ${originName}.`, kind: "victoria", cat: "Mundo", cityId: destId });
          if (originId !== destId) s.reports.unshift({ id: `r${Date.now()}so`, at: Date.now(), title: `🐪 Caravana entregada: ${originName} → ${destName}`, body: `Tu envío de ${costText(m.cargo)} ya está en los almacenes de ${destName}. Las carretas vuelven a ${originName}.`, kind: "info", cat: "Mundo", cityId: originId });
          return s;
        });
        startReturn(Object.keys(m.troops).length ? m.troops : { caravana: m.merchants }, emptyRes(), `Suministros entregados en ${m.label}; las carretas vuelven vacías.`);
        showToast(`🐪 Suministros entregados en ${m.label}`);
      } else if (m.mission === "Reforzar") {
        setState(s => {
          ensureCities(s);
          const destId = m.toCity && s.villages.some(v => v.id === m.toCity) ? m.toCity : s.villages.find(v => v.x === m.tx && v.y === m.ty)?.id ?? s.activeVillage;
          const destName = s.villages.find(v => v.id === destId)?.name ?? m.label;
          troopsToCity(s, destId, m.troops);
          if (m.withHero) s.heroCity = destId;
          s.marches = s.marches.filter(x => x.id !== m.id);
          s.reports.unshift({ id: `r${Date.now()}rf`, at: Date.now(), title: `🛡️ Refuerzo desplegado en ${destName}`, body: `Las tropas refuerzan ${destName} y quedan en su guarnición, comiendo de su comida.`, kind: "info", cityId: destId });
          return s;
        });
        showToast("🛡️ Refuerzo desplegado");
      } else {
        // Atacar / Saquear
        const def = tile.defense;
        const win = atk > def * (m.mission === "Saquear" ? 0.55 : 0.85);
        const lossRatio = win ? Math.min(0.6, def / Math.max(1, atk) * 0.45) : 0.75;
        const survivors: Record<string, number> = {}; const losses: Record<string, number> = {};
        Object.entries(m.troops).forEach(([id, n]) => { const lost = Math.min(n, Math.round(n * lossRatio)); losses[id] = lost; survivors[id] = n - lost; });
        const capTotal = civ.units.reduce((a, u) => a + (survivors[u.id] ?? 0) * effUnit(st, civ, u).cap, 0);
        let loot = emptyRes();
        if (win) {
          const raw = tile.loot; const total = RES_META.reduce((a, r) => a + raw[r.k], 0);
          const f = total > 0 ? Math.min(1, capTotal / total) * (m.mission === "Saquear" ? 1 : 0.8) : 0;
          RES_META.forEach(r => { loot[r.k] = Math.floor(raw[r.k] * f); });
        }
        setState(s => {
          s.stats.battles += 1; if (win) s.stats.wins += 1;
          if (win && m.mission === "Atacar" && !s.cleared.includes(`${m.tx},${m.ty}`)) s.cleared.push(`${m.tx},${m.ty}`);
          s.hero.xp += Math.round((win ? 45 : 18) * (s.hero.path === "maester" ? 1.5 : 1));
          while (s.hero.xp >= s.hero.level * 100) { s.hero.xp -= s.hero.level * 100; s.hero.level += 1; }
          s.reports.unshift({ id: `r${Date.now()}b`, at: Date.now(), title: win ? `⚔️ Victoria en ${tile.name}` : `💀 Derrota en ${tile.name}`, body: `(${m.tx}|${m.ty}) Ataque ${fmt(atk)} vs defensa ${fmt(def)}. Pérdidas: ${Object.entries(losses).filter(([, n]) => n > 0).map(([id, n]) => `${n} ${civ.units.find(u => u.id === id)?.name}`).join(", ") || "ninguna"}.${win ? ` Botín según carga (${fmt(capTotal)}): ${costText(loot)}.` : " Los supervivientes huyen a casa."}${win && m.mission === "Atacar" ? " El bloque queda liberado: puedes fundar allí." : ""}`, kind: win ? "victoria" : "derrota" });
          return s;
        });
        recordBattle(tile.name, m.tx, m.ty, win ? "victoria" : "derrota", loot, losses);
        startReturn(survivors, loot, win ? `Victoria en ${tile.name} (${m.tx}|${m.ty}).` : `Derrota en ${tile.name} (${m.tx}|${m.ty}).`);
        showToast(win ? `⚔️ ¡Victoria en ${tile.name}!` : `💀 Derrota en ${tile.name}`, !win);
      }
    });
  };

  if (!me) return (
    <Shell>
      <Portal cloud={cloud} governors={governors} authUser={authUser} needsProfile={needsProfile}
        authRecovery={authRecovery} authBusy={authBusy} authMessage={authMessage}
        onLogin={loginPrivate} onRegister={registerPrivate} onCompleteProfile={completeProfile}
        onResetPassword={resetPassword} onUpdatePassword={updatePassword} onLogout={logout}
        onLocalEnter={enterLocal} onLocalRegister={registerLocal} toast={toast} />
    </Shell>
  );

  const civ = civOf(me.civ); const st = me.state;
  const activeVillageObj = st.villages.find(v => v.id === st.activeVillage) ?? st.villages[0];
  const enterCity = (id: string, targetView = "capital") => {
    const v = st.villages.find(x => x.id === id);
    setState(s => { switchCity(s, id); if (s.lastFounded?.id === id) s.lastFounded = null; return s; });
    setCityMenu(false); setView(targetView);
    if (v) showToast(id === st.activeVillage ? `🏰 Ya estás en ${v.name} (${v.x}|${v.y})` : `🏰 Ahora administras ${v.name} (${v.x}|${v.y}): sus recursos, edificios y guarnición son propios`);
  };
  const helpSend = (fromId: string, toId: string) => {
    setHelpTarget({ fromId, toId, n: Date.now() });
    setCityMenu(false); setView("mercado");
    const from = st.villages.find(v => v.id === fromId); const to = st.villages.find(v => v.id === toId);
    showToast(`🐪 Enviar recursos de ${from?.name ?? "una ciudad"} a ${to?.name ?? "otra ciudad"}: elige cantidades y manda la caravana`);
  };
  const pedirAyuda = (toId: string) => {
    const others = st.villages.filter(v => v.id !== toId);
    if (!others.length) { showToast("Aún solo tienes una ciudad: funda otra en el Mapa para poder enviarte recursos entre ellas.", true); setView("mapa"); return; }
    const richest = [...others].sort((a, b) => cityViewState(st, b.id).resources.food - cityViewState(st, a.id).resources.food)[0];
    helpSend(richest.id, toId);
  };
  const ciudadesEnProblemas = st.villages
    .map(v => ({ v, alerts: cityAlerts(cityViewState(st, v.id), civ) }))
    .filter(x => x.alerts.some(a => a.includes("Hambruna") || a.includes("Plaga") || a.includes("Gripe") || a.includes("Oleada")));
  const prod = production(st); const use = foodUse(st, civ);
  const netFood = prod.food - use - rationFoodPerSec(st) - (saludOf(st).ratas / 100) * 0.35;
  const unread = st.reports.filter(r => !r.read).length;
  const nav = [
    { id: "capital", label: "Ciudad", icon: "🏰" }, { id: "mapa", label: "Mundo", icon: "🗺️" },
    { id: "legiones", label: "Legiones", icon: "⚔️" }, { id: "reportes", label: "Reportes", icon: "📜" },
    { id: "mas", label: "Más", icon: "☰" },
  ];
  const titles: Record<string, string> = { capital: `🏰 ${activeVillageObj?.name ?? "Tu Ciudad"}`, mapa: "Mapa Mundial", legiones: "⚔ Legiones", reportes: "📜 Reportes", mas: "Más", ciudades: "🏰 Mis Ciudades", heroe: "Perfil del Héroe", mercado: "Mercado y Subastas", misiones: "Consejo Real", fortalezas: "Fortalezas y Suministros", codice: "Códice de Civilizaciones", stats: "Estadísticas" };

  return (
    <Shell>
      <Embers />
      <header data-safe-area-sticky-top style={{ top: "var(--safe-area-inset-top)" }} className="sticky z-40 border-b border-white/10 bg-[#0a0e16]/85 shadow-[0_12px_40px_rgba(0,0,0,.45)] backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-4 gap-y-2 px-3 py-2">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-widest text-[var(--gold)]">Imperio de Bloques · Reinos Salvajes</p>
            <h1 className="font-display truncate text-lg font-black text-[var(--bone)] sm:text-xl">{titles[view]}</h1>
          </div>
          <div className="ml-auto flex flex-wrap items-center gap-2 text-sm">
            <span className={`rounded-full border px-2 py-1 text-xs font-bold ${cloud === "conectado" ? "border-green-700 text-green-300" : "border-[var(--line)] text-[var(--muted)]"}`}>{cloud === "conectado" ? `☁️ Guardado: ${CLOUD_MODE}` : "☁️ Guardado: Local"}</span>
            <span className="rounded-full border border-[var(--line)] px-2 py-1 text-xs">{civ.icon} {me.governor} · {civ.name} 🔒</span>
            <button className={btnGhost} onClick={() => { void logout(); }}>Cerrar Sesión</button>
          </div>
        </div>
        <div className="mx-auto hidden max-w-7xl flex-wrap gap-1 px-3 pb-2 lg:flex">
          {nav.map(n => <button key={n.id} onClick={() => setView(n.id)} className={`${btn} relative ${view === n.id || (n.id === "mas" && ["heroe", "mercado", "misiones", "fortalezas", "codice", "stats"].includes(view)) ? "bg-[var(--blood)] text-white" : "text-[var(--muted)] hover:bg-[#ffffff12]"}`}>{n.icon} {n.label}{n.id === "reportes" && unread > 0 && <span className="rounded-full bg-[var(--gold)] px-2 py-0.5 text-xs font-black text-black">{unread}</span>}</button>)}
        </div>
        <div className="border-t border-[#ffffff14]">
          <div className="scroll-thin mx-auto flex max-w-7xl items-center gap-2 overflow-x-auto whitespace-nowrap px-3 py-1.5 text-sm font-bold">
            <span className="rounded-full bg-[var(--gold)] px-2.5 py-1 font-black text-black">🏰 {activeVillageObj?.name} ({activeVillageObj?.x}|{activeVillageObj?.y})</span>
            {RES_META.map(m => <span key={m.k} title={`${m.name} de ${activeVillageObj?.name}: +${prod[m.k].toFixed(2)}/s · se consigue en ${RES_SOURCE[m.k]}`} className="rounded-full bg-white/5 px-2.5 py-1 ring-1 ring-white/10">{m.icon} {fmt(st.resources[m.k])} <span className="text-xs font-normal text-[var(--muted)]">+{prod[m.k].toFixed(1)}/s</span></span>)}
            <span className={`rounded-full px-2.5 py-1 ring-1 ring-white/10 ${netFood < 0 ? "text-red-300" : "text-green-300"}`}>🍖 Neto {netFood >= 0 ? "+" : ""}{netFood.toFixed(2)}/s</span>
            <span className="rounded-full bg-white/5 px-2.5 py-1 ring-1 ring-white/10">👥 {troopCount(st)}</span>
            <span className="rounded-full bg-white/5 px-2.5 py-1 ring-1 ring-white/10">🛡️ {fmt(defensePower(st, civ))}</span>
            <span className="rounded-full bg-white/5 px-2.5 py-1 ring-1 ring-white/10">⚡ Poder {fmt(me.power)}</span>
            <HelpTip text="Recursos: se producen solos cada segundo. Madera en el Aserradero, piedra en la Cantera, hierro en la Mina, comida en Granja y Molino, oro en el Principal y el Mercado. El Poder resume tu ejército, edificios y dragón." />
          </div>
        </div>
        <div className="border-t border-[#ffffff14]">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-2 px-3 py-1.5">
            <button aria-expanded={cityMenu} onClick={() => setCityMenu(v => !v)}
              className="flex min-h-11 flex-wrap items-center gap-x-2 gap-y-0.5 rounded-full bg-gradient-to-r from-[var(--blood)] to-[var(--ember)] px-4 py-1.5 text-left font-extrabold text-white shadow">
              <span>🏰 {activeVillageObj?.name} ({activeVillageObj?.x}|{activeVillageObj?.y})</span>
              <span className="text-xs font-bold opacity-90">Principal Nv.{castleLevel(st)} · 👥 {fmt(poblacionOf(st))} · 😊 {happinessOf(st)}/100 · cambiar de ciudad {cityMenu ? "▴" : "▾"}</span>
            </button>
            <span className="text-xs font-bold text-[var(--muted)]">{st.villages.length} ciudad{st.villages.length > 1 ? "es" : ""} · cada una con sus recursos, edificios y guarnición · 🐉 Héroe y dragón en {st.villages.find(v => v.id === st.heroCity)?.name ?? activeVillageObj?.name}</span>
            <button className={`${btnGhost} ml-auto rounded-full`} onClick={() => setView("ciudades")}>🏰 Mis Ciudades</button>
          </div>
          {cityMenu && <CitySelectorPanel me={me} civ={civ} enterCity={enterCity} helpSend={helpSend} pedirAyuda={pedirAyuda} close={() => setCityMenu(false)} />}
        </div>
        {ciudadesEnProblemas.filter(x => x.v.id !== st.activeVillage).map(({ v, alerts }) => (
          <div key={v.id} className="flex flex-wrap items-center justify-center gap-2 bg-[#7a1020] px-3 py-2 text-center text-sm font-bold text-white">
            <span>⚠️ {v.name} ({v.x}|{v.y}) está en problemas: {alerts.join(" · ")}</span>
            <button className="rounded-full bg-white px-3 py-1 font-black text-[#7a1020]" onClick={() => pedirAyuda(v.id)}>🐪 Ir a ayudar</button>
            <button className="rounded-full bg-black/40 px-3 py-1 font-black text-white ring-1 ring-white/50" onClick={() => enterCity(v.id)}>🏰 Entrar</button>
          </div>))}
        {st.resources.food <= 1 && netFood < 0 && <p className="flex flex-wrap items-center justify-center gap-2 bg-[var(--blood)] px-3 py-2 text-center text-sm font-bold text-white"><span>🌾 ¡HAMBRUNA en {activeVillageObj?.name}! Sin comida y en déficit: su población pasa hambre aunque otra ciudad tenga de sobra.</span><button className="rounded-full bg-white px-3 py-1 font-black text-[var(--blood)]" onClick={() => pedirAyuda(st.activeVillage)}>🐪 Pedir ayuda a otra ciudad</button></p>}
        {castleLevel(st) >= 8 && <p className="bg-gradient-to-r from-[#7a1020] via-[var(--blood)] to-[#7a1020] px-3 py-2 text-center text-sm font-extrabold text-white">⚠️ Ataque entrante: oleada salvaje en {Math.floor(st.waveIn / 60)}:{String(st.waveIn % 60).padStart(2, "0")} · tu defensa {fmt(defensePower(st, civ))} · el resultado llegará a 📜 Reportes</p>}
      </header>

      <main className={view === "capital" ? "relative z-10 w-full px-0 pb-16 pt-0 lg:pb-0" : "relative z-10 mx-auto max-w-7xl px-3 pb-28 pt-4 lg:pb-10"}>
        {/* Cada escena se monta solo en su vista (key distinta): Ciudad y Mundo nunca se mezclan */}
        {view === "capital" && <CiudadPersonalizable key={`escena-ciudad-${st.activeVillage}`} me={me} civ={civ} setState={setState} toast={showToast} go={goView} now={now} pedirAyuda={pedirAyuda} />}
        {view === "mapa" && <MapViewVivo key="escena-mundo" me={me} civ={civ} setState={setState} toast={showToast} now={now} go={goView} focus={mapFocus} enterCity={enterCity} helpSend={helpSend} />}
        {view === "legiones" && <LegionesView me={me} civ={civ} setState={setState} toast={showToast} go={goView} now={now} />}
        {view === "reportes" && <ReportsView me={me} setState={setState} go={goView} now={now} toast={showToast} enterCity={enterCity} />}
        {view === "mas" && <MasView go={setView} unread={unread} />}
        {view === "ciudades" && <MisCiudadesView me={me} civ={civ} setState={setState} toast={showToast} enterCity={enterCity} helpSend={helpSend} pedirAyuda={pedirAyuda} go={goView} />}
        {view === "heroe" && <HeroView me={me} setState={setState} toast={showToast} go={setView} />}
        {view === "mercado" && <MarketView me={me} civ={civ} setState={setState} toast={showToast} helpTarget={helpTarget} enterCity={enterCity} />}
        {view === "misiones" && <QuestsView me={me} civ={civ} setState={setState} toast={showToast} />}
        {view === "fortalezas" && <FortsView me={me} civ={civ} setState={setState} toast={showToast} go={goView} now={now} />}
        {view === "codice" && <CodexView me={me} />}
        {view === "stats" && <StatsView me={me} governors={governors} cloud={cloud} />}
      </main>

      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--line)] bg-[#120d0bf2] pb-[env(safe-area-inset-bottom)] lg:hidden">
        <div className="grid grid-cols-5">
          {nav.map(n => <button key={n.id} onClick={() => setView(n.id)} className={`relative flex min-h-14 flex-col items-center justify-center py-2 text-xs font-bold ${view === n.id || (n.id === "mas" && ["heroe", "mercado", "misiones", "fortalezas", "codice", "stats"].includes(view)) ? "text-[var(--gold2)]" : "text-[var(--muted)]"}`}><span className="text-xl leading-none">{n.icon}</span>{n.label}{n.id === "reportes" && unread > 0 && <span className="absolute right-[18%] top-1 rounded-full bg-[var(--blood)] px-1.5 py-0.5 text-[11px] font-black text-white">{unread}</span>}</button>)}
        </div>
      </nav>
      {st.lastFounded && st.villages.some(v => v.id === st.lastFounded!.id) && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/70 pt-[max(1rem,var(--safe-area-inset-top))]" role="dialog" aria-label="Nueva ciudad fundada">
          <div className="flex min-h-full items-center justify-center p-3 pb-8">
            <div className="glass sheet-up w-full max-w-md rounded-3xl p-5 text-center">
              <p className="text-5xl">👑</p>
              <h2 className="font-display mt-2 text-xl font-black">¡Nueva ciudad fundada: {st.lastFounded.name}!</h2>
              <p className="mt-2 text-sm text-[var(--muted)]">Ya es administrable: tiene su Edificio Principal nivel 1, slots libres, recursos iniciales propios y guarnición. Necesita sus propios edificios para subsistir, o envíale recursos desde otra ciudad con el mercado.</p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                <button className={`${btnBlood} rounded-full px-5 py-3`} onClick={() => enterCity(st.lastFounded!.id)}>🏰 Entrar ahora</button>
                <button className={`${btnGhost} rounded-full px-5 py-3`} onClick={() => setState(s => { s.lastFounded = null; return s; })}>Seguir aquí</button>
              </div>
            </div>
          </div>
        </div>)}
      {toast && <div className={`fixed bottom-24 left-1/2 z-50 w-[92%] max-w-md -translate-x-1/2 rounded-xl border px-4 py-3 text-center font-bold shadow-2xl lg:bottom-6 ${toast.err ? "border-red-500 bg-[#3a0d12] text-red-100" : "border-[var(--gold)] bg-[#241a0d] text-[var(--bone)]"}`}>{toast.msg}</div>}
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return <div data-safe-area-inset-root style={{ boxSizing: "border-box", paddingTop: "var(--safe-area-inset-top)" }} className="min-h-screen overflow-x-clip bg-[var(--obsidian)] text-[var(--bone)]">{children}</div>;
}

function HelpTip({ text, label = "Ayuda" }: { text: string; label?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <span className="relative inline-flex shrink-0">
      <button aria-label={label} aria-expanded={open} onClick={() => setOpen(v => !v)}
        className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-sm font-black ring-1 ring-white/25 transition hover:bg-white/20">?</button>
      {open && <span className="glass absolute right-0 top-10 z-50 w-64 max-w-[78vw] whitespace-normal rounded-2xl p-3 text-left text-sm font-semibold leading-snug">{text}</span>}
    </span>
  );
}
function BuildingLegend({ type, compact = false }: { type: string; compact?: boolean }) {
  const l = BUILDING_LEGEND[type];
  if (!l) return null;
  const rows: [string, string][] = [["🎁 Ofrece", l.ofrece], ["⬆️ Mejora", l.mejora], ["🔒 Requiere", l.requiere], ["🔓 Desbloquea", l.desbloquea]];
  return (
    <div className={`rounded-2xl bg-black/35 p-2.5 ring-1 ring-white/10 ${compact ? "text-xs" : "text-sm"}`} style={{ borderLeft: `4px solid ${catColorOf(type)}` }}>
      {rows.map(([k, v]) => <p key={k} className="leading-snug"><b className="text-[var(--gold2)]">{k}:</b> {v}</p>)}
    </div>
  );
}
function CostLine({ st, cost }: { st: GameState; cost: Partial<Res> }) {
  const missing = RES_META.filter(m => (cost[m.k] ?? 0) > st.resources[m.k]);
  return (
    <span>
      <span className="font-bold text-[var(--gold2)]">{costText(cost)}</span>
      {missing.map(m => <span key={m.k} className="block text-xs font-bold text-red-300">Te falta {m.icon} {m.name}: tienes {fmt(st.resources[m.k])} de {fmt(cost[m.k] ?? 0)} · se consigue en {RES_SOURCE[m.k]}</span>)}
    </span>
  );
}

function Embers() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current; if (!cv) return;
    const ctx = cv.getContext("2d"); if (!ctx) return;
    let raf = 0; const resize = () => { cv.width = innerWidth; cv.height = innerHeight; };
    resize(); addEventListener("resize", resize);
    const parts = Array.from({ length: 55 }, () => ({ x: Math.random() * innerWidth, y: Math.random() * innerHeight, r: 0.8 + Math.random() * 2.2, s: 0.25 + Math.random() * 0.8, drift: Math.random() * 6.28 }));
    const loop = () => {
      ctx.clearRect(0, 0, cv.width, cv.height);
      parts.forEach(p => {
        p.y -= p.s; p.drift += 0.01; p.x += Math.sin(p.drift) * 0.35;
        if (p.y < -6) { p.y = cv.height + 6; p.x = Math.random() * cv.width; }
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.29);
        ctx.fillStyle = "rgba(255,122,47,.75)"; ctx.shadowColor = "#ff5a1f"; ctx.shadowBlur = 8; ctx.fill();
      });
      raf = requestAnimationFrame(loop);
    };
    loop();
    return () => { cancelAnimationFrame(raf); removeEventListener("resize", resize); };
  }, []);
  return <canvas id="embers-canvas" ref={ref} className="pointer-events-none fixed inset-0 z-0 opacity-70" aria-hidden />;
}

/* ================= PORTAL ================= */
function Portal({ cloud, governors, authUser, needsProfile, authRecovery, authBusy, authMessage, onLogin, onRegister, onCompleteProfile, onResetPassword, onUpdatePassword, onLogout, onLocalEnter, onLocalRegister, toast }: {
  cloud: string; governors: Governor[]; authUser: AuthUser | null; needsProfile: boolean;
  authRecovery: boolean; authBusy: boolean; authMessage: string;
  onLogin: (email: string, password: string) => void;
  onRegister: (data: FoundingData & { email: string; password: string }) => void;
  onCompleteProfile: (data: FoundingData) => void;
  onResetPassword: (email: string) => void;
  onUpdatePassword: (password: string) => void;
  onLogout: () => void;
  onLocalEnter: (g: Governor) => void;
  onLocalRegister: (g: Governor) => void;
  toast: { msg: string; err?: boolean } | null;
}) {
  const privateMode = !!supabase;
  const localDevMode = LOCAL_DEV_MODE;
  const blockedMode = PRIVATE_ACCOUNTS_BLOCKED;
  const [tab, setTab] = useState<"acceder" | "registrarse">("registrarse");
  const [governor, setGovernor] = useState(""); const [username, setUsername] = useState("");
  const [email, setEmail] = useState(""); const [password, setPassword] = useState("");
  const [password2, setPassword2] = useState(""); const [civId, setCivId] = useState("valyrios");
  const [error, setError] = useState(""); const [showDeploy, setShowDeploy] = useState(false);

  const validateFounding = () => {
    if (governor.trim().length < 2) return "Escribe un Nombre de Gobernante (mínimo 2 letras).";
    if (!/^[A-Za-z0-9_]{3,24}$/.test(username.trim())) return "El usuario debe tener 3 a 24 caracteres: letras, números o guión bajo, sin espacios.";
    if (governors.some(g => g.username.toLowerCase() === username.trim().toLowerCase())) return "Ese usuario ya gobierna un imperio. Elige otro.";
    return "";
  };
  const register = () => {
    if (blockedMode) return setError("Primero configura Supabase en Vercel y redeploya.");
    const foundingError = validateFounding();
    if (foundingError) return setError(foundingError);
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) return setError("Escribe un correo válido.");
    setError("");
    if (privateMode) {
      if (password.length < 8) return setError("La contraseña debe tener al menos 8 caracteres.");
      if (password !== password2) return setError("Las contraseñas no coinciden.");
      onRegister({ username: username.trim(), governor: governor.trim(), civ: civId, email: email.trim(), password });
      return;
    }
    const state = seedState();
    onLocalRegister({ id: `local-${Date.now()}`, username: username.trim(), governor: governor.trim(), email: email.trim(), civ: civId, civLocked: true, power: powerOf(state, civOf(civId)), castleLevel: 1, dragonStage: 0, state });
  };
  const login = () => {
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) return setError("Escribe tu correo.");
    if (!password) return setError("Escribe tu contraseña.");
    setError("");
    onLogin(email.trim(), password);
  };
  const complete = () => {
    const foundingError = validateFounding();
    if (foundingError) return setError(foundingError);
    setError("");
    onCompleteProfile({ username: username.trim(), governor: governor.trim(), civ: civId });
  };
  const changePassword = () => {
    if (password.length < 8) return setError("La contraseña debe tener al menos 8 caracteres.");
    if (password !== password2) return setError("Las contraseñas no coinciden.");
    setError("");
    onUpdatePassword(password);
  };
  const civPicker = (
    <div>
      <p className="mb-2 text-sm font-bold">Civilización permanente 🔒 <span className="font-normal text-[var(--muted)]">(no se puede cambiar después)</span></p>
      <div className="grid grid-cols-2 gap-2">
        {CIVS.map(c => (
          <button type="button" key={c.id} onClick={() => setCivId(c.id)} className={`rounded-xl border p-2 text-left ${civId === c.id ? "border-[var(--gold)] bg-[#c9a22722]" : "border-[var(--line)] bg-black/40"}`}>
            <b>{c.icon} {c.name}</b><span className="block text-xs text-[var(--muted)]">{c.desc}</span>
          </button>))}
      </div>
    </div>
  );
  const foundingFields = (
    <>
      <label className="block text-sm font-bold">Nombre de Gobernante<input className={`${inputCls} mt-1`} value={governor} onChange={e => setGovernor(e.target.value)} placeholder="Ej.: Rhaenyra la Cruel" autoComplete="nickname" /></label>
      <label className="block text-sm font-bold">Usuario único<input className={`${inputCls} mt-1`} value={username} onChange={e => setUsername(e.target.value.replace(/\s/g, ""))} placeholder="Ej.: rhaenyra_1" autoComplete="username" /></label>
    </>
  );

  return (
    <div className="relative min-h-screen">
      <Embers />
      <img src={cityImg} alt="Capital circular amurallada con un dragón sobrevolándola" className="absolute inset-0 h-full w-full object-cover" />
      <div className="absolute inset-0 bg-gradient-to-b from-black/70 via-black/55 to-[#0b0908]" />
      <div className="relative z-10 mx-auto flex min-h-screen w-full max-w-6xl flex-col items-center justify-center gap-6 px-3 py-10 lg:flex-row lg:items-stretch">
        <section className="max-w-xl self-center rounded-2xl bg-black/55 p-5 backdrop-blur-sm lg:self-auto lg:bg-transparent lg:p-2 lg:backdrop-blur-0">
          <p className="text-xs font-black uppercase tracking-[.3em] text-[var(--gold2)]">Fuego y Sangre</p>
          <h1 className="font-display mt-2 text-4xl font-black leading-tight text-white sm:text-5xl">Imperio de Bloques<br /><span className="text-[var(--gold2)]">Reinos Salvajes</span></h1>
          <p className="mt-3 max-w-md text-[var(--bone)]">🐉 Funda tu capital circular, marcha sobre un mapa de 801×801 bloques, saquea aldeas rivales, funda fortalezas y despierta a tu dragón valyrio.</p>
          <p className="mt-4 inline-block rounded-full border border-[var(--gold)] bg-black/60 px-3 py-1 text-sm font-bold text-[var(--gold2)]">{privateMode ? "🔐 Cuentas privadas · Supabase" : blockedMode ? "⚠️ Falta configurar Supabase en Vercel" : cloud === "cargando" ? "☁️ Guardado: Conectando…" : "🧪 Desarrollo local · solo localhost"}</p>
          <div className="mt-4"><button className={btnGhost} onClick={() => setShowDeploy(true)}>☁️ Nube / Despliegue</button></div>
        </section>
        <section className={`${panel} rise w-full max-w-md self-center p-5`}>
          {blockedMode ? (
            <div className="space-y-3">
              <h2 className="font-display text-xl font-black">⚠️ Cuentas privadas no activadas</h2>
              <p className="rounded-lg bg-[#3a0d12] p-3 text-sm font-bold text-red-100">Este despliegue no recibió las variables de Supabase. Por seguridad ya no se muestran cuentas locales viejas ni se puede entrar sin contraseña.</p>
              <div className="space-y-2">
                {ENV_DIAGNOSTIC.map(item => (
                  <p key={item.name} className="flex items-center justify-between gap-3 rounded-lg bg-black/40 p-3 text-sm">
                    <code className="font-bold text-[var(--gold2)]">{item.name}</code>
                    <b className={item.ok ? "text-green-300" : "text-red-300"}>{item.ok ? "✅ Detectada" : "❌ Falta o es inválida"}</b>
                  </p>
                ))}
              </div>
              <ol className="list-decimal space-y-1 pl-5 text-sm text-[var(--muted)]">
                <li>En Vercel abre tu proyecto y ve a <b>Settings &gt; Environment Variables</b>.</li>
                <li>Confirma los nombres exactos de arriba, sin comillas y con <b>Production</b> marcado.</li>
                <li>Ve a <b>Deployments</b>, abre el despliegue más reciente y pulsa <b>Redeploy</b>.</li>
                <li>Cuando termine, recarga esta página. Debe decir <b>Cuentas privadas · Supabase</b>.</li>
              </ol>
              <p className="text-xs text-[var(--muted)]">Las cuentas locales viejas de este navegador fueron retiradas de la pantalla de acceso. Tu cuenta privada de Supabase no se borra.</p>
              <button className={`${btnBlood} w-full py-3 text-base`} onClick={() => window.location.reload()}>Recargar página</button>
            </div>
          ) : authRecovery ? (
            <div className="space-y-3">
              <h2 className="font-display text-xl font-black">🔐 Nueva contraseña</h2>
              <label className="block text-sm font-bold">Nueva contraseña<input className={`${inputCls} mt-1`} type="password" value={password} onChange={e => setPassword(e.target.value)} autoComplete="new-password" /></label>
              <label className="block text-sm font-bold">Repetir contraseña<input className={`${inputCls} mt-1`} type="password" value={password2} onChange={e => setPassword2(e.target.value)} autoComplete="new-password" /></label>
              {error && <p className="rounded-lg bg-[#3a0d12] p-2 text-sm font-bold text-red-200">{error}</p>}
              {authMessage && <p className="rounded-lg bg-black/40 p-2 text-sm font-bold text-[var(--gold2)]">{authMessage}</p>}
              <button disabled={authBusy} className={`${btnBlood} w-full py-3 text-base`} onClick={changePassword}>{authBusy ? "Guardando…" : "Guardar contraseña y entrar"}</button>
            </div>
          ) : authUser && needsProfile ? (
            <div className="space-y-3">
              <h2 className="font-display text-xl font-black">👑 Funda tu imperio</h2>
              <p className="rounded-lg bg-black/40 p-3 text-sm text-[var(--muted)]">Sesión iniciada como <b className="text-[var(--bone)]">{authUser.email}</b>. Elige tu identidad permanente en el reino.</p>
              {foundingFields}
              {civPicker}
              {error && <p className="rounded-lg bg-[#3a0d12] p-2 text-sm font-bold text-red-200">{error}</p>}
              {authMessage && <p className="rounded-lg bg-black/40 p-2 text-sm font-bold text-[var(--gold2)]">{authMessage}</p>}
              <button disabled={authBusy} className={`${btnBlood} w-full py-3 text-base`} onClick={complete}>{authBusy ? "Fundando…" : "🔥 Fundar mi Imperio"}</button>
              <button disabled={authBusy} className={`${btnGhost} w-full`} onClick={onLogout}>Cerrar sesión</button>
            </div>
          ) : (
            <>
              <div className="mb-4 grid grid-cols-2 gap-2" role="tablist" aria-label="Acceso">
                <button role="tab" aria-selected={tab === "acceder"} className={tab === "acceder" ? btnBlood : btnGhost} onClick={() => { setTab("acceder"); setError(""); }}>⚔️ Acceder</button>
                <button role="tab" aria-selected={tab === "registrarse"} className={tab === "registrarse" ? btnBlood : btnGhost} onClick={() => { setTab("registrarse"); setError(""); }}>👑 Registrarse</button>
              </div>
              {tab === "acceder" ? (
                privateMode ? (
                  <div className="space-y-3">
                    <label className="block text-sm font-bold">Correo<input className={`${inputCls} mt-1`} type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="tu@correo.es" autoComplete="email" /></label>
                    <label className="block text-sm font-bold">Contraseña<input className={`${inputCls} mt-1`} type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="Tu contraseña" autoComplete="current-password" onKeyDown={e => { if (e.key === "Enter") login(); }} /></label>
                    {error && <p className="rounded-lg bg-[#3a0d12] p-2 text-sm font-bold text-red-200">{error}</p>}
                    {authMessage && <p className="rounded-lg bg-black/40 p-2 text-sm font-bold text-[var(--gold2)]">{authMessage}</p>}
                    <button disabled={authBusy} className={`${btnBlood} w-full py-3 text-base`} onClick={login}>{authBusy ? "Entrando…" : "⚔️ Entrar a mi imperio"}</button>
                    <button disabled={authBusy} className="w-full text-sm font-bold text-[var(--gold2)] underline" onClick={() => onResetPassword(email)}>Olvidé mi contraseña</button>
                    <p className="text-xs text-[var(--muted)]">🔐 Solo tú puedes entrar a tu imperio. Otros jugadores verán tu perfil público, no tus recursos ni tropas.</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {governors.length === 0
                      ? <p className="rounded-lg bg-black/40 p-3 text-sm text-[var(--muted)]">Aún no hay imperios en este navegador. Regístrate para fundar el primero.</p>
                      : governors.map(g => (
                        <button key={g.id} onClick={() => onLocalEnter(g)} className="flex w-full items-center gap-3 rounded-xl border border-[var(--line)] bg-black/40 p-3 text-left hover:border-[var(--gold)]">
                          <span className="text-2xl">{civOf(g.civ).icon}</span>
                          <span className="min-w-0 flex-1"><b className="block truncate">{g.governor}</b><span className="text-sm text-[var(--muted)]">@{g.username} · {civOf(g.civ).name} · 🏰 Nv.{g.castleLevel} · {DRAGON[g.dragonStage] ?? DRAGON[0]}</span></span>
                          <b className="text-[var(--gold2)]">⚡ {fmt(g.power)}</b>
                        </button>))}
                    <p className="text-xs text-[var(--muted)]">🧪 Modo desarrollo local: solo aparece en localhost, nunca en Vercel.</p>
                  </div>
                )
              ) : (
                <div className="space-y-3">
                  {foundingFields}
                  <label className="block text-sm font-bold">Correo<input className={`${inputCls} mt-1`} type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="tu@correo.es" autoComplete="email" /></label>
                  {privateMode && <>
                    <label className="block text-sm font-bold">Contraseña<input className={`${inputCls} mt-1`} type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="Mínimo 8 caracteres" autoComplete="new-password" /></label>
                    <label className="block text-sm font-bold">Repetir contraseña<input className={`${inputCls} mt-1`} type="password" value={password2} onChange={e => setPassword2(e.target.value)} placeholder="Repite tu contraseña" autoComplete="new-password" /></label>
                  </>}
                  {civPicker}
                  {error && <p className="rounded-lg bg-[#3a0d12] p-2 text-sm font-bold text-red-200">{error}</p>}
                  {authMessage && <p className="rounded-lg bg-black/40 p-2 text-sm font-bold text-[var(--gold2)]">{authMessage}</p>}
                  <button disabled={authBusy} className={`${btnBlood} w-full py-3 text-base`} onClick={register}>{authBusy ? "Creando cuenta…" : "🔥 Crear cuenta y fundar imperio"}</button>
                  <p className="text-xs text-[var(--muted)]">{privateMode ? "Puede llegarte un correo de confirmación. Tu capital nacerá en un bloque libre del mapa mundial." : localDevMode ? "Modo desarrollo local: esta cuenta solo existe en localhost." : "Configura Supabase en Vercel para registrarte."}</p>
                </div>
              )}
            </>
          )}
        </section>
      </div>
      {showDeploy && <DeployModal cloud={cloud} close={() => setShowDeploy(false)} />}
      {toast && <div className="fixed bottom-6 left-1/2 z-50 w-[92%] max-w-md -translate-x-1/2 rounded-xl border border-[var(--gold)] bg-[#241a0d] px-4 py-3 text-center font-bold">{toast.msg}</div>}
    </div>
  );
}

function DeployModal({ cloud, close }: { cloud: string; close: () => void }) {
  const [copied, setCopied] = useState("");
  const sqlRef = useRef<HTMLTextAreaElement>(null);
  const copy = () => { sqlRef.current?.select(); document.execCommand("copy"); setCopied("✅ SQL copiado"); };
  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/80 pt-[max(1rem,var(--safe-area-inset-top))]">
      <div className="flex min-h-full items-center justify-center p-3 pb-8">
        <div className={`${panel} w-full max-w-2xl p-5`}>
          <div className="flex items-start justify-between gap-3"><h2 className="font-display text-xl font-black">☁️ Nube / Despliegue</h2><button className={btnGhost} onClick={close}>✕ Cerrar</button></div>
          <p className="mt-2 text-sm">Estado actual: <b>{CLOUD_MODE}</b>. Fase 1: cuentas privadas con Supabase Auth. El perfil público va en player_profiles y tu estado privado en player_states con RLS. En producción, si faltan variables de entorno, el acceso se bloquea y no se muestran cuentas locales.</p>
          <h3 className="mt-4 font-bold text-[var(--gold2)]">Despliegue propio (GitHub + Vercel + Supabase)</h3>
          <ol className="mt-1 list-decimal space-y-1 pl-5 text-sm text-[var(--muted)]">
            <li>En Supabase abre SQL Editor y ejecuta completo el SQL de abajo o el archivo supabase.sql del repo.</li>
            <li>En Supabase Authentication configura tu URL de Vercel como Site URL y Redirect URL para confirmación y recuperación de contraseña.</li>
            <li>Sube esta carpeta a GitHub. En la raíz del repo debe quedar package.json.</li>
            <li>En Vercel deja Framework Vite. En Settings &gt; Environment Variables confirma VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY con Production marcado, sin comillas. Si las agregas o cambias, redeploya: Vite las incrusta al compilar.</li>
          </ol>
          <label className="mt-4 block text-sm font-bold">SQL completo fase 1 para Supabase
            <textarea ref={sqlRef} readOnly value={SQL_TEXT} rows={12} className={`${inputCls} mt-1 font-mono text-xs`} /></label>
          <div className="mt-3 flex items-center gap-3"><button className={btnGold} onClick={copy}>📋 Copiar SQL</button>{copied && <span className="font-bold text-green-300">{copied}</span>}</div>
        </div>
      </div>
    </div>
  );
}

/* ================= RENOVACIÓN 2026: CIUDAD + MUNDO ================= */
type SetStateFn = (f: (s: GameState) => GameState) => void;

function WorldSwitcher({ active, go }: { active: "capital" | "mapa"; go: (v: string) => void }) {
  return (
    <div className="glass mx-auto mb-3 flex w-fit max-w-full rounded-full p-1" role="tablist" aria-label="Ciudad o Mundo">
      <button role="tab" aria-selected={active === "capital"} onClick={() => go("capital")}
        className={`rounded-full px-4 py-2 text-sm font-extrabold transition sm:px-6 ${active === "capital" ? "bg-gradient-to-r from-[var(--blood)] to-[var(--ember)] text-white shadow-lg" : "text-[var(--muted)] hover:text-white"}`}>🏰 Ciudad</button>
      <button role="tab" aria-selected={active === "mapa"} onClick={() => go("mapa")}
        className={`rounded-full px-4 py-2 text-sm font-extrabold transition sm:px-6 ${active === "mapa" ? "bg-gradient-to-r from-[var(--blood)] to-[var(--ember)] text-white shadow-lg" : "text-[var(--muted)] hover:text-white"}`}>🗺️ Mundo</button>
    </div>
  );
}

function upgradeCostOf(type: string, level: number): Partial<Res> {
  const cost: Partial<Res> = {};
  RES_META.forEach(m => { const v = (BUILDINGS[type].cost[m.k] ?? 0) * (level + 1); if (v) cost[m.k] = v; });
  return cost;
}
function buildingBubble(type: string, level: number): string | null {
  if (type === "farm") return `🌾 +${(1.6 * level).toFixed(1)}/s`;
  if (type === "wood") return `🪵 +${(1.5 * level).toFixed(1)}/s`;
  if (type === "stone") return `⛏️ +${(1.2 * level).toFixed(1)}/s`;
  if (type === "castle") return `🪙 +${(0.12 * level).toFixed(2)}/s`;
  if (type === "market") return `🪙 +${(0.1 * level).toFixed(2)}/s`;
  if (type === "onimine") return `⛏️ +${(1.4 * level).toFixed(1)}/s`;
  if (type === "forge") return `🔥 Tope Arma ${level}`;
  if (type === "armory") return `🛡️ Tope Armadura ${level}`;
  if (type === "academy") return `🥁 Tope Disciplina ${level}`;
  if (type === "siegeworks") return `🪨 Asedio +${(level - 1) * 4}%`;
  if (type === "warehouse") return `📦 +${level * 4000}`;
  if (type === "hospital") return `🏥 Cubre ${level * 350} hab.`;
  if (type === "iglesia") return `⛪ Felicidad +${level * 4}`;
  if (type === "cerveceria") return `🍺 ${(level * 0.22).toFixed(2)}/s`;
  if (type === "gateria") return `🐱 ${6 + level * 6} gatos`;
  return null;
}
const SPOT_POS: [number, number][] = [
  [50, 45], [28, 36], [19, 53], [32, 66], [71, 66], [81, 51], [72, 34], [59, 74],
  [40, 26], [13, 37], [13, 69], [41, 78], [87, 37], [87, 69], [60, 25], [36, 49],
  [64, 50], [50, 63], [50, 17], [24, 80], [76, 82], [91, 55], [9, 55], [28, 20], [72, 18],
];

/* ================= CIUDAD PERSONALIZABLE DESDE CERO ================= */
const fmtTime = (sec: number) => `${Math.floor(Math.max(0, sec) / 60)}:${String(Math.max(0, Math.ceil(sec)) % 60).padStart(2, "0")}`;
/* 24 slots: 3 dentro de cada uno de los 8 distritos vacíos de la escena */
function spotPosCiudad(i: number): [number, number] {
  if (i === 0) return [50, 45];
  const district = Math.floor((i - 1) / 3);
  const within = (i - 1) % 3;
  const base = (district / 8) * Math.PI * 2 - Math.PI / 2 + Math.PI / 8;
  const offsets: [number, number][] = [[17.5, 0], [29, -0.24], [29, 0.24]];
  const [r, da] = offsets[within];
  const a = base + da;
  return [50 + Math.cos(a) * r, 46 + Math.sin(a) * r * 0.8];
}
const DISTRICT_LABEL_POS: [number, number][] = Array.from({ length: 8 }, (_, d) => {
  const a = (d / 8) * Math.PI * 2 - Math.PI / 2 + Math.PI / 8;
  return [50 + Math.cos(a) * 40.5, 46 + Math.sin(a) * 40.5 * 0.8] as [number, number];
});

/* ===== Ambiente por estación ===== */
function SeasonParticles({ seasonId }: { seasonId: string }) {
  const parts = useMemo(() => Array.from({ length: 12 }, (_, i) => ({
    left: (i * 37.7) % 100, delay: (i * 0.83) % 9, dur: 6 + (i % 5) * 1.4, size: 4 + (i % 4) * 2,
  })), []);
  const color = seasonId === "primavera" ? "rgba(255,183,213,.85)" : seasonId === "otono" ? "rgba(232,140,50,.9)" : "rgba(255,255,255,.92)";
  return (
    <div className="pointer-events-none absolute inset-0 z-[3] overflow-hidden" aria-hidden>
      {parts.map((p, i) => (
        <span key={i} className="season-particle absolute top-[-4%]"
          style={{ left: `${p.left}%`, width: p.size, height: seasonId === "otono" ? p.size * 0.7 : p.size, background: color, animationDelay: `${p.delay}s`, animationDuration: `${p.dur}s`, borderRadius: seasonId === "invierno" ? "50%" : "60% 0 60% 0" }} />
      ))}
    </div>
  );
}

/* ===== Ciudadanos caminando (SVG, sin emoji) ===== */
type CitizenRole = "campesino" | "panadera" | "herrero" | "comerciante" | "guardia" | "lenador" | "nino" | "anciana";
const CITIZEN_SPRITES: Record<CitizenRole, [string, string]> = {
  campesino: [campesinoA, campesinoB], panadera: [panaderaA, panaderaB],
  herrero: [herreroA, herreroB], comerciante: [comercianteA, comercianteB],
  guardia: [guardiaA, guardiaB], lenador: [lenadorA, lenadorB],
  nino: [ninoA, ninoB], anciana: [ancianaA, ancianaB],
};
const CITIZEN_LABEL: Record<CitizenRole, string> = {
  campesino: "Campesino", panadera: "Panadera", herrero: "Herrero", comerciante: "Comerciante",
  guardia: "Guardia", lenador: "Leñador", nino: "Niño", anciana: "Anciana",
};
function CitizenFigure({ role }: { role: CitizenRole }) {
  const [a, b] = CITIZEN_SPRITES[role];
  return (
    <span className="relative block h-full w-full" role="img" aria-label={CITIZEN_LABEL[role]}>
      <span aria-hidden className="absolute bottom-[1%] left-1/2 h-[7%] w-[72%] -translate-x-1/2 rounded-[50%] bg-black/40 blur-[2px]" />
      <img src={a} alt="" aria-hidden draggable={false} className="citizen-pose-a absolute inset-0 h-full w-full object-contain drop-shadow-[0_6px_8px_rgba(0,0,0,.45)]" />
      <img src={b} alt="" aria-hidden draggable={false} className="citizen-pose-b absolute inset-0 h-full w-full object-contain opacity-0 drop-shadow-[0_6px_8px_rgba(0,0,0,.45)]" />
    </span>
  );
}



type Walker = { x: number; y: number; tx: number; ty: number; pauseUntil: number; speed: number; role: CitizenRole; scale: number; poseMs: number; phase: number; home: [number, number][] };
function CiudadanosVivos({ st, petitions, felicidad, onPetition, enfermosPct = 0 }: { st: GameState; petitions: Petition[]; felicidad: number; onPetition: (p: Petition) => void; enfermosPct?: number }) {
  const builtKey = st.spots.map(s => s?.type ?? "-").join(",");
  const count = Math.max(14, Math.min(28, 12 + buildingCount(st) * 1 + Math.floor(poblacionOf(st) / 90)));
  const defs = useMemo(() => {
    const has = (t: string) => st.spots.some(s => s?.type === t);
    const spotOf = (types: string[]): [number, number][] => {
      const pts: [number, number][] = [];
      st.spots.forEach((s, i) => { if (s && types.includes(s.type)) pts.push(spotPosCiudad(i)); });
      return pts;
    };
    const plaza: [number, number][] = Array.from({ length: 8 }, (_, i) => {
      const a = (i / 8) * Math.PI * 2;
      return [50 + Math.cos(a) * 12.5, 46 + Math.sin(a) * 10] as [number, number];
    });
    const gates: [number, number][] = Array.from({ length: 8 }, (_, i) => {
      const a = (i / 8) * Math.PI * 2 - Math.PI / 2 + Math.PI / 8;
      return [50 + Math.cos(a) * 41, 46 + Math.sin(a) * 32.8] as [number, number];
    });
    const houses: [number, number][] = Array.from({ length: 10 }, (_, i) => {
      const a = (i / 10) * Math.PI * 2 + 0.3;
      return [50 + Math.cos(a) * 37.5, 46 + Math.sin(a) * 30] as [number, number];
    });
    const wall: [number, number][] = Array.from({ length: 12 }, (_, i) => {
      const a = (i / 12) * Math.PI * 2;
      return [50 + Math.cos(a) * 43.5, 46 + Math.sin(a) * 34.8] as [number, number];
    });
    const rolePlan: { role: CitizenRole; homes: [number, number][] }[] = [
      { role: "campesino", homes: has("farm") || has("molino") ? [...spotOf(["farm", "molino"]), ...plaza] : [...plaza, ...houses] },
      { role: "panadera", homes: has("molino") || has("farm") ? [...spotOf(["molino", "farm"]), ...plaza] : [...plaza, ...houses] },
      { role: "herrero", homes: has("forge") ? [...spotOf(["forge"]), ...plaza] : [...plaza, ...houses] },
      { role: "comerciante", homes: has("market") ? [...spotOf(["market"]), ...gates] : [...plaza, ...gates] },
      { role: "guardia", homes: wall },
      { role: "guardia", homes: wall },
      { role: "lenador", homes: has("wood") ? [...spotOf(["wood"]), ...plaza] : [...houses, ...plaza] },
      { role: "campesino", homes: has("onimine") || has("cantera") ? [...spotOf(["onimine", "cantera"]), ...plaza] : [...houses, ...plaza] },
      { role: "nino", homes: [...plaza, ...houses] },
      { role: "anciana", homes: [...plaza, ...houses] },
    ];
    const extra: CitizenRole[] = ["comerciante", "campesino", "panadera", "comerciante", "guardia", "panadera", "anciana", "lenador", "herrero", "campesino", "nino", "comerciante", "anciana", "campesino", "guardia", "lenador", "comerciante", "panadera"];
    const list: { role: CitizenRole; homes: [number, number][] }[] = [...rolePlan];
    for (let i = 0; list.length < count; i++) {
      const role = extra[i % extra.length];
      const fromPlan = rolePlan.find(r => r.role === role);
      list.push({ role, homes: fromPlan?.homes ?? [...plaza, ...houses] });
    }
    return list.slice(0, count).map((d, i) => ({
      ...d,
      scale: d.role === "nino" ? 0.66 : d.role === "anciana" ? 0.92 : 0.94 + ((i * 13) % 5) * 0.04,
      speed: d.role === "nino" ? 4.6 : d.role === "anciana" ? 1.1 : d.role === "guardia" ? 2.0 : 1.6 + ((i * 29) % 10) * 0.13,
      poseMs: 180 + ((i * 37) % 81),
      phase: i * 137.5,
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [builtKey, count]);
  const nodesRef = useRef<(HTMLDivElement | null)[]>([]);
  const walkersRef = useRef<Walker[]>([]);
  const happyRef = useRef(felicidad);
  happyRef.current = felicidad;
  const sickRef = useRef(enfermosPct);
  sickRef.current = enfermosPct;
  useEffect(() => {
    walkersRef.current = defs.map((d, i) => {
      const start = d.homes[i % d.homes.length];
      const target = d.homes[(i * 3 + 1) % d.homes.length];
      return { x: start[0], y: start[1], tx: target[0], ty: target[1], pauseUntil: 0, speed: d.speed, role: d.role, scale: d.scale, poseMs: d.poseMs, phase: d.phase, home: d.homes };
    });
    let raf = 0; let last = performance.now();
    const loop = (t: number) => {
      const dt = Math.min(0.05, (t - last) / 1000); last = t;
      const happyBoost = 0.8 + (happyRef.current / 100) * 0.55;
      walkersRef.current.forEach((w, i) => {
        const node = nodesRef.current[i]; if (!node) return;
        let walking = false;
        const enfermo = i < Math.round(sickRef.current * walkersRef.current.length);
        if (enfermo) w.pauseUntil = Math.max(w.pauseUntil, t + 400); // en casa, tosiendo: no pasea
        if (t >= w.pauseUntil) {
          const dx = w.tx - w.x, dy = (w.ty - w.y) * 1.25;
          const dist = Math.hypot(dx, dy);
          if (dist < 0.35) {
            w.pauseUntil = t + 1600 + Math.random() * 3200;
            const next = w.home[Math.floor(Math.random() * w.home.length)];
            w.tx = next[0] + (Math.random() - 0.5) * 3;
            w.ty = next[1] + (Math.random() - 0.5) * 2.4;
          } else {
            walking = true;
            const step = w.speed * happyBoost * dt;
            w.x += (dx / dist) * step;
            w.y += ((w.ty - w.y) / Math.max(0.001, Math.hypot(w.tx - w.x, w.ty - w.y))) * step * 0.8;
            node.dataset.flip = dx < -0.05 ? "-1" : dx > 0.05 ? "1" : (node.dataset.flip ?? "1");
          }
        }
        const flip = node.dataset.flip ?? "1";
        node.style.left = `${w.x}%`;
        node.style.top = `${w.y}%`;
        node.style.zIndex = String(6 + Math.round(w.y / 4));
        const fig = node.firstElementChild as HTMLElement | null;
        if (fig) {
          const depth = 0.72 + Math.max(0, Math.min(1, w.y / 92)) * 0.52;
          const bob = walking ? Math.sin((t + w.phase) / w.poseMs * Math.PI) * 1.1 : 0;
          fig.style.transform = `translate(-50%,calc(-94% - ${bob}px)) scaleX(${flip}) scale(${w.scale * depth})`;
          const poseB = walking && Math.floor((t + w.phase) / w.poseMs) % 2 === 1;
          const imgA = fig.querySelector(".citizen-pose-a") as HTMLElement | null;
          const imgB = fig.querySelector(".citizen-pose-b") as HTMLElement | null;
          if (imgA) imgA.style.opacity = poseB ? "0" : "1";
          if (imgB) imgB.style.opacity = poseB ? "1" : "0";
        }
      });
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [defs]);
  const [walkingTick, setWalkingTick] = useState(0);
  useEffect(() => { const iv = window.setInterval(() => setWalkingTick(v => v + 1), 900); return () => window.clearInterval(iv); }, []);
  void walkingTick;
  return (
    <div className="pointer-events-none absolute inset-0 z-[6]" aria-label="Ciudadanos caminando por la ciudad">
      {defs.map((d, i) => {
        const petition = i < petitions.length ? petitions[i] : null;
        const enfermo = i < Math.round(enfermosPct * defs.length);
        const start = d.homes[i % d.homes.length];
        return (
          <div key={i} ref={el => { nodesRef.current[i] = el; }} className="absolute h-14 w-11 sm:h-16 sm:w-12"
            style={{ left: `${start[0]}%`, top: `${start[1]}%` }}>
            <div className="h-full w-full" style={{ transform: `translate(-50%,-94%) scale(${d.scale})` }}>
              <CitizenFigure role={d.role} />
            </div>
            {enfermo && !petition && (
              <span aria-label="Ciudadano enfermo de gripe" className="petition-bubble absolute -top-8 left-1/2 z-20 flex h-7 w-7 -translate-x-1/2 items-center justify-center rounded-full bg-white text-sm shadow ring-2 ring-teal-300">🤧</span>
            )}
            {petition && (
              <button aria-label={`Petición de ${petition.name}: ${petition.title}. Abrir Voces de la Ciudad`}
                onClick={() => onPetition(petition)}
                className="petition-bubble pointer-events-auto absolute -top-9 left-1/2 z-20 flex h-8 w-8 -translate-x-1/2 items-center justify-center rounded-full bg-[var(--gold2)] text-base font-black text-black shadow-[0_6px_18px_rgba(0,0,0,.5)] ring-2 ring-white">
                !
                <span aria-hidden className="absolute -bottom-1 left-1/2 h-2.5 w-2.5 -translate-x-1/2 rotate-45 bg-[var(--gold2)]" />
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}

/* ===== Ratas y gatos en la escena ===== */
function AnimalesCiudad({ st }: { st: GameState }) {
  const sal = saludOf(st);
  const nRatas = sal.ratas < 8 ? 0 : Math.min(8, 1 + Math.floor(sal.ratas / 13));
  const nGatos = Math.min(8, sal.gatos);
  const anchors = useMemo(() => {
    const pts: [number, number][] = [];
    st.spots.forEach((s, i) => { if (s && ["farm", "molino", "warehouse", "gateria"].includes(s.type)) pts.push(spotPosCiudad(i)); });
    return pts.length ? pts : [[32, 66], [68, 64], [50, 58]] as [number, number][];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [st.spots.map(s => s?.type ?? "-").join(",")]);
  const nodesRef = useRef<(HTMLDivElement | null)[]>([]);
  useEffect(() => {
    type A = { x: number; y: number; tx: number; ty: number; kind: "rata" | "gato"; phase: number };
    const list: A[] = [
      ...Array.from({ length: nRatas }, (_, i) => { const a = anchors[i % anchors.length]; return { x: a[0] + 3, y: a[1] + 2, tx: a[0], ty: a[1], kind: "rata" as const, phase: i * 211 }; }),
      ...Array.from({ length: nGatos }, (_, i) => { const a = anchors[i % anchors.length]; return { x: a[0] - 4, y: a[1] + 3, tx: a[0], ty: a[1], kind: "gato" as const, phase: i * 173 }; }),
    ];
    let raf = 0; let last = performance.now();
    const loop = (t: number) => {
      const dt = Math.min(0.05, (t - last) / 1000); last = t;
      list.forEach((a, i) => {
        const node = nodesRef.current[i]; if (!node) return;
        if (a.kind === "gato") {
          const prey = list.filter(r => r.kind === "rata").sort((p, q) => Math.hypot(p.x - a.x, p.y - a.y) - Math.hypot(q.x - a.x, q.y - a.y))[0];
          if (prey) { a.tx = prey.x; a.ty = prey.y; }
        }
        const dx = a.tx - a.x, dy = a.ty - a.y; const dist = Math.hypot(dx, dy * 1.25);
        if (dist < 0.6) {
          const anchor = anchors[Math.floor(Math.random() * anchors.length)];
          a.tx = anchor[0] + (Math.random() - 0.5) * 14; a.ty = anchor[1] + (Math.random() - 0.5) * 9;
        } else {
          const speed = a.kind === "gato" ? 5.2 : 3.6;
          a.x += (dx / dist) * speed * dt; a.y += (dy / Math.max(0.01, Math.hypot(dx, dy))) * speed * 0.8 * dt;
          node.dataset.flip = dx < -0.05 ? "-1" : dx > 0.05 ? "1" : (node.dataset.flip ?? "1");
        }
        node.style.left = `${a.x}%`; node.style.top = `${a.y}%`;
        node.style.zIndex = String(7 + Math.round(a.y / 4));
        const fig = node.firstElementChild as HTMLElement | null;
        if (fig) {
          const depth = 0.7 + Math.max(0, Math.min(1, a.y / 92)) * 0.5;
          fig.style.transform = `translate(-50%,-92%) scaleX(${node.dataset.flip ?? "1"}) scale(${depth})`;
          const poseB = Math.floor((t + a.phase) / 170) % 2 === 1;
          const imgA = fig.querySelector(".animal-pose-a") as HTMLElement | null;
          const imgB = fig.querySelector(".animal-pose-b") as HTMLElement | null;
          if (imgA) imgA.style.opacity = poseB ? "0" : "1";
          if (imgB) imgB.style.opacity = poseB ? "1" : "0";
        }
      });
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [nRatas, nGatos, anchors]);
  if (!nRatas && !nGatos) return null;
  return (
    <div className="pointer-events-none absolute inset-0 z-[7]" aria-label={`${nRatas} ratas y ${nGatos} gatos patrullando`}>
      {Array.from({ length: nRatas + nGatos }, (_, i) => {
        const esRata = i < nRatas; const a = anchors[i % anchors.length];
        return (
          <div key={i} ref={el => { nodesRef.current[i] = el; }} className={esRata ? "absolute h-7 w-9 sm:h-8 sm:w-10" : "absolute h-9 w-11 sm:h-10 sm:w-12"} style={{ left: `${a[0]}%`, top: `${a[1]}%` }}>
            <div className="relative h-full w-full" style={{ transform: "translate(-50%,-92%)" }} role="img" aria-label={esRata ? "Rata" : "Gato cazador"}>
              <img src={esRata ? rataA : gatoA} alt="" aria-hidden draggable={false} className="animal-pose-a absolute inset-0 h-full w-full object-contain drop-shadow-[0_5px_6px_rgba(0,0,0,.5)]" />
              <img src={esRata ? rataB : gatoB} alt="" aria-hidden draggable={false} className="animal-pose-b absolute inset-0 h-full w-full object-contain opacity-0 drop-shadow-[0_5px_6px_rgba(0,0,0,.5)]" />
            </div>
          </div>);
      })}
    </div>
  );
}

/* ===== Panel Salud y Ánimo ===== */
function SaludPanel({ st, civ, close, goBuilding, adoptCats, setRation }: {
  st: GameState; civ: Civ; close: () => void; goBuilding: (t: string) => void;
  adoptCats: (n: number) => void; setRation: (r: RacionId) => void;
}) {
  const sal = saludOf(st); const pop = poblacionOf(st);
  const cobertura = hospitalCoverage(st); const camas = hospitalBeds(st);
  const atendidos = Math.min(Math.round(sal.enfermos), camas);
  const prod = production(st);
  const baseNeto = prod.food - foodUse(st, civ) - (sal.ratas / 100) * 0.35;
  const actual = racionOf(st);
  const avisos: { text: string; action: string; fn: () => void }[] = [];
  if (sal.ratas >= 35) avisos.push({ text: `🐀 Las ratas están comiendo tu comida (infestación ${Math.round(sal.ratas)}/100, roen ${((sal.ratas / 100) * 0.35 * 3600).toFixed(0)} de comida/h): adopta gatos.`, action: "🐱 Adoptar 5 gatos", fn: () => adoptCats(5) });
  if (cobertura < pop) avisos.push({ text: `🏥 El hospital ya no abastece a tu población: población ${fmt(pop)}, tu hospital cubre ${fmt(cobertura)}, necesitas nivel ${hospitalNeededLevel(st)} para abastecer toda la ciudad.`, action: bLevel(st, "hospital") ? `⬆️ Subir hospital a nivel ${hospitalNeededLevel(st)}` : "🏗️ Construir el Hospital", fn: () => goBuilding("hospital") });
  if (happinessOf(st) < 55) avisos.push({ text: `😟 La felicidad baja (${happinessOf(st)}/100): iglesia, cervecería o mejor ración.`, action: bLevel(st, "iglesia") ? "🍺 Ver Cervecería" : "⛪ Construir la Iglesia", fn: () => goBuilding(bLevel(st, "iglesia") ? "cerveceria" : "iglesia") });
  if (bLevel(st, "cerveceria") > 0 && sal.cerveza <= beerConsumption(st) * 60) avisos.push({ text: "🍺 La bodega de cerveza está vacía y el ánimo baja: la cervecería convierte comida en cerveza si hay reservas.", action: "🍺 Ver Cervecería", fn: () => goBuilding("cerveceria") });
  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/75 pt-[max(1rem,var(--safe-area-inset-top))]" role="dialog" aria-label="Salud y Ánimo">
      <div className="flex min-h-full items-end justify-center p-2 sm:items-center sm:p-4">
        <div className="glass sheet-up w-full max-w-2xl rounded-3xl p-4 pb-6 sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-black">🏥 Salud y Ánimo</h2>
              <p className="text-sm text-[var(--muted)]">👥 Población {fmt(pop)} · 😊 Felicidad {happinessOf(st)}/100 · {actual.icon} {actual.name}</p>
            </div>
            <button className="glass-soft shrink-0 rounded-full px-3 py-1.5 font-bold" onClick={close}>✕ Cerrar</button>
          </div>
          {avisos.map((a, i) => (
            <div key={i} className="mt-3 flex flex-wrap items-center gap-2 rounded-2xl bg-[#7a1020]/70 p-3 text-sm font-bold ring-1 ring-red-400/40">
              <span className="min-w-0 flex-1">{a.text}</span>
              <button className={`${btnGold} rounded-full`} onClick={a.fn}>{a.action}</button>
            </div>))}
          <div className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
            <div className="glass-soft rounded-2xl p-3">
              <b>🏥 Hospital de Vías {bLevel(st, "hospital") ? `· nivel ${bLevel(st, "hospital")}` : "· sin construir"}</b>
              <p className="mt-1">Población {fmt(pop)}, tu hospital cubre {fmt(cobertura)}: necesitas nivel {hospitalNeededLevel(st)} para abastecer toda la ciudad.</p>
              <p>Camas: {atendidos} ocupadas de {camas} · {Math.max(0, camas - atendidos)} libres</p>
              <p>🤧 Enfermos de gripe: <b>{fmt(sal.enfermos)}</b> ({pop ? Math.round((sal.enfermos / pop) * 100) : 0}% de la población){sal.enfermos > camas ? ` · ${fmt(sal.enfermos - camas)} sin cama, se curan lento` : ""}</p>
              <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-black/60"><div className={`h-full ${cobertura >= pop ? "bg-[var(--ok)]" : "bg-gradient-to-r from-[var(--gold)] to-[var(--ember)]"}`} style={{ width: `${Math.min(100, (cobertura / Math.max(1, pop)) * 100)}%` }} /></div>
              <button className={`${btnGhost} mt-2 rounded-full`} onClick={() => goBuilding("hospital")}>{bLevel(st, "hospital") ? "Ver / subir el hospital" : "Construir el hospital"}</button>
            </div>
            <div className="glass-soft rounded-2xl p-3">
              <b>🐀 Ratas y 🐱 gatos</b>
              <p className="mt-1">Infestación de ratas: <b>{Math.round(sal.ratas)}/100</b> · roen {((sal.ratas / 100) * 0.35 * 3600).toFixed(0)} de comida/h</p>
              <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-black/60"><div className={`h-full ${sal.ratas >= 65 ? "bg-[var(--blood)]" : sal.ratas >= 35 ? "bg-[var(--ember)]" : "bg-[var(--ok)]"}`} style={{ width: `${sal.ratas}%` }} /></div>
              <p className="mt-1.5">Gatos cazadores: <b>{sal.gatos}/{catCapacity(st)}</b>{bLevel(st, "gateria") === 0 ? " (sin Gatería solo caben 3 callejeros)" : ` · Gatería nivel ${bLevel(st, "gateria")}`}</p>
              <p className="text-[var(--muted)]">Adoptar: 🪙 30 y 🌾 20 por gato · mantenimiento 🌾 {(sal.gatos * 0.004 * 3600).toFixed(0)}/h</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <button className={`${btnGold} rounded-full`} onClick={() => adoptCats(1)}>🐱 Adoptar 1 gato</button>
                <button className={`${btnGold} rounded-full`} onClick={() => adoptCats(5)}>🐱 Adoptar 5 gatos</button>
                <button className={`${btnGhost} rounded-full`} onClick={() => goBuilding("gateria")}>{bLevel(st, "gateria") ? "Ver Gatería" : "Construir Gatería"}</button>
              </div>
            </div>
            <div className="glass-soft rounded-2xl p-3">
              <b>😊 Felicidad {happinessOf(st)}/100 · de dónde sale</b>
              <p className="text-[var(--muted)]">Base 55, más y menos:</p>
              {happinessSources(st).map(s2 => (
                <p key={s2.label} className="flex justify-between gap-2"><span>{s2.label}</span><b className={s2.val >= 0 ? "text-green-300" : "text-red-300"}>{s2.val >= 0 ? "+" : ""}{s2.val}</b></p>))}
              <p className="mt-1 text-[var(--muted)]">La felicidad multiplica la producción (ahora {happinessMult(st) >= 1 ? "+" : ""}{Math.round((happinessMult(st) - 1) * 100)}%).</p>
            </div>
            <div className="glass-soft rounded-2xl p-3">
              <b>⛪ Fe y 🍺 cerveza</b>
              <p className="mt-1">Fe de la Iglesia de la Aurora: <b>{feOf(st)}/100</b>{bLevel(st, "iglesia") ? ` · nivel ${bLevel(st, "iglesia")}, moral defensiva +${bLevel(st, "iglesia") * 2}%` : " · sin iglesia"}</p>
              <p>Cerveza en bodega: <b>{fmt(sal.cerveza)}</b> · se produce {beerProduction(st).toFixed(2)}/s y se consume {beerConsumption(st).toFixed(2)}/s</p>
              <p className="text-[var(--muted)]">{bLevel(st, "cerveceria") === 0 ? "Sin cervecería no hay brindis: constrúyela con Molino 2 y Almacén 1." : sal.cerveza > beerConsumption(st) * 3600 * 6 ? "Bodega rebosante: hay riesgo de borrachera y la producción baja un 4%." : sal.cerveza > beerConsumption(st) * 60 ? "Hay cerveza para brindar: felicidad y moral suben." : "Bodega vacía: el ánimo baja hasta que vuelva a haber cerveza."}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <button className={`${btnGhost} rounded-full`} onClick={() => goBuilding("iglesia")}>{bLevel(st, "iglesia") ? "Ver Iglesia" : "Construir Iglesia"}</button>
                <button className={`${btnGhost} rounded-full`} onClick={() => goBuilding("cerveceria")}>{bLevel(st, "cerveceria") ? "Ver Cervecería" : "Construir Cervecería"}</button>
              </div>
            </div>
          </div>
          <h3 className="mt-4 font-display font-extrabold">🍞 Ración de la población: ¿te conviene cambiarla?</h3>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {RACIONES.map(r => {
              const consumoH = rationFoodPerSec(st, r) * 3600;
              const netoH = (baseNeto - rationFoodPerSec(st, r)) * 3600;
              const reservaH = netoH < 0 ? st.resources.food / Math.abs(netoH) : Infinity;
              const semaforo = r.id === actual.id ? { t: "Actual", c: "#ffd970", razon: "Es la ración que ya tienes puesta." }
                : netoH >= 0 ? { t: "🟢 Conviene", c: "#4ade80", razon: `El balance de comida sigue en positivo (${netoH >= 0 ? "+" : ""}${netoH.toFixed(0)}/h).` }
                : reservaH < 6 ? { t: "🔴 No conviene", c: "#ff8a7a", razon: `Con ${r.name.toLowerCase()} te quedas sin comida en ${reservaH < 1 ? `${Math.round(reservaH * 60)} minutos` : `${reservaH.toFixed(1)} horas`}.` }
                : { t: "🟡 Arriesgado", c: "#ffd970", razon: `Gastas más de lo que produces: reservas para ${reservaH < 48 ? `${reservaH.toFixed(1)} horas` : `${(reservaH / 24).toFixed(1)} días`}.` };
              return (
                <article key={r.id} className={`glass-soft rounded-2xl p-3 text-sm ${r.id === actual.id ? "ring-2 ring-[var(--gold2)]" : ""}`}>
                  <b>{r.icon} {r.name}</b> <span className="float-right font-black" style={{ color: semaforo.c }}>{semaforo.t}</span>
                  <p className="text-[var(--muted)]">{r.desc}</p>
                  <p className="mt-1">Consumo: <b>{consumoH.toFixed(0)} comida/h</b> (ahora {(rationFoodPerSec(st) * 3600).toFixed(0)}/h) · balance neto <b className={netoH < 0 ? "text-red-300" : "text-green-300"}>{netoH >= 0 ? "+" : ""}{netoH.toFixed(0)}/h</b></p>
                  <p>Reserva con lo guardado ({fmt(st.resources.food)}): <b>{netoH >= 0 ? "no se agota" : reservaH < 48 ? `${reservaH.toFixed(1)} horas` : `${(reservaH / 24).toFixed(1)} días`}</b></p>
                  <p>Felicidad {r.happy - actual.happy >= 0 ? "+" : ""}{r.happy - actual.happy} · salud {r.salud - actual.salud >= 0 ? "+" : ""}{r.salud - actual.salud} · producción {Math.round((r.prod / actual.prod - 1) * 100)}% · crecimiento {r.crecimiento - actual.crecimiento >= 0 ? "+" : ""}{r.crecimiento - actual.crecimiento}</p>
                  <p className="font-bold" style={{ color: semaforo.c }}>{semaforo.razon}</p>
                  <button disabled={r.id === actual.id} className={`${btnGold} mt-2 w-full rounded-full`} onClick={() => setRation(r.id)}>{r.id === actual.id ? "Ración actual" : `Poner ${r.name.toLowerCase()}`}</button>
                </article>);
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ===== Voces de la Ciudad: peticiones y buffs ===== */
function VocesPanel({ st, now, selId, close, claim, goPetition, reject, postpone }: {
  st: GameState; now: number; selId: string | null; close: () => void;
  claim: (p: Petition) => void; goPetition: (p: Petition) => void;
  reject: (p: Petition) => void; postpone: (p: Petition) => void;
}) {
  const season = seasonInfo(st, now);
  const era = eraInfo(castleLevel(st));
  const petitions = st.petitions ?? [];
  const buffs = activeBuffs(st, now);
  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/75 pt-[max(1rem,var(--safe-area-inset-top))]" role="dialog" aria-label="Voces de la Ciudad">
      <div className="flex min-h-full items-end justify-center p-2 sm:items-center sm:p-4">
        <div className="glass sheet-up w-full max-w-2xl rounded-3xl p-4 pb-6 sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-black">💬 Voces de la Ciudad</h2>
              <p className="text-sm text-[var(--muted)]">{season.season.icon} {season.season.name} ({season.season.effect}, cambia en {fmtTime(season.endsIn)}) · {era.icon} {era.name} · 😊 Felicidad {happinessOf(st)}/100 · 👥 {fmt(poblacionOf(st))}</p>
            </div>
            <button className="glass-soft shrink-0 rounded-full px-3 py-1.5 font-bold" onClick={close}>✕ Cerrar</button>
          </div>
          {buffs.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5 text-xs font-extrabold">
              {buffs.map(b => <span key={b.id} className="rounded-full bg-gradient-to-r from-[var(--gold)] to-[var(--ember)] px-3 py-1.5 text-black">{b.icon} {b.name}: {b.pct > 0 ? "+" : ""}{b.pct}% {BUFF_KIND_LABEL[b.kind]} · {fmtTime((b.until - now) / 1000)}</span>)}
            </div>
          )}
          <div className="mt-3 space-y-3">
            {petitions.length === 0 && <p className="glass-soft rounded-2xl p-4 text-sm">La plaza está tranquila: en unos segundos llegará una nueva petición.</p>}
            {petitions.map(p => {
              const prog = petitionProgress(st, p);
              const pct = Math.min(100, Math.round((prog.cur / Math.max(1, prog.goal)) * 100));
              const goLabel = p.reqKind === "entrenar" ? "⚔️ Ir a entrenar"
                : p.reqKind === "investigar" ? "🔬 Ir a investigar"
                : p.reqKind === "suministro" ? "🐪 Ir a suministrar"
                : "🏗️ Ir a construir";
              return (
                <article key={p.id} className={`glass-soft rounded-3xl p-4 ${selId === p.id ? "ring-2 ring-[var(--gold2)]" : ""}`}>
                  <div className="flex flex-wrap items-baseline gap-x-2">
                    <h3 className="font-display font-extrabold">{p.title}</h3>
                    <span className="text-xs font-bold text-[var(--gold2)]">{p.name} · {p.role} · {p.district}</span>
                    <span className="ml-auto text-xs font-bold text-[var(--muted)]">⏳ {fmtTime((p.expiresAt - now) / 1000)}</span>
                  </div>
                  <p className="mt-1 text-sm text-[var(--bone)]">«{p.text}»</p>
                  <p className="mt-2 text-sm"><b>Requerimiento:</b> {p.reqLabel}</p>
                  <div className="mt-1.5 flex items-center gap-2 text-sm">
                    <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-black/60">
                      <div className={`h-full rounded-full ${prog.done ? "bg-[var(--ok)]" : "bg-gradient-to-r from-[var(--gold)] to-[var(--ember)]"}`} style={{ width: `${pct}%` }} />
                    </div>
                    <b className={prog.done ? "text-green-300" : ""}>{prog.label}</b>
                  </div>
                  <p className="mt-2 text-sm font-bold text-[var(--gold2)]">Recompensa: {p.buffIcon} {p.buffName} · {p.buffPct > 0 ? "+" : ""}{p.buffPct}% {BUFF_KIND_LABEL[p.buffKind]} durante {p.buffMin} min · 😊 +{p.happy} felicidad</p>
                  {(() => { const ev = petitionEval(st, p); return (
                    <p className="mt-2 rounded-2xl bg-black/40 p-2.5 text-sm ring-1 ring-white/10">
                      <b style={{ color: ev.color }}>{ev.label === "Conviene" ? "🟢" : ev.label === "Dudoso" ? "🟡" : "🔴"} {ev.label}:</b> {ev.reason}
                      <span className="block text-[var(--muted)]">Coste total: {p.reqKind === "entregar" ? costText(p.res ?? {}) : p.reqLabel} · beneficio exacto: {p.buffPct > 0 ? "+" : ""}{p.buffPct}% {BUFF_KIND_LABEL[p.buffKind]} durante {p.buffMin} min y +{p.happy} felicidad.</span>
                    </p>); })()}
                  {(p.postponedUntil ?? 0) > now && <p className="mt-2 text-sm font-bold text-[var(--gold2)]">⏸️ Pospuesta: vuelve en {fmtTime(((p.postponedUntil ?? 0) - now) / 1000)} (unas horas de juego), sin castigo.</p>}
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button disabled={(p.postponedUntil ?? 0) > now} className={`${btnGold} flex-1 rounded-full py-2.5`} onClick={() => prog.done ? claim(p) : goPetition(p)}>
                      {prog.done ? (p.reqKind === "entregar" ? "✅ Aceptar: entregar y recibir el buff" : "✅ Aceptar y reclamar buff") : `✅ Aceptar e ir a cumplirla`}
                    </button>
                    {p.reqKind !== "entregar" && prog.done && <button className={`${btnGhost} rounded-full px-4`} onClick={() => goPetition(p)}>{goLabel}</button>}
                    <button className={`${btnGhost} rounded-full px-4`} onClick={() => postpone(p)}>⏸️ Posponer</button>
                    <button className={`${btnGhost} rounded-full px-4`} onClick={() => reject(p)}>✕ Rechazar (−3 😊)</button>
                  </div>
                </article>
              );
            })}
          </div>
          <p className="mt-3 text-xs text-[var(--muted)]">Siempre hay 3 peticiones activas. Al cumplir una entra otra tras una breve espera; si caduca, la felicidad baja un poco. El mismo buff repetido extiende su tiempo sin duplicarse.</p>
        </div>
      </div>
    </div>
  );
}
/* ===== Ciudad anterior: imagen circular completa en coordenadas 1600×1200 (4:3) ===== */
const CITY_W = 1600, CITY_H = 1200;
const PARCEL_W = 150, PARCEL_H = 118;
function parcelOf(i: number): { x: number; y: number; w: number; h: number } {
  if (i === 0) return { x: 800, y: 552, w: 270, h: 210 };
  const [px, py] = spotPosCiudad(i);
  return { x: (px / 100) * CITY_W, y: (py / 100) * CITY_H, w: PARCEL_W, h: PARCEL_H };
}
/* Bastiones sobre las torres de la muralla de la imagen (elipse de la capital) */
const BASTION_POS: [number, number][] = [[800, 144], [1275, 267], [1472, 564], [1275, 861], [800, 984], [325, 861], [128, 564], [325, 267]];
const DISTRICT_CITY = DISTRICT_LABEL_POS.map(([px, py], i) => ({
  name: `Distrito ${i + 1}`, x: (px / 100) * CITY_W, y: (py / 100) * CITY_H,
}));
const STREET_X = [150, 540, 900, 1180, 1620, 1900, 2260, 2650];
const STREET_Y = [140, 485, 720, 1180, 1415, 1760];

function CiudadSuelo({ seasonId, sel, wallSel, moving, hover, trayActive, spots }: {
  seasonId: string; sel: number | null; wallSel: number | null; moving: number | null;
  hover: number | null; trayActive: boolean; spots: GameState["spots"];
}) {
  const grass = seasonId === "invierno" ? "#7d8f7a" : seasonId === "otono" ? "#6d7038" : seasonId === "primavera" ? "#55803c" : "#4f7a36";
  const grassIn = seasonId === "invierno" ? "#93a58c" : seasonId === "otono" ? "#7d8145" : seasonId === "primavera" ? "#63924a" : "#5d8a42";
  const road = "#b3a284", roadEdge = "#8d7c5f";
  const trees: [number, number][] = [];
  STREET_X.forEach(x => STREET_Y.forEach(y => { if ((x + y) % 3 === 0) trees.push([x + 68, y + 58]); }));
  [300, 620, 940, 1860, 2180, 2500].forEach(x => { trees.push([x, 205]); trees.push([x, 1695]); });
  const lamps: [number, number][] = [];
  for (let y = 260; y <= 1700; y += 240) { lamps.push([1235, y]); lamps.push([1565, y + 110]); }
  for (let x = 320; x <= 2500; x += 270) { if (Math.abs(x - 1400) > 330) { lamps.push([x, 778]); lamps.push([x + 120, 1122]); } }
  const hl = (i: number) => {
    const p = parcelOf(i);
    const isSel = sel === i, isMove = moving === i, isHover = hover === i && moving !== null;
    const trayTarget = trayActive && i > 0 && !spots[i];
    if (!isSel && !isMove && !isHover && !trayTarget) return null;
    return <rect key={`hl${i}`} x={p.x - p.w / 2 - 8} y={p.y - p.h / 2 - 8} width={p.w + 16} height={p.h + 16} rx={22}
      fill={isMove ? "rgba(225,29,63,.20)" : "rgba(255,217,112,.20)"}
      stroke={isMove ? "#ff3355" : "#ffd970"} strokeWidth={isHover || isMove ? 9 : 6} strokeDasharray={trayTarget && !isSel ? "16 12" : undefined} />;
  };
  return (
    <svg width={CITY_W} height={CITY_H} viewBox={`0 0 ${CITY_W} ${CITY_H}`} className="absolute left-0 top-0" aria-hidden>
      <defs>
        <radialGradient id="cityGrass" cx="50%" cy="46%" r="75%">
          <stop offset="0%" stopColor={grassIn} /><stop offset="100%" stopColor={grass} />
        </radialGradient>
        <radialGradient id="cityPlaza" cx="50%" cy="50%" r="60%">
          <stop offset="0%" stopColor="#d8c9a8" /><stop offset="80%" stopColor="#bfae8c" /><stop offset="100%" stopColor="#a8926e" />
        </radialGradient>
        <linearGradient id="cityRiver" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#2e6b8f" /><stop offset="55%" stopColor="#4d97bd" /><stop offset="100%" stopColor="#2e6b8f" />
        </linearGradient>
      </defs>
      <rect width={CITY_W} height={CITY_H} fill={grass} />
      {/* Río / foso en el borde este */}
      <path d="M2748,-20 C2705,320 2790,640 2748,950 C2705,1260 2790,1580 2748,1920 L2820,1920 L2820,-20 Z" fill="url(#cityRiver)" opacity=".92" />
      <path d="M2762,60 C2730,420 2796,700 2762,1010 C2732,1300 2794,1560 2764,1840" fill="none" stroke="#bfe6f5" strokeWidth="7" opacity=".55" strokeLinecap="round" />
      {/* Interior amurallado y tintes de distrito */}
      <rect x={90} y={70} width={2620} height={1760} fill="url(#cityGrass)" />
      <rect x={150} y={140} width={1050} height={600} fill="rgba(255,217,112,.07)" />
      <rect x={1600} y={140} width={1050} height={600} fill="rgba(96,165,250,.08)" />
      <rect x={150} y={1160} width={1050} height={600} fill="rgba(74,222,128,.07)" />
      <rect x={1600} y={1160} width={1050} height={600} fill="rgba(255,122,47,.08)" />
      {/* Ronda perimetral */}
      <rect x={150} y={140} width={2500} height={1620} fill="none" stroke={roadEdge} strokeWidth={88} />
      <rect x={150} y={140} width={2500} height={1620} fill="none" stroke={road} strokeWidth={72} />
      {/* Calles secundarias */}
      {[540, 900, 1900, 2260].map(x => <g key={`vx${x}`}>
        <rect x={x - 58} y={140} width={116} height={1620} fill={roadEdge} />
        <rect x={x - 50} y={140} width={100} height={1620} fill={road} />
        <line x1={x} y1={170} x2={x} y2={1730} stroke="#e8dcbc" strokeWidth={5} strokeDasharray="26 30" opacity=".7" />
      </g>)}
      {[485, 1415].map(y => <g key={`hy${y}`}>
        <rect x={150} y={y - 54} width={2500} height={108} fill={roadEdge} />
        <rect x={150} y={y - 46} width={2500} height={92} fill={road} />
        <line x1={180} y1={y} x2={2620} y2={y} stroke="#e8dcbc" strokeWidth={5} strokeDasharray="26 30" opacity=".7" />
      </g>)}
      {/* Avenidas principales norte-sur y este-oeste */}
      <rect x={1238} y={70} width={324} height={1760} fill={roadEdge} />
      <rect x={1248} y={70} width={304} height={1760} fill={road} />
      <rect x={90} y={753} width={2620} height={394} fill={roadEdge} />
      <rect x={90} y={763} width={2620} height={374} fill={road} />
      <line x1={1400} y1={90} x2={1400} y2={700} stroke="#f2e6c4" strokeWidth={7} strokeDasharray="34 34" />
      <line x1={1400} y1={1200} x2={1400} y2={1810} stroke="#f2e6c4" strokeWidth={7} strokeDasharray="34 34" />
      <line x1={120} y1={950} x2={1010} y2={950} stroke="#f2e6c4" strokeWidth={7} strokeDasharray="34 34" />
      <line x1={1790} y1={950} x2={2680} y2={950} stroke="#f2e6c4" strokeWidth={7} strokeDasharray="34 34" />
      {/* Plaza central amplia */}
      <ellipse cx={1400} cy={950} rx={445} ry={345} fill="url(#cityPlaza)" stroke={roadEdge} strokeWidth={10} />
      <ellipse cx={1400} cy={950} rx={360} ry={272} fill="none" stroke="#9a8663" strokeWidth={6} strokeDasharray="4 18" opacity=".8" />
      <ellipse cx={1400} cy={950} rx={262} ry={196} fill="none" stroke="#9a8663" strokeWidth={4} opacity=".55" />
      {/* Fuentes menores en avenidas (fuera de parcelas) */}
      {[[1400, 545], [1400, 1355], [985, 950], [1815, 950]].map(([x, y], i) => (
        <g key={`f${i}`}>
          <circle cx={x} cy={y} r={52} fill="#a8926e" />
          <circle cx={x} cy={y} r={42} fill="#4d97bd" />
          <circle cx={x} cy={y} r={15} fill="#cfeaf7" />
          <circle cx={x} cy={y} r={30} fill="none" stroke="#bfe6f5" strokeWidth={4} opacity=".7" />
        </g>))}
      {/* Parcelas: huella visible y cimentación discreta si está vacía */}
      {Array.from({ length: 25 }, (_, i) => {
        const p = parcelOf(i); const empty = i > 0 && !spots[i];
        return (
          <g key={`p${i}`}>
            <rect x={p.x - p.w / 2} y={p.y - p.h / 2} width={p.w} height={p.h} rx={18}
              fill={empty ? "rgba(216,201,168,.34)" : "rgba(216,201,168,.5)"}
              stroke={empty ? "rgba(255,244,214,.65)" : "rgba(120,100,70,.55)"} strokeWidth={empty ? 4 : 3}
              strokeDasharray={empty ? "18 13" : undefined} />
            {empty && <>
              <rect x={p.x - 72} y={p.y - 52} width={144} height={104} rx={12} fill="rgba(160,140,105,.35)" stroke="rgba(255,244,214,.5)" strokeWidth={3} />
              <line x1={p.x - 72} y1={p.y} x2={p.x + 72} y2={p.y} stroke="rgba(255,244,214,.4)" strokeWidth={3} />
              <line x1={p.x} y1={p.y - 52} x2={p.x} y2={p.y + 52} stroke="rgba(255,244,214,.4)" strokeWidth={3} />
            </>}
          </g>);
      })}
      {Array.from({ length: 25 }, (_, i) => hl(i))}
      {wallSel !== null && <circle cx={BASTION_POS[wallSel][0]} cy={BASTION_POS[wallSel][1]} r={104} fill="rgba(255,217,112,.18)" stroke="#ffd970" strokeWidth={7} />}
      {/* Árboles y farolas solo sobre calles y bordes, nunca en parcelas */}
      {trees.map(([x, y], i) => (
        <g key={`t${i}`}>
          <ellipse cx={x + 7} cy={y + 20} rx={30} ry={10} fill="rgba(0,0,0,.25)" />
          <rect x={x - 4} y={y + 2} width={8} height={22} fill="#6b4a2c" />
          <circle cx={x} cy={y - 12} r={27} fill={seasonId === "otono" ? "#b06a28" : seasonId === "invierno" ? "#5f7a63" : "#2f6428"} />
          <circle cx={x - 15} cy={y} r={18} fill={seasonId === "otono" ? "#c98236" : "#3c7a33"} />
          <circle cx={x + 14} cy={y - 2} r={17} fill={seasonId === "primavera" ? "#7fae4e" : "#356e2d"} />
        </g>))}
      {lamps.map(([x, y], i) => (
        <g key={`l${i}`}>
          <circle cx={x} cy={y} r={26} fill="rgba(255,214,120,.22)" />
          <rect x={x - 3} y={y - 4} width={6} height={30} fill="#4a4038" />
          <circle cx={x} cy={y - 12} r={9} fill="#ffd970" stroke="#8a6d2f" strokeWidth={3} />
        </g>))}
      {/* Estandartes de la plaza */}
      {[[1065, 700], [1735, 700], [1065, 1200], [1735, 1200]].map(([x, y], i) => (
        <g key={`e${i}`}>
          <rect x={x - 3} y={y - 62} width={6} height={104} fill="#5a4632" />
          <path d={`M${x + 3},${y - 62} L${x + 58},${y - 44} L${x + 3},${y - 24} Z`} fill={i % 2 ? "#e3b341" : "#e11d3f"} />
        </g>))}
      {/* Muralla perimetral con puertas N, S, E y O */}
      <rect x={90} y={70} width={2620} height={1760} fill="none" stroke="#6f6255" strokeWidth={52} />
      <rect x={90} y={70} width={2620} height={1760} fill="none" stroke="#96887a" strokeWidth={36} />
      <rect x={90} y={70} width={2620} height={1760} fill="none" stroke="#7d6f61" strokeWidth={44} strokeDasharray="46 30" opacity=".65" />
      {[[1400, 70, "Puerta Norte"], [1400, 1830, "Puerta Sur"], [2710, 950, "Puerta Este"], [90, 950, "Puerta Oeste"]].map(([x, y, label]) => (
        <g key={label as string}>
          <rect x={(x as number) - (y === 950 ? 34 : 105)} y={(y as number) - (y === 950 ? 105 : 34)}
            width={y === 950 ? 68 : 210} height={y === 950 ? 210 : 68} fill={road} />
          <circle cx={(x as number) + (y === 950 ? 0 : -118)} cy={(y as number) + (y === 950 ? -118 : 0)} r={30} fill="#96887a" stroke="#6f6255" strokeWidth={8} />
          <circle cx={(x as number) + (y === 950 ? 0 : 118)} cy={(y as number) + (y === 950 ? 118 : 0)} r={30} fill="#96887a" stroke="#6f6255" strokeWidth={8} />
          <text x={x as number} y={(y as number) + (y === 70 ? 92 : y === 1830 ? -72 : -128)} textAnchor="middle"
            fontSize={34} fontWeight={800} fill="rgba(255,248,230,.92)" stroke="rgba(60,45,25,.65)" strokeWidth={5} paintOrder="stroke">{label}</text>
        </g>))}
    </svg>
  );
}

/* Ciudadanos caminando por avenidas y calles, sin cruzar parcelas */
type StreetWalker = { x: number; y: number; route: [number, number][]; seg: number; dir: 1 | -1; loop: boolean; pauseUntil: number; speed: number; role: CitizenRole; scale: number; poseMs: number; phase: number };
function blockLoop(px: number, py: number): [number, number][] {
  const x1 = [...STREET_X].reverse().find(x => x < px) ?? 150;
  const x2 = STREET_X.find(x => x > px) ?? 2650;
  const y1 = [...STREET_Y].reverse().find(y => y < py) ?? 140;
  const y2 = STREET_Y.find(y => y > py) ?? 1760;
  return [[x1, y1], [x2, y1], [x2, y2], [x1, y2]];
}
function plazaRing(): [number, number][] {
  return Array.from({ length: 12 }, (_, i) => {
    const a = (i / 12) * Math.PI * 2;
    return [1400 + Math.cos(a) * 385, 950 + Math.sin(a) * 292] as [number, number];
  });
}
function CiudadanosCalles({ st, petitions, felicidad, onPetition, enfermosPct = 0 }: { st: GameState; petitions: Petition[]; felicidad: number; onPetition: (p: Petition) => void; enfermosPct?: number }) {
  const builtKey = st.spots.map(s => s?.type ?? "-").join(",");
  const count = Math.max(14, Math.min(28, 12 + buildingCount(st) + Math.floor(poblacionOf(st) / 90)));
  const defs = useMemo(() => {
    const loopFor = (types: string[]): [number, number][] => {
      const idx = st.spots.findIndex(s => s && types.includes(s.type));
      if (idx < 0) return plazaRing();
      const p = parcelOf(idx);
      return blockLoop(p.x, p.y);
    };
    const ring: [number, number][] = [[150, 140], [2650, 140], [2650, 1760], [150, 1760]];
    const plan: { role: CitizenRole; route: [number, number][]; loop: boolean }[] = [
      { role: "campesino", route: loopFor(["farm", "molino"]), loop: true },
      { role: "panadera", route: loopFor(["molino", "farm"]), loop: true },
      { role: "herrero", route: loopFor(["forge", "armory"]), loop: true },
      { role: "comerciante", route: [[1400, 655], [1400, 150]], loop: false },
      { role: "comerciante", route: [[1785, 950], [2640, 950]], loop: false },
      { role: "guardia", route: ring, loop: true },
      { role: "guardia", route: [...ring].reverse(), loop: true },
      { role: "lenador", route: loopFor(["wood"]), loop: true },
      { role: "campesino", route: loopFor(["onimine", "cantera", "warehouse"]), loop: true },
      { role: "nino", route: plazaRing(), loop: true },
      { role: "anciana", route: plazaRing(), loop: true },
      { role: "comerciante", route: [[1015, 950], [160, 950]], loop: false },
      { role: "panadera", route: [[1400, 1245], [1400, 1750]], loop: false },
    ];
    const extra: CitizenRole[] = ["comerciante", "campesino", "panadera", "guardia", "anciana", "lenador", "herrero", "nino", "campesino", "comerciante"];
    const list = [...plan];
    for (let i = 0; list.length < count; i++) {
      const role = extra[i % extra.length];
      const from = plan.find(r => r.role === role);
      list.push({ role, route: from?.route ?? plazaRing(), loop: from?.loop ?? true });
    }
    return list.slice(0, count).map((d, i) => ({
      ...d,
      scale: d.role === "nino" ? 0.68 : d.role === "anciana" ? 0.92 : 0.95 + ((i * 13) % 5) * 0.035,
      speed: d.role === "nino" ? 118 : d.role === "anciana" ? 42 : d.role === "guardia" ? 72 : 58 + ((i * 29) % 10) * 4,
      poseMs: 180 + ((i * 37) % 81),
      phase: i * 137.5,
      startSeg: i % d.route.length,
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [builtKey, count]);
  const nodesRef = useRef<(HTMLDivElement | null)[]>([]);
  const happyRef = useRef(felicidad); happyRef.current = felicidad;
  const sickRef = useRef(enfermosPct); sickRef.current = enfermosPct;
  useEffect(() => {
    const walkers: StreetWalker[] = defs.map(d => {
      const start = d.route[d.startSeg % d.route.length];
      return { x: start[0], y: start[1], route: d.route, seg: (d.startSeg + 1) % d.route.length, dir: 1, loop: d.loop, pauseUntil: 0, speed: d.speed, role: d.role, scale: d.scale, poseMs: d.poseMs, phase: d.phase };
    });
    let raf = 0; let last = performance.now();
    const loopFn = (t: number) => {
      const dt = Math.min(0.05, (t - last) / 1000); last = t;
      const boost = 0.8 + (happyRef.current / 100) * 0.55;
      walkers.forEach((w, i) => {
        const node = nodesRef.current[i]; if (!node) return;
        let walking = false;
        if (i < Math.round(sickRef.current * walkers.length)) w.pauseUntil = Math.max(w.pauseUntil, t + 400);
        if (t >= w.pauseUntil) {
          const [tx, ty] = w.route[w.seg];
          const dx = tx - w.x, dy = ty - w.y, dist = Math.hypot(dx, dy);
          if (dist < 6) {
            w.pauseUntil = t + 900 + Math.random() * 2600;
            if (w.loop) w.seg = (w.seg + 1) % w.route.length;
            else {
              if (w.seg >= w.route.length - 1) w.dir = -1;
              if (w.seg <= 0) w.dir = 1;
              w.seg += w.dir;
            }
          } else {
            walking = true;
            const step = w.speed * boost * dt;
            w.x += (dx / dist) * step; w.y += (dy / dist) * step;
            if (Math.abs(dx) > 4) node.dataset.flip = dx < 0 ? "-1" : "1";
          }
        }
        node.style.left = `${w.x}px`; node.style.top = `${w.y}px`;
        node.style.zIndex = String(Math.round(w.y));
        const fig = node.firstElementChild as HTMLElement | null;
        if (fig) {
          const bob = walking ? Math.sin(((t + w.phase) / w.poseMs) * Math.PI) * 2.2 : 0;
          fig.style.transform = `translate(-50%,calc(-96% - ${bob}px)) scaleX(${node.dataset.flip ?? "1"}) scale(${w.scale})`;
          const poseB = walking && Math.floor((t + w.phase) / w.poseMs) % 2 === 1;
          const imgA = fig.querySelector(".citizen-pose-a") as HTMLElement | null;
          const imgB = fig.querySelector(".citizen-pose-b") as HTMLElement | null;
          if (imgA) imgA.style.opacity = poseB ? "0" : "1";
          if (imgB) imgB.style.opacity = poseB ? "1" : "0";
        }
      });
      raf = requestAnimationFrame(loopFn);
    };
    raf = requestAnimationFrame(loopFn);
    return () => cancelAnimationFrame(raf);
  }, [defs]);
  return (
    <>
      {defs.map((d, i) => {
        const petition = i < petitions.length ? petitions[i] : null;
        const enfermo = i < Math.round(enfermosPct * defs.length);
        const start = d.route[d.startSeg % d.route.length];
        return (
          <div key={i} ref={el => { nodesRef.current[i] = el; }} className="pointer-events-none absolute"
            style={{ left: start[0], top: start[1], width: 50, height: 68, zIndex: Math.round(start[1]) }}>
            <div className="h-full w-full" style={{ transform: `translate(-50%,-96%) scale(${d.scale})` }}>
              <CitizenFigure role={d.role} />
            </div>
            {enfermo && !petition && (
              <span aria-label="Ciudadano enfermo de gripe" className="petition-bubble absolute left-1/2 flex items-center justify-center rounded-full bg-white shadow ring-2 ring-teal-300"
                style={{ top: -104, width: 38, height: 38, fontSize: 21 }}>🤧</span>
            )}
            {petition && (
              <button data-nopan aria-label={`Petición de ${petition.name}: ${petition.title}. Abrir Voces de la Ciudad`}
                onClick={() => onPetition(petition)}
                className="petition-bubble pointer-events-auto absolute left-1/2 flex items-center justify-center rounded-full bg-[var(--gold2)] font-black text-black shadow ring-2 ring-white"
                style={{ top: -112, width: 44, height: 44, fontSize: 24 }}>
                !
                <span aria-hidden className="absolute left-1/2 rotate-45 bg-[var(--gold2)]" style={{ bottom: -6, width: 13, height: 13, transform: "translateX(-50%) rotate(45deg)" }} />
              </button>
            )}
          </div>);
      })}
    </>
  );
}

/* Gatos y ratas junto a granja, molino, almacén y gatería, sobre la calle del frente */
function AnimalesCalles({ st }: { st: GameState }) {
  const sal = saludOf(st);
  const nRatas = sal.ratas < 8 ? 0 : Math.min(8, 1 + Math.floor(sal.ratas / 13));
  const nGatos = Math.min(8, sal.gatos);
  const anchors = useMemo(() => {
    const pts: [number, number][] = [];
    st.spots.forEach((s, i) => {
      if (s && ["farm", "molino", "warehouse", "gateria"].includes(s.type)) {
        const p = parcelOf(i);
        pts.push([p.x, p.y + p.h / 2 + 42]);
      }
    });
    return pts.length ? pts : [[720, 787], [2080, 787], [1400, 1245]] as [number, number][];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [st.spots.map(s => s?.type ?? "-").join(",")]);
  const nodesRef = useRef<(HTMLDivElement | null)[]>([]);
  useEffect(() => {
    type A = { x: number; y: number; tx: number; ty: number; kind: "rata" | "gato"; phase: number; anchor: [number, number] };
    const list: A[] = [
      ...Array.from({ length: nRatas }, (_, i) => { const a = anchors[i % anchors.length]; return { x: a[0] + 40, y: a[1], tx: a[0], ty: a[1], kind: "rata" as const, phase: i * 211, anchor: a }; }),
      ...Array.from({ length: nGatos }, (_, i) => { const a = anchors[i % anchors.length]; return { x: a[0] - 55, y: a[1] + 8, tx: a[0], ty: a[1], kind: "gato" as const, phase: i * 173, anchor: a }; }),
    ];
    let raf = 0; let last = performance.now();
    const loopFn = (t: number) => {
      const dt = Math.min(0.05, (t - last) / 1000); last = t;
      list.forEach((a, i) => {
        const node = nodesRef.current[i]; if (!node) return;
        if (a.kind === "gato") {
          const prey = list.filter(r => r.kind === "rata").sort((p, q) => Math.hypot(p.x - a.x, p.y - a.y) - Math.hypot(q.x - a.x, q.y - a.y))[0];
          if (prey) { a.tx = prey.x; a.ty = prey.y; }
        }
        const dx = a.tx - a.x, dy = a.ty - a.y, dist = Math.hypot(dx, dy);
        if (dist < 8) {
          a.tx = a.anchor[0] + (Math.random() - 0.5) * 300;
          a.ty = a.anchor[1] + (Math.random() - 0.5) * 44;
        } else {
          const speed = a.kind === "gato" ? 150 : 105;
          a.x += (dx / dist) * speed * dt; a.y += (dy / dist) * speed * dt;
          if (Math.abs(dx) > 4) node.dataset.flip = dx < 0 ? "-1" : "1";
        }
        node.style.left = `${a.x}px`; node.style.top = `${a.y}px`;
        node.style.zIndex = String(Math.round(a.y));
        const fig = node.firstElementChild as HTMLElement | null;
        if (fig) {
          fig.style.transform = `translate(-50%,-94%) scaleX(${node.dataset.flip ?? "1"})`;
          const poseB = Math.floor((t + a.phase) / 170) % 2 === 1;
          const imgA = fig.querySelector(".animal-pose-a") as HTMLElement | null;
          const imgB = fig.querySelector(".animal-pose-b") as HTMLElement | null;
          if (imgA) imgA.style.opacity = poseB ? "0" : "1";
          if (imgB) imgB.style.opacity = poseB ? "1" : "0";
        }
      });
      raf = requestAnimationFrame(loopFn);
    };
    raf = requestAnimationFrame(loopFn);
    return () => cancelAnimationFrame(raf);
  }, [nRatas, nGatos, anchors]);
  if (!nRatas && !nGatos) return null;
  return (
    <>
      {Array.from({ length: nRatas + nGatos }, (_, i) => {
        const esRata = i < nRatas; const a = anchors[i % anchors.length];
        return (
          <div key={i} ref={el => { nodesRef.current[i] = el; }} className="pointer-events-none absolute"
            style={{ left: a[0], top: a[1], width: esRata ? 46 : 56, height: esRata ? 32 : 42, zIndex: Math.round(a[1]) }}>
            <div className="relative h-full w-full" style={{ transform: "translate(-50%,-94%)" }} role="img" aria-label={esRata ? "Rata" : "Gato cazador"}>
              <img src={esRata ? rataA : gatoA} alt="" aria-hidden draggable={false} className="animal-pose-a absolute inset-0 h-full w-full object-contain drop-shadow-[0_5px_6px_rgba(0,0,0,.5)]" />
              <img src={esRata ? rataB : gatoB} alt="" aria-hidden draggable={false} className="animal-pose-b absolute inset-0 h-full w-full object-contain opacity-0 drop-shadow-[0_5px_6px_rgba(0,0,0,.5)]" />
            </div>
          </div>);
      })}
    </>
  );
}

function CiudadPersonalizable({ me, civ, setState, toast, go, now, pedirAyuda }: { me: Governor; civ: Civ; setState: SetStateFn; toast: (m: string, e?: boolean) => void; go: (v: string) => void; now: number; pedirAyuda: (toId: string) => void }) {
  const st = me.state;
  const [sel, setSel] = useState<number | null>(null);
  const [wallSel, setWallSel] = useState<number | null>(null);
  const [cat, setCat] = useState("Producción");
  const [tab, setTab] = useState<"resumen" | "subir" | "internas" | "funcion">("resumen");
  const [personalizar, setPersonalizar] = useState(false);
  const [moving, setMoving] = useState<number | null>(null);
  const [traySel, setTraySel] = useState<number | null>(null);
  const [confirmDemolish, setConfirmDemolish] = useState(false);
  const [ambiente, setAmbiente] = useState(true);
  const [verDistritos, setVerDistritos] = useState(false);
  const [vocesOpen, setVocesOpen] = useState(false);
  const [saludOpen, setSaludOpen] = useState(false);
  const [vocesSel, setVocesSel] = useState<string | null>(null);
  const [routeOpen, setRouteOpen] = useState(false);
  const [pasoOpen, setPasoOpen] = useState(true);
  const [routeSel, setRouteSel] = useState<string | null>(null);
  const [confirmKey, setConfirmKey] = useState<string | null>(null);
  /* Cámara de la ciudad: centro en unidades de mundo + zoom */
  const [cam, setCam] = useState({ x: 800, y: 600, z: 0.5 });
  const [viewSize, setViewSize] = useState({ w: 900, h: 600 });
  const [hoverSlot, setHoverSlot] = useState<number | null>(null);
  const [dragGhost, setDragGhost] = useState<{ type: string; x: number; y: number } | null>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const camRef = useRef(cam); camRef.current = cam;
  const viewSizeRef = useRef(viewSize); viewSizeRef.current = viewSize;
  const flyToRef = useRef<((x: number, y: number, z?: number) => void) | null>(null);
  const prod = production(st);
  const season = seasonInfo(st, now);
  const era = eraInfo(castleLevel(st));
  const felicidad = happinessOf(st);
  const petitions = st.petitions ?? [];
  const buffsActivos = activeBuffs(st, now);
  const peticionesListas = petitions.filter(p => petitionProgress(st, p).done).length;
  const prevSeasonRef = useRef(season.idx);
  useEffect(() => {
    if (prevSeasonRef.current !== season.idx) {
      prevSeasonRef.current = season.idx;
      toast(`${season.season.icon} Nueva estación: ${season.season.name} · ${season.season.effect}`);
    }
  }, [season.idx]);
  const netFood = prod.food - foodUse(st, civ) - rationFoodPerSec(st) - (saludOf(st).ratas / 100) * 0.35;
  const queue = st.buildQueue ?? [];
  const tray = st.tray ?? [];
  const activeVillage = st.villages.find(v => v.id === st.activeVillage);
  const jobAtSpot = (i: number) => queue.find(j => j.spot === i);
  const jobAtWall = (i: number) => queue.find(j => j.wall === i);
  const typeExists = (type: string) => st.spots.some(s => s?.type === type) || tray.some(s => s.type === type) || queue.some(j => j.kind === "build" && j.type === type);

  const openSpot = (i: number) => { setSel(i); setWallSel(null); setTab("resumen"); setConfirmDemolish(false); };
  const handleSpot = (i: number) => {
    if (personalizar) {
      if (traySel !== null) {
        if (i === 0 || st.spots[i]) return toast("Elige un slot libre para colocar el edificio de la bandeja.", true);
        if (jobAtSpot(i)) return toast("Ese slot tiene una obra en curso.", true);
        const idx = traySel;
        setState(s => { const item = (s.tray ?? [])[idx]; if (!item) return s; s.tray!.splice(idx, 1); s.spots[i] = item; return s; });
        setTraySel(null); openSpot(i);
        return toast("Edificio colocado gratis desde la bandeja, con su nivel y mejoras intactos.");
      }
      if (moving === null) {
        if (!st.spots[i]) return toast("Toca primero el edificio que quieres mover.");
        if (i === 0) return toast("El Edificio Principal está fijo en el centro.", true);
        setMoving(i); openSpot(i);
        return toast(`Moviendo ${BUILDINGS[st.spots[i]!.type].name}: toca un slot vacío para moverlo u otro edificio para intercambiarlos.`);
      }
      if (i === moving) { setMoving(null); return toast("Movimiento cancelado."); }
      if (i === 0) return toast("El centro es solo para el Edificio Principal.", true);
      if (jobAtSpot(i) || jobAtSpot(moving)) return toast("Hay una obra en curso en uno de esos slots; espera a que termine.", true);
      const from = moving;
      const swapped = !!st.spots[i];
      setState(s => { const tmp = s.spots[from]; s.spots[from] = s.spots[i]; s.spots[i] = tmp; return s; });
      setMoving(null); openSpot(i);
      return toast(swapped ? "Edificios intercambiados de slot." : "Edificio movido a su nuevo slot.");
    }
    openSpot(i);
  };
  const handleWall = (i: number) => { setWallSel(i); setSel(null); setTab("resumen"); setConfirmDemolish(false); };

  const startBuild = (type: string) => {
    if (sel === null || sel === 0 || st.spots[sel]) return;
    const def = BUILDINGS[type];
    if (def.unique && typeExists(type)) return toast(`${def.name} es único y ya existe en tu ciudad o bandeja.`, true);
    const miss = missingDeps(st, type, 1);
    if (miss.length) return toast(`🔒 Antes necesitas: ${depText(st, type, 1)}. Sigue la ruta paso a paso.`, true);
    if (jobAtSpot(sel)) return toast("Ese slot ya tiene una obra en curso.", true);
    if (!canPay(st.resources, def.cost)) return toast(`Recursos insuficientes: necesitas ${costText(def.cost)}`, true);
    const at = sel; const secs = buildSecs(st, type, 1);
    setState(s => { s.resources = pay(s.resources, def.cost); enqueueBuild(s, { kind: "build", spot: at, type, target: 1, label: def.name, costPaid: def.cost }, secs); return s; });
    toast(`🏗️ Construyendo ${def.name} en el slot ${at} · ${fmtTime(secs)} (cola de construcción abajo)`);
  };
  const startUpgrade = () => {
    if (sel === null) return; const b = st.spots[sel]; if (!b) return;
    if (queue.some(j => j.spot === sel && j.kind === "upgrade")) return toast("Esa mejora de nivel ya está en cola.", true);
    const missUp = missingDeps(st, b.type, b.level + 1);
    if (missUp.length) return toast(`🔒 Para subir a nivel ${b.level + 1} necesitas: ${depText(st, b.type, b.level + 1)}. Ningún edificio supera en más de 2 niveles al Principal.`, true);
    const cost = upgradeCostOf(b.type, b.level); const secs = buildSecs(st, b.type, b.level + 1); const at = sel;
    if (!canPay(st.resources, cost)) return toast(`Recursos insuficientes: necesitas ${costText(cost)}`, true);
    setState(s => { s.resources = pay(s.resources, cost); enqueueBuild(s, { kind: "upgrade", spot: at, type: b.type, target: b.level + 1, label: `${BUILDINGS[b.type].name} nivel ${b.level + 1}`, costPaid: cost }, secs); return s; });
    toast(`🏗️ Mejorando ${BUILDINGS[b.type].name} a nivel ${b.level + 1} · ${fmtTime(secs)}`);
  };
  const startInner = (idx: number) => {
    if (sel === null) return; const b = st.spots[sel]; if (!b) return;
    const queued = queue.filter(j => j.kind === "inner" && j.spot === sel && j.innerIdx === idx).length;
    const target = innerOf(b)[idx] + queued + 1;
    if (target > 5) return toast("Esa mejora interna ya está al máximo (5).", true);
    if (b.level < target) return toast(`Requisito: ${BUILDINGS[b.type].name} nivel ${target} (ahora nivel ${b.level}). Sube primero el edificio.`, true);
    const cost = innerCost(b.type, target); const secs = Math.max(6, Math.round(buildSecs(st, b.type, target) * 0.8)); const at = sel;
    if (!canPay(st.resources, cost)) return toast(`Recursos insuficientes: necesitas ${costText(cost)}`, true);
    setState(s => { s.resources = pay(s.resources, cost); enqueueBuild(s, { kind: "inner", spot: at, type: b.type, target, innerIdx: idx, label: `${INNER[b.type][idx].name} nivel ${target}`, costPaid: cost }, secs); return s; });
    toast(`🔨 Desarrollando ${INNER[b.type][idx].name} nivel ${target} dentro de ${BUILDINGS[b.type].name} · ${fmtTime(secs)}`);
  };
  const wallCost = (lvl: number) => ({ clay: 200 * (lvl + 1), wood: 120 * (lvl + 1), iron: 60 * (lvl + 1) });
  const startWall = () => {
    if (wallSel === null) return; const lvl = st.walls[wallSel];
    if (queue.some(j => j.wall === wallSel && (j.kind === "wall" || j.kind === "wallUpgrade"))) return toast("Ese bastión ya tiene una obra en cola.", true);
    const missWall = missingDeps(st, "bastion", lvl + 1);
    if (missWall.length) return toast(`🔒 Para el Bastión necesitas: ${depText(st, "bastion", lvl + 1)}.`, true);
    const cost = wallCost(lvl); const secs = Math.max(8, Math.round((lvl === 0 ? 30 : 25 + lvl * 15) * Math.pow(0.95, innerSum(st, "castle", 0)))); const at = wallSel;
    if (!canPay(st.resources, cost)) return toast(`Recursos insuficientes: necesitas ${costText(cost)}`, true);
    setState(s => { s.resources = pay(s.resources, cost); enqueueBuild(s, { kind: lvl === 0 ? "wall" : "wallUpgrade", wall: at, type: "bastion", target: lvl + 1, label: `Bastión ${at + 1} nivel ${lvl + 1}`, costPaid: cost }, secs); return s; });
    toast(lvl === 0 ? `🏗️ Levantando el Bastión ${at + 1} · ${fmtTime(secs)}` : `🏗️ Mejorando el Bastión ${at + 1} a nivel ${lvl + 1} · ${fmtTime(secs)}`);
  };
  const startWallInner = (idx: number) => {
    if (wallSel === null) return; const lvl = st.walls[wallSel];
    const queued = queue.filter(j => j.kind === "wallInner" && j.wall === wallSel && j.innerIdx === idx).length;
    const target = wallInnerOf(st, wallSel)[idx] + queued + 1;
    if (target > 5) return toast("Esa mejora interna ya está al máximo (5).", true);
    if (lvl < target) return toast(`Requisito: Bastión nivel ${target} (ahora nivel ${lvl}).`, true);
    const cost = { clay: 140 * target, wood: 90 * target, iron: 80 * target, gold: 25 * target }; const at = wallSel;
    if (!canPay(st.resources, cost)) return toast(`Recursos insuficientes: necesitas ${costText(cost)}`, true);
    setState(s => { s.resources = pay(s.resources, cost); enqueueBuild(s, { kind: "wallInner", wall: at, type: "bastion", target, innerIdx: idx, label: `${INNER.bastion[idx].name} nivel ${target}`, costPaid: cost }, 20 + target * 10); return s; });
    toast(`🔨 Desarrollando ${INNER.bastion[idx].name} nivel ${target} · ${fmtTime(20 + target * 10)}`);
  };
  const cancelJob = (job: BuildJob) => {
    const started = now >= job.startedAt;
    const refund = scaleCost(job.costPaid, started ? 0.5 : 1);
    setState(s => {
      const idx = (s.buildQueue ?? []).findIndex(j => j.id === job.id);
      s.buildQueue = (s.buildQueue ?? []).filter(j => j.id !== job.id);
      s.resources = gain(s.resources, refund);
      let cursor = idx <= 0 ? Date.now() : s.buildQueue[idx - 1].finishAt;
      s.buildQueue.forEach((j, i) => { if (i >= Math.max(0, idx)) { const dur = j.finishAt - j.startedAt; j.startedAt = cursor; j.finishAt = cursor + dur; cursor = j.finishAt; } });
      return s;
    });
    toast(`Obra cancelada · reembolso ${started ? "parcial (50%)" : "completo"}: ${costText(refund)}`);
  };
  const storeBuilding = () => {
    if (sel === null || sel === 0) return; const b = st.spots[sel]; if (!b) return;
    if (jobAtSpot(sel)) return toast("Espera a que termine la obra de este slot.", true);
    const at = sel;
    setState(s => { const item = s.spots[at]; if (!item) return s; if (!s.tray) s.tray = []; s.tray.push(item); s.spots[at] = null; return s; });
    toast(`${BUILDINGS[b.type].name} guardado en la bandeja con nivel ${b.level} y sus mejoras. Colócalo gratis en otro slot desde Personalizar.`);
    setSel(null);
  };
  const demolish = () => {
    if (sel === null || sel === 0) return; const b = st.spots[sel]; if (!b) return;
    if (jobAtSpot(sel)) return toast("Espera a que termine la obra de este slot.", true);
    const refund = scaleCost(BUILDINGS[b.type].cost, b.level * 0.3); const at = sel;
    setState(s => { s.spots[at] = null; s.resources = gain(s.resources, refund); return s; });
    setConfirmDemolish(false); setSel(null);
    toast(`Demolido ${BUILDINGS[b.type].name} · reembolso parcial: ${costText(refund)}`);
  };
  const demolishWall = () => {
    if (wallSel === null) return; const at = wallSel;
    if (jobAtWall(at)) return toast("Espera a que termine la obra de este bastión.", true);
    const refund = scaleCost(wallCost(st.walls[at] - 1), 0.3);
    setState(s => { s.walls[at] = 0; if (s.wallInner) s.wallInner[at] = [0, 0, 0]; s.resources = gain(s.resources, refund); return s; });
    setConfirmDemolish(false); setWallSel(null);
    toast(`Bastión ${at + 1} demolido · reembolso parcial: ${costText(refund)}`);
  };
  const recruit = (u: UnitDef, n: number) => {
    const lock = trainLock(st, u);
    if (lock) return toast(lock, true);
    const cost = scaleCost(u.cost, n);
    if (!canPay(st.resources, cost)) return toast(`Recursos insuficientes para ${n}× ${u.name}: ${costText(cost)}`, true);
    const perMs = effUnit(st, civ, u).train * 1000;
    setState(s => { s.resources = pay(s.resources, cost); enqueueTrain(s, u.id, n, perMs, cost); return s; });
    toast(`Entrenando ${n}× ${u.name} · ${(perMs / 1000).toFixed(1)}s por unidad (cola en Legiones)`);
  };
  const developGlobal = (r: typeof RESEARCH[number]) => {
    const queued = (st.researchQueue ?? []).filter(j => j.kind === "global" && j.path === r.id).length;
    const target = resOf(st, r.id) + queued + 1;
    if (target > 10) return toast(`${r.name} ya está al máximo (10).`, true);
    const castleCap = Math.min(10, castleLevel(st) + 2);
    if (target > castleCap) return toast(`El Edificio Principal nivel ${castleLevel(st)} pone el tope de investigación en ${castleCap}.`, true);
    const reqLvl = r.id === "muro" ? Math.ceil(target / 2) : target;
    const bl = bLevel(st, r.building);
    if (bl < reqLvl) return toast(`Requisito: ${BUILDINGS[r.building].name} nivel ${reqLvl} (tienes ${bl || "sin construir"}).`, true);
    const cost = researchCost(target);
    if (!canPay(st.resources, cost)) return toast(`Recursos insuficientes: ${costText(cost)}`, true);
    let secs = 30 + target * 25;
    secs = Math.round(secs * Math.pow(0.94, innerSum(st, "academy", 0)) * buffTimeMult(st, "investigacion"));
    if (r.id === "filos") secs = Math.round(secs * Math.pow(0.94, innerSum(st, "forge", 1)));
    if (r.id === "corazas") secs = Math.round(secs * Math.pow(0.94, innerSum(st, "armory", 1)));
    setState(s => { s.resources = pay(s.resources, cost); enqueueResearch(s, { kind: "global", path: r.id, level: target, label: `${r.icon} ${r.name}` }, secs * 1000); return s; });
    toast(`Investigando ${r.name} nivel ${target} · ${fmtTime(secs)}`);
  };

  const claimPetition = (p: Petition) => {
    const prog = petitionProgress(st, p);
    if (!prog.done) return toast(`Aún no: ${p.reqLabel} (${prog.label})`, true);
    setState(s => {
      const cur = (s.petitions ?? []).find(x => x.id === p.id);
      if (!cur) return s;
      if (cur.reqKind === "entregar") s.resources = pay(s.resources, cur.res ?? {});
      applyPetitionBuff(s, cur);
      s.happiness = Math.min(100, (s.happiness ?? 65) + cur.happy);
      s.petitions = (s.petitions ?? []).filter(x => x.id !== cur.id);
      s.petitionNextAt = Date.now() + 20000;
      s.reports.unshift({ id: `r${Date.now()}pet`, at: Date.now(), title: `💬 Petición cumplida: ${cur.title}`, body: `${cur.name} (${cur.role}, ${cur.district}) está feliz (+${cur.happy} felicidad). Buff activo: ${cur.buffIcon} ${cur.buffName}, ${cur.buffPct > 0 ? "+" : ""}${cur.buffPct}% ${BUFF_KIND_LABEL[cur.buffKind]} durante ${cur.buffMin} min.`, kind: "victoria" });
      return s;
    });
    toast(`${p.buffIcon} ¡${p.title} cumplida! Buff: ${p.buffPct > 0 ? "+" : ""}${p.buffPct}% ${BUFF_KIND_LABEL[p.buffKind]} durante ${p.buffMin} min · felicidad +${p.happy}`);
  };
  const rejectPetition = (p: Petition) => {
    setState(s => {
      s.petitions = (s.petitions ?? []).filter(x => x.id !== p.id);
      s.happiness = Math.max(0, (s.happiness ?? 65) - 3);
      s.petitionNextAt = Date.now() + 20000;
      s.reports.unshift({ id: `r${Date.now()}rej`, at: Date.now(), title: `💬 Petición rechazada: ${p.title}`, body: `${p.name} (${p.role}) se marcha cabizbajo. La felicidad baja un poco (−3).`, kind: "alerta", cat: "Ciudadanos" });
      return s;
    });
    toast(`Petición rechazada: ${p.title} · felicidad −3`);
  };
  const postponePetition = (p: Petition) => {
    setState(s => {
      const cur = (s.petitions ?? []).find(x => x.id === p.id);
      if (cur) { cur.postponedUntil = Date.now() + 5 * 60 * 1000; cur.expiresAt = Math.max(cur.expiresAt, cur.postponedUntil + 10 * 60 * 1000); }
      return s;
    });
    toast(`⏸️ «${p.title}» pospuesta unas horas de juego, sin castigo.`);
  };
  const adoptCats = (n: number) => {
    const sal = saludOf(st); const cap = catCapacity(st);
    const room = cap - sal.gatos;
    if (room <= 0) return toast(bLevel(st, "gateria") ? `La Gatería está llena (${sal.gatos}/${cap}): súbela de nivel o desarrolla el Tejado de Siesta.` : `Sin Gatería solo caben 3 gatos callejeros (${sal.gatos}/3): construye la Gatería de Cazadores.`, true);
    const take = Math.min(n, room);
    const cost = { gold: 30 * take, food: 20 * take };
    if (!canPay(st.resources, cost)) return toast(`Adoptar ${take} gato${take > 1 ? "s" : ""} cuesta ${costText(cost)} y no te llega.`, true);
    setState(s => { s.resources = pay(s.resources, cost); ensureSalud(s).gatos += take; return s; });
    toast(`🐱 ${take} gato${take > 1 ? "s cazadores adoptados" : " cazador adoptado"} (${sal.gatos + take}/${cap}): a por las ratas.`);
  };
  const setRation = (r: RacionId) => {
    const def = RACIONES.find(x => x.id === r)!;
    setState(s => { ensureSalud(s).racion = r; return s; });
    toast(`${def.icon} Ración cambiada a ${def.name}: consumo ${(rationFoodPerSec(st, def) * 3600).toFixed(0)} comida/h, felicidad ${def.happy >= 0 ? "+" : ""}${def.happy}.`);
  };
  const goBuilding = (type: string) => {
    setSaludOpen(false);
    const idx = st.spots.findIndex(s2 => s2?.type === type);
    if (idx >= 0) { openSpot(idx); setTab("subir"); flyToRef.current?.(parcelOf(idx).x, parcelOf(idx).y); return toast(`${BUILDINGS[type].icon} ${BUILDINGS[type].name} nivel ${st.spots[idx]!.level}: aquí puedes subirlo.`); }
    const empty = st.spots.findIndex((s2, i) => i > 0 && !s2 && !jobAtSpot(i));
    if (empty > 0) { setCat(BUILDINGS[type].cat); openSpot(empty); flyToRef.current?.(parcelOf(empty).x, parcelOf(empty).y); return toast(`🏗️ Construye ${BUILDINGS[type].name} en este slot libre (categoría ${BUILDINGS[type].cat}).`); }
    toast("No queda ningún slot libre: guarda o demuele un edificio en Personalizar.", true);
  };
  const goPetition = (p: Petition) => {
    setVocesOpen(false);
    if (p.reqKind === "entrenar" || p.reqKind === "investigar") { go("legiones"); return toast(p.reqKind === "entrenar" ? "⚔️ Entrena aquí las unidades que pide la ciudad." : "🔬 Investiga aquí: forja, mejoras de unidad o ramas globales."); }
    if (p.reqKind === "suministro") { go("fortalezas"); return toast("🐪 Envía un suministro con caravanas desde aquí o desde el Mapa."); }
    if ((p.reqKind === "edificio" || p.reqKind === "interna") && p.building) {
      const idx = st.spots.findIndex(s2 => s2?.type === p.building);
      if (idx >= 0) { openSpot(idx); setTab(p.reqKind === "interna" ? "internas" : "subir"); flyToRef.current?.(parcelOf(idx).x, parcelOf(idx).y); return toast(`🏗️ ${BUILDINGS[p.building].name}: ${p.reqLabel}`); }
      const empty = st.spots.findIndex((s2, i) => i > 0 && !s2);
      if (empty > 0) { openSpot(empty); flyToRef.current?.(parcelOf(empty).x, parcelOf(empty).y); return toast(`🏗️ Construye ${BUILDINGS[p.building].name} en este slot libre.`); }
    }
    toast(p.reqLabel);
  };

  const nextStep = nextRouteStep(st);
  const goStep = (s: RouteStep) => {
    setRouteOpen(false);
    if (s.type === "fundar") { go("mapa"); return toast("👑 Funda tu segunda fortaleza: elige un bloque vacío o liberado y usa la misión Fundar."); }
    if (s.type === "bastion") { const i = st.walls.findIndex(w => w < s.target); const wi = i < 0 ? 0 : i; handleWall(wi); flyToRef.current?.(BASTION_POS[wi][0], BASTION_POS[wi][1]); return toast("🧱 Aquí va tu Bastión: revisa su leyenda y constrúyelo."); }
    const idx = st.spots.findIndex(b => b?.type === s.type);
    if (idx >= 0) { openSpot(idx); setTab("subir"); flyToRef.current?.(parcelOf(idx).x, parcelOf(idx).y); return toast(`⬆️ Sube ${BUILDINGS[s.type].name} a nivel ${s.target}: ${s.why}`); }
    const empty = st.spots.findIndex((b, i) => i > 0 && !b && !jobAtSpot(i));
    if (empty > 0) { openSpot(empty); flyToRef.current?.(parcelOf(empty).x, parcelOf(empty).y); return toast(`🏗️ Construye ${BUILDINGS[s.type].name} aquí: aparece primero como «Recomendado ahora».`); }
    toast("No queda ningún slot libre: guarda o demuele un edificio en Personalizar.", true);
  };
  /* ===== Vista fija y completa: sin zoom ni arrastre de cámara.
     El escenario 4:3 se dimensiona al máximo que cabe en ancho y alto,
     centrado y sin recortar muralla, río ni torres. ===== */
  const fitZ = () => { const { w, h } = viewSizeRef.current; return Math.min(w / CITY_W, h / CITY_H); };
  const applyCam = () => { const n = { x: CITY_W / 2, y: CITY_H / 2, z: fitZ() }; camRef.current = n; setCam(n); return n; };
  /* Ir a un edificio ya no mueve la cámara: la ciudad entera está a la vista */
  flyToRef.current = () => {};
  useEffect(() => {
    const el = viewportRef.current; if (!el) return;
    const ro = new ResizeObserver(() => {
      const r = el.getBoundingClientRect();
      if (r.width < 10) return;
      viewSizeRef.current = { w: r.width, h: r.height };
      setViewSize({ w: r.width, h: r.height });
      /* Siempre la ciudad completa, lo más grande posible sin recortar */
      applyCam();
    });
    ro.observe(el);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [pantallaCompleta, setPantallaCompleta] = useState(false);
  useEffect(() => {
    const onFs = () => setPantallaCompleta(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);
  const togglePantallaCompleta = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await viewportRef.current?.requestFullscreen();
    } catch { toast("La pantalla completa no está disponible aquí; la ciudad ya ocupa toda la web.", true); }
  };
  const pointersRef = useRef(new Map<number, { x: number; y: number }>());
  const gestureRef = useRef<null | {
    mode: "pan" | "pinch" | "building"; sx: number; sy: number; cam: { x: number; y: number; z: number };
    moved: boolean; slot: number | null; wall: number | null;
    lx: number; ly: number; lt: number; vx: number; vy: number;
    pinchDist: number; pinchMid: { x: number; y: number };
  }>(null);
  const worldAt = (clientX: number, clientY: number) => {
    const r = viewportRef.current!.getBoundingClientRect();
    const c = camRef.current;
    return { x: c.x + (clientX - r.left - r.width / 2) / c.z, y: c.y + (clientY - r.top - r.height / 2) / c.z, r };
  };
  const nearestSlot = (wx: number, wy: number) => {
    let best: number | null = null, bd = 115;
    for (let i = 1; i < 25; i++) { const p = parcelOf(i); const d = Math.hypot(p.x - wx, p.y - wy); if (d < bd) { bd = d; best = i; } }
    return best;
  };
  const dropBuilding = (from: number, to: number) => {
    if (to === from) return;
    if (jobAtSpot(to) || jobAtSpot(from)) return toast("Hay una obra en curso en uno de esos slots; espera a que termine.", true);
    const swapped = !!st.spots[to];
    setState(s => { const tmp = s.spots[from]; s.spots[from] = s.spots[to]; s.spots[to] = tmp; return s; });
    setMoving(null); openSpot(to);
    toast(swapped ? "Edificios intercambiados de parcela." : "Edificio movido a su nueva parcela.");
  };
  /* Sin gestos de cámara: solo toque en edificio/slot y, en Personalizar,
     arrastrar el edificio a otra parcela. */
  const onCamPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest("[data-nopan]")) return;
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* sin captura */ }
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const slotEl = (e.target as HTMLElement).closest("[data-slot]") as HTMLElement | null;
    const wallEl = (e.target as HTMLElement).closest("[data-wall]") as HTMLElement | null;
    const slot = slotEl ? Number(slotEl.dataset.slot) : null;
    const wall = wallEl ? Number(wallEl.dataset.wall) : null;
    const dragBuilding = personalizar && slot !== null && slot !== 0 && !!st.spots[slot] && traySel === null && moving === null;
    gestureRef.current = {
      mode: dragBuilding ? "building" : "pan", sx: e.clientX, sy: e.clientY, cam: { ...camRef.current },
      moved: false, slot, wall, lx: e.clientX, ly: e.clientY, lt: performance.now(), vx: 0, vy: 0,
      pinchDist: 0, pinchMid: { x: 0, y: 0 },
    };
  };
  const onCamPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const g = gestureRef.current;
    if (!pointersRef.current.has(e.pointerId)) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (!g) return;
    const dx = e.clientX - g.sx, dy = e.clientY - g.sy;
    if (!g.moved && Math.hypot(dx, dy) > 7) {
      g.moved = true;
      if (g.mode === "building" && g.slot !== null) setMoving(g.slot);
    }
    if (!g.moved) return;
    const t = performance.now(), dt = Math.max(1, t - g.lt);
    g.vx = ((e.clientX - g.lx) / dt) * 16; g.vy = ((e.clientY - g.ly) / dt) * 16;
    g.lx = e.clientX; g.ly = e.clientY; g.lt = t;
    if (g.mode === "building" && g.slot !== null) {
      const w = worldAt(e.clientX, e.clientY);
      setDragGhost({ type: st.spots[g.slot]?.type ?? "castle", x: w.x, y: w.y });
      setHoverSlot(nearestSlot(w.x, w.y));
    }
    /* Arrastrar el fondo no mueve nada: la vista es fija y completa */
  };
  const onCamPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const g = gestureRef.current;
    pointersRef.current.delete(e.pointerId);
    if (!g) return;
    gestureRef.current = null;
    if (!g.moved) {
      if (g.slot !== null) handleSpot(g.slot);
      else if (g.wall !== null) handleWall(g.wall);
      return;
    }
    if (g.mode === "building" && g.slot !== null) {
      const target = hoverSlot;
      setDragGhost(null); setHoverSlot(null);
      if (target !== null && target !== g.slot) dropBuilding(g.slot, target);
      else { setMoving(null); toast("Movimiento cancelado: suelta sobre otra parcela para mover o intercambiar."); }
      return;
    }
  };
  const selB = sel !== null ? st.spots[sel] : null;
  const recruitCats: Record<string, string[]> = { barracks: ["Infantería ligera", "Infantería pesada", "Fundadora"], archery: ["Tiradora"], stable: ["Caballería rápida", "Caballería pesada"], siegeworks: ["Asedio"], market: ["Caravana"] };
  const researchOf: Record<string, string[]> = { forge: ["filos"], armory: ["corazas"], academy: ["ritmo", "adiestramiento"], siegeworks: ["quebranto"], stable: ["herradura"], archery: ["ojo"], castle: ["muro"] };
  const guide: { label: string; done: boolean }[] = [
    { label: "Construye una Granja o un Molino de Trigo en un slot libre", done: bLevel(st, "farm") > 0 || bLevel(st, "molino") > 0 },
    { label: "Construye un Aserradero", done: bLevel(st, "wood") > 0 },
    { label: "Construye una Cantera", done: bLevel(st, "cantera") > 0 },
    { label: "Construye un Cuartel para entrenar infantería", done: bLevel(st, "barracks") > 0 },
    { label: "Construye una Herrería para investigar armas", done: bLevel(st, "forge") > 0 },
    { label: "Levanta tu primer Bastión en la muralla", done: st.walls.some(w => w > 0) },
  ];
  const showGuide = buildingCount(st) < 7;

  const innerCards = (type: string, levels: number[], onStart: (idx: number) => void, buildingLvl: number) => (
    <div className="space-y-2">
      {INNER[type].map((inn, idx) => {
        const lvl = levels[idx];
        const queued = queue.filter(j => j.innerIdx === idx && j.type === type && (type === "bastion" ? j.wall === wallSel : j.spot === sel)).length;
        const target = lvl + queued + 1;
        const cost = type === "bastion" ? { clay: 140 * target, wood: 90 * target, iron: 80 * target, gold: 25 * target } : innerCost(type, target);
        return (
          <div key={inn.name} className="glass-soft rounded-2xl p-3">
            <div className="flex flex-wrap items-center gap-2">
              <b className="flex-1">{inn.name}</b>
              <span className="tracking-widest text-[var(--gold2)]">{"●".repeat(lvl)}{"○".repeat(5 - lvl)}</span>
              <span className="text-sm font-bold">Nv.{lvl}/5{queued ? ` (+${queued} en obra)` : ""}</span>
            </div>
            <p className="mt-1 text-sm text-[var(--muted)]">{inn.effect}. {lvl > 0 ? "Ya está aplicada a tu ciudad." : "Aún sin desarrollar."}</p>
            {target <= 5 ? <>
              <p className={`text-sm font-bold ${buildingLvl >= target ? "text-green-300" : "text-orange-300"}`}>{buildingLvl >= target ? "Requisito cumplido" : `Requiere el edificio a nivel ${target} (ahora ${buildingLvl})`} · {costText(cost)} · {fmtTime(type === "bastion" ? 20 + target * 10 : Math.max(6, Math.round(buildSecs(st, type, target) * 0.8)))}</p>
              <button className={`${btnBlood} mt-2 w-full rounded-full`} onClick={() => onStart(idx)}>Desarrollar {inn.name} a nivel {target}</button>
            </> : <p className="mt-1 font-extrabold text-green-300">Nivel máximo</p>}
          </div>);
      })}
    </div>
  );

  const fichaTabs = (
    <div className="glass mt-3 flex flex-wrap rounded-full p-1" role="tablist" aria-label="Ficha del edificio">
      {([["resumen", "Resumen"], ["subir", "Subir nivel"], ["internas", "Mejoras internas"], ["funcion", "Función"]] as const).map(([id, label]) => (
        <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
          className={`rounded-full px-3 py-1.5 text-xs font-extrabold sm:text-sm ${tab === id ? "bg-[var(--gold)] text-black" : "text-[var(--muted)]"}`}>{label}</button>
      ))}
    </div>
  );

  let inspector: React.ReactNode;
  if (wallSel !== null) {
    const lvl = st.walls[wallSel];
    inspector = (
      <div className="glass sheet-up rounded-3xl p-4">
        <div className="flex items-start justify-between gap-2">
          <h2 className="font-display text-lg font-extrabold">Bastión {wallSel + 1}{lvl > 0 ? ` · Nivel ${lvl}` : " · slot de muralla libre"}</h2>
          <button aria-label="Cerrar ficha" className="glass-soft rounded-full px-2.5 py-1 font-bold" onClick={() => setWallSel(null)}>✕</button>
        </div>
        {lvl === 0 ? <>
          <img src={imgBastion} alt="Bastión: torre de muralla de piedra" className="mx-auto mt-2 h-36 w-auto object-contain drop-shadow-[0_18px_24px_rgba(0,0,0,.55)]" />
          <p className="mt-2 text-sm text-[var(--muted)]">Torre de muralla: +120 de defensa de ciudad por nivel, con sus propias mejoras internas. Los 8 slots de muralla empiezan vacíos: levanta los bastiones que quieras.</p>
          <p className="mt-1 text-sm font-bold text-[var(--gold2)]">{costText(wallCost(0))} · {fmtTime(30)}</p>
          <button className={`${btnBlood} mt-3 w-full rounded-full py-3`} onClick={startWall}>Construir Bastión aquí</button>
        </> : <>
          <img src={imgBastion} alt="Bastión: torre de muralla de piedra" className="mx-auto mt-2 h-36 w-auto object-contain drop-shadow-[0_18px_24px_rgba(0,0,0,.55)]" />
          {fichaTabs}
          {tab === "resumen" && <div className="mt-3 space-y-1 text-sm">
            <p><b>Ahora:</b> {buildingEffect("bastion", lvl)}</p>
            <p>Defensa total de la ciudad: <b className="text-[var(--gold2)]">{fmt(defensePower(st, civ))}</b></p>
            <p className="text-[var(--muted)]">Mejoras internas: {INNER.bastion.map((inn, i) => `${inn.name} ${wallInnerOf(st, wallSel)[i]}/5`).join(" · ")}</p>
          </div>}
          {tab === "subir" && <div className="mt-3 text-sm">
            <p><b>Nivel {lvl}:</b> {buildingEffect("bastion", lvl)}</p>
            <p className="mt-1"><b>Nivel {lvl + 1}:</b> {buildingEffect("bastion", lvl + 1)}</p>
            <p className="mt-1 font-bold text-[var(--gold2)]">{costText(wallCost(lvl))} · {fmtTime(25 + lvl * 15)}</p>
            <button className={`${btnGold} mt-3 w-full rounded-full py-3`} onClick={startWall}>Mejorar a nivel {lvl + 1}</button>
          </div>}
          {tab === "internas" && <div className="mt-3">{innerCards("bastion", wallInnerOf(st, wallSel), startWallInner, lvl)}</div>}
          {tab === "funcion" && <p className="mt-3 text-sm text-[var(--muted)]">Este bastión guarda la muralla: suma su defensa a la de tropas, Edificio Principal y mejoras internas. Defensa actual de la ciudad: <b className="text-white">{fmt(defensePower(st, civ))}</b>.</p>}
          {personalizar && <div className="mt-4 border-t border-white/10 pt-3">
            {confirmDemolish
              ? <div className="flex flex-wrap gap-2"><span className="w-full text-sm font-bold">¿Demoler este bastión? Reembolso parcial.</span>
                  <button className={btnBlood} onClick={demolishWall}>Sí, demoler</button>
                  <button className={btnGhost} onClick={() => setConfirmDemolish(false)}>Cancelar</button></div>
              : <button className={btnGhost} onClick={() => setConfirmDemolish(true)}>Demoler bastión</button>}
          </div>}
        </>}
      </div>
    );
  } else if (sel !== null && !selB) {
    inspector = (
      <div className="glass sheet-up rounded-3xl p-4">
        <div className="flex items-start justify-between gap-2">
          <h2 className="font-display text-lg font-extrabold">Slot {sel} libre · construir aquí</h2>
          <button aria-label="Cerrar menú de construcción" className="glass-soft rounded-full px-2.5 py-1 font-bold" onClick={() => setSel(null)}>✕</button>
        </div>
        <p className="mt-1 text-sm text-[var(--muted)]">Todos los slots están libres desde el inicio: pon cada edificio donde quieras, también repetidos de producción.</p>
        {tray.length > 0 && <div className="mt-3">
          <h3 className="text-sm font-extrabold">Bandeja de estructuras (colocar gratis)</h3>
          <div className="mt-1.5 flex flex-wrap gap-2">
            {tray.map((item, i) => (
              <button key={i} className="glass-soft flex items-center gap-2 rounded-2xl p-2 text-left" onClick={() => {
                const at = sel;
                setState(s => { const it = (s.tray ?? [])[i]; if (!it) return s; s.tray!.splice(i, 1); s.spots[at] = it; return s; });
                toast(`${BUILDINGS[item.type].name} colocado gratis desde la bandeja.`);
              }}>
                <img src={BUILDING_IMG[item.type]} alt={BUILDINGS[item.type].name} className="h-10 w-10 object-contain" />
                <span className="text-sm font-bold">{BUILDINGS[item.type].name} · Nv.{item.level}</span>
              </button>))}
          </div>
        </div>}
        <div className="glass mt-3 flex flex-wrap rounded-full p-1" role="tablist" aria-label="Categorías de construcción">
          {BUILD_CATS.map(c => <button key={c} role="tab" aria-selected={cat === c} onClick={() => setCat(c)}
            className={`rounded-full px-3 py-1.5 text-xs font-extrabold sm:text-sm ${cat === c ? "bg-[var(--gold)] text-black" : "text-[var(--muted)]"}`}>{c}</button>)}
        </div>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {Object.entries(BUILDINGS).filter(([k, b]) => k !== "castle" && b.cat === cat).map(([k, b]) => {
            const exists = b.unique && typeExists(k);
            const reqFail = k === "siegeworks" && castleLevel(st) < 2;
            return (
              <article key={k} className="glass-soft flex flex-col rounded-2xl p-3">
                <img src={BUILDING_IMG[k]} alt={b.name} className="mx-auto h-24 w-auto object-contain drop-shadow-[0_14px_18px_rgba(0,0,0,.5)]" />
                <h3 className="mt-1 font-display font-extrabold">{b.name}{b.unique ? " · único" : " · repetible"}</h3>
                <p className="text-xs text-[var(--muted)]">{b.desc}</p>
                <p className="mt-1 text-xs"><b>Al nivel 1:</b> {buildingEffect(k, 1)}</p>
                <div className="mt-1.5"><BuildingLegend type={k} compact /></div>
                {missingDeps(st, k, 1).length > 0 && <p className="mt-1 text-xs font-bold text-orange-300">🔒 Te falta: {depText(st, k, 1)}</p>}
                {b.req && <p className={`text-xs font-bold ${reqFail ? "text-orange-300" : "text-green-300"}`}>Requisito: {b.req}</p>}
                <p className="mt-1 text-xs font-bold text-[var(--gold2)]">{costText(b.cost)} · {fmtTime(buildSecs(st, k, 1))}</p>
                <button disabled={!!exists} className={`${btnBlood} mt-auto w-full rounded-full pt-2`} onClick={() => startBuild(k)}>
                  {exists ? "Ya construido (único)" : "Construir aquí"}</button>
              </article>);
          })}
        </div>
      </div>
    );
  } else if (sel !== null && selB) {
    const def = BUILDINGS[selB.type];
    inspector = (
      <div className="glass sheet-up rounded-3xl p-4">
        <div className="flex items-start justify-between gap-2">
          <h2 className="font-display text-lg font-extrabold">{def.name} · Nivel {selB.level}</h2>
          <button aria-label="Cerrar ficha" className="glass-soft rounded-full px-2.5 py-1 font-bold" onClick={() => setSel(null)}>✕</button>
        </div>
        <img src={BUILDING_IMG[selB.type]} alt={def.name} className="mx-auto mt-1 h-40 w-auto object-contain drop-shadow-[0_18px_24px_rgba(0,0,0,.55)]" />
        {fichaTabs}
        {tab === "resumen" && <div className="mt-3 space-y-1.5 text-sm">
          <p className="text-[var(--muted)]">{def.desc}</p>
          <BuildingLegend type={selB.type} compact />
          <p><b>Efecto actual exacto:</b> {buildingEffect(selB.type, selB.level)}</p>
          <p>Producción total de la ciudad: {RES_META.map(m => `${m.icon} +${prod[m.k].toFixed(2)}/s`).join(" · ")}</p>
          <p>Defensa de la ciudad <b className="text-[var(--gold2)]">{fmt(defensePower(st, civ))}</b> · Capacidad <b className="text-[var(--gold2)]">{fmt(storageCap(st))}</b> · Comida neta <b className={netFood < 0 ? "text-red-300" : "text-green-300"}>{netFood >= 0 ? "+" : ""}{netFood.toFixed(2)}/s</b></p>
          <p className="text-[var(--muted)]">Mejoras internas: {(INNER[selB.type] ?? []).map((inn, i) => `${inn.name} ${innerOf(selB)[i]}/5`).join(" · ")}</p>
        </div>}
        {tab === "subir" && <div className="mt-3 text-sm">
          <p><b>Nivel {selB.level}:</b> {buildingEffect(selB.type, selB.level)}</p>
          <p className="mt-1"><b>Nivel {selB.level + 1}:</b> {buildingEffect(selB.type, selB.level + 1)}</p>
          <p className="mt-1 text-[var(--muted)]">Al subir, el edificio crece en su slot y desbloquea niveles más altos de sus mejoras internas.</p>
          <p className="mt-1 font-bold text-[var(--gold2)]">{costText(upgradeCostOf(selB.type, selB.level))} · {fmtTime(buildSecs(st, selB.type, selB.level + 1))}</p>
          <button className={`${btnGold} mt-3 w-full rounded-full py-3`} onClick={startUpgrade}>Mejorar a nivel {selB.level + 1}</button>
        </div>}
        {tab === "internas" && <div className="mt-3">{innerCards(selB.type, innerOf(selB), startInner, selB.level)}</div>}
        {tab === "funcion" && <div className="mt-3 space-y-3">
          {recruitCats[selB.type] && <div className="space-y-2">
            <h3 className="font-bold">Entrenar aquí ({civ.name})</h3>
            {civ.units.filter(u => recruitCats[selB.type].includes(u.cat)).map(u => (
              <div key={u.id} className="glass-soft flex flex-wrap items-center gap-2 rounded-2xl p-2.5 text-sm">
                <span className="min-w-0 flex-1"><b>{u.icon} {u.name}</b> <span className="text-[var(--muted)]">ataque {effUnit(st, civ, u).atk} · defensa {effUnit(st, civ, u).def} · tienes {st.troops[u.id] ?? 0}</span>
                  <span className="block text-xs text-[var(--gold2)]">{costText(u.cost)} / unidad · {effUnit(st, civ, u).train}s{trainLock(st, u) ? ` · ${trainLock(st, u)}` : ""}</span></span>
                {[1, 5, 10].map(n => <button key={n} className={`${btnGhost} rounded-full`} onClick={() => recruit(u, n)}>+{n}</button>)}
              </div>))}
          </div>}
          {(researchOf[selB.type] ?? []).length > 0 && <div className="space-y-2">
            <h3 className="font-bold">Investigar aquí</h3>
            {RESEARCH.filter(r => researchOf[selB.type].includes(r.id)).map(r => (
              <div key={r.id} className="glass-soft rounded-2xl p-3 text-sm">
                <b>{r.icon} {r.name} · nivel {resOf(st, r.id)}/10</b>
                <p className="text-[var(--muted)]">{r.effect}. Siguiente: {costText(researchCost(resOf(st, r.id) + 1))}</p>
                <button className={`${btnBlood} mt-2 w-full rounded-full`} onClick={() => developGlobal(r)}>Investigar nivel {resOf(st, r.id) + 1}</button>
              </div>))}
            {(selB.type === "forge" || selB.type === "armory" || selB.type === "academy") &&
              <button className={`${btnGhost} w-full rounded-full`} onClick={() => go("legiones")}>Mejoras de Arma, Armadura y Disciplina por unidad en Legiones</button>}
          </div>}
          {selB.type === "market" && <div className="text-sm">
            <p>Intercambio actual: 100 → {80 + innerSum(st, "market", 2) * 5} recursos (Gremio de Vías).</p>
            <button className={`${btnBlood} mt-2 w-full rounded-full py-2.5`} onClick={() => go("mercado")}>Abrir el Mercado</button>
          </div>}
          {selB.type === "hospital" && <div className="text-sm">
            <p>Población {fmt(poblacionOf(st))}, tu hospital cubre {fmt(hospitalCoverage(st))}: necesitas nivel {hospitalNeededLevel(st)} para abastecer toda la ciudad.</p>
            <p className="mt-1">Camas {Math.min(Math.round(saludOf(st).enfermos), hospitalBeds(st))} ocupadas de {hospitalBeds(st)} · 🤧 {fmt(saludOf(st).enfermos)} enfermos. Con cama se curan rápido; sin cama, lento y baja la felicidad.</p>
            <button className={`${btnBlood} mt-2 w-full rounded-full py-2.5`} onClick={() => setSaludOpen(true)}>🏥 Abrir Salud y Ánimo</button>
          </div>}
          {selB.type === "gateria" && <div className="text-sm">
            <p>🐱 Gatos cazadores {saludOf(st).gatos}/{catCapacity(st)} · 🐀 infestación de ratas {Math.round(saludOf(st).ratas)}/100. Cada gato reduce la infestación que roe tu comida.</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <button className={`${btnGold} rounded-full`} onClick={() => adoptCats(1)}>🐱 Adoptar 1 gato · 🪙30 🌾20</button>
              <button className={`${btnGold} rounded-full`} onClick={() => adoptCats(5)}>🐱 Adoptar 5 gatos</button>
            </div>
          </div>}
          {selB.type === "iglesia" && <div className="text-sm">
            <p>⛪ Fe {feOf(st)}/100 · felicidad +{selB.level * 4} · moral defensiva +{selB.level * 2}%. Su consuelo reduce el golpe de ratas y gripe sobre la felicidad.</p>
            <button className={`${btnBlood} mt-2 w-full rounded-full py-2.5`} onClick={() => setSaludOpen(true)}>😊 Ver felicidad por fuentes</button>
          </div>}
          {selB.type === "cerveceria" && <div className="text-sm">
            <p>🍺 Bodega: {fmt(saludOf(st).cerveza)} de cerveza · produce {beerProduction(st).toFixed(2)}/s convirtiendo comida · la población consume {beerConsumption(st).toFixed(2)}/s.</p>
            <p className="mt-1 text-[var(--muted)]">Con cerveza suben felicidad y moral; si la bodega se vacía baja el ánimo, y si rebosa demasiado hay borrachera leve (−4% producción).</p>
            <button className={`${btnBlood} mt-2 w-full rounded-full py-2.5`} onClick={() => setSaludOpen(true)}>🍺 Abrir Salud y Ánimo</button>
          </div>}
          {!recruitCats[selB.type] && !(researchOf[selB.type] ?? []).length && !["market", "hospital", "gateria", "iglesia", "cerveceria"].includes(selB.type) &&
            <p className="text-sm text-[var(--muted)]">Este edificio trabaja solo: {buildingEffect(selB.type, selB.level)}. Súbelo de nivel y desarrolla sus mejoras internas para producir más.</p>}
        </div>}
        {personalizar && sel !== 0 && <div className="mt-4 space-y-2 border-t border-white/10 pt-3">
          <p className="text-sm font-bold">Personalizar este edificio</p>
          <div className="flex flex-wrap gap-2">
            <button className={btnGhost} onClick={() => { setMoving(sel); toast(`Moviendo ${def.name}: toca un slot vacío u otro edificio en la escena.`); }}>Mover / intercambiar</button>
            <button className={btnGhost} onClick={storeBuilding}>Guardar en la bandeja</button>
            {confirmDemolish
              ? <><span className="w-full text-sm font-bold">¿Demoler {def.name} nivel {selB.level}? Reembolso parcial: {costText(scaleCost(def.cost, selB.level * 0.3))}</span>
                  <button className={btnBlood} onClick={demolish}>Sí, demoler</button>
                  <button className={btnGhost} onClick={() => setConfirmDemolish(false)}>Cancelar</button></>
              : <button className={btnGhost} onClick={() => setConfirmDemolish(true)}>Demoler</button>}
          </div>
        </div>}
      </div>
    );
  } else {
    inspector = (
      <div className="glass rounded-3xl p-5">
        <h2 className="font-display text-lg font-extrabold">Tu ciudad, a tu manera</h2>
        <p className="mt-2 text-sm text-[var(--muted)]">Solo el Edificio Principal viene puesto. Toca cualquier slot libre para construir ahí lo que quieras, y toca un edificio para abrir su ficha con nivel, mejoras internas y función. Con Personalizar puedes mover, intercambiar, guardar en la bandeja o demoler.</p>
        <div className="mt-3 grid grid-cols-2 gap-1.5 text-sm">
          <span className="glass-soft rounded-xl px-2.5 py-2">Edificios {buildingCount(st)}/25</span>
          <span className="glass-soft rounded-xl px-2.5 py-2">Bastiones {st.walls.filter(w => w > 0).length}/8</span>
          <span className="glass-soft rounded-xl px-2.5 py-2">Defensa {fmt(defensePower(st, civ))}</span>
          <span className="glass-soft rounded-xl px-2.5 py-2">Capacidad {fmt(storageCap(st))}</span>
        </div>
        <h3 className="mt-4 font-bold">Guarnición ({civ.name}) · {troopCount(st)}</h3>
        <div className="mt-2 grid grid-cols-2 gap-1.5 text-sm">
          {civ.units.map(u => <span key={u.id} className="glass-soft rounded-xl px-2 py-1.5">{u.icon} {u.name}: <b>{st.troops[u.id] ?? 0}</b></span>)}
        </div>
      </div>
    );
  }

  const hasInspector = sel !== null || wallSel !== null;
  return (
    <div className="rise flex flex-col">
      {/* La ciudad primero, a toda la web; el resto de paneles va debajo (order-2) */}
      <div className="order-2 mx-auto w-full max-w-7xl px-3 pt-3">
      <WorldSwitcher active="capital" go={go} />
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-1.5 text-xs font-extrabold sm:text-sm">
          <span className="glass rounded-full px-3 py-1.5">Edificios {buildingCount(st)}/25 · slots libres {25 - buildingCount(st)}</span>
          <span className={`glass rounded-full px-3 py-1.5 ${netFood < 0 ? "text-red-300" : "text-green-300"}`}>Comida neta {netFood >= 0 ? "+" : ""}{(netFood * 3600).toFixed(0)}/h</span>
          <span className="glass rounded-full px-3 py-1.5">Defensa {fmt(defensePower(st, civ))}</span>
          <span className="glass rounded-full px-3 py-1.5">Capacidad {fmt(storageCap(st))}</span>
          <span className="glass rounded-full px-3 py-1.5">Poder {fmt(me.power)}</span>
          <span className="glass rounded-full px-3 py-1.5">👥 Población {fmt(poblacionOf(st))}</span>
          <span className={`glass rounded-full px-3 py-1.5 ${felicidad >= 70 ? "text-green-300" : felicidad < 40 ? "text-red-300" : ""}`}>😊 Felicidad {felicidad}/100 · producción {happinessMult(st) >= 1 ? "+" : ""}{Math.round((happinessMult(st) - 1) * 100)}%</span>
          <span className="glass rounded-full px-3 py-1.5">{season.season.icon} {season.season.name} · {season.season.effect} · cambia en {fmtTime(season.endsIn)}</span>
          <span className="glass rounded-full px-3 py-1.5">{era.icon} {era.name} · Edificio Principal Nv.{castleLevel(st)}</span>
        </div>
        <button aria-pressed={personalizar} onClick={() => { setPersonalizar(v => !v); setMoving(null); setTraySel(null); toast(personalizar ? "Modo Personalizar cerrado." : "Personalizar: toca un edificio y luego un slot vacío para moverlo, u otro edificio para intercambiarlos."); }}
          className={`ml-auto rounded-full px-4 py-2 text-sm font-extrabold ${personalizar ? "bg-[var(--gold)] text-black" : "glass"}`}>
          {personalizar ? "Terminar de personalizar" : "Personalizar ciudad"}</button>
      </div>
      <div className="mb-3 flex flex-wrap items-center gap-1.5 text-xs font-extrabold sm:text-sm" aria-label="Buffs activos">
        <span className="glass rounded-full px-3 py-1.5">{season.season.icon} {season.season.name}: {season.season.effect} · {fmtTime(season.endsIn)}</span>
        {buffsActivos.length === 0
          ? <span className="glass rounded-full px-3 py-1.5 text-[var(--muted)]">Sin buffs de ciudadanos: cumple peticiones en 💬 Voces de la Ciudad</span>
          : buffsActivos.map(b => (
            <span key={b.id} className="rounded-full bg-gradient-to-r from-[var(--gold)] to-[var(--ember)] px-3 py-1.5 text-black shadow">
              {b.icon} {b.name}: {b.pct > 0 ? "+" : ""}{b.pct}% {BUFF_KIND_LABEL[b.kind]} · {fmtTime((b.until - now) / 1000)}
            </span>))}
        <button className="ml-auto rounded-full bg-gradient-to-r from-emerald-500 to-teal-500 px-3.5 py-1.5 text-black shadow" onClick={() => setSaludOpen(true)}>
          🏥 Salud y Ánimo · 🤧 {fmt(saludOf(st).enfermos)} · 🐀 {Math.round(saludOf(st).ratas)}/100 · 🐱 {saludOf(st).gatos}/{catCapacity(st)} · {racionOf(st).icon} {racionOf(st).name}
        </button>
        <button className="glass rounded-full px-3 py-1.5" aria-pressed={ambiente} onClick={() => { setAmbiente(v => !v); toast(ambiente ? "Ambiente de estación desactivado." : "Ambiente de estación activado, muy sutil."); }}>{ambiente ? "🍂 Ambiente: sí" : "🍂 Ambiente: no"}</button>
      </div>
      {personalizar && <p className="mb-3 rounded-2xl bg-[var(--gold)] px-4 py-2.5 text-center text-sm font-extrabold text-black">
        {traySel !== null ? "Toca un slot libre para colocar el edificio de la bandeja." : moving !== null ? `Moviendo ${BUILDINGS[st.spots[moving]?.type ?? "castle"].name}: toca un slot vacío u otro edificio.` : "Toca un edificio para moverlo o intercambiarlo; en su ficha puedes guardarlo en la bandeja o demolerlo."}
      </p>}
      {st.resources.food <= 1 && netFood < 0 && <p className="mb-3 flex flex-wrap items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[var(--blood)] to-[var(--ember)] px-4 py-2.5 text-center text-sm font-extrabold text-white"><span>¡HAMBRUNA en {activeVillage?.name}! Esta ciudad subsiste con lo suyo: construye Granjas o un Molino, saquea comida o pide ayuda.</span><button className="rounded-full bg-white px-3 py-1 font-black text-[var(--blood)]" onClick={() => pedirAyuda(st.activeVillage)}>🐪 Pedir ayuda a otra ciudad</button></p>}
      {/* Siguiente paso vive como HUD plegable sobre la ciudad (abajo a la izquierda) */}
      {routeOpen && (
        <section className="glass fixed inset-x-2 bottom-20 top-[calc(var(--safe-area-inset-top)+140px)] z-50 overflow-y-auto rounded-3xl p-4 lg:bottom-3 lg:left-auto lg:right-3 lg:top-[calc(var(--safe-area-inset-top)+140px)] lg:w-[560px]" aria-label="Ruta de la Ciudad: árbol de dependencias">
          <div className="flex items-start justify-between gap-2">
            <h2 className="font-display text-lg font-extrabold">🗺️ Ruta de la Ciudad</h2>
            <button aria-label="Cerrar la Ruta de la Ciudad" className="glass-soft shrink-0 rounded-full px-2.5 py-1 font-bold" onClick={() => setRouteOpen(false)}>✕</button>
          </div>
          <p className="text-sm text-[var(--muted)]">Cada edificio depende del anterior. <span className="font-bold text-green-300">Verde: hecho</span> · <span className="font-bold text-[var(--gold2)]">Dorado: disponible ahora</span> · <span className="font-bold">Gris: bloqueado, con su requisito</span>. Toca un nodo para ver su leyenda.</p>
          {["Capítulo 1 · Supervivencia", "Capítulo 2 · Orden", "Capítulo 3 · Poder", "Capítulo 4 · Imperio"].map(ch => (
            <div key={ch} className="mt-4">
              <h3 className="font-display font-extrabold text-[var(--gold2)]">{ch}</h3>
              <div className="mt-2 flex flex-wrap items-stretch gap-1.5">
                {ROUTE_STEPS.map((s, i) => s.chapter !== ch ? null : (() => {
                  const done = stepDone(st, s);
                  const isNext = nextStep?.idx === i;
                  const name = s.type === "fundar" ? "Fundar aldea" : s.type === "bastion" ? "Bastión" : BUILDINGS[s.type].name;
                  return (
                    <span key={i} className="flex items-center gap-1.5">
                      <button onClick={() => setRouteSel(routeSel === `${s.type}-${s.target}` ? null : `${s.type}-${s.target}`)}
                        className={`flex w-24 flex-col items-center rounded-2xl p-2 text-center ring-2 transition ${done ? "bg-green-500/15 ring-green-400" : isNext ? "sel-ring bg-[var(--gold)]/20 ring-[var(--gold2)]" : "bg-black/40 opacity-60 ring-white/15"}`}>
                        {s.type !== "fundar" ? <img src={BUILDING_IMG[s.type]} alt={name} className="h-11 w-11 object-contain" /> : <span className="text-3xl">👑</span>}
                        <span className="mt-1 text-xs font-extrabold leading-tight">{i + 1}. {name} {s.type !== "fundar" ? `Nv.${s.target}` : ""}</span>
                        <span className="text-[11px] font-bold">{done ? "✅ Hecho" : isNext ? "⭐ Ahora" : "🔒 Bloqueado"}</span>
                      </button>
                      <span aria-hidden className="text-[var(--muted)]">→</span>
                    </span>);
                })())}
              </div>
            </div>
          ))}
          {routeSel && (() => {
            const s = ROUTE_STEPS.find(x => `${x.type}-${x.target}` === routeSel);
            if (!s) return null;
            const done = stepDone(st, s);
            return (
              <div className="glass-soft mt-4 rounded-3xl p-4">
                <h3 className="font-display font-extrabold">{s.type === "fundar" ? "👑 Fundar tu segunda fortaleza" : `${s.type === "bastion" ? "Bastión" : BUILDINGS[s.type].name} · nivel ${s.target}`}</h3>
                <p className="mt-1 text-sm"><b>Por qué va aquí:</b> {s.why}</p>
                {s.type !== "fundar" && <div className="mt-2"><BuildingLegend type={s.type} /></div>}
                {!done && s.type !== "fundar" && missingDeps(st, s.type, s.target).length > 0 &&
                  <p className="mt-2 text-sm font-bold text-orange-300">🔒 Te falta: {depText(st, s.type, s.target)}</p>}
                {!done && <button className={`${btnBlood} mt-3 rounded-full px-5`} onClick={() => goStep(s)}>Ir a hacerlo →</button>}
                {done && <p className="mt-2 font-bold text-green-300">✅ Paso completado</p>}
              </div>);
          })()}
        </section>
      )}

      </div>
      <div className="order-1 w-full">
        <section>
          <div ref={viewportRef} role="application"
            aria-label="Tu ciudad completa, grande y fija. Toca un edificio o un slot libre para construir, ver su leyenda, subirlo de nivel o desarrollar sus mejoras internas."
            onPointerDown={onCamPointerDown} onPointerMove={onCamPointerMove}
            onPointerUp={onCamPointerUp} onPointerCancel={onCamPointerUp}
            className={`city-stage relative h-[calc(100dvh-205px)] min-h-[380px] w-full touch-none select-none overflow-hidden bg-[#101820] lg:h-[calc(100dvh-150px)] ${dragGhost ? "cursor-grabbing" : "cursor-default"}`}>
            {/* Extensión del paisaje: mismo fondo desenfocado y oscurecido en el espacio sobrante */}
            <img src={cityImg} alt="" aria-hidden draggable={false}
              className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-70 blur-2xl brightness-[.55]" />
            {/* Ciudad anterior completa: capital circular con muralla, río y caminos radiales de piedra */}
            <div className="absolute left-0 top-0 will-change-transform"
              style={{ width: CITY_W, height: CITY_H, transformOrigin: "0 0", transform: `translate(${viewSize.w / 2 - cam.x * cam.z}px, ${viewSize.h / 2 - cam.y * cam.z}px) scale(${cam.z})` }}>
              <img src={cityImg} alt="Capital circular amurallada con río, casas del anillo exterior, plaza central y caminos radiales de piedra"
                draggable={false} className="absolute left-0 top-0 object-cover" style={{ width: CITY_W, height: CITY_H }} />
              <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_62%,rgba(5,8,14,.28)_100%)]" />

              {st.walls.map((lvl, i) => {
                const [x, y] = BASTION_POS[i];
                const job = jobAtWall(i);
                const baseY = y + 34;
                return (
                  <div key={i} data-wall={i} role="button" tabIndex={0}
                    aria-label={lvl > 0 ? `Bastión ${i + 1} nivel ${lvl}` : `Slot de muralla ${i + 1} libre, construir bastión`}
                    onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); handleWall(i); } }}
                    className="group absolute outline-none"
                    style={{ left: x, top: baseY, width: 92, height: 92, transform: "translate(-50%,-100%)", zIndex: Math.round(baseY) + (wallSel === i ? 3000 : 0) }}>
                    {lvl > 0 || job ? <>
                      <span aria-hidden className="absolute left-1/2 rounded-[50%] bg-black/35 blur-[5px]" style={{ bottom: -4, width: 72, height: 16, transform: "translateX(-50%)" }} />
                      <img src={imgBastion} alt="" aria-hidden draggable={false}
                        className={`relative mx-auto block object-contain drop-shadow-[0_10px_12px_rgba(0,0,0,.55)] ${job && lvl === 0 ? "opacity-50 saturate-50" : ""} ${wallSel === i ? "sel-ring rounded-3xl" : ""}`}
                        style={{ width: 78, maxHeight: 88 }} />
                      <span className="absolute left-1/2 whitespace-nowrap rounded-full bg-black/70 font-extrabold text-white ring-1 ring-white/25"
                        style={{ top: "calc(100% - 6px)", transform: "translateX(-50%)", fontSize: 15, padding: "1px 9px" }}>
                        {job ? `En obra ${fmtTime((job.finishAt - now) / 1000)}` : wallSel === i ? `Bastión · Nv.${lvl}` : `Nv.${lvl}`}</span>
                    </> : <>
                      <span className={`absolute left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-black/30 font-black text-white ring-1 ring-white/50 transition group-hover:opacity-100 group-focus:opacity-100 ${wallSel === i ? "opacity-100 ring-2 ring-[var(--gold2)]" : "opacity-0"}`}
                        style={{ width: 40, height: 40, fontSize: 28 }}>+</span>
                    </>}
                  </div>);
              })}

              {st.spots.map((b, i) => {
                const p = parcelOf(i);
                const job = jobAtSpot(i);
                const baseY = p.y + p.h / 2 - 4;
                if (!b && !job) return (
                  <div key={i} data-slot={i} role="button" tabIndex={0} aria-label={`Slot ${i} libre, construir`}
                    onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); handleSpot(i); } }}
                    className="group absolute outline-none"
                    style={{ left: p.x - p.w / 2, top: p.y - p.h / 2, width: p.w, height: p.h, zIndex: Math.round(baseY) }}>
                    {/* Slot vacío casi invisible sobre la piedra: solo + discreto al tocar o pasar el cursor */}
                    <span className={`absolute left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-black/30 font-black text-white ring-1 ring-white/50 transition group-hover:opacity-100 group-focus:opacity-100 ${sel === i || hoverSlot === i || moving !== null || traySel !== null ? "opacity-100" : "opacity-0"}`}
                      style={{
                        width: 42, height: 42, fontSize: 30,
                        boxShadow: sel === i || hoverSlot === i ? "0 0 0 3px var(--gold2)" : undefined,
                      }}>+</span>
                  </div>);
                const type = b?.type ?? job!.type;
                const lvl = b?.level ?? 1;
                const grow = 1 + Math.min(0.08, (lvl - 1) * 0.014);
                const w = (i === 0 ? 235 : 130) * grow;
                const maxH = (i === 0 ? 205 : 116) * grow;
                const pct = job ? Math.min(100, Math.max(0, ((now - job.startedAt) / Math.max(1, job.finishAt - job.startedAt)) * 100)) : 0;
                const alerta = (saludOf(st).ratas >= 35 && ["farm", "molino", "warehouse", "gateria"].includes(type))
                  || (saludOf(st).enfermos > 5 && type === "hospital");
                return (
                  <div key={i} data-slot={i} role="button" tabIndex={0}
                    aria-label={`${BUILDINGS[type].name} nivel ${lvl}${job ? ", en obra" : ""}`}
                    onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); handleSpot(i); } }}
                    className="absolute outline-none transition-[filter] hover:brightness-110"
                    style={{
                      left: p.x, top: baseY, width: w, transform: "translate(-50%,-100%)",
                      zIndex: Math.round(baseY) + (sel === i || moving === i ? 3000 : 0),
                      opacity: dragGhost && moving === i ? 0.35 : 1,
                    }}>
                    <span aria-hidden className="absolute left-1/2 rounded-[50%] bg-black/35 blur-[6px]"
                      style={{ bottom: -6, width: w * 0.82, height: 22, transform: "translateX(-50%)" }} />
                    <span className="relative block w-full">
                      <img src={BUILDING_IMG[type]} alt="" aria-hidden draggable={false}
                        className={`block w-full object-contain drop-shadow-[0_12px_14px_rgba(0,0,0,.55)] ${job && !b ? "opacity-55 saturate-50" : job ? "opacity-85" : ""} ${sel === i || moving === i ? "sel-ring rounded-3xl" : alerta ? "rounded-3xl ring-2 ring-red-400/70" : ""}`}
                        style={{ maxHeight: maxH }} />
                      {job && <span aria-hidden className="pointer-events-none absolute inset-0 rounded-2xl opacity-35"
                        style={{ background: "repeating-linear-gradient(45deg, rgba(255,217,112,.5) 0 8px, transparent 8px 18px)" }} />}
                    </span>
                    {/* Placa limpia: solo nivel; el nombre aparece al seleccionar */}
                    <span className="absolute left-1/2 max-w-none whitespace-nowrap rounded-full bg-black/70 font-extrabold text-white ring-1 ring-white/25"
                      style={{ top: "calc(100% - 4px)", transform: "translateX(-50%)", fontSize: 15, padding: "1px 9px" }}>
                      {sel === i || moving === i ? `${BUILDINGS[type].name} · Nv.${lvl}` : `Nv.${lvl}`}</span>
                    {job && <span className="absolute left-1/2" style={{ top: "calc(100% + 24px)", transform: "translateX(-50%)", width: 128 }}>
                      <span className="block overflow-hidden rounded-full bg-black/70" style={{ height: 8 }}>
                        <span className="block h-full bg-[var(--gold2)]" style={{ width: `${pct}%` }} /></span>
                      <span className="mt-1 block whitespace-nowrap rounded-full bg-black/70 text-center font-extrabold text-[var(--gold2)]"
                        style={{ fontSize: 14, padding: "1px 8px" }}>En obra · {now < job.startedAt ? `empieza en ${fmtTime((job.startedAt - now) / 1000)}` : fmtTime((job.finishAt - now) / 1000)}</span>
                    </span>}
                  </div>);
              })}
              {dragGhost && (
                <img src={BUILDING_IMG[dragGhost.type]} alt="" aria-hidden draggable={false}
                  className="pointer-events-none absolute object-contain opacity-85 drop-shadow-[0_24px_26px_rgba(0,0,0,.65)]"
                  style={{ left: dragGhost.x, top: dragGhost.y, width: 130, maxHeight: 116, transform: "translate(-50%,-92%)", zIndex: 9000 }} />
              )}
            </div>
            {/* Ambiente de estación muy sutil y desactivable, sin tapar la ciudad */}
            {ambiente && season.season.id === "verano" && <div className="pointer-events-none absolute inset-0 z-[5] bg-[radial-gradient(ellipse_at_78%_8%,rgba(255,214,120,.16),transparent_55%)]" aria-hidden />}
            {ambiente && season.season.id === "invierno" && <div className="pointer-events-none absolute inset-0 z-[5] bg-[linear-gradient(180deg,rgba(190,220,255,.10),transparent_60%)]" aria-hidden />}
            {ambiente && season.season.id !== "verano" && <div className="pointer-events-none absolute inset-0 z-[5] opacity-40"><SeasonParticles seasonId={season.season.id} /></div>}
            <div data-nopan className="glass absolute left-2 top-2 z-30 max-w-[48%] rounded-2xl px-3 py-2 sm:left-3 sm:top-3 sm:max-w-[40%]">
              <b className="font-display block truncate">{activeVillage?.name}</b>
              <span className="hidden text-xs text-[var(--muted)] sm:block">({activeVillage?.x}|{activeVillage?.y}) · {DRAGON[st.dragonStage]} · {buildingCount(st)} edificios · {era.icon} {era.name}</span>
              <span className="block text-xs font-bold text-[var(--gold2)]">{season.season.icon} {season.season.name} · {fmtTime(season.endsIn)} · 😊 {felicidad}/100 · 👥 {fmt(poblacionOf(st))}</span>
              {(saludOf(st).ratas >= 35 || saludOf(st).enfermos > 5) && (
                <button className="mt-0.5 block text-left text-xs font-extrabold text-red-200" onClick={() => setSaludOpen(true)}>
                  {saludOf(st).ratas >= 35 ? `🐀 Plaga de ratas ${Math.round(saludOf(st).ratas)}/100` : ""}{saludOf(st).ratas >= 35 && saludOf(st).enfermos > 5 ? " · " : ""}{saludOf(st).enfermos > 5 ? `🤧 ${fmt(saludOf(st).enfermos)} enfermos` : ""} — ver Salud y Ánimo
                </button>)}
            </div>
            {/* HUD sobre la ciudad: sin zoom; Mundo, Salud y Ánimo, Personalizar y pantalla completa */}
            <div data-nopan className="absolute right-2 top-2 z-30 flex max-w-[46%] flex-wrap items-center justify-end gap-1.5 sm:right-3 sm:top-3">
              <button onClick={() => go("mapa")} className="glass flex h-9 items-center rounded-full px-3 text-xs font-extrabold transition hover:scale-105">🗺️ Mundo</button>
              <button onClick={() => setSaludOpen(true)} aria-label="Abrir Salud y Ánimo"
                className="flex h-9 items-center rounded-full bg-gradient-to-r from-emerald-500 to-teal-500 px-3 text-xs font-extrabold text-black shadow transition hover:scale-105">
                🏥<span className="hidden sm:inline">&nbsp;Salud y Ánimo</span>&nbsp;· 😊 {felicidad} · 🐀 {Math.round(saludOf(st).ratas)}
              </button>
              <button aria-pressed={personalizar} onClick={() => { setPersonalizar(v => !v); setMoving(null); setTraySel(null); toast(personalizar ? "Modo Personalizar cerrado." : "Personalizar: toca un edificio y luego un slot vacío para moverlo, u otro edificio para intercambiarlos."); }}
                className={`flex h-9 items-center rounded-full px-3 text-xs font-extrabold transition hover:scale-105 ${personalizar ? "bg-[var(--gold)] text-black" : "glass"}`}>
                {personalizar ? "✓ Personalizando" : "✏️ Personalizar"}</button>
              <button onClick={togglePantallaCompleta} aria-label={pantallaCompleta ? "Salir de pantalla completa" : "Ver la ciudad en pantalla completa"}
                className="glass flex h-9 items-center rounded-full px-3 text-xs font-extrabold transition hover:scale-105">
                {pantallaCompleta ? "⛶ Salir" : "⛶ Pantalla completa"}</button>
            </div>
            {/* Siguiente paso: tarjeta compacta y plegable en la esquina inferior izquierda */}
            <div data-nopan className="glass absolute bottom-2 left-2 z-30 w-[min(320px,58vw)] rounded-3xl p-3 sm:bottom-3 sm:left-3" style={{ borderLeft: "5px solid var(--gold)" }}>
              <div className="flex items-center gap-2">
                <p className="min-w-0 flex-1 truncate text-[11px] font-black uppercase tracking-wider text-[var(--gold2)]">
                  {nextStep ? `Siguiente paso ${nextStep.idx + 1} de ${ROUTE_STEPS.length}` : "👑 Ruta completada"}</p>
                <button aria-expanded={pasoOpen} aria-label={pasoOpen ? "Plegar Siguiente paso" : "Desplegar Siguiente paso"}
                  className="glass-soft flex h-7 w-7 shrink-0 items-center justify-center rounded-full font-black" onClick={() => setPasoOpen(v => !v)}>{pasoOpen ? "–" : "+"}</button>
              </div>
              {pasoOpen && (nextStep ? <>
                <div className="mt-1 flex items-center gap-2">
                  {nextStep.step.type !== "fundar" && <img src={BUILDING_IMG[nextStep.step.type]} alt={nextStep.step.type === "bastion" ? "Bastión" : BUILDINGS[nextStep.step.type].name} className="h-11 w-11 shrink-0 object-contain" />}
                  <h2 className="font-display min-w-0 text-sm font-extrabold leading-tight">{nextStep.step.type === "fundar" ? "Funda tu segunda fortaleza" : `${bLevel(st, nextStep.step.type) > 0 || nextStep.step.type === "bastion" ? "Sube" : "Construye"} ${nextStep.step.type === "bastion" ? "un Bastión" : BUILDINGS[nextStep.step.type].name} a nivel ${nextStep.step.target}`}</h2>
                </div>
                <p className="mt-1 hidden text-xs text-[var(--muted)] sm:block"><b className="text-[var(--bone)]">Por qué ahora:</b> {nextStep.step.why}</p>
                <p className="mt-0.5 text-xs font-bold text-[var(--gold2)]">Recompensa: {nextStep.step.reward}</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <button className={`${btnBlood} rounded-full px-4 py-1.5 text-xs`} onClick={() => goStep(nextStep.step)}>Ir ahora →</button>
                  <button className={`${btnGhost} rounded-full px-3 py-1.5 text-xs`} aria-expanded={routeOpen} onClick={() => setRouteOpen(v => !v)}>🗺️ Ruta</button>
                </div>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-black/60"><div className="h-full bg-gradient-to-r from-[var(--gold)] to-[var(--ember)]" style={{ width: `${(nextStep.idx / ROUTE_STEPS.length) * 100}%` }} /></div>
              </> : <>
                <p className="mt-1 text-xs font-bold">Tu imperio está en pie.</p>
                <button className={`${btnGhost} mt-2 rounded-full px-3 py-1.5 text-xs`} onClick={() => setRouteOpen(v => !v)}>🗺️ Ver la Ruta de la Ciudad</button>
              </>)}
            </div>
            <button data-nopan onClick={() => { setVocesSel(null); setVocesOpen(true); }}
              className="absolute bottom-3 right-3 z-30 flex items-center gap-2 rounded-full bg-gradient-to-r from-[var(--gold)] to-[var(--ember)] px-4 py-3 text-sm font-black text-black shadow-[0_16px_36px_rgba(0,0,0,.55)] transition hover:scale-105">
              💬 Voces<span className="hidden sm:inline"> de la Ciudad</span>
              <span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-black px-1.5 text-xs font-black text-[var(--gold2)]">{petitions.length}</span>
              {peticionesListas > 0 && <span className="rounded-full bg-green-600 px-2 py-0.5 text-xs font-black text-white">{peticionesListas} lista{peticionesListas > 1 ? "s" : ""}</span>}
            </button>
            {vocesOpen && <VocesPanel st={st} now={now} selId={vocesSel} close={() => setVocesOpen(false)} claim={claimPetition} goPetition={goPetition} reject={rejectPetition} postpone={postponePetition} />}
            {saludOpen && <SaludPanel st={st} civ={civ} close={() => setSaludOpen(false)} goBuilding={goBuilding} adoptCats={adoptCats} setRation={setRation} />}
          </div>

          {queue.length > 0 && (
            <section className="glass mx-3 mt-3 rounded-3xl p-4 lg:mx-auto lg:max-w-7xl">
              <h3 className="font-display font-extrabold">Cola de construcción ({queue.length})</h3>
              <div className="mt-2 space-y-2">
                {queue.map((job, i) => {
                  const pct = Math.min(100, Math.max(0, ((now - job.startedAt) / Math.max(1, job.finishAt - job.startedAt)) * 100));
                  return (
                    <div key={job.id} className="glass-soft flex flex-wrap items-center gap-3 rounded-2xl p-2.5 text-sm">
                      <img src={BUILDING_IMG[job.type] ?? imgPrincipal} alt="" aria-hidden className="h-11 w-11 object-contain" />
                      <span className="min-w-0 flex-1"><b>{i === 0 ? "En obra: " : "En cola: "}{job.label}</b>
                        <span className="mt-1 block h-2 overflow-hidden rounded-full bg-black/60"><span className="block h-full bg-gradient-to-r from-[var(--gold)] to-[var(--ember)]" style={{ width: `${pct}%` }} /></span></span>
                      <b className="text-[var(--gold2)]">{now < job.startedAt ? `empieza en ${fmtTime((job.startedAt - now) / 1000)}` : fmtTime((job.finishAt - now) / 1000)}</b>
                      <button className={btnGhost} onClick={() => cancelJob(job)}>Cancelar</button>
                    </div>);
                })}
              </div>
            </section>
          )}

          {(tray.length > 0 || personalizar) && (
            <section className="glass mx-3 mt-3 rounded-3xl p-4 lg:mx-auto lg:max-w-7xl">
              <h3 className="font-display font-extrabold">Bandeja de estructuras ({tray.length})</h3>
              {tray.length === 0
                ? <p className="mt-1 text-sm text-[var(--muted)]">Vacía. En Personalizar, abre la ficha de un edificio y pulsa «Guardar en la bandeja» para retirarlo conservando nivel y mejoras.</p>
                : <div className="mt-2 flex flex-wrap gap-2">
                    {tray.map((item, i) => (
                      <button key={i} aria-pressed={traySel === i}
                        onClick={() => { setPersonalizar(true); setTraySel(traySel === i ? null : i); setMoving(null); toast(traySel === i ? "Colocación cancelada." : `Toca un slot libre para colocar ${BUILDINGS[item.type].name} gratis.`); }}
                        className={`flex items-center gap-2 rounded-2xl p-2 text-left ${traySel === i ? "bg-[var(--gold)] text-black" : "glass-soft"}`}>
                        <img src={BUILDING_IMG[item.type]} alt={BUILDINGS[item.type].name} className="h-12 w-12 object-contain" />
                        <span className="text-sm font-bold">{BUILDINGS[item.type].name}<span className="block text-xs opacity-75">Nv.{item.level} · mejoras {innerOf(item).join("/")}</span></span>
                      </button>))}
                  </div>}
            </section>
          )}
        </section>

        <aside className={hasInspector
          ? "fixed inset-x-2 bottom-20 z-40 max-h-[72dvh] overflow-y-auto rounded-3xl lg:inset-x-auto lg:bottom-3 lg:right-3 lg:top-[calc(var(--safe-area-inset-top)+150px)] lg:max-h-none lg:w-[380px] lg:overflow-y-auto"
          : "hidden"}>
          {inspector}
        </aside>
      </div>
    </div>
  );
}

function CapitalView2026Antigua({ me, civ, setState, toast, go }: { me: Governor; civ: Civ; setState: SetStateFn; toast: (m: string, e?: boolean) => void; go: (v: string) => void }) {
  const st = me.state;
  const [mode, setMode] = useState<"ciudad" | "plazas">("ciudad");
  const [sel, setSel] = useState<number | null>(null);
  const [wallSel, setWallSel] = useState<number | null>(null);
  const [showDistricts, setShowDistricts] = useState(true);
  const unlocked = unlockedSlots(st);
  const prod = production(st);
  const netFood = prod.food - foodUse(st, civ);
  const activeVillage = st.villages.find(v => v.id === st.activeVillage);

  const build = (type: string) => {
    if (sel === null) return;
    const cost = BUILDINGS[type].cost;
    if (!canPay(st.resources, cost)) return toast(`Recursos insuficientes: necesitas ${costText(cost)}`, true);
    const at = sel;
    setState(s => { s.resources = pay(s.resources, cost); s.spots[at] = { type, level: 1 }; return s; });
    toast(`${BUILDINGS[type].icon} ${BUILDINGS[type].name} construido · ya se ve en la Ciudad`);
  };
  const upgrade = () => {
    if (sel === null) return; const b = st.spots[sel]; if (!b) return;
    const cost = upgradeCostOf(b.type, b.level);
    if (!canPay(st.resources, cost)) return toast(`Recursos insuficientes: necesitas ${costText(cost)}`, true);
    const at = sel;
    setState(s => { s.resources = pay(s.resources, cost); if (s.spots[at]) s.spots[at]!.level += 1; return s; });
    toast(`${BUILDINGS[b.type].icon} ${BUILDINGS[b.type].name} sube a nivel ${b.level + 1}${b.type === "castle" ? ` · plazas ${Math.min(25, 9 + (b.level + 1) * 2)}/25` : ""}`);
  };
  const recruit = (u: UnitDef, n: number) => {
    const lock = trainLock(st, u);
    if (lock) return toast(lock, true);
    const cost = scaleCost(u.cost, n);
    if (!canPay(st.resources, cost)) return toast(`Recursos insuficientes para ${n}× ${u.name}: ${costText(cost)}`, true);
    const perMs = effUnit(st, civ, u).train * 1000;
    setState(s => { s.resources = pay(s.resources, cost); enqueueTrain(s, u.id, n, perMs, cost); return s; });
    toast(`⏱️ Entrenando ${n}× ${u.name} · ${(perMs / 1000).toFixed(1)}s por unidad (cola en ⚔ Legiones)`);
  };
  const upgradeWall = (i: number) => {
    const cost = { clay: 200 * (st.walls[i] + 1), wood: 120 * (st.walls[i] + 1) };
    if (!canPay(st.resources, cost)) return toast(`Recursos insuficientes: ${costText(cost)}`, true);
    setState(s => { s.resources = pay(s.resources, cost); s.walls[i] += 1; return s; });
    toast(`🧱 Bastión ${i + 1} sube a nivel ${st.walls[i] + 1} (+120 defensa)`);
  };
  const pickSpot = (i: number) => { setSel(i); setWallSel(null); };
  const selBuilding = sel !== null ? st.spots[sel] : null;
  const recruitCats: Record<string, string[]> = { barracks: ["Infantería ligera", "Infantería pesada", "Fundadora"], archery: ["Tiradora"], stable: ["Caballería rápida", "Caballería pesada"], siegeworks: ["Asedio"], market: ["Caravana"] };
  const hasInspector = sel !== null || wallSel !== null;

  const inspector = (
    <div className="glass sheet-up rounded-3xl p-4">
      <div className="mb-1 flex items-start justify-between gap-2">
        <h2 className="font-display text-lg font-extrabold">
          {wallSel !== null ? `${wallSel === 4 ? "🚪 Puerta principal" : "🧱 Bastión"} ${wallSel + 1} · Nv.${st.walls[wallSel]}`
            : sel === null ? "🏰 Tu capital"
            : selBuilding ? `${BUILDINGS[selBuilding.type].icon} ${BUILDINGS[selBuilding.type].name} · Nv.${selBuilding.level}`
            : `▦ Plaza ${sel + 1} vacía`}
        </h2>
        {hasInspector && <button aria-label="Cerrar inspector" className="glass-soft rounded-full px-2.5 py-1 font-bold" onClick={() => { setSel(null); setWallSel(null); }}>✕</button>}
      </div>
      {wallSel !== null ? (
        <>
          <p className="text-sm text-[var(--muted)]">Torre de la muralla viva: cada nivel suma +120 de defensa. Muralla total: <b className="text-white">{fmt(st.walls.reduce((a, b) => a + b, 0) * 120)}</b> · Defensa de la capital: <b className="text-white">{fmt(defensePower(st, civ))}</b>.</p>
          <button className={`${btnGold} mt-3 w-full rounded-full py-3`} onClick={() => upgradeWall(wallSel)}>⬆️ Mejorar bastión · {costText({ clay: 200 * (st.walls[wallSel] + 1), wood: 120 * (st.walls[wallSel] + 1) })}</button>
        </>
      ) : sel === null ? (
        <>
          <p className="text-sm text-[var(--muted)]">Toca un marcador flotante de la escena —o una plaza— para mejorar, construir o reclutar. La flecha ⬆️ indica que ya tienes recursos para subir de nivel.</p>
          <h3 className="mt-4 font-bold">⚔️ Guarnición ({civ.icon} {civ.name}) · {troopCount(st)}</h3>
          <div className="mt-2 grid grid-cols-2 gap-1.5 text-sm">
            {civ.units.map(u => <span key={u.id} className="glass-soft rounded-xl px-2 py-1.5">{u.icon} {u.name}: <b>{st.troops[u.id] ?? 0}</b></span>)}
          </div>
          <div className="mt-3 grid grid-cols-3 gap-1.5 text-center text-sm">
            {RES_META.map(m => <div key={m.k} className="glass-soft rounded-xl p-2">{m.icon}<b className="block text-[var(--gold2)]">+{prod[m.k].toFixed(2)}/s</b></div>)}
            <div className="glass-soft rounded-xl p-2">🛡️<b className="block text-[var(--gold2)]">{fmt(defensePower(st, civ))}</b></div>
          </div>
        </>
      ) : !selBuilding ? (
        <div className="grid gap-2 sm:grid-cols-2">
          {Object.entries(BUILDINGS).filter(([k]) => k !== "castle").map(([k, b]) => (
            <button key={k} onClick={() => build(k)} className="glass-soft rounded-2xl p-3 text-left transition hover:border-[var(--gold)]">
              <b>{b.icon} {b.name}</b><span className="block text-xs text-[var(--muted)]">{b.desc}</span>
              <span className="mt-1 block text-xs font-bold text-[var(--gold2)]">{costText(b.cost)}</span>
            </button>))}
        </div>
      ) : (
        <>
          <p className="text-sm text-[var(--muted)]">{BUILDINGS[selBuilding.type].desc}{buildingBubble(selBuilding.type, selBuilding.level) ? <> · Produce <b className="text-[var(--gold2)]">{buildingBubble(selBuilding.type, selBuilding.level)}</b></> : null}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button className={`${btnGold} flex-1 rounded-full py-3`} onClick={upgrade}>⬆️ Mejorar a Nv.{selBuilding.level + 1} · {costText(upgradeCostOf(selBuilding.type, selBuilding.level))}</button>
            {selBuilding.type === "market" && <button className={`${btnBlood} rounded-full px-5`} onClick={() => go("mercado")}>⚖️ Mercado</button>}
          </div>
          {recruitCats[selBuilding.type] && (
            <div className="mt-4 space-y-2">
              <h3 className="font-bold">Reclutar ({civ.name})</h3>
              {civ.units.filter(u => recruitCats[selBuilding.type].includes(u.cat)).map(u => (
                <div key={u.id} className="glass-soft flex flex-wrap items-center gap-2 rounded-2xl p-2.5 text-sm">
                  <span className="min-w-0 flex-1"><b>{u.icon} {u.name}</b> <span className="text-[var(--muted)]">⚔️{effUnit(st, civ, u).atk} 🛡️{effUnit(st, civ, u).def} ❤️{effUnit(st, civ, u).hp} 🏃{effUnit(st, civ, u).speed}/h 🎒{effUnit(st, civ, u).cap} · tienes {st.troops[u.id] ?? 0}</span><span className="block text-xs text-[var(--gold2)]">{costText(u.cost)} / unidad · ⏱️ {effUnit(st, civ, u).train}s{trainLock(st, u) ? ` · 🔒 ${trainLock(st, u)}` : ""}</span></span>
                  {[1, 5, 10].map(n => <button key={n} className={`${btnGhost} rounded-full`} onClick={() => recruit(u, n)}>+{n}</button>)}
                </div>))}
            </div>
          )}
        </>
      )}
    </div>
  );

  return (
    <div className="rise">
      <WorldSwitcher active="capital" go={go} />
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="glass flex rounded-full p-1" role="tablist" aria-label="Vista de la ciudad">
          <button role="tab" aria-selected={mode === "ciudad"} onClick={() => setMode("ciudad")} className={`rounded-full px-4 py-2 text-sm font-extrabold ${mode === "ciudad" ? "bg-white text-black" : "text-[var(--muted)]"}`}>🏰 Ciudad</button>
          <button role="tab" aria-selected={mode === "plazas"} onClick={() => setMode("plazas")} className={`rounded-full px-4 py-2 text-sm font-extrabold ${mode === "plazas" ? "bg-white text-black" : "text-[var(--muted)]"}`}>▦ Plazas {unlocked}/25</button>
        </div>
        <div className="flex flex-wrap gap-1.5 text-xs font-extrabold sm:text-sm">
          <span className="glass rounded-full px-3 py-1.5">👥 {troopCount(st)}</span>
          <span className={`glass rounded-full px-3 py-1.5 ${netFood < 0 ? "text-red-300" : "text-green-300"}`}>🌾 {netFood >= 0 ? "+" : ""}{(netFood * 3600).toFixed(0)}/h</span>
          <span className="glass rounded-full px-3 py-1.5">🛡️ {fmt(defensePower(st, civ))}</span>
          <span className="glass rounded-full px-3 py-1.5">⚡ {fmt(me.power)}</span>
          <span className="glass rounded-full px-3 py-1.5">🏰 Castillo Nv.{castleLevel(st)}</span>
        </div>
        <button className="glass ml-auto rounded-full px-3 py-2 text-sm font-bold" onClick={() => setShowDistricts(v => !v)}>{showDistricts ? "🏷️ Ocultar distritos" : "🏷️ Distritos"}</button>
      </div>
      {st.resources.food <= 1 && netFood < 0 && <p className="mb-3 rounded-2xl bg-gradient-to-r from-[var(--blood)] to-[var(--ember)] px-4 py-2.5 text-center text-sm font-extrabold text-white shadow-lg">🌾 ¡HAMBRUNA! Sin comida y en déficit: tus tropas mueren. Saquea comida o sube granjas.</p>}

      <div className="grid items-start gap-4 lg:grid-cols-[1fr_370px]">
        <section className="relative overflow-hidden rounded-[2rem] shadow-[0_30px_80px_rgba(0,0,0,.6)] ring-1 ring-white/15">
          {mode === "ciudad" ? (
            <div className="relative h-[66dvh] min-h-[500px] lg:h-[calc(100dvh-250px)]">
              <img src={cityImg} alt="Capital isométrica moderna amurallada" className="absolute inset-0 h-full w-full object-cover" />
              <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_45%,rgba(5,8,14,.55)_100%)]" />
              <div className="absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-black/50 to-transparent" />
              <div className="glass absolute left-3 top-3 max-w-[75%] rounded-2xl px-3.5 py-2">
                <b className="font-display block truncate">{activeVillage?.name}</b>
                <span className="text-xs text-[var(--muted)]">📍 ({activeVillage?.x}|{activeVillage?.y}) · {DRAGON[st.dragonStage]}</span>
              </div>
              {showDistricts && <>
                <span className="glass-soft absolute rounded-full px-2.5 py-1 text-[11px] font-extrabold text-white/90" style={{ left: "16%", top: "24%" }}>⚔️ Distrito Militar</span>
                <span className="glass-soft absolute rounded-full px-2.5 py-1 text-[11px] font-extrabold text-white/90" style={{ right: "10%", top: "24%" }}>🌾 Producción</span>
                <span className="glass-soft absolute rounded-full px-2.5 py-1 text-[11px] font-extrabold text-white/90" style={{ left: "52%", top: "84%" }}>⚖️ Mercado</span>
                <span className="glass-soft absolute rounded-full px-2.5 py-1 text-[11px] font-extrabold text-white/90" style={{ left: "4%", top: "88%" }}>🧱 Muralla</span>
              </>}
              {st.walls.map((lvl, i) => {
                const a = (i / WALL_SLOTS) * Math.PI * 2 - Math.PI / 2;
                const x = 50 + Math.cos(a) * 45, y = 50 + Math.sin(a) * 42;
                return (
                  <button key={i} aria-label={`${i === 4 ? "Puerta principal" : `Bastión ${i + 1}`} nivel ${lvl}`}
                    onClick={() => { setWallSel(i); setSel(null); }}
                    className={`marker-in glass absolute z-10 flex h-11 w-11 flex-col items-center justify-center rounded-full text-base transition hover:scale-110 ${wallSel === i ? "sel-ring" : ""}`}
                    style={{ left: `${x}%`, top: `${y}%`, transform: "translate(-50%,-50%)", animationDelay: `${i * 45}ms` }}>
                    {i === 4 ? "🚪" : "🧱"}
                    <span className="absolute -right-1 -top-1 rounded-full bg-[var(--gold)] px-1 text-[10px] font-black text-black">{lvl}</span>
                  </button>);
              })}
              {st.spots.map((b, i) => {
                if (!b) return null;
                const [x, y] = SPOT_POS[i];
                const bubble = buildingBubble(b.type, b.level);
                const canUp = canPay(st.resources, upgradeCostOf(b.type, b.level));
                const isCastle = i === 0;
                return (
                  <button key={i} aria-label={`${BUILDINGS[b.type].name} nivel ${b.level}`}
                    onClick={() => pickSpot(i)}
                    className={`marker-in glass absolute z-20 flex flex-col items-center rounded-2xl px-2 py-1.5 transition hover:scale-110 ${sel === i ? "sel-ring" : ""} ${isCastle ? "beacon px-3 py-2" : ""}`}
                    style={{ left: `${x}%`, top: `${y}%`, transform: "translate(-50%,-50%)", animationDelay: `${i * 55}ms` }}>
                    {(b.type === "farm" || b.type === "wood" || b.type === "stone") && <span className="smoke pointer-events-none absolute -top-2 text-xs" aria-hidden>💨</span>}
                    <span className={`leading-none ${isCastle ? "text-4xl" : "text-2xl"}`}>{BUILDINGS[b.type].icon}</span>
                    <span className="mt-0.5 hidden max-w-24 truncate text-[11px] font-extrabold leading-tight text-white sm:block">{BUILDINGS[b.type].name}</span>
                    <span className="absolute -right-1.5 -top-1.5 rounded-full bg-[var(--gold)] px-1.5 text-[10px] font-black text-black">Nv.{b.level}</span>
                    {canUp && <span className="upgrade-pulse absolute -left-2 -top-2 flex h-5 w-5 items-center justify-center rounded-full bg-[var(--ok)] text-[11px] font-black text-black shadow" title="Puedes mejorar">⬆</span>}
                    {bubble && <span className="mt-0.5 rounded-full bg-black/55 px-1.5 text-[10px] font-bold text-[var(--gold2)]">{bubble}</span>}
                  </button>);
              })}
              <p className="glass absolute bottom-3 left-1/2 w-max max-w-[92%] -translate-x-1/2 rounded-full px-4 py-1.5 text-center text-xs font-bold text-white/90">Toca un edificio o bastión · ⬆ = mejora disponible · construye en ▦ Plazas</p>
            </div>
          ) : (
            <div className="relative min-h-[500px] p-3 sm:p-4">
              <img src={cityImg} alt="" aria-hidden className="absolute inset-0 h-full w-full object-cover opacity-25" />
              <div className="absolute inset-0 bg-[#0a0e16]/72" />
              <div className="relative grid grid-cols-3 gap-2 sm:grid-cols-5 sm:gap-2.5">
                {st.spots.map((b, i) => {
                  const locked = i >= unlocked;
                  const needCastle = Math.max(1, Math.ceil((i + 1 - 9) / 2));
                  if (locked) return (
                    <button key={i} aria-label={`Plaza ${i + 1} bloqueada, requiere Castillo nivel ${needCastle}`}
                      onClick={() => toast(`🔒 Plaza bloqueada: requiere Castillo Nv.${needCastle} (desbloqueadas ${unlocked}/25)`, true)}
                      className="glass-soft flex aspect-[4/3] flex-col items-center justify-center rounded-3xl p-2 text-center opacity-70 transition hover:opacity-100">
                      <span className="text-2xl">🔒</span><span className="text-xs font-bold text-[var(--muted)]">Castillo Nv.{needCastle}</span>
                    </button>);
                  if (!b) return (
                    <button key={i} aria-label={`Plaza ${i + 1} vacía, construir`} onClick={() => pickSpot(i)}
                      className={`glass-soft flex aspect-[4/3] flex-col items-center justify-center rounded-3xl border-dashed p-2 text-center transition hover:border-[var(--gold)] ${sel === i ? "sel-ring" : ""}`}>
                      <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-xl font-black">＋</span>
                      <span className="mt-1 text-xs font-extrabold">Construir</span><span className="text-[11px] text-[var(--muted)]">Plaza {i + 1}</span>
                    </button>);
                  const bubble = buildingBubble(b.type, b.level);
                  const canUp = canPay(st.resources, upgradeCostOf(b.type, b.level));
                  return (
                    <button key={i} aria-label={`${BUILDINGS[b.type].name} nivel ${b.level}`} onClick={() => pickSpot(i)}
                      className={`glass relative flex aspect-[4/3] flex-col items-center justify-center rounded-3xl p-2 text-center transition hover:scale-[1.03] ${sel === i ? "sel-ring" : ""}`}>
                      <span className="text-3xl leading-none">{BUILDINGS[b.type].icon}</span>
                      <span className="mt-1 max-w-full truncate text-xs font-extrabold">{BUILDINGS[b.type].name}</span>
                      {bubble && <span className="text-[11px] font-bold text-[var(--gold2)]">{bubble}</span>}
                      <span className="absolute right-2 top-2 rounded-full bg-[var(--gold)] px-1.5 text-[10px] font-black text-black">Nv.{b.level}</span>
                      {canUp && <span className="upgrade-pulse absolute left-2 top-2 flex h-5 w-5 items-center justify-center rounded-full bg-[var(--ok)] text-[11px] font-black text-black">⬆</span>}
                    </button>);
                })}
              </div>
              <p className="relative mt-3 text-center text-sm text-[var(--muted)]">25 plazas · {unlocked} desbloqueadas con Castillo Nv.{castleLevel(st)}. Lo que construyas aquí aparece al instante en la escena 🏰 Ciudad.</p>
            </div>
          )}
        </section>

        <aside className={hasInspector
          ? "fixed inset-x-2 bottom-20 z-40 max-h-[68dvh] overflow-y-auto rounded-3xl lg:static lg:max-h-none lg:overflow-visible"
          : "hidden lg:block"}>
          {inspector}
        </aside>
      </div>
    </div>
  );
}

/* ---------- Biomas del mundo ---------- */
function biomeAt(x: number, y: number): { name: string; icon: string; bg: string } {
  const h = hash2(x * 3 + 11, y * 3 - 7) % 100;
  if (x > 150 && h < Math.min(85, (x - 120) / 3)) return { name: "Tierras Volcánicas", icon: "🌋", bg: "linear-gradient(145deg,rgba(90,20,16,.72),rgba(255,90,31,.42))" };
  if (y > 140 && h < Math.min(85, (y - 110) / 3)) return { name: "Nieve Eterna", icon: "❄️", bg: "linear-gradient(145deg,rgba(210,232,255,.62),rgba(140,180,230,.4))" };
  if (x < -170 && h < 55) return { name: "Desierto de Sal", icon: "🏜️", bg: "linear-gradient(145deg,rgba(232,190,110,.6),rgba(190,130,60,.42))" };
  if (h < 7) return { name: "Río / Lago", icon: "💧", bg: "linear-gradient(145deg,rgba(56,150,230,.62),rgba(20,90,180,.45))" };
  if (h < 15) return { name: "Montaña", icon: "⛰️", bg: "linear-gradient(145deg,rgba(150,150,165,.6),rgba(90,90,110,.45))" };
  if (h < 42) return { name: "Bosque", icon: "🌲", bg: "linear-gradient(145deg,rgba(34,110,64,.62),rgba(18,70,44,.45))" };
  return { name: "Pradera", icon: "🌿", bg: "linear-gradient(145deg,rgba(110,180,84,.52),rgba(70,140,70,.38))" };
}

/* ================= MAPA VIVO ORGÁNICO (sin cuadrícula) ================= */
type Poi = { tile: Tile; boss: boolean; cluster: number; cx: number; cy: number };
function resourceIcon(t: Tile) {
  if (t.name.includes("Bosque")) return "🪵";
  if (t.name.includes("Mina")) return "⛏️";
  if (t.name.includes("Ruinas")) return "🪨";
  if (t.name.includes("Pantano") || t.name.includes("Campamento")) return "🌾";
  return ["🪵", "🪨", "🌾", "⛏️"][hash2(t.x, t.y) % 4];
}

function MapViewVivo({ me, civ, setState, toast, now, go, focus, enterCity, helpSend }: { me: Governor; civ: Civ; setState: SetStateFn; toast: (m: string, e?: boolean) => void; now: number; go: (v: string) => void; focus?: { x: number; y: number; n: number } | null; enterCity: (id: string) => void; helpSend: (fromId: string, toId: string) => void }) {
  const st = me.state;
  const home = st.villages.find(v => v.id === st.activeVillage) ?? st.villages[0];
  const [center, setCenter] = useState({ x: focus?.x ?? home.x, y: focus?.y ?? home.y });
  useEffect(() => { if (focus) setCenter({ x: focus.x, y: focus.y }); }, [focus?.n]); // eslint-disable-line react-hooks/exhaustive-deps
  const [span, setSpan] = useState<9 | 15 | 25>(9);
  const [mode, setMode] = useState<"exploracion" | "territorios" | "tactico">("exploracion");
  const [sel, setSel] = useState<Tile | null>(null);
  const [tip, setTip] = useState<{ tile: Tile; px: number; py: number } | null>(null);
  const [light, setLight] = useState<{ x: number; y: number } | null>(null);
  const [jumpX, setJumpX] = useState("0"); const [jumpY, setJumpY] = useState("0");
  const [layers, setLayers] = useState({ recursos: true, peligro: false, rutas: true, nombres: true });
  const [legend, setLegend] = useState(false);
  const [gridOp, setGridOp] = useState(0.1);
  const [stageW, setStageW] = useState(800);
  const [stageH, setStageH] = useState(600);
  const stageRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ sx: number; sy: number; cx: number; cy: number; ppc: number; moved: boolean; lx: number; ly: number; lt: number; vx: number; vy: number } | null>(null);
  const inertia = useRef(0);
  const wheelAt = useRef(0);
  const suppressClick = useRef(0);

  useEffect(() => {
    const el = stageRef.current; if (!el) return;
    const ro = new ResizeObserver(() => { setStageW(el.clientWidth || 800); setStageH(el.clientHeight || 600); });
    ro.observe(el); setStageW(el.clientWidth || 800); setStageH(el.clientHeight || 600);
    return () => ro.disconnect();
  }, []);

  const clampC = (v: number) => Math.max(-400, Math.min(400, v));
  const half = span / 2;
  const spanY = span * stageH / Math.max(1, stageW);
  const ppc = Math.max(10, stageW / span); // píxeles por coordenada
  const pos = (x: number, y: number) => ({ left: ((x - center.x) / span + 0.5) * 100, top: ((center.y - y) / spanY + 0.5) * 100 });
  const inPad = (x: number, y: number, pad = 1.2) => Math.abs(x - center.x) <= half + pad && Math.abs(y - center.y) <= spanY / 2 + pad;
  const zoomIn = () => setSpan(s => (s === 25 ? 15 : 9));
  const zoomOut = () => setSpan(s => (s === 9 ? 15 : 25));
  const zoomName = span === 9 ? "Cercano · 9 de ancho" : span === 15 ? "Regional · 15 de ancho" : "Estratégico · 25 de ancho";

  /* Puntos de interés visibles (las coordenadas existen, pero no se dibuja ninguna celda) */
  const pois: Poi[] = [];
  const clusterMap = new Map<string, { n: number; sx: number; sy: number; tile: Tile }>();
  for (let ix = Math.floor(center.x - half) - 1; ix <= Math.ceil(center.x + half) + 1; ix++) {
    for (let iy = Math.floor(center.y - spanY / 2) - 1; iy <= Math.ceil(center.y + spanY / 2) + 1; iy++) {
      if (ix < -400 || ix > 400 || iy < -400 || iy > 400) continue;
      const t = tileAt(ix, iy, st);
      if (t.kind === "vacio") continue;
      const boss = t.kind === "salvaje" && t.level >= 8;
      if (span === 25 && t.kind === "salvaje" && !boss) {
        const k = `${Math.floor(ix / 5)},${Math.floor(iy / 5)}`;
        const c = clusterMap.get(k) ?? { n: 0, sx: 0, sy: 0, tile: t };
        c.n += 1; c.sx += ix; c.sy += iy; clusterMap.set(k, c);
        continue;
      }
      if (span === 25 && t.kind === "rival" && t.level < 7) continue;
      if (t.kind === "salvaje" && !boss && !st.explored.includes(`${ix},${iy}`)) {
        const mod = span === 9 ? 4 : 8;
        if (hash2(ix * 7 + 3, iy * 13 - 5) % mod !== 0) continue;
      }
      pois.push({ tile: t, boss, cluster: 0, cx: ix, cy: iy });
    }
  }
  clusterMap.forEach(c => {
    const cx = c.sx / c.n, cy = c.sy / c.n;
    if (c.n === 1) pois.push({ tile: c.tile, boss: false, cluster: 0, cx: c.tile.x, cy: c.tile.y });
    else pois.push({ tile: c.tile, boss: false, cluster: c.n, cx, cy });
  });
  const visiblePois = pois.filter(p => inPad(p.cx, p.cy));

  /* Senderos curvos entre puntos cercanos */
  const pathPairs: [Poi, Poi][] = [];
  if (layers.rutas) {
    const nodes = visiblePois.filter(p => !p.cluster).slice(0, 30);
    for (let i = 0; i < nodes.length && pathPairs.length < 16; i++)
      for (let j = i + 1; j < nodes.length && pathPairs.length < 16; j++) {
        const d = Math.hypot(nodes[i].cx - nodes[j].cx, nodes[i].cy - nodes[j].cy);
        if (d > 1.4 && d < span * 0.42) pathPairs.push([nodes[i], nodes[j]]);
      }
  }
  const curve = (a: { left: number; top: number }, b: { left: number; top: number }) => {
    const mx = (a.left + b.left) / 2, my = (a.top + b.top) / 2;
    const dx = b.left - a.left, dy = b.top - a.top;
    const cxp = mx - dy * 0.18, cyp = my + dx * 0.18;
    return { d: `M ${a.left} ${a.top} Q ${cxp} ${cyp} ${b.left} ${b.top}`, cxp, cyp };
  };
  const quadPoint = (a: { left: number; top: number }, c: { cxp: number; cyp: number }, b: { left: number; top: number }, p: number) => ({
    left: (1 - p) * (1 - p) * a.left + 2 * (1 - p) * p * c.cxp + p * p * b.left,
    top: (1 - p) * (1 - p) * a.top + 2 * (1 - p) * p * c.cyp + p * p * b.top,
  });

  const coordAt = (clientX: number, clientY: number) => {
    const r = stageRef.current?.getBoundingClientRect();
    if (!r) return null;
    const rx = (clientX - r.left) / r.width, ry = (clientY - r.top) / r.height;
    return {
      rx, ry, px: clientX - r.left, py: clientY - r.top,
      fx: center.x + (rx - 0.5) * span,
      fyRaw: center.y + (0.5 - ry) * spanY,
    };
  };
  const selectAt = (clientX: number, clientY: number) => {
    const c = coordAt(clientX, clientY); if (!c) return;
    const fx = c.fx, fy = c.fyRaw;
    let best: Poi | null = null; let bestD = 1.05;
    visiblePois.forEach(p => { if (p.cluster) return; const d = Math.hypot(p.cx - fx, p.cy - fy); if (d < bestD) { bestD = d; best = p; } });
    const tx = best ? (best as Poi).tile.x : clampC(Math.round(fx));
    const ty = best ? (best as Poi).tile.y : clampC(Math.round(fy));
    setSel(tileAt(tx, ty, st));
    setTip({ tile: tileAt(tx, ty, st), px: c.px, py: c.py });
  };

  const stop = { onPointerDown: (e: React.PointerEvent) => e.stopPropagation(), onPointerUp: (e: React.PointerEvent) => e.stopPropagation() };
  const blobColor = (p: Poi) => p.tile.kind === "propia"
    ? "radial-gradient(closest-side,rgba(255,217,112,.85),rgba(227,179,65,.35) 55%,transparent 72%)"
    : p.boss
      ? "radial-gradient(closest-side,rgba(255,51,85,.8),rgba(168,85,247,.38) 55%,transparent 72%)"
      : "radial-gradient(closest-side,rgba(225,29,63,.78),rgba(160,20,50,.34) 55%,transparent 72%)";
  const blobOpacity = (p: Poi) => {
    let o = mode === "territorios" ? 0.62 : 0.3;
    if (layers.peligro && p.tile.kind !== "propia") o = Math.min(0.85, o + 0.3);
    return o;
  };
  const markerSize = (p: Poi) => {
    const base = p.tile.kind === "propia" ? 54 : p.boss ? 50 : p.tile.kind === "rival" ? 46 : p.cluster ? 42 : 38;
    return Math.round(base * (span === 9 ? 1 : span === 15 ? 0.86 : 0.72));
  };
  const showLabel = (p: Poi) => layers.nombres || (mode === "territorios" && (p.tile.kind === "rival" || p.tile.kind === "propia"));

  const terrainStyle: React.CSSProperties = span === 25
    ? {
        backgroundImage: `url(${continentImg})`, backgroundRepeat: "no-repeat", backgroundSize: "135% 135%",
        backgroundPosition: `${50 + (center.x / 400) * 32}% ${50 - (center.y / 400) * 32}%`,
      }
    : {
        backgroundImage: `url(${terrainImg})`, backgroundRepeat: "repeat",
        backgroundSize: `${Math.round(ppc * 15)}px auto`,
        backgroundPosition: `${Math.round(-center.x * ppc)}px ${Math.round(center.y * ppc)}px`,
      };

  const selPos = sel ? pos(sel.x, sel.y) : null;

  return (
    <div className="rise">
      <WorldSwitcher active="mapa" go={go} />
      <div className="grid items-start gap-4 lg:grid-cols-[1fr_380px]">
        <section>
          <div ref={stageRef} tabIndex={0} aria-label="Mapa mundial vivo. Arrastra para explorar, flechas del teclado para desplazarte, clic para seleccionar una coordenada."
            className="relative h-[70dvh] min-h-[540px] touch-none select-none overflow-hidden rounded-[2rem] shadow-[0_30px_80px_rgba(0,0,0,.6)] outline-none ring-1 ring-white/15 focus:ring-2 focus:ring-[var(--gold)] lg:h-[calc(100dvh-235px)]"
            onKeyDown={e => {
              const step = e.shiftKey ? 5 : 1;
              if (e.key === "ArrowLeft") { e.preventDefault(); setCenter(c => ({ ...c, x: clampC(c.x - step) })); }
              if (e.key === "ArrowRight") { e.preventDefault(); setCenter(c => ({ ...c, x: clampC(c.x + step) })); }
              if (e.key === "ArrowUp") { e.preventDefault(); setCenter(c => ({ ...c, y: clampC(c.y + step) })); }
              if (e.key === "ArrowDown") { e.preventDefault(); setCenter(c => ({ ...c, y: clampC(c.y - step) })); }
              if (e.key === "+" || e.key === "=") zoomIn();
              if (e.key === "-") zoomOut();
            }}
            onWheel={e => {
              const t = Date.now(); if (t - wheelAt.current < 300) return; wheelAt.current = t;
              if (e.deltaY < 0) zoomIn(); else zoomOut();
            }}
            onPointerDown={e => {
              window.clearInterval(inertia.current);
              drag.current = { sx: e.clientX, sy: e.clientY, cx: center.x, cy: center.y, ppc, moved: false, lx: e.clientX, ly: e.clientY, lt: Date.now(), vx: 0, vy: 0 };
            }}
            onPointerMove={e => {
              const c = coordAt(e.clientX, e.clientY);
              if (c) setLight({ x: c.rx * 100, y: c.ry * 100 });
              const d = drag.current;
              if (d) {
                const dx = e.clientX - d.sx, dy = e.clientY - d.sy;
                if (Math.hypot(dx, dy) > 6) {
                  d.moved = true; setTip(null);
                  const tNow = Date.now(); const dt = Math.max(1, tNow - d.lt);
                  d.vx = -(e.clientX - d.lx) / d.ppc / dt * 16;
                  d.vy = (e.clientY - d.ly) / d.ppc / dt * 16;
                  d.lx = e.clientX; d.ly = e.clientY; d.lt = tNow;
                  setCenter({ x: clampC(d.cx - dx / d.ppc), y: clampC(d.cy + dy / d.ppc) });
                }
              } else if (e.pointerType === "mouse" && c) {
                const tx = clampC(Math.round(c.fx)), ty = clampC(Math.round(c.fyRaw));
                setTip({ tile: tileAt(tx, ty, st), px: c.px, py: c.py });
              }
            }}
            onPointerUp={e => {
              const d = drag.current; drag.current = null;
              if (!d) return;
              if (d.moved) {
                suppressClick.current = Date.now() + 250;
                let vx = d.vx, vy = d.vy;
                if (Math.abs(vx) > 0.02 || Math.abs(vy) > 0.02) {
                  inertia.current = window.setInterval(() => {
                    vx *= 0.9; vy *= 0.9;
                    if (Math.abs(vx) < 0.008 && Math.abs(vy) < 0.008) { window.clearInterval(inertia.current); return; }
                    setCenter(cc => ({ x: clampC(cc.x + vx), y: clampC(cc.y + vy) }));
                  }, 16);
                }
              } else {
                selectAt(e.clientX, e.clientY);
              }
            }}
            onPointerLeave={() => { setTip(null); setLight(null); }}>
            {/* Terreno continuo */}
            <div className="absolute inset-0" style={terrainStyle} aria-hidden />
            <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_52%,rgba(4,8,10,.5)_100%)]" aria-hidden />
            <div className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/45 to-transparent" aria-hidden />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/50 to-transparent" aria-hidden />
            {light && <div className="map-light pointer-events-none absolute z-[3] h-64 w-64 -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ left: `${light.x}%`, top: `${light.y}%` }} aria-hidden />}

            {/* Auras de territorio (blobs orgánicos) */}
            {visiblePois.filter(p => p.tile.kind === "propia" || p.tile.kind === "rival" || p.boss).map((p, i) => {
              const pp = pos(p.cx, p.cy);
              const w = p.tile.kind === "propia" ? (span === 9 ? 46 : span === 15 ? 36 : 27) : (span === 9 ? 34 : span === 15 ? 27 : 20);
              return <div key={`blob-${p.tile.x},${p.tile.y}`} aria-hidden className="blob-aura absolute z-[2] aspect-square"
                style={{ left: `${pp.left}%`, top: `${pp.top}%`, width: `${w}%`, transform: `translate(-50%,-50%) rotate(${(hash2(p.tile.x, p.tile.y) % 70) - 35}deg)`, background: blobColor(p), opacity: blobOpacity(p), animationDelay: `${i * 40}ms` }} />;
            })}

            {/* Senderos + rutas de marcha (curvas Bézier) */}
            <svg className="pointer-events-none absolute inset-0 z-[4] h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
              {pathPairs.map(([a, b], i) => (
                <path key={`path-${i}`} d={curve(pos(a.cx, a.cy), pos(b.cx, b.cy)).d} fill="none" stroke="rgba(255,240,200,.4)" strokeWidth="1.6" strokeDasharray="1.5 3" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
              ))}
              {layers.rutas && st.marches.map(m => {
                const a = pos(home.x, home.y);
                const raw = pos(m.tx, m.ty);
                const b = { left: Math.max(-15, Math.min(115, raw.left)), top: Math.max(-15, Math.min(115, raw.top)) };
                return <path key={m.id} className="route-line" d={curve(a, b).d} fill="none" stroke="#ffd970" strokeWidth="2.4" strokeLinecap="round" opacity="0.95" vectorEffect="non-scaling-stroke" />;
              })}
              {mode === "tactico" && (
                <g stroke="#ffffff" strokeWidth="1" vectorEffect="non-scaling-stroke">
                  {Array.from({ length: span + 2 }, (_, i) => Math.ceil(center.x - half) + i).filter(x => x >= -400 && x <= 400).map(x => {
                    const l = pos(x - 0.5, center.y).left;
                    return <line key={`vx${x}`} x1={l} y1={0} x2={l} y2={100} opacity={gridOp} />;
                  })}
                  {Array.from({ length: Math.ceil(spanY) + 2 }, (_, i) => Math.ceil(center.y - spanY / 2) + i).filter(y => y >= -400 && y <= 400).map(y => {
                    const t = pos(center.x, y + 0.5).top;
                    return <line key={`hy${y}`} x1={0} y1={t} x2={100} y2={t} opacity={gridOp} />;
                  })}
                </g>
              )}
            </svg>
            {mode === "tactico" && span <= 15 && Array.from({ length: span + 1 }, (_, i) => Math.ceil(center.x - half) + i).filter(x => x >= -400 && x <= 400).map(x => (
              <span key={`lx${x}`} aria-hidden className="pointer-events-none absolute top-24 z-[5] -translate-x-1/2 text-[9px] font-bold text-white/70" style={{ left: `${pos(x, center.y).left}%` }}>{x}</span>
            ))}

            {/* Selección: pin + anillos + radio de influencia */}
            {sel && selPos && inPad(sel.x, sel.y, half) && (
              <>
                <div aria-hidden className="pointer-events-none absolute z-[5] aspect-square -translate-x-1/2 -translate-y-1/2 rounded-full border border-[var(--gold2)]/50 bg-[var(--gold)]/10"
                  style={{ left: `${selPos.left}%`, top: `${selPos.top}%`, width: `${(3.4 / span) * 100}%` }} />
                {[0, 1].map(i => (
                  <div key={i} aria-hidden className="ring-expand pointer-events-none absolute z-[5] aspect-square rounded-full border-2 border-[var(--gold2)]"
                    style={{ left: `${selPos.left}%`, top: `${selPos.top}%`, width: `${(2.6 / span) * 100}%`, animationDelay: `${i * 0.85}s` }} />
                ))}
                <span key={`${sel.x},${sel.y}`} aria-hidden className="pin-drop pointer-events-none absolute z-[9] text-3xl drop-shadow-[0_10px_14px_rgba(0,0,0,.6)]"
                  style={{ left: `${selPos.left}%`, top: `${selPos.top}%` }}>📍</span>
              </>
            )}

            {/* Puntos de interés flotantes */}
            {visiblePois.map((p, i) => {
              const pp = pos(p.cx, p.cy);
              const size = markerSize(p);
              const t = p.tile;
              const isSel = sel?.x === t.x && sel?.y === t.y && !p.cluster;
              const label = p.cluster ? `${p.cluster} nodos` : t.name;
              return (
                <button key={`poi-${p.cx.toFixed(1)},${p.cy.toFixed(1)},${p.cluster}`}
                  aria-label={p.cluster ? `Grupo de ${p.cluster} nodos salvajes, toca para acercar` : `${t.name} en ${t.x}, ${t.y}${t.level ? `, nivel ${t.level}` : ""}`}
                  className="poi-marker absolute z-[7] flex -translate-x-1/2 -translate-y-1/2 flex-col items-center"
                  style={{ left: `${pp.left}%`, top: `${pp.top}%`, animationDelay: `${Math.min(i, 14) * 35}ms` }}
                  onPointerUp={p.cluster ? (e) => {
                    e.stopPropagation();
                    const wasMoved = drag.current?.moved; drag.current = null;
                    if (!wasMoved) { setCenter({ x: clampC(p.cx), y: clampC(p.cy) }); setSpan(15); toast(`🔍 Acercando: ${p.cluster} nodos salvajes en esta zona`); }
                  } : undefined}
                  onClick={() => { if (Date.now() < suppressClick.current || p.cluster) return; setSel(tileAt(t.x, t.y, st)); }}>
                  {p.boss && <span aria-hidden className="vortex absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ width: size * 1.7, height: size * 1.7 }} />}
                  <span className={`relative flex items-center justify-center rounded-full shadow-[0_16px_34px_rgba(0,0,0,.55)] ring-2 ${isSel ? "sel-ring" : ""} ${
                    t.kind === "propia" ? "beacon bg-gradient-to-b from-[#ffe9a8] to-[var(--gold)] ring-[var(--gold2)]"
                    : p.boss ? "boss-aura bg-gradient-to-b from-[#5b1030] to-[#2a0a1e] ring-[var(--blood2)]"
                    : t.kind === "rival" ? "bg-gradient-to-b from-[#7a1626] to-[#3d0d18] ring-red-300/70"
                    : t.kind === "liberado" ? "bg-gradient-to-b from-[#fff3c4] to-[#d9a441] ring-[var(--gold2)]"
                    : `bg-[radial-gradient(circle_at_35%_30%,rgba(255,255,255,.85),rgba(255,214,120,.75)_38%,rgba(146,96,32,.9))] ring-amber-100/70 ${layers.recursos ? "orb-glow orb-float" : ""}`}`}
                    style={{ width: size, height: size, fontSize: Math.round(size * 0.52) }}>
                    {p.cluster ? resourceIcon(t) : t.kind === "propia" ? "🏰" : p.boss ? "⚠" : t.kind === "rival" ? "🏰" : t.kind === "liberado" ? "🚩" : resourceIcon(t)}
                    {t.level > 0 && !p.cluster && (
                      <span className={`absolute -right-1.5 -top-1.5 rounded-full px-1.5 text-[10px] font-black shadow ${p.boss ? "bg-[var(--blood2)] text-white" : "bg-black/75 text-[var(--gold2)] ring-1 ring-white/30"}`}>
                        {st.explored.includes(`${t.x},${t.y}`) || t.kind === "propia" ? "" : "~"}{t.level}
                      </span>)}
                    {p.cluster > 0 && <span className="absolute -right-2 -top-2 rounded-full bg-[var(--gold)] px-1.5 text-[11px] font-black text-black shadow">×{p.cluster}</span>}
                  </span>
                  {showLabel(p) && (
                    <span className={`mt-1 max-w-28 truncate rounded-full px-2 py-0.5 text-[10px] font-extrabold text-white shadow ${mode === "territorios" && t.kind === "rival" ? "bg-[#a41623]/85" : "bg-black/55"}`}>
                      {label}{t.kind === "rival" && span === 9 ? ` · ⚡${fmt(t.power)}` : ""}
                    </span>)}
                </button>);
            })}

            {/* Chips de marcha sobre la curva */}
            {layers.rutas && st.marches.map(m => {
              const a = pos(home.x, home.y);
              const raw = pos(m.tx, m.ty);
              const b = { left: Math.max(-15, Math.min(115, raw.left)), top: Math.max(-15, Math.min(115, raw.top)) };
              const cv = curve(a, b);
              const total = Math.max(1, m.arriveAt - m.departAt);
              const p = Math.min(1, Math.max(0, (now - m.departAt) / total));
              const pt = m.phase === "ida" ? quadPoint(a, cv, b, p) : quadPoint(b, cv, a, p);
              const leftSec = Math.max(0, Math.ceil((m.arriveAt - now) / 1000));
              const outside = !inPad(m.tx, m.ty, 0) && m.phase === "ida";
              return (
                <span key={`chip-${m.id}`} className="glass pointer-events-none absolute z-[8] flex -translate-x-1/2 -translate-y-1/2 items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-extrabold"
                  style={{ left: `${Math.max(6, Math.min(94, pt.left))}%`, top: `${Math.max(14, Math.min(88, pt.top))}%` }}>
                  {outside ? "➤ " : ""}{m.mission === "Suministrar" ? "🛒" : m.mission === "Explorar" ? "🧭" : m.mission === "Fundar" ? "👑" : "⚔️"} {Math.floor(leftSec / 60)}:{String(leftSec % 60).padStart(2, "0")}
                </span>);
            })}

            {/* HUD superior + modos de vista */}
            <div className="absolute inset-x-0 top-0 z-30 p-3" {...stop}>
              <div className="flex flex-wrap items-center gap-2">
                <div className="glass flex items-center gap-1.5 rounded-full py-1.5 pl-4 pr-1.5">
                  <b className="font-display text-sm">📍 {Math.round(center.x)} | {Math.round(center.y)}</b>
                  <input aria-label="Coordenada X" type="number" min={-400} max={400} value={jumpX} onChange={e => setJumpX(e.target.value)} className="w-16 rounded-full bg-black/50 px-2 py-1 text-center text-sm outline-none ring-1 ring-white/15 focus:ring-[var(--gold)]" placeholder="X" />
                  <input aria-label="Coordenada Y" type="number" min={-400} max={400} value={jumpY} onChange={e => setJumpY(e.target.value)} className="w-16 rounded-full bg-black/50 px-2 py-1 text-center text-sm outline-none ring-1 ring-white/15 focus:ring-[var(--gold)]" placeholder="Y" />
                  <button className="rounded-full bg-[var(--gold)] px-3 py-1 text-sm font-extrabold text-black" onClick={() => { const x = clampC(parseInt(jumpX) || 0), y = clampC(parseInt(jumpY) || 0); setCenter({ x, y }); toast(`🧭 Saltando a (${x}|${y}) · ${biomeAt(x, y).icon} ${biomeAt(x, y).name}`); }}>Saltar</button>
                </div>
                <span className="glass hidden rounded-full px-3 py-2 text-xs font-extrabold md:block">{zoomName} · mundo 801×801</span>
                <div className="ml-auto flex gap-2">
                  <button aria-label="Brújula: orienta al norte de tu capital" title="Brújula" className="glass flex h-11 w-11 items-center justify-center rounded-full text-lg transition hover:scale-110"
                    onClick={() => { setCenter({ x: home.x, y: clampC(home.y + half) }); toast("🧭 Norte: mirando sobre tu capital"); }}>🧭</button>
                  <button className="glass rounded-full px-4 py-2 text-sm font-extrabold transition hover:scale-105"
                    onClick={() => { setCenter({ x: home.x, y: home.y }); toast(`🏰 De vuelta a ${home.name}`); }}>🏰 Casa</button>
                </div>
              </div>
              <div className="glass mx-auto mt-2 flex w-fit max-w-full rounded-full p-1" role="tablist" aria-label="Modo de vista del mapa">
                {([["exploracion", "🌿 Exploración"], ["territorios", "🗺️ Territorios"], ["tactico", "▦ Táctico"]] as const).map(([id, label]) => (
                  <button key={id} role="tab" aria-selected={mode === id} onClick={() => { setMode(id); if (id === "tactico") setLegend(true); }}
                    className={`rounded-full px-3 py-2 text-xs font-extrabold transition sm:px-5 sm:text-sm ${mode === id ? "bg-gradient-to-r from-[var(--blood)] to-[var(--ember)] text-white shadow-lg" : "text-[var(--muted)] hover:text-white"}`}>{label}</button>
                ))}
              </div>
            </div>

            {/* Dock derecho */}
            <div className="absolute right-3 top-36 z-30 flex flex-col gap-2 sm:top-32" {...stop}>
              {[
                { label: "Acercar zoom", icon: "＋", fn: zoomIn },
                { label: "Alejar zoom", icon: "−", fn: zoomOut },
                { label: "Centrar en tu capital", icon: "◎", fn: () => { setCenter({ x: home.x, y: home.y }); toast(`◎ Centrado en ${home.name}`); } },
                { label: "Capas y leyenda", icon: "🗂️", fn: () => setLegend(v => !v) },
              ].map(b => (
                <button key={b.label} aria-label={b.label} title={b.label} onClick={b.fn}
                  className="glass flex h-11 w-11 items-center justify-center rounded-full text-lg font-black transition hover:scale-110">{b.icon}</button>
              ))}
            </div>

            {legend && (
              <div className="glass sheet-up absolute right-16 top-36 z-30 w-60 max-w-[72vw] rounded-3xl p-3.5 text-sm sm:top-32" {...stop}>
                <b className="font-display">🗂️ Capas y leyenda</b>
                <div className="mt-2 space-y-1 text-[var(--muted)]">
                  <p>🏰 Tu capital (aura dorada) · 🏰 Rival IA (aura carmesí)</p>
                  <p>🪵🪨🌾⛏️ Orbes de recursos salvajes</p>
                  <p>⚠ Monstruo Jefe con vórtice · 🚩 Bloque fundable</p>
                  <p>×N Grupo de nodos: toca para acercar</p>
                  <p>🌿 Exploración sin cuadrícula · 🗺️ Territorios políticos · ▦ Táctico con rejilla</p>
                </div>
                <label className="mt-3 block text-xs font-extrabold">
                  ▦ Transparencia de rejilla táctica: {Math.round(gridOp * 100)}%
                  <input type="range" min={0} max={20} value={Math.round(gridOp * 100)} aria-label="Transparencia de la rejilla táctica"
                    onChange={e => { setGridOp(parseInt(e.target.value) / 100); if (mode !== "tactico") setMode("tactico"); }}
                    className="mt-1 w-full" />
                </label>
                <button className={`${btnGhost} mt-2 w-full rounded-full`} onClick={() => setLegend(false)}>Cerrar leyenda</button>
              </div>
            )}

            {/* Minimapa */}
            <div className="absolute bottom-16 left-3 z-30" {...stop}>
              <button aria-label="Minimapa: toca para saltar a esa zona del mundo"
                className="glass block h-24 w-24 overflow-hidden rounded-2xl p-0 transition hover:scale-105 sm:h-28 sm:w-28"
                onClick={e => {
                  const r = e.currentTarget.getBoundingClientRect();
                  const x = clampC(Math.round(((e.clientX - r.left) / r.width) * 801 - 400));
                  const y = clampC(Math.round(400 - ((e.clientY - r.top) / r.height) * 801));
                  setCenter({ x, y }); toast(`🗺️ Minimapa: saltando a (${x}|${y})`);
                }}>
                <img src={continentImg} alt="" aria-hidden className="h-full w-full object-cover" />
                <span className="absolute rounded-[3px] border-2 border-[var(--gold2)] bg-[var(--gold)]/25 shadow-[0_0_10px_rgba(255,217,112,.8)]"
                  style={{
                    left: `${((center.x - half + 400) / 801) * 100}%`,
                    top: `${((400 - (center.y + half)) / 801) * 100}%`,
                    width: `${Math.max(5, (span / 801) * 100)}%`,
                    height: `${Math.max(5, (span / 801) * 100)}%`,
                  }} />
                <span className="absolute rounded-full bg-[var(--gold2)] shadow-[0_0_8px_#ffd970]" style={{ left: `${((home.x + 400) / 801) * 100}%`, top: `${((400 - home.y) / 801) * 100}%`, width: 7, height: 7, transform: "translate(-50%,-50%)" }} />
              </button>
            </div>

            {/* Capas */}
            <div className="absolute inset-x-0 bottom-3 z-30 flex flex-wrap justify-center gap-1.5 px-2" {...stop}>
              {([["recursos", "🎁 Recursos"], ["peligro", "🔴 Peligro"], ["rutas", "🧵 Rutas"], ["nombres", "🏷️ Nombres"]] as const).map(([k, label]) => (
                <button key={k} aria-pressed={layers[k]} onClick={() => setLayers(l => ({ ...l, [k]: !l[k] }))}
                  className={`rounded-full px-3.5 py-2 text-xs font-extrabold transition sm:text-sm ${layers[k] ? "bg-[var(--gold)] text-black shadow-lg" : "glass text-white/85"}`}>{label}</button>
              ))}
            </div>

            {tip && (
              <div id="map-tooltip" className="glass pointer-events-none absolute z-40 w-60 rounded-2xl p-3 text-sm"
                style={{ left: `min(${tip.px + 14}px, calc(100% - 15.5rem))`, top: Math.min(tip.py + 16, stageW > 640 ? 430 : 380), maxWidth: "72vw" }}>
                <b>{tip.tile.kind === "salvaje" && tip.tile.level < 8 ? resourceIcon(tip.tile) : tip.tile.icon} {tip.tile.name}</b>
                <span className="block text-[var(--muted)]">📍 ({tip.tile.x}|{tip.tile.y}) · {biomeAt(tip.tile.x, tip.tile.y).icon} {biomeAt(tip.tile.x, tip.tile.y).name} · {tip.tile.kind}{tip.tile.level ? ` · Nivel ${tip.tile.level}` : ""}</span>
                {tip.tile.kind === "rival" && <span className="block">👑 Dueño rival · Poder {fmt(tip.tile.power)}</span>}
                {tip.tile.kind === "salvaje" && tip.tile.level >= 8 && <span className="block font-black text-red-300">⚠ Monstruo Jefe</span>}
                {(tip.tile.kind === "rival" || tip.tile.kind === "salvaje") && <span className="block text-[var(--gold2)]">🎁 Recompensa est.: {costText(tip.tile.loot)}</span>}
                {st.explored.includes(`${tip.tile.x},${tip.tile.y}`) && <span className="block text-green-300">🧭 Defensa exacta: {fmt(tip.tile.defense)}</span>}
                <span className="mt-1 block text-xs text-[var(--muted)]">Clic o toque para abrir acciones de marcha</span>
              </div>
            )}
          </div>
          <MarchList st={st} now={now} />
        </section>

        <aside className={sel
          ? "fixed inset-x-2 bottom-20 z-40 max-h-[70dvh] overflow-y-auto rounded-3xl lg:sticky lg:top-[calc(var(--safe-area-inset-top)+150px)] lg:max-h-none lg:overflow-visible"
          : "hidden lg:block"}>
          {sel ? (
            <div className="sheet-up relative">
              <button aria-label="Cerrar panel de casilla" onClick={() => setSel(null)}
                className="glass absolute -top-2 right-3 z-10 flex h-9 w-9 items-center justify-center rounded-full font-black">✕</button>
              <TilePanel key={`${sel.x},${sel.y}`} tile={tileAt(sel.x, sel.y, st)} me={me} civ={civ} setState={setState} toast={toast} enterCity={enterCity} helpSend={helpSend} />
            </div>
          ) : (
            <div className="glass rounded-3xl p-5">
              <h2 className="font-display text-lg font-extrabold">⚔️ Inspector del territorio</h2>
              <p className="mt-2 text-sm text-[var(--muted)]">Sobrevuela el territorio: arrastra para desplazarte, rueda o ＋/− para el zoom ({zoomName}) y toca cualquier punto —un marcador o el terreno libre— para atacar, saquear, explorar, fundar, reforzar o suministrar. Sin cuadrícula: solo aparece si la pides en ▦ Táctico.</p>
              <div className="mt-3 grid grid-cols-2 gap-1.5 text-sm">
                <span className="glass-soft rounded-xl px-2.5 py-2">🏰 {home.name}</span>
                <span className="glass-soft rounded-xl px-2.5 py-2">📍 ({home.x}|{home.y})</span>
                <span className="glass-soft rounded-xl px-2.5 py-2">🐎 {st.marches.length} marchas</span>
                <span className="glass-soft rounded-xl px-2.5 py-2">👑 {st.villages.length} fortalezas</span>
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}

function MapView2026({ me, civ, setState, toast, now, go }: { me: Governor; civ: Civ; setState: SetStateFn; toast: (m: string, e?: boolean) => void; now: number; go: (v: string) => void }) {
  const st = me.state;
  const home = st.villages.find(v => v.id === st.activeVillage) ?? st.villages[0];
  const [center, setCenter] = useState({ x: home.x, y: home.y });
  const [size, setSize] = useState<9 | 13 | 21>(9);
  const [sel, setSel] = useState<Tile | null>(null);
  const [tip, setTip] = useState<{ tile: Tile; px: number; py: number } | null>(null);
  const [jumpX, setJumpX] = useState("0"); const [jumpY, setJumpY] = useState("0");
  const [layers, setLayers] = useState({ recursos: true, peligro: false, rutas: true, nombres: true });
  const [legend, setLegend] = useState(false);
  const drag = useRef<{ sx: number; sy: number; cx: number; cy: number; moved: boolean; vx: number; vy: number; lx: number; ly: number } | null>(null);
  const wheelAt = useRef(0);
  const clampC = (v: number) => Math.max(-400, Math.min(400, v));
  const half = Math.floor(size / 2);
  const zoomName = size === 9 ? "Táctico 9×9" : size === 13 ? "Regional 13×13" : "Estratégico 21×21";
  const zoomIn = () => setSize(s => (s === 21 ? 13 : 9));
  const zoomOut = () => setSize(s => (s === 9 ? 13 : 21));

  const cells: Tile[] = [];
  for (let dy = half; dy >= -half; dy--) for (let dx = -half; dx <= half; dx++) {
    const x = center.x + dx, y = center.y + dy;
    if (x < -400 || x > 400 || y < -400 || y > 400) cells.push({ x, y, kind: "vacio", name: "Fuera del mundo", icon: "🌑", level: 0, power: 0, defense: 0, loot: emptyRes() });
    else cells.push(tileAt(x, y, st));
  }
  const pctOf = (x: number, y: number) => ({
    left: ((x - (center.x - half)) / Math.max(1, size - 1)) * 100,
    top: (((center.y + half) - y) / Math.max(1, size - 1)) * 100,
  });
  const inView = (x: number, y: number) => Math.abs(x - center.x) <= half && Math.abs(y - center.y) <= half;

  return (
    <div className="rise">
      <WorldSwitcher active="mapa" go={go} />
      <div className="grid items-start gap-4 lg:grid-cols-[1fr_380px]">
        <section>
          <div className="relative overflow-hidden rounded-[2rem] shadow-[0_30px_80px_rgba(0,0,0,.6)] ring-1 ring-white/15 outline-none focus:ring-2 focus:ring-[var(--gold)]"
            tabIndex={0} aria-label="Mapa mundial. Flechas del teclado para desplazarte."
            onKeyDown={e => {
              const step = e.shiftKey ? 5 : 1;
              if (e.key === "ArrowLeft") { e.preventDefault(); setCenter(c => ({ ...c, x: clampC(c.x - step) })); }
              if (e.key === "ArrowRight") { e.preventDefault(); setCenter(c => ({ ...c, x: clampC(c.x + step) })); }
              if (e.key === "ArrowUp") { e.preventDefault(); setCenter(c => ({ ...c, y: clampC(c.y + step) })); }
              if (e.key === "ArrowDown") { e.preventDefault(); setCenter(c => ({ ...c, y: clampC(c.y - step) })); }
              if (e.key === "+" || e.key === "=") zoomIn();
              if (e.key === "-") zoomOut();
            }}
            onWheel={e => {
              const t = Date.now(); if (t - wheelAt.current < 280) return; wheelAt.current = t;
              if (e.deltaY < 0) zoomIn(); else zoomOut();
            }}>
            <img src={continentImg} alt="Continente de los Reinos Salvajes con sus biomas" className="absolute inset-0 h-full w-full scale-110 object-cover" />
            <div className="absolute inset-0 bg-gradient-to-b from-[#060a12]/72 via-[#060a12]/38 to-[#060a12]/78" />

            {/* HUD superior */}
            <div className="relative z-30 flex flex-wrap items-center gap-2 p-3">
              <div className="glass flex items-center gap-1.5 rounded-full py-1.5 pl-4 pr-1.5">
                <b className="font-display text-sm">📍 {center.x} | {center.y}</b>
                <input aria-label="Coordenada X" type="number" min={-400} max={400} value={jumpX} onChange={e => setJumpX(e.target.value)} className="w-16 rounded-full bg-black/50 px-2 py-1 text-center text-sm outline-none ring-1 ring-white/15 focus:ring-[var(--gold)]" placeholder="X" />
                <input aria-label="Coordenada Y" type="number" min={-400} max={400} value={jumpY} onChange={e => setJumpY(e.target.value)} className="w-16 rounded-full bg-black/50 px-2 py-1 text-center text-sm outline-none ring-1 ring-white/15 focus:ring-[var(--gold)]" placeholder="Y" />
                <button className="rounded-full bg-[var(--gold)] px-3 py-1 text-sm font-extrabold text-black" onClick={() => { const x = clampC(parseInt(jumpX) || 0), y = clampC(parseInt(jumpY) || 0); setCenter({ x, y }); toast(`🧭 Saltando a (${x}|${y}) · ${biomeAt(x, y).icon} ${biomeAt(x, y).name}`); }}>Saltar</button>
              </div>
              <span className="glass hidden rounded-full px-3 py-2 text-xs font-extrabold sm:block">{zoomName} · mundo 801×801</span>
              <div className="ml-auto flex gap-2">
                <button aria-label="Brújula: orienta al norte de tu capital" title="Brújula" className="glass flex h-11 w-11 items-center justify-center rounded-full text-lg transition hover:scale-110"
                  onClick={() => { setCenter({ x: home.x, y: clampC(home.y + half) }); toast("🧭 Norte: mirando sobre tu capital"); }}>🧭</button>
                <button className="glass rounded-full px-4 py-2 text-sm font-extrabold transition hover:scale-105"
                  onClick={() => { setCenter({ x: home.x, y: home.y }); toast(`🏰 De vuelta a ${home.name}`); }}>🏰 Casa</button>
              </div>
            </div>

            {/* Rejilla */}
            <div className="relative z-10 touch-none select-none px-3 pb-24 pt-1 sm:px-14"
              onPointerDown={e => { drag.current = { sx: e.clientX, sy: e.clientY, cx: center.x, cy: center.y, moved: false, vx: 0, vy: 0, lx: center.x, ly: center.y }; }}
              onPointerMove={e => {
                const d = drag.current; if (!d) return;
                const cellPx = size === 9 ? 58 : size === 13 ? 44 : 30;
                const dx = Math.round((e.clientX - d.sx) / cellPx), dy = Math.round((e.clientY - d.sy) / cellPx);
                if (dx || dy) {
                  d.moved = true;
                  const nx = clampC(d.cx - dx), ny = clampC(d.cy + dy);
                  d.vx = nx - d.lx; d.vy = ny - d.ly; d.lx = nx; d.ly = ny;
                  setCenter({ x: nx, y: ny });
                }
              }}
              onPointerUp={() => {
                const d = drag.current;
                if (d?.moved && (d.vx || d.vy)) {
                  let vx = d.vx, vy = d.vy, n = 0;
                  const iv = window.setInterval(() => {
                    n += 1; vx = Math.trunc(vx / 2); vy = Math.trunc(vy / 2);
                    if ((!vx && !vy) || n > 4) { window.clearInterval(iv); return; }
                    setCenter(c => ({ x: clampC(c.x + vx), y: clampC(c.y + vy) }));
                  }, 70);
                }
                window.setTimeout(() => { drag.current = null; }, 0);
              }}
              onPointerLeave={() => setTip(null)}>
              <div className="relative">
                <div className="grid" style={{ gridTemplateColumns: `repeat(${size},minmax(0,1fr))`, gap: size === 21 ? 2 : 5 }}>
                  {cells.map(t => {
                    const out = t.x < -400 || t.x > 400 || t.y < -400 || t.y > 400;
                    const biome = biomeAt(t.x, t.y);
                    const boss = t.kind === "salvaje" && t.level >= 8;
                    const explored = st.explored.includes(`${t.x},${t.y}`);
                    const danger = layers.peligro && t.level >= 7;
                    const resGlow = layers.recursos && (t.kind === "salvaje" || t.kind === "rival");
                    const icon = t.kind === "propia" ? "🏰" : t.kind === "rival" ? "🏯" : t.kind === "liberado" ? "🏳️" : t.kind === "salvaje" ? t.icon : size === 21 ? "" : biome.icon;
                    return (
                      <button key={`${t.x},${t.y}`} disabled={out} aria-label={`${t.name} en ${t.x}, ${t.y}, ${biome.name}`}
                        onMouseEnter={e => { const r = (e.currentTarget.closest("[data-mapgrid]") as HTMLElement)?.getBoundingClientRect(); setTip({ tile: t, px: e.clientX - (r?.left ?? 0), py: e.clientY - (r?.top ?? 0) }); }}
                        onClick={e => { if (drag.current?.moved) return; setSel(t); const r = (e.currentTarget.closest("[data-mapgrid]") as HTMLElement)?.getBoundingClientRect(); setTip({ tile: t, px: e.clientX - (r?.left ?? 0), py: e.clientY - (r?.top ?? 0) }); }}
                        className={`map-cell relative flex aspect-square flex-col items-center justify-center rounded-xl ring-1 backdrop-blur-[2px] ${t.kind === "propia" ? "beacon ring-2 ring-[var(--gold2)]" : boss ? "boss-aura ring-2 ring-[var(--blood2)]" : danger ? "ring-red-400" : resGlow ? "ring-[var(--gold)]/70" : "ring-white/15"} ${sel?.x === t.x && sel?.y === t.y ? "sel-ring z-[4]" : ""}`}
                        style={{ background: danger ? "linear-gradient(145deg,rgba(225,29,63,.68),rgba(120,10,30,.55))" : out ? "rgba(0,0,0,.65)" : biome.bg }}>
                        <span className={`leading-none drop-shadow ${size === 9 ? "text-xl sm:text-2xl" : size === 13 ? "text-base sm:text-lg" : "text-[11px] sm:text-xs"}`}>{icon}</span>
                        {t.level > 0 && size !== 21 && <span className={`absolute -right-1 -top-1 rounded-full px-1 text-[9px] font-black ${boss ? "bg-[var(--blood2)] text-white" : "bg-black/70 text-[var(--gold2)] ring-1 ring-white/25"}`}>{boss ? "⚠" : ""}{explored || t.kind === "propia" ? "" : "~"}{t.level}</span>}
                        {t.kind === "rival" && size === 9 && <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-black/70 px-1 text-[9px] font-bold text-red-200">⚡{fmt(t.power)}</span>}
                        {layers.nombres && t.kind === "rival" && size !== 21 && <span className="mt-0.5 max-w-full truncate px-0.5 text-[9px] font-extrabold leading-none text-white drop-shadow">{t.name.replace("Casa ", "")}</span>}
                        {size === 9 && <span className="mt-0.5 text-[9px] font-bold leading-none text-white/75">{t.x}|{t.y}</span>}
                      </button>);
                  })}
                </div>
                <div data-mapgrid className="pointer-events-none absolute inset-0" />
                {layers.rutas && st.marches.length > 0 && (
                  <>
                    <svg className="pointer-events-none absolute inset-0 z-[5] h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
                      {st.marches.map(m => {
                        const a = pctOf(home.x, home.y); const b = pctOf(m.tx, m.ty);
                        return <line key={m.id} className="route-line" x1={a.left} y1={a.top} x2={Math.max(-5, Math.min(105, b.left))} y2={Math.max(-5, Math.min(105, b.top))} stroke="#ffd970" strokeWidth="0.7" strokeLinecap="round" opacity="0.9" />;
                      })}
                    </svg>
                    {st.marches.map(m => {
                      const a = pctOf(home.x, home.y); const b = pctOf(m.tx, m.ty);
                      const total = Math.max(1, m.arriveAt - m.departAt);
                      const p = Math.min(1, Math.max(0, (now - m.departAt) / total));
                      const from = m.phase === "ida" ? a : b; const to = m.phase === "ida" ? b : a;
                      const px = Math.max(2, Math.min(98, from.left + (to.left - from.left) * p));
                      const py = Math.max(2, Math.min(98, from.top + (to.top - from.top) * p));
                      const leftSec = Math.max(0, Math.ceil((m.arriveAt - now) / 1000));
                      const outside = !inView(m.tx, m.ty) && m.phase === "ida";
                      return (
                        <span key={m.id} className="glass pointer-events-none absolute z-[6] flex -translate-x-1/2 -translate-y-1/2 items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-extrabold"
                          style={{ left: `${px}%`, top: `${py}%` }}>
                          {outside ? "➤ " : ""}{m.mission === "Suministrar" ? "🛒" : m.mission === "Explorar" ? "🧭" : m.mission === "Fundar" ? "👑" : "⚔️"} {Math.floor(leftSec / 60)}:{String(leftSec % 60).padStart(2, "0")}
                        </span>);
                    })}
                  </>
                )}
                {tip && (
                  <div id="map-tooltip" className="glass pointer-events-none absolute z-20 w-60 rounded-2xl p-3 text-sm"
                    style={{ left: `min(${tip.px + 14}px, calc(100% - 15.5rem))`, top: tip.py + 16, maxWidth: "72vw" }}>
                    <b>{tip.tile.icon} {tip.tile.name}</b>
                    <span className="block text-[var(--muted)]">📍 ({tip.tile.x}|{tip.tile.y}) · {biomeAt(tip.tile.x, tip.tile.y).icon} {biomeAt(tip.tile.x, tip.tile.y).name} · {tip.tile.kind}{tip.tile.level ? ` · Nivel ${tip.tile.level}` : ""}</span>
                    {tip.tile.kind === "rival" && <span className="block">👑 Dueño rival · Poder {fmt(tip.tile.power)}</span>}
                    {tip.tile.kind === "salvaje" && tip.tile.level >= 8 && <span className="block font-black text-red-300">⚠ Monstruo Jefe</span>}
                    {(tip.tile.kind === "rival" || tip.tile.kind === "salvaje") && <span className="block text-[var(--gold2)]">🎁 Recompensa est.: {costText(tip.tile.loot)}</span>}
                    {st.explored.includes(`${tip.tile.x},${tip.tile.y}`) && <span className="block text-green-300">🧭 Defensa exacta: {fmt(tip.tile.defense)}</span>}
                    <span className="mt-1 block text-xs text-[var(--muted)]">Clic para abrir acciones de marcha</span>
                  </div>
                )}
              </div>
            </div>

            {/* Dock derecho */}
            <div className="absolute right-3 top-24 z-30 flex flex-col gap-2">
              {[
                { label: "Acercar zoom", icon: "＋", fn: zoomIn },
                { label: "Alejar zoom", icon: "−", fn: zoomOut },
                { label: "Centrar en tu capital", icon: "◎", fn: () => { setCenter({ x: home.x, y: home.y }); toast(`◎ Centrado en ${home.name}`); } },
                { label: "Capas y leyenda", icon: "🗂️", fn: () => setLegend(v => !v) },
              ].map(b => (
                <button key={b.label} aria-label={b.label} title={b.label} onClick={b.fn}
                  className="glass flex h-11 w-11 items-center justify-center rounded-full text-lg font-black transition hover:scale-110">{b.icon}</button>
              ))}
            </div>

            {legend && (
              <div className="glass sheet-up absolute right-16 top-24 z-30 w-56 rounded-3xl p-3.5 text-sm">
                <b className="font-display">🗂️ Capas y leyenda</b>
                <div className="mt-2 space-y-1 text-[var(--muted)]">
                  <p>🏰 Tu capital · 🏯 Rival IA · 🏳️ Liberado</p>
                  <p>🌲 Bosque · 💧 Río · ⛰️ Montaña · 🏜️ Desierto</p>
                  <p>❄️ Nieve al norte · 🌋 Volcán al este</p>
                  <p>⚠ Monstruo Jefe (nivel 8+)</p>
                </div>
                <button className={`${btnGhost} mt-2 w-full rounded-full`} onClick={() => setLegend(false)}>Cerrar leyenda</button>
              </div>
            )}

            {/* Minimapa */}
            <button aria-label="Minimapa: toca para saltar a esa zona del mundo"
              className="glass absolute bottom-16 left-3 z-30 block h-24 w-24 overflow-hidden rounded-2xl p-0 transition hover:scale-105 sm:h-28 sm:w-28"
              onClick={e => {
                const r = e.currentTarget.getBoundingClientRect();
                const x = clampC(Math.round(((e.clientX - r.left) / r.width) * 801 - 400));
                const y = clampC(Math.round(400 - ((e.clientY - r.top) / r.height) * 801));
                setCenter({ x, y }); toast(`🗺️ Minimapa: saltando a (${x}|${y})`);
              }}>
              <img src={continentImg} alt="" aria-hidden className="h-full w-full object-cover" />
              <span className="absolute rounded-[3px] border-2 border-[var(--gold2)] bg-[var(--gold)]/25 shadow-[0_0_10px_rgba(255,217,112,.8)]"
                style={{
                  left: `${((center.x - half + 400) / 801) * 100}%`,
                  top: `${((400 - (center.y + half)) / 801) * 100}%`,
                  width: `${Math.max(5, (size / 801) * 100)}%`,
                  height: `${Math.max(5, (size / 801) * 100)}%`,
                }} />
              <span className="absolute rounded-full bg-[var(--gold2)] shadow-[0_0_8px_#ffd970]" style={{ left: `${((home.x + 400) / 801) * 100}%`, top: `${((400 - home.y) / 801) * 100}%`, width: 7, height: 7, transform: "translate(-50%,-50%)" }} />
            </button>

            {/* Filtros / capas */}
            <div className="absolute inset-x-0 bottom-3 z-30 flex flex-wrap justify-center gap-1.5 px-2">
              {([["recursos", "🎁 Recursos"], ["peligro", "🔴 Peligro"], ["rutas", "🧵 Rutas"], ["nombres", "🏷️ Nombres"]] as const).map(([k, label]) => (
                <button key={k} aria-pressed={layers[k]} onClick={() => setLayers(l => ({ ...l, [k]: !l[k] }))}
                  className={`rounded-full px-3.5 py-2 text-xs font-extrabold transition sm:text-sm ${layers[k] ? "bg-[var(--gold)] text-black shadow-lg" : "glass text-white/85"}`}>{label}</button>
              ))}
            </div>
          </div>
          <MarchList st={st} now={now} />
        </section>

        <aside className={sel
          ? "fixed inset-x-2 bottom-20 z-40 max-h-[70dvh] overflow-y-auto rounded-3xl lg:sticky lg:top-[calc(var(--safe-area-inset-top)+150px)] lg:max-h-none lg:overflow-visible"
          : "hidden lg:block"}>
          {sel ? (
            <div className="sheet-up relative">
              <button aria-label="Cerrar panel de casilla" onClick={() => setSel(null)}
                className="glass absolute -top-2 right-3 z-10 flex h-9 w-9 items-center justify-center rounded-full font-black">✕</button>
              <TilePanel key={`${sel.x},${sel.y}`} tile={tileAt(sel.x, sel.y, st)} me={me} civ={civ} setState={setState} toast={toast} />
            </div>
          ) : (
            <div className="glass rounded-3xl p-5">
              <h2 className="font-display text-lg font-extrabold">⚔️ Inspector de casilla</h2>
              <p className="mt-2 text-sm text-[var(--muted)]">Toca una casilla para atacar, saquear, explorar, fundar, reforzar o suministrar. Arrastra para explorar el continente, usa la rueda o ＋/− para el zoom ({zoomName}) y las flechas del teclado para moverte.</p>
              <div className="mt-3 grid grid-cols-2 gap-1.5 text-sm">
                <span className="glass-soft rounded-xl px-2.5 py-2">🏰 {home.name}</span>
                <span className="glass-soft rounded-xl px-2.5 py-2">📍 ({home.x}|{home.y})</span>
                <span className="glass-soft rounded-xl px-2.5 py-2">🐎 {st.marches.length} marchas</span>
                <span className="glass-soft rounded-xl px-2.5 py-2">👑 {st.villages.length} fortalezas</span>
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}

/* ================= CAPITAL (vista anterior, sustituida) ================= */
function CapitalView({ me, civ, setState, toast, go }: { me: Governor; civ: Civ; setState: (f: (s: GameState) => GameState) => void; toast: (m: string, e?: boolean) => void; go: (v: string) => void }) {
  const st = me.state; const [sel, setSel] = useState<number | null>(0); const [wallSel, setWallSel] = useState<number | null>(null);
  const unlocked = unlockedSlots(st); const prod = production(st);
  const spotPos = (i: number) => {
    if (i === 0) return { x: 50, y: 50 };
    if (i <= 8) { const a = ((i - 1) / 8) * Math.PI * 2 - Math.PI / 2; return { x: 50 + Math.cos(a) * 21, y: 50 + Math.sin(a) * 21 }; }
    const a = ((i - 9) / 16) * Math.PI * 2 - Math.PI / 2; return { x: 50 + Math.cos(a) * 36, y: 50 + Math.sin(a) * 36 };
  };
  const build = (type: string) => {
    if (sel === null) return;
    const cost = BUILDINGS[type].cost;
    if (!canPay(st.resources, cost)) return toast(`Recursos insuficientes: necesitas ${costText(cost)}`, true);
    setState(s => { s.resources = pay(s.resources, cost); s.spots[sel] = { type, level: 1 }; return s; });
    toast(`${BUILDINGS[type].icon} ${BUILDINGS[type].name} construido`);
  };
  const upgrade = () => {
    if (sel === null) return; const b = st.spots[sel]; if (!b) return;
    const cost: Partial<Res> = {}; RES_META.forEach(m => { const v = (BUILDINGS[b.type].cost[m.k] ?? 0) * (b.level + 1); if (v) cost[m.k] = v; });
    if (!canPay(st.resources, cost)) return toast(`Recursos insuficientes: necesitas ${costText(cost)}`, true);
    setState(s => { s.resources = pay(s.resources, cost); if (s.spots[sel]) s.spots[sel]!.level += 1; return s; });
    toast(`${BUILDINGS[b.type].icon} ${BUILDINGS[b.type].name} sube a nivel ${b.level + 1}${b.type === "castle" ? ` · plazas desbloqueadas: ${Math.min(25, 9 + (b.level + 1) * 2)}/25` : ""}`);
  };
  const recruit = (u: UnitDef, n: number) => {
    const cost: Partial<Res> = {}; RES_META.forEach(m => { const v = (u.cost[m.k] ?? 0) * n; if (v) cost[m.k] = v; });
    if (!canPay(st.resources, cost)) return toast(`Recursos insuficientes para ${n}× ${u.name}: ${costText(cost)}`, true);
    setState(s => { s.resources = pay(s.resources, cost); s.troops[u.id] = (s.troops[u.id] ?? 0) + n; return s; });
    toast(`${u.icon} +${n} ${u.name} en la guarnición`);
  };
  const upgradeWall = (i: number) => {
    const cost = { clay: 200 * (st.walls[i] + 1), wood: 120 * (st.walls[i] + 1) };
    if (!canPay(st.resources, cost)) return toast(`Recursos insuficientes: ${costText(cost)}`, true);
    setState(s => { s.resources = pay(s.resources, cost); s.walls[i] += 1; return s; });
    toast(`🧱 Bastión ${i + 1} sube a nivel ${st.walls[i] + 1} (+120 defensa)`);
  };
  const selBuilding = sel !== null ? st.spots[sel] : null;
  const recruitCats: Record<string, string[]> = { barracks: ["Infantería", "Colono"], archery: ["Arquería"], stable: ["Caballería", "Asedio", "Comerciante"] };
  return (
    <div className="grid gap-4 lg:grid-cols-[1.15fr_.85fr]">
      <section className={`${panel} overflow-hidden`}>
        <div className="relative">
          <img src={cityImg} alt="Capital circular amurallada con dragón" className="h-36 w-full object-cover sm:h-44" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#171210] via-transparent to-black/30" />
          <div className="absolute bottom-2 left-3 rounded-lg bg-black/65 px-3 py-1.5">
            <b className="font-display">{st.villages.find(v => v.id === st.activeVillage)?.name}</b>
            <span className="block text-xs text-[var(--muted)]">🏰 Castillo Nv.{castleLevel(st)} · Plazas {unlocked}/25 · Población {troopCount(st)} · Defensa {fmt(defensePower(st, civ))}</span>
          </div>
        </div>
        <div className="relative mx-auto aspect-square w-full max-w-[560px]">
          <div className="absolute inset-[3%] rounded-full border-4 border-dashed border-[#6b4a2a] bg-[radial-gradient(circle,#2a1d14_0%,#171210_70%)]" />
          {st.walls.map((lvl, i) => {
            const a = (i / WALL_SLOTS) * Math.PI * 2 - Math.PI / 2;
            return <button key={i} aria-label={`Bastión de muralla ${i + 1} nivel ${lvl}`} onClick={() => { setWallSel(i); setSel(null); }}
              className={`absolute flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded-lg border text-sm ${wallSel === i ? "border-[var(--gold)] bg-[#c9a22733]" : "border-[#6b4a2a] bg-[#241a12]"}`}
              style={{ left: `${50 + Math.cos(a) * 47}%`, top: `${50 + Math.sin(a) * 47}%` }}>🧱<span className="text-[10px] font-black text-[var(--gold2)]">{lvl}</span></button>;
          })}
          {st.spots.map((b, i) => {
            const p = spotPos(i); const locked = i >= unlocked;
            return <button key={i} aria-label={locked ? `Plaza ${i + 1} bloqueada` : b ? `${BUILDINGS[b.type].name} nivel ${b.level}` : `Plaza ${i + 1} vacía`}
              onClick={() => { if (locked) { toast(`🔒 Plaza bloqueada: sube el Castillo (desbloqueadas ${unlocked}/25)`, true); return; } setSel(i); setWallSel(null); }}
              className={`absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded-full border ${i === 0 ? "h-16 w-16 text-3xl" : "h-11 w-11 text-lg sm:h-12 sm:w-12"} ${sel === i ? "border-[var(--gold)] bg-[#c9a22730] shadow-[0_0_18px_#c9a22766]" : locked ? "border-[#3a2c1e] bg-black/60 opacity-60" : "border-[var(--line)] bg-[#2b1e15] hover:border-[var(--gold)]"}`}
              style={{ left: `${p.x}%`, top: `${p.y}%` }}>
              {locked ? "🔒" : b ? BUILDINGS[b.type].icon : "＋"}
              {b && <span className="text-[10px] font-black leading-none text-[var(--gold2)]">Nv.{b.level}</span>}
            </button>;
          })}
        </div>
        <p className="px-4 pb-4 text-center text-sm text-[var(--muted)]">25 plazas interiores y 8 bastiones de muralla. Toca una plaza o un bastión para construir, mejorar o reclutar.</p>
      </section>

      <section className="space-y-4">
        <div className={`${panel} p-4`}>
          <h2 className="font-display text-lg font-black">📈 Producción y defensa</h2>
          <div className="mt-2 grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">
            {RES_META.map(m => <div key={m.k} className="rounded-lg bg-black/40 p-2">{m.icon} {m.name}<b className="block text-[var(--gold2)]">+{prod[m.k].toFixed(2)}/s</b></div>)}
            <div className="rounded-lg bg-black/40 p-2">🛡️ Defensa total<b className="block text-[var(--gold2)]">{fmt(defensePower(st, civ))}</b></div>
          </div>
          <h3 className="mt-4 font-bold">⚔️ Guarnición ({civ.icon} {civ.name})</h3>
          <div className="mt-1 grid grid-cols-2 gap-1 text-sm">
            {civ.units.map(u => <span key={u.id} className="rounded bg-black/30 px-2 py-1">{u.icon} {u.name}: <b>{st.troops[u.id] ?? 0}</b></span>)}
          </div>
        </div>

        <div className={`${panel} p-4`}>
          {wallSel !== null ? (
            <>
              <h2 className="font-display text-lg font-black">🧱 Bastión {wallSel + 1} · Nivel {st.walls[wallSel]}</h2>
              <p className="mt-1 text-sm text-[var(--muted)]">Cada nivel de bastión suma +120 de defensa a la capital. Defensa actual de murallas: {fmt(st.walls.reduce((a, b) => a + b, 0) * 120)}.</p>
              <button className={`${btnGold} mt-3`} onClick={() => upgradeWall(wallSel)}>Mejorar bastión · {costText({ clay: 200 * (st.walls[wallSel] + 1), wood: 120 * (st.walls[wallSel] + 1) })}</button>
            </>
          ) : sel === null ? <p className="text-[var(--muted)]">Toca una plaza de la capital.</p>
          : !selBuilding ? (
            <>
              <h2 className="font-display text-lg font-black">Plaza {sel + 1} vacía</h2>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {Object.entries(BUILDINGS).filter(([k]) => k !== "castle").map(([k, b]) => (
                  <button key={k} onClick={() => build(k)} className="rounded-xl border border-[var(--line)] bg-black/40 p-3 text-left hover:border-[var(--gold)]">
                    <b>{b.icon} {b.name}</b><span className="block text-xs text-[var(--muted)]">{b.desc}</span><span className="mt-1 block text-xs font-bold text-[var(--gold2)]">{costText(b.cost)}</span>
                  </button>))}
              </div>
            </>
          ) : (
            <>
              <h2 className="font-display text-lg font-black">{BUILDINGS[selBuilding.type].icon} {BUILDINGS[selBuilding.type].name} · Nivel {selBuilding.level}</h2>
              <p className="mt-1 text-sm text-[var(--muted)]">{BUILDINGS[selBuilding.type].desc}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button className={btnGold} onClick={upgrade}>⬆️ Mejorar a Nv.{selBuilding.level + 1} · {costText(Object.fromEntries(RES_META.map(m => [m.k, (BUILDINGS[selBuilding.type].cost[m.k] ?? 0) * (selBuilding.level + 1)])))}</button>
                {selBuilding.type === "market" && <button className={btnBlood} onClick={() => go("mercado")}>⚖️ Abrir mercado</button>}
              </div>
              {recruitCats[selBuilding.type] && (
                <div className="mt-4 space-y-2">
                  <h3 className="font-bold">Reclutar ({civ.name})</h3>
                  {civ.units.filter(u => recruitCats[selBuilding.type].includes(u.cat)).map(u => (
                    <div key={u.id} className="flex flex-wrap items-center gap-2 rounded-lg bg-black/40 p-2 text-sm">
                      <span className="min-w-0 flex-1"><b>{u.icon} {u.name}</b> <span className="text-[var(--muted)]">⚔️{u.atk} 🛡️{u.def} 🏃{u.speed}/h 🎒{u.cap} · tienes {st.troops[u.id] ?? 0}</span><span className="block text-xs text-[var(--gold2)]">{costText(u.cost)} / unidad</span></span>
                      {[1, 5, 10].map(n => <button key={n} className={btnGhost} onClick={() => recruit(u, n)}>+{n}</button>)}
                    </div>))}
                </div>
              )}
            </>
          )}
        </div>
      </section>
    </div>
  );
}

/* ================= MAPA ================= */
function MapView({ me, civ, setState, toast, now }: { me: Governor; civ: Civ; setState: (f: (s: GameState) => GameState) => void; toast: (m: string, e?: boolean) => void; now: number }) {
  const st = me.state;
  const home = st.villages.find(v => v.id === st.activeVillage) ?? st.villages[0];
  const [center, setCenter] = useState({ x: home.x, y: home.y });
  const [sel, setSel] = useState<Tile | null>(null);
  const [tip, setTip] = useState<{ tile: Tile; px: number; py: number } | null>(null);
  const [jumpX, setJumpX] = useState("0"); const [jumpY, setJumpY] = useState("0");
  const drag = useRef<{ sx: number; sy: number; cx: number; cy: number; moved: boolean } | null>(null);
  const clampC = (v: number) => Math.max(-400, Math.min(400, v));
  const cells: Tile[] = [];
  for (let dy = 4; dy >= -4; dy--) for (let dx = -4; dx <= 4; dx++) {
    const x = center.x + dx, y = center.y + dy;
    if (x < -400 || x > 400 || y < -400 || y > 400) cells.push({ x, y, kind: "vacio", name: "Fuera del mundo", icon: "🌑", level: 0, power: 0, defense: 0, loot: emptyRes() });
    else cells.push(tileAt(x, y, st));
  }
  return (
    <div className="grid gap-4 lg:grid-cols-[1.1fr_.9fr]">
      <section className={`${panel} p-3 sm:p-4`}>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <b className="font-display">🗺️ Centro ({center.x}|{center.y})</b>
          <span className="text-xs text-[var(--muted)]">Mundo 801×801 · X/Y de -400 a +400 · arrastra para explorar</span>
          <div className="ml-auto flex flex-wrap items-center gap-1">
            <input aria-label="Coordenada X" type="number" min={-400} max={400} value={jumpX} onChange={e => setJumpX(e.target.value)} className="w-20 rounded-lg border border-[var(--line)] bg-black/50 px-2 py-1.5" placeholder="X" />
            <input aria-label="Coordenada Y" type="number" min={-400} max={400} value={jumpY} onChange={e => setJumpY(e.target.value)} className="w-20 rounded-lg border border-[var(--line)] bg-black/50 px-2 py-1.5" placeholder="Y" />
            <button className={btnGold} onClick={() => { const x = clampC(parseInt(jumpX) || 0), y = clampC(parseInt(jumpY) || 0); setCenter({ x, y }); toast(`🧭 Saltando a (${x}|${y})`); }}>Saltar</button>
            <button className={btnBlood} onClick={() => { setCenter({ x: home.x, y: home.y }); toast(`🏰 De vuelta a ${home.name}`); }}>🏰 Casa</button>
          </div>
        </div>
        <div className="relative touch-none select-none"
          onPointerDown={e => { drag.current = { sx: e.clientX, sy: e.clientY, cx: center.x, cy: center.y, moved: false }; }}
          onPointerMove={e => {
            const d = drag.current; if (!d) return;
            const dx = Math.round((e.clientX - d.sx) / 56), dy = Math.round((e.clientY - d.sy) / 56);
            if (dx || dy) { d.moved = true; setCenter({ x: clampC(d.cx - dx), y: clampC(d.cy + dy) }); }
          }}
          onPointerUp={() => { window.setTimeout(() => { drag.current = null; }, 0); }}
          onPointerLeave={() => setTip(null)}>
          <div className="grid grid-cols-9 gap-1">
            {cells.map(t => {
              const out = t.x < -400 || t.x > 400 || t.y < -400 || t.y > 400;
              const explored = st.explored.includes(`${t.x},${t.y}`);
              const bg = t.kind === "propia" ? "bg-[#c9a22733] border-[var(--gold)]" : t.kind === "rival" ? "bg-[#a4162333] border-[#a41623]" : t.kind === "liberado" ? "bg-[#7fb06926] border-[#7fb069]" : t.kind === "salvaje" ? "bg-[#2e241a] border-[#4a3423]" : "bg-black/40 border-[#2c2119]";
              return (
                <button key={`${t.x},${t.y}`} disabled={out} aria-label={`${t.name} en ${t.x}, ${t.y}`}
                  onMouseEnter={e => { const r = (e.currentTarget.parentElement?.parentElement as HTMLElement)?.getBoundingClientRect(); setTip({ tile: t, px: e.clientX - (r?.left ?? 0), py: e.clientY - (r?.top ?? 0) }); }}
                  onClick={e => { if (drag.current?.moved) return; setSel(t); const r = (e.currentTarget.parentElement?.parentElement as HTMLElement)?.getBoundingClientRect(); setTip({ tile: t, px: e.clientX - (r?.left ?? 0), py: e.clientY - (r?.top ?? 0) }); }}
                  className={`flex aspect-square flex-col items-center justify-center rounded-md border text-base sm:text-xl ${bg} ${sel?.x === t.x && sel?.y === t.y ? "outline outline-2 outline-[var(--gold2)]" : ""}`}>
                  <span className="leading-none">{t.icon}</span>
                  <span className="mt-0.5 text-[9px] font-bold leading-none text-[var(--muted)]">{t.x}|{t.y}{t.level ? ` ·${explored || t.kind === "propia" ? "" : "~"}${t.level}` : ""}</span>
                </button>);
            })}
          </div>
          {tip && (
            <div id="map-tooltip" className="pointer-events-none absolute z-20 w-56 rounded-xl border border-[var(--gold)] bg-[#120d0bf5] p-3 text-sm shadow-2xl"
              style={{ left: Math.min(Math.max(0, tip.px + 12), 9999), top: tip.py + 14, maxWidth: "70vw" }}>
              <b>{tip.tile.icon} {tip.tile.name}</b>
              <span className="block text-[var(--muted)]">📍 ({tip.tile.x}|{tip.tile.y}) · {tip.tile.kind}{tip.tile.level ? ` · Nivel ${tip.tile.level}` : ""}</span>
              {tip.tile.kind === "rival" && <span className="block">👑 Dueño rival · Poder {fmt(tip.tile.power)}</span>}
              {tip.tile.kind === "salvaje" && tip.tile.level >= 8 && <span className="block font-black text-red-400">⚠ Monstruo Jefe</span>}
              {(tip.tile.kind === "rival" || tip.tile.kind === "salvaje") && <span className="block text-[var(--gold2)]">🎁 Recompensa est.: {costText(tip.tile.loot)}</span>}
              {st.explored.includes(`${tip.tile.x},${tip.tile.y}`) && <span className="block text-green-300">🧭 Defensa exacta: {fmt(tip.tile.defense)}</span>}
            </div>
          )}
        </div>
        <div className="mt-3 flex flex-wrap gap-3 text-xs text-[var(--muted)]">
          <span>🏰 Propia</span><span>🏯 Rival IA</span><span>🌲 Salvaje</span><span>🏳️ Liberado (fundable)</span><span>· Vacío (fundable)</span>
        </div>
        <MarchList st={st} now={now} />
      </section>
      <section>
        {sel ? <TilePanel key={`${sel.x},${sel.y}`} tile={tileAt(sel.x, sel.y, st)} me={me} civ={civ} setState={setState} toast={toast} />
          : <div className={`${panel} p-5`}><h2 className="font-display text-lg font-black">⚔️ Panel de casilla</h2><p className="mt-2 text-[var(--muted)]">Toca una casilla del mapa para ver su panel de acción: atacar, saquear, explorar, fundar, reforzar o suministrar. Pasa el cursor (o toca) para ver el tooltip con nivel, Monstruo Jefe y recompensas.</p></div>}
      </section>
    </div>
  );
}

function MarchList({ st, now }: { st: GameState; now: number }) {
  if (!st.marches.length) return <p className="mt-4 rounded-lg bg-black/40 p-3 text-sm text-[var(--muted)]">Sin marchas activas. Envía una desde una casilla del mapa.</p>;
  return (
    <div className="mt-4 space-y-2">
      <h3 className="font-display font-black">🐎 Marchas activas ({st.marches.length})</h3>
      {st.marches.map(m => {
        const total = Math.max(1, m.arriveAt - m.departAt); const pct = Math.min(100, Math.max(0, ((now - m.departAt) / total) * 100));
        const left = Math.max(0, Math.ceil((m.arriveAt - now) / 1000));
        return (
          <div key={m.id} className="rounded-xl border border-[var(--line)] bg-black/40 p-3 text-sm">
            <div className="flex flex-wrap justify-between gap-2"><b>{m.phase === "ida" ? "➡️" : "⬅️"} {m.mission} · {m.label} ({m.tx}|{m.ty}){m.withHero ? " · 🐉 con Héroe" : ""}</b><span className="font-bold text-[var(--gold2)]">{Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</span></div>
            <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-black"><div className="h-full bg-gradient-to-r from-[var(--blood)] to-[var(--ember)] transition-all" style={{ width: `${pct}%` }} /></div>
            <span className="text-xs text-[var(--muted)]">{Object.entries(m.troops).filter(([, n]) => n > 0).map(([id, n]) => `${n}× ${{ ligera: "inf. ligera", pesada: "inf. pesada", tiradora: "tiradoras", cab_rapida: "cab. rápida", cab_pesada: "cab. pesada", asedio: "asedio", fundadora: "fundadora", caravana: "caravanas" }[id] ?? id}`).join(" · ") || (m.merchants ? `${m.merchants} caravanas` : "sin tropas")}</span>
          </div>);
      })}
    </div>
  );
}

function TilePanel({ tile, me, civ, setState, toast, enterCity, helpSend }: { tile: Tile; me: Governor; civ: Civ; setState: (f: (s: GameState) => GameState) => void; toast: (m: string, e?: boolean) => void; enterCity?: (id: string) => void; helpSend?: (fromId: string, toId: string) => void }) {
  const st = me.state;
  const missions = tile.kind === "propia" ? ["Reforzar", "Suministrar"]
    : tile.kind === "rival" || tile.kind === "salvaje" ? ["Atacar", "Saquear", "Explorar"]
    : ["Fundar", "Explorar"];
  const [mission, setMission] = useState(missions[0]);
  const [qty, setQty] = useState<Record<string, number>>({});
  const [withHero, setWithHero] = useState(true);
  const [cargo, setCargo] = useState<Res>(emptyRes());
  const home = st.villages.find(v => v.id === st.activeVillage) ?? st.villages[0];
  const dist = Math.hypot(tile.x - home.x, tile.y - home.y);
  const chosen = civ.units.filter(u => (qty[u.id] ?? 0) > 0);
  const slowest = mission === "Suministrar" ? effUnit(st, civ, civ.units.find(u => u.id === "caravana")!).speed : chosen.length ? Math.min(...chosen.map(u => effUnit(st, civ, u).speed)) : 0;
  const buff = (mission === "Atacar" || mission === "Saquear") && st.hero.path === "conqueror" ? 1.15 : 1;
  const mountBuff = withHero && st.hero.mount ? 1.1 : 1;
  const dragonBuff = withHero && st.dragonStage === 3 ? 1.1 : 1;
  const effSpeed = slowest * buff * mountBuff * dragonBuff;
  const etaHours = effSpeed > 0 ? dist / effSpeed : 0;
  const etaRealSec = etaHours * 3600 / MARCH_TIME_SCALE;
  const merchant = civ.units.find(u => u.id === "caravana")!;
  const merchants = qty.caravana ?? 0;
  const cargoCap = merchants * effUnit(st, civ, merchant).cap * (withHero ? 1.25 : 1);
  const cargoTotal = RES_META.reduce((a, m) => a + (cargo[m.k] || 0), 0);
  const netFood = production(st).food - foodUse(st, civ);

  const send = () => {
    const troops: Record<string, number> = {};
    chosen.forEach(u => { troops[u.id] = Math.min(qty[u.id], st.troops[u.id] ?? 0); });
    const totalTroops = Object.values(troops).reduce((a, b) => a + b, 0);
    if (mission !== "Suministrar" && totalTroops === 0) return toast("Selecciona al menos una tropa para la marcha.", true);
    if (dist === 0 && mission !== "Reforzar" && mission !== "Suministrar") return toast("Ya estás en esa casilla.", true);
    if (mission === "Fundar") {
      if ((troops.fundadora ?? 0) < 1) return toast(`Fundar exige al menos 1× ${civ.units.find(u => u.id === "fundadora")?.name} (fundadora) en la marcha.`, true);
      const escort = civ.units.filter(u => u.id === "ligera" || u.id === "pesada").reduce((a, u) => a + (troops[u.id] ?? 0), 0);
      if (escort < 10) return toast(`Escolta mínima: 10 de infantería (llevas ${escort}).`, true);
      if (!canPay(st.resources, FOUND_COST)) return toast(`Fundar cuesta ${costText(FOUND_COST)}.`, true);
    }
    if (mission === "Suministrar") {
      if (merchants < 1) return toast(`Elige caravanas (${merchant.name}, capacidad ${effUnit(st, civ, merchant).cap}).`, true);
      if (cargoTotal <= 0) return toast("Carga al menos un recurso en las carretas.", true);
      if (cargoTotal > cargoCap) return toast(`Sobrecarga: ${fmt(cargoTotal)} > capacidad ${fmt(cargoCap)}.`, true);
      if (!canPay(st.resources, cargo)) return toast("No tienes esos recursos para cargar.", true);
    }
    if (mission === "Reforzar") {
      const extraEat = civ.units.reduce((a, u) => a + (troops[u.id] ?? 0) * effUnit(st, civ, u).eat, 0) * 0.02;
      if (netFood < 0 && st.resources.food < (Math.abs(netFood) + extraEat) * 300)
        return toast("🌾 Refuerzo bloqueado: el destino tiene balance de comida negativo y no hay comida suficiente para el consumo extra. Envía primero suministros de comida.", true);
    }
    const durMs = Math.max(4000, etaRealSec * 1000);
    setState(s => {
      Object.entries(troops).forEach(([id, n]) => { s.troops[id] = Math.max(0, (s.troops[id] ?? 0) - n); });
      if (mission === "Fundar") s.resources = pay(s.resources, FOUND_COST);
      if (mission === "Suministrar") { s.resources = pay(s.resources, cargo); s.stats.suministros = (s.stats.suministros ?? 0) + 1; }
      s.stats.marches += 1;
      s.marches.push({ id: `m${Date.now()}`, mission, tx: tile.x, ty: tile.y, label: tile.name, troops: mission === "Suministrar" ? { caravana: merchants } : troops, merchants: mission === "Suministrar" ? merchants : 0, cargo: mission === "Suministrar" ? { ...cargo } : emptyRes(), withHero, departAt: Date.now(), arriveAt: Date.now() + durMs, durMs, phase: "ida", fromCity: s.activeVillage, toCity: s.villages.find(v => v.x === tile.x && v.y === tile.y)?.id });
      return s;
    });
    toast(`🐎 Marcha de ${mission} enviada a ${tile.name} (${tile.x}|${tile.y}) · llegada en ${Math.ceil(durMs / 1000)}s reales`);
  };

  return (
    <div className="glass rise rounded-3xl p-4">
      <h2 className="font-display text-xl font-extrabold">{tile.icon} {tile.name}</h2>
      <p className="text-sm text-[var(--muted)]">📍 ({tile.x}|{tile.y}) · {tile.kind}{tile.level ? ` · Nivel ${tile.level}` : ""}{tile.kind === "rival" ? ` · Poder ${fmt(tile.power)}` : ""}</p>
      {tile.kind === "propia" && (() => {
        const ciudad = st.villages.find(v => v.x === tile.x && v.y === tile.y);
        if (!ciudad) return null;
        const view = cityViewState(st, ciudad.id);
        const alerts = cityAlerts(view, civ);
        return (
          <div className="mt-3 rounded-2xl bg-black/40 p-3">
            <p className="text-sm font-bold">🏰 Tu ciudad {ciudad.id === st.activeVillage ? "(la estás administrando)" : "independiente"}</p>
            <CitySummaryLine view={view} civ={civ} />
            <p className="text-sm">{RES_META.map(m => `${m.icon} ${fmt(view.resources[m.k])}`).join(" · ")}</p>
            {alerts.length > 0 && <p className="text-sm font-bold text-red-300">⚠️ {alerts.join(" · ")}</p>}
            <div className="mt-2 flex flex-wrap gap-2">
              <button className={`${btnBlood} rounded-full px-4`} onClick={() => enterCity?.(ciudad.id)}>🏰 Entrar a la ciudad</button>
              <button className={`${btnGold} rounded-full px-4`} onClick={() => helpSend?.(ciudad.id === st.activeVillage ? (st.villages.find(v => v.id !== ciudad.id)?.id ?? ciudad.id) : st.activeVillage, ciudad.id)}>🐪 Enviar recursos</button>
              <button className={`${btnGhost} rounded-full px-4`} onClick={() => setMission("Reforzar")}>🛡️ Enviar refuerzos</button>
            </div>
          </div>);
      })()}
      {tile.kind === "salvaje" && tile.level >= 8 && <p className="mt-1 font-black text-red-400">⚠ Monstruo Jefe: defensa muy alta, botín legendario.</p>}
      {(tile.kind === "rival" || tile.kind === "salvaje") && <p className="mt-1 text-sm">🎁 Recompensa estimada: <b className="text-[var(--gold2)]">{costText(tile.loot)}</b>{st.explored.includes(`${tile.x},${tile.y}`) ? <span className="block text-green-300">🧭 Defensa exacta explorada: {fmt(tile.defense)}</span> : <span className="block text-[var(--muted)]">Defensa desconocida: explora para revelarla.</span>}</p>}
      {(tile.kind === "liberado" || tile.kind === "vacio") && <p className="mt-1 text-sm">👑 Fundable. Requisitos: {costText(FOUND_COST)} + 1× {civ.units.find(u => u.id === "fundadora")?.name} + escolta mínima de 10 de infantería.</p>}

      <div className="mt-3 flex flex-wrap gap-2">
        {missions.map(m => <button key={m} onClick={() => setMission(m)} className={mission === m ? btnBlood : btnGhost}>{m === "Atacar" ? "⚔️" : m === "Saquear" ? "💰" : m === "Explorar" ? "🧭" : m === "Fundar" ? "👑" : m === "Reforzar" ? "🛡️" : "🐪"} {m}</button>)}
      </div>

      <div className="mt-3 space-y-1.5">
        {civ.units.filter(u => mission === "Suministrar" ? u.id === "caravana" : true).map(u => (
          <div key={u.id} className="flex items-center gap-2 rounded-lg bg-black/40 px-2 py-1.5 text-sm">
            <span className="min-w-0 flex-1 truncate">{u.icon} <b>{u.name}</b> <span className="text-[var(--muted)]">{u.cat} · disp. {st.troops[u.id] ?? 0} · ⚔️{effUnit(st, civ, u).atk} 🏃{effUnit(st, civ, u).speed}/h</span></span>
            <button className={btnGhost} aria-label={`Quitar ${u.name}`} onClick={() => setQty(q => ({ ...q, [u.id]: Math.max(0, (q[u.id] ?? 0) - 5) }))}>−5</button>
            <input aria-label={`Cantidad de ${u.name}`} type="number" min={0} max={st.troops[u.id] ?? 0} value={qty[u.id] ?? 0}
              onChange={e => setQty(q => ({ ...q, [u.id]: Math.max(0, Math.min(st.troops[u.id] ?? 0, parseInt(e.target.value) || 0)) }))}
              className="w-16 rounded-md border border-[var(--line)] bg-black/60 px-2 py-1 text-center" />
            <button className={btnGhost} aria-label={`Añadir ${u.name}`} onClick={() => setQty(q => ({ ...q, [u.id]: Math.min(st.troops[u.id] ?? 0, (q[u.id] ?? 0) + 5) }))}>+5</button>
            <button className={btnGhost} onClick={() => setQty(q => ({ ...q, [u.id]: st.troops[u.id] ?? 0 }))}>Máx</button>
          </div>))}
      </div>

      {mission === "Suministrar" && (
        <div className="mt-3 rounded-xl bg-black/40 p-3">
          <p className="text-sm font-bold">🐪 Tren de suministros · {merchant.name} (cap. {effUnit(st, civ, merchant).cap}{withHero ? " +25% con Héroe" : ""}) · Carga {fmt(cargoTotal)}/{fmt(cargoCap)}</p>
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-5">
            {RES_META.map(m => <label key={m.k} className="text-xs font-bold">{m.icon} {m.name}<input type="number" min={0} value={cargo[m.k] || ""} placeholder="0" onChange={e => setCargo(c => ({ ...c, [m.k]: Math.max(0, parseInt(e.target.value) || 0) }))} className={`${inputCls} mt-1 px-2 py-1`} /></label>)}
          </div>
        </div>
      )}

      <label className="mt-3 flex cursor-pointer items-center gap-2 rounded-lg bg-black/40 p-2.5 font-bold">
        <input type="checkbox" checked={withHero} onChange={e => setWithHero(e.target.checked)} className="h-5 w-5 accent-[#a41623]" />
        🐉 Enviar con el Héroe {st.hero.mount ? "(montura +10% velocidad)" : "(sin montura: cómprala en el Mercado)"}{st.dragonStage === 3 ? " · Dragón adulto +10%" : ""}
      </label>

      <div className="mt-3 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
        <div className="rounded-lg bg-black/40 p-2">📏 Distancia<b className="block text-[var(--gold2)]">{dist.toFixed(1)} casillas</b></div>
        <div className="rounded-lg bg-black/40 p-2">🏃 Velocidad efectiva<b className="block text-[var(--gold2)]">{effSpeed ? effSpeed.toFixed(1) : "—"}/h</b></div>
        <div className="rounded-lg bg-black/40 p-2">⏳ ETA servidor x1<b className="block text-[var(--gold2)]">{effSpeed ? `${etaHours.toFixed(2)} h` : "—"}</b></div>
        <div className="rounded-lg bg-black/40 p-2">⏱️ Tiempo real (×{MARCH_TIME_SCALE})<b className="block text-[var(--gold2)]">{effSpeed ? `${Math.max(4, Math.ceil(etaRealSec))} s` : "—"}</b></div>
      </div>
      {(() => { const base = chosen.reduce((a, u) => a + (qty[u.id] ?? 0) * u.atk, 0); const eff = chosen.reduce((a, u) => a + (qty[u.id] ?? 0) * effUnit(st, civ, u).atk, 0); return base > 0 ? <p className="mt-2 rounded-lg bg-black/40 p-2 text-sm">⚔️ Poder base <b>{fmt(base)}</b> → efectivo <b className="text-green-300">{fmt(eff)}</b> ({eff >= base ? "+" : ""}{Math.round((eff / base - 1) * 100)}% por civilización, Forja/Armería y mejoras) · 🛡️ Defensa efectiva {fmt(chosen.reduce((a, u) => a + (qty[u.id] ?? 0) * effUnit(st, civ, u).def, 0))} · 🏃 Velocidad efectiva {effSpeed ? effSpeed.toFixed(1) : "—"}/h</p> : null; })()}
      <p className="mt-1 text-xs text-[var(--muted)]">La marcha va a la velocidad efectiva de su unidad más lenta (Disciplina, Ritmo de Marcha y civilización incluidos). MARCH_TIME_SCALE = {MARCH_TIME_SCALE} (1 min real = 1 h de juego). Buffs: Conquistador +15% velocidad de ataque, montura +10%, dragón etapa 3 +10%.</p>
      <button className={`${btnBlood} mt-3 w-full py-3 text-base`} onClick={send}>🔥 Enviar marcha: {mission}</button>
    </div>
  );
}

/* ================= LEGIONES: UNIDADES, MEJORAS, FORJA, EDIFICIOS ================= */
function trainLock(st: GameState, u: UnitDef): string | null {
  const b = TRAIN_BUILDING[u.id];
  if (bLevel(st, b) < 1) return `Construye un ${BUILDINGS[b].name} en un slot libre de tu ciudad para entrenar esta unidad.`;
  if (u.id === "pesada" && bLevel(st, "barracks") < 2) return "La infantería pesada se desbloquea con Cuartel nivel 2.";
  return null;
}
function enqueueTrain(s: GameState, unitId: string, qty: number, perMs: number, cost: Partial<Res>) {
  if (!s.trainQueue) s.trainQueue = [];
  const last = s.trainQueue[s.trainQueue.length - 1];
  const startedAt = last ? Math.max(Date.now(), last.startedAt + last.perMs * last.qty) : Date.now();
  s.trainQueue.push({ id: `t${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, unitId, qty, done: 0, startedAt, perMs, costPaid: cost });
}
function enqueueResearch(s: GameState, job: Omit<ResearchJob, "id" | "startedAt" | "finishAt">, durMs: number) {
  if (!s.researchQueue) s.researchQueue = [];
  const last = s.researchQueue[s.researchQueue.length - 1];
  const startedAt = last ? Math.max(Date.now(), last.finishAt) : Date.now();
  s.researchQueue.push({ ...job, id: `i${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, startedAt, finishAt: startedAt + durMs });
}
const mmss = (sec: number) => `${Math.floor(Math.max(0, sec) / 60)}:${String(Math.max(0, Math.ceil(sec)) % 60).padStart(2, "0")}`;

function LegionesView({ me, civ, setState, toast, go, now }: { me: Governor; civ: Civ; setState: SetStateFn; toast: (m: string, e?: boolean) => void; go: (v: string) => void; now: number }) {
  const st = me.state;
  const [tab, setTab] = useState<"unidades" | "mejoras" | "forja" | "edificios">("unidades");
  const [selId, setSelId] = useState(civ.units[0].id);
  const [qty, setQty] = useState<Record<string, number>>({});
  const sel = civ.units.find(u => u.id === selId) ?? civ.units[0];
  const selUp = upOf(st, sel.id); const selEff = effUnit(st, civ, sel);

  const train = (u: UnitDef) => {
    const lock = trainLock(st, u);
    if (lock) return toast(`🔒 ${lock}`, true);
    const n = Math.max(1, Math.min(100, qty[u.id] ?? 5));
    const cost = scaleCost(u.cost, n);
    if (!canPay(st.resources, cost)) return toast(`Recursos insuficientes para ${n}× ${u.name}: ${costText(cost)}`, true);
    const perMs = effUnit(st, civ, u).train * 1000;
    setState(s => { s.resources = pay(s.resources, cost); enqueueTrain(s, u.id, n, perMs, cost); return s; });
    toast(`⏱️ Cola: ${n}× ${u.name} · ${(perMs / 1000).toFixed(1)}s por unidad · lote listo en ${mmss(perMs * n / 1000)}`);
  };
  const cancelTrain = (job: TrainJob) => {
    const remaining = job.qty - job.done;
    const refund = scaleCost(job.costPaid, (remaining / Math.max(1, job.qty)) * 0.5);
    setState(s => {
      const idx = s.trainQueue.findIndex(j => j.id === job.id);
      s.trainQueue = s.trainQueue.filter(j => j.id !== job.id);
      s.resources = gain(s.resources, refund);
      let cursor = idx <= 0 ? Date.now() : s.trainQueue[idx - 1].startedAt + s.trainQueue[idx - 1].perMs * s.trainQueue[idx - 1].qty;
      s.trainQueue.forEach((j, i) => { if (i >= Math.max(0, idx)) { j.startedAt = cursor - j.done * j.perMs; cursor = j.startedAt + j.perMs * j.qty; } });
      return s;
    });
    toast(`✕ Entrenamiento cancelado · reembolso parcial (50% de lo no entrenado): ${costText(refund)}`);
  };
  const cancelResearch = (job: ResearchJob) => {
    const refund = scaleCost(job.costPaid, 0.5);
    setState(s => {
      const idx = s.researchQueue.findIndex(j => j.id === job.id);
      s.researchQueue = s.researchQueue.filter(j => j.id !== job.id);
      s.resources = gain(s.resources, refund);
      let cursor = idx <= 0 ? Date.now() : s.researchQueue[idx - 1].finishAt;
      s.researchQueue.forEach((j, i) => { if (i >= Math.max(0, idx)) { const dur = j.finishAt - j.startedAt; j.startedAt = cursor; j.finishAt = cursor + dur; cursor = j.finishAt; } });
      return s;
    });
    toast(`✕ Investigación cancelada · reembolso parcial: ${costText(refund)}`);
  };
  const developUnit = (path: typeof UNIT_PATHS[number]) => {
    const queued = (st.researchQueue ?? []).filter(j => j.kind === "unit" && j.unitId === sel.id && j.path === path.id).length;
    const target = selUp[path.id] + queued + 1;
    if (target > 5) return toast(`${path.icon} ${path.name} de ${sel.name} ya está al máximo (5).`, true);
    const bl = bLevel(st, path.building);
    if (bl < target) return toast(bl === 0 ? `Construye una ${BUILDINGS[path.building].name} en un slot libre de tu ciudad para desarrollar ${path.name}.` : `🔒 ${path.name} nivel ${target} requiere ${BUILDINGS[path.building].name} nivel ${target} (tienes ${bl}). Súbelo desde su ficha en la ciudad.`, true);
    const cost = unitUpCost(sel, target);
    if (!canPay(st.resources, cost)) return toast(`Recursos insuficientes: ${costText(cost)}`, true);
    let secs = 25 + target * 20;
    secs = Math.round(secs * Math.pow(0.94, innerSum(st, "academy", 0)) * buffTimeMult(st, "investigacion"));
    if (path.id === "arma") secs = Math.round(secs * Math.pow(0.94, innerSum(st, "forge", 1)));
    if (path.id === "armadura") secs = Math.round(secs * Math.pow(0.94, innerSum(st, "armory", 1)));
    setState(s => { s.resources = pay(s.resources, cost); enqueueResearch(s, { kind: "unit", unitId: sel.id, path: path.id, level: target, label: `${path.icon} ${path.name} · ${sel.name}` }, secs * 1000); return s; });
    toast(`🔬 Desarrollando ${path.name} nivel ${target} de ${sel.name} · ${mmss(secs)}`);
  };
  const developGlobal = (r: typeof RESEARCH[number]) => {
    const queued = (st.researchQueue ?? []).filter(j => j.kind === "global" && j.path === r.id).length;
    const target = resOf(st, r.id) + queued + 1;
    if (target > 10) return toast(`${r.icon} ${r.name} ya está al máximo (10).`, true);
    const castleCap = Math.min(10, castleLevel(st) + 2);
    if (target > castleCap) return toast(`🔒 El Edificio Principal nivel ${castleLevel(st)} pone el tope de investigación en ${castleCap}. Súbelo desde su ficha.`, true);
    const reqLvl = r.id === "muro" ? Math.ceil(target / 2) : target;
    const bl = bLevel(st, r.building);
    if (bl < reqLvl) return toast(bl === 0 ? `Construye una ${BUILDINGS[r.building].name} en un slot libre de tu ciudad para investigar ${r.name}.` : `🔒 ${r.name} nivel ${target} requiere ${BUILDINGS[r.building].name} nivel ${reqLvl} (tienes ${bl}). Súbelo desde su ficha en la ciudad.`, true);
    const cost = researchCost(target);
    if (!canPay(st.resources, cost)) return toast(`Recursos insuficientes: ${costText(cost)}`, true);
    let secs = 30 + target * 25;
    secs = Math.round(secs * Math.pow(0.94, innerSum(st, "academy", 0)) * buffTimeMult(st, "investigacion"));
    if (r.id === "filos") secs = Math.round(secs * Math.pow(0.94, innerSum(st, "forge", 1)));
    if (r.id === "corazas") secs = Math.round(secs * Math.pow(0.94, innerSum(st, "armory", 1)));
    setState(s => { s.resources = pay(s.resources, cost); enqueueResearch(s, { kind: "global", path: r.id, level: target, label: `${r.icon} ${r.name}` }, secs * 1000); return s; });
    toast(`🔬 Investigando ${r.name} nivel ${target} · ${mmss(secs)}`);
  };
  const upgradeBuilding = (type: string) => {
    const idx = st.spots.findIndex(s => s?.type === type);
    if (idx < 0) { go("capital"); return toast(`Construye un ${BUILDINGS[type].name} en un slot libre de tu ciudad: toca el slot y elígelo en el menú.`); }
    const lvl = st.spots[idx]!.level; const cost = upgradeCostOf(type, lvl);
    if (!canPay(st.resources, cost)) return toast(`Recursos insuficientes: ${costText(cost)}`, true);
    setState(s => { s.resources = pay(s.resources, cost); if (s.spots[idx]) s.spots[idx]!.level += 1; return s; });
    toast(`${BUILDINGS[type].icon} ${BUILDINGS[type].name} sube a nivel ${lvl + 1} · ${buildingEffect(type, lvl + 1)}`);
  };
  const bar = (label: string, val: number, max: number, color: string) => (
    <div className="flex items-center gap-2 text-xs"><span className="w-16 shrink-0 font-bold">{label}</span>
      <div className="h-2 flex-1 overflow-hidden rounded-full bg-black/60"><div className="h-full rounded-full" style={{ width: `${Math.min(100, (val / max) * 100)}%`, background: color }} /></div>
      <b className="w-10 text-right">{val}</b></div>
  );
  const stat = (icon: string, base: number, eff: number, suffix = "") => (
    <span>{icon} {eff > base ? <><s className="opacity-50">{base}{suffix}</s> <b className="text-green-300">{eff}{suffix}</b></> : <b>{eff}{suffix}</b>}</span>
  );
  const trainQueuePanel = (st.trainQueue ?? []).length > 0 && (
    <section className="glass rounded-3xl p-4">
      <h3 className="font-display font-extrabold">⏱️ Cola de entrenamiento ({st.trainQueue.length})</h3>
      <div className="mt-2 space-y-2">{st.trainQueue.map((job, i) => {
        const u = civ.units.find(x => x.id === job.unitId);
        const finish = job.startedAt + job.perMs * job.qty;
        const pct = Math.min(100, Math.max(0, ((now - job.startedAt) / Math.max(1, job.perMs * job.qty)) * 100));
        return <div key={job.id} className="glass-soft rounded-2xl p-3 text-sm">
          <div className="flex flex-wrap items-center gap-2"><b className="flex-1">{i === 0 ? "▶️" : "⏳"} {u?.icon} {u?.name} · {job.done}/{job.qty} en guarnición</b>
            <span className="font-bold text-[var(--gold2)]">{now < job.startedAt ? `empieza en ${mmss((job.startedAt - now) / 1000)}` : `listo en ${mmss((finish - now) / 1000)}`}</span>
            <button className={btnGhost} onClick={() => cancelTrain(job)}>✕ Cancelar (reembolso 50%)</button></div>
          <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-black/60"><div className="h-full bg-gradient-to-r from-[var(--blood)] to-[var(--ember)] transition-all" style={{ width: `${pct}%` }} /></div>
        </div>;
      })}</div>
    </section>
  );
  const researchQueuePanel = (st.researchQueue ?? []).length > 0 && (
    <section className="glass rounded-3xl p-4">
      <h3 className="font-display font-extrabold">🔬 Cola de investigación ({st.researchQueue.length})</h3>
      <div className="mt-2 space-y-2">{st.researchQueue.map((job, i) => {
        const pct = Math.min(100, Math.max(0, ((now - job.startedAt) / Math.max(1, job.finishAt - job.startedAt)) * 100));
        return <div key={job.id} className="glass-soft rounded-2xl p-3 text-sm">
          <div className="flex flex-wrap items-center gap-2"><b className="flex-1">{i === 0 ? "▶️" : "⏳"} {job.label} → nivel {job.level}</b>
            <span className="font-bold text-[var(--gold2)]">{now < job.startedAt ? `empieza en ${mmss((job.startedAt - now) / 1000)}` : `listo en ${mmss((job.finishAt - now) / 1000)}`}</span>
            <button className={btnGhost} onClick={() => cancelResearch(job)}>✕ Cancelar (reembolso 50%)</button></div>
          <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-black/60"><div className="h-full bg-gradient-to-r from-[var(--gold)] to-[var(--ember)] transition-all" style={{ width: `${pct}%` }} /></div>
        </div>;
      })}</div>
    </section>
  );

  return (
    <div className="rise space-y-4">
      <section className="relative overflow-hidden rounded-[2rem] shadow-[0_30px_80px_rgba(0,0,0,.6)] ring-1 ring-white/15">
        <img src={tab === "forja" || tab === "mejoras" ? forjaImg : legionesImg}
          alt={tab === "forja" || tab === "mejoras" ? "Forja y armería con fragua encendida" : "Fila de guerreros originales de las legiones"}
          className="h-44 w-full object-cover sm:h-56" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/88 via-black/45 to-black/15" />
        <div className="absolute inset-x-0 bottom-0 p-4 sm:p-5">
          <h2 className="font-display text-2xl font-black text-white sm:text-3xl">⚔ Legiones {civ.icon} {civ.name} 🔒</h2>
          <p className="mt-1 max-w-2xl text-sm font-semibold text-white/90">{civ.desc} Guarnición: {troopCount(st)} · Poder ⚡ {fmt(me.power)} · 📦 Capacidad {fmt(storageCap(st))}</p>
          <p className="mt-1 text-xs font-bold text-[var(--gold2)]">{totalBonusText(st)}</p>
        </div>
      </section>

      <div className="glass flex w-fit max-w-full flex-wrap rounded-full p-1" role="tablist" aria-label="Legiones">
        {([["unidades", "⚔️ Mis Unidades"], ["mejoras", "⭐ Mejoras"], ["forja", "🔥 Forja"], ["edificios", "🏗️ Edificios"]] as const).map(([id, label]) => (
          <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
            className={`rounded-full px-3 py-2 text-xs font-extrabold transition sm:px-5 sm:text-sm ${tab === id ? "bg-gradient-to-r from-[var(--blood)] to-[var(--ember)] text-white shadow-lg" : "text-[var(--muted)] hover:text-white"}`}>{label}</button>
        ))}
      </div>

      {tab === "unidades" && <>
        {trainQueuePanel}
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {civ.units.map(u => {
            const e = effUnit(st, civ, u); const up = upOf(st, u.id); const lock = trainLock(st, u);
            const n = qty[u.id] ?? 5;
            return <article key={u.id} className="glass flex flex-col rounded-3xl p-4">
              <div className="flex items-start gap-3">
                <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-b from-white/20 to-white/5 text-3xl ring-1 ring-white/20">{u.icon}</span>
                <div className="min-w-0 flex-1">
                  <h3 className="font-display font-extrabold leading-tight [overflow-wrap:anywhere]">{u.name}</h3>
                  <p className="text-xs text-[var(--muted)]">{u.cat} · rinde contra {u.counter}</p>
                  <p className="text-sm">Tienes <b className="text-[var(--gold2)]">{st.troops[u.id] ?? 0}</b>{(st.trainQueue ?? []).some(j => j.unitId === u.id) ? <span className="text-green-300"> · entrenando…</span> : null}</p>
                </div>
              </div>
              <div className="mt-2 flex flex-wrap gap-1 text-[11px] font-extrabold">
                <span className="rounded-full bg-[#e11d3f33] px-2 py-0.5 ring-1 ring-[#ff8a7a55]">⚔️ {WEAPON_MATERIALS[up.arma]} {"★".repeat(up.arma)}{"☆".repeat(5 - up.arma)}</span>
                <span className="rounded-full bg-[#3b82f633] px-2 py-0.5 ring-1 ring-[#93c5fd55]">🛡️ {ARMOR_MATERIALS[up.armadura]} {"★".repeat(up.armadura)}{"☆".repeat(5 - up.armadura)}</span>
                <span className="rounded-full bg-white/10 px-2 py-0.5 ring-1 ring-white/20">🎖️ Disciplina {up.disciplina}/5</span>
              </div>
              <div className="mt-3 space-y-1.5">
                {bar("⚔️ Ataque", e.atk, 220, "linear-gradient(90deg,#e11d3f,#ff7a2f)")}
                {bar("🛡️ Defensa", e.def, 160, "linear-gradient(90deg,#2563eb,#38bdf8)")}
                {bar("🏃 Velocidad", e.speed, 28, "linear-gradient(90deg,#16a34a,#4ade80)")}
              </div>
              <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-sm">
                {stat("⚔️", u.atk, e.atk)}{stat("🛡️", u.def, e.def)}{stat("❤️", u.hp, e.hp)}{stat("🏃", u.speed, e.speed, "/h")}{stat("🎒", u.cap, e.cap)}
                <span>🍖 {e.eat}</span><span>⏱️ {e.train < u.train ? <><s className="opacity-50">{u.train}s</s> <b className="text-green-300">{e.train}s</b></> : <b>{e.train}s</b>}/unidad</span>
              </p>
              <p className="mt-1 text-xs font-bold text-[var(--gold2)]">{costText(u.cost)} / unidad · lote ×{n}: {costText(scaleCost(u.cost, n))}</p>
              {lock && <p className="mt-1 text-xs font-bold text-orange-300">🔒 {lock}</p>}
              <div className="mt-auto flex items-center gap-1.5 pt-3">
                {[1, 5, 10, 25].map(v => <button key={v} onClick={() => setQty(q => ({ ...q, [u.id]: v }))} className={`rounded-full px-2.5 py-1.5 text-xs font-extrabold ${n === v ? "bg-[var(--gold)] text-black" : "glass-soft"}`}>×{v}</button>)}
                <input aria-label={`Cantidad de ${u.name}`} type="number" min={1} max={100} value={n}
                  onChange={ev => setQty(q => ({ ...q, [u.id]: Math.max(1, Math.min(100, parseInt(ev.target.value) || 1)) }))}
                  className="w-16 rounded-full bg-black/50 px-2 py-1.5 text-center text-sm outline-none ring-1 ring-white/15 focus:ring-[var(--gold)]" />
              </div>
              <button className={`${btnBlood} mt-2 w-full rounded-full py-2.5`} onClick={() => train(u)}>⚔️ Entrenar ×{n} · {mmss(e.train * n)}</button>
              <button className={`${btnGhost} mt-1.5 w-full rounded-full`} onClick={() => { setSelId(u.id); setTab("mejoras"); }}>⭐ Mejorar esta unidad</button>
            </article>;
          })}
        </div>
      </>}

      {tab === "mejoras" && <>
        {researchQueuePanel}
        <div className="flex flex-wrap gap-1.5">
          {civ.units.map(u => <button key={u.id} onClick={() => setSelId(u.id)}
            className={`rounded-full px-3 py-2 text-xs font-extrabold sm:text-sm ${selId === u.id ? "bg-[var(--gold)] text-black" : "glass"}`}>{u.icon} {u.name}</button>)}
        </div>
        <section className="glass rounded-3xl p-4">
          <h3 className="font-display text-lg font-extrabold">{sel.icon} {sel.name} <span className="text-sm font-bold text-[var(--muted)]">· {sel.cat} · tienes {st.troops[sel.id] ?? 0}</span></h3>
          <p className="mt-1 flex flex-wrap gap-x-3 text-sm">{stat("⚔️", sel.atk, selEff.atk)}{stat("🛡️", sel.def, selEff.def)}{stat("❤️", sel.hp, selEff.hp)}{stat("🏃", sel.speed, selEff.speed, "/h")}<span>⏱️ <b className="text-green-300">{selEff.train}s</b>/unidad</span></p>
          <p className="mt-1 text-xs font-bold text-[var(--gold2)]">⚔️ Arma de {WEAPON_MATERIALS[selUp.arma]} · 🛡️ Armadura de {ARMOR_MATERIALS[selUp.armadura]} · Materiales: armas Umbronce → Cendracero → Onifilo → Piraferro → Estelafilo · armaduras Brumocuero → Mallacendra → Placaonice → Corazapira → Égidaestela</p>
        </section>
        <div className="grid gap-3 md:grid-cols-3">
          {UNIT_PATHS.map(path => {
            const lvl = selUp[path.id];
            const queued = (st.researchQueue ?? []).filter(j => j.kind === "unit" && j.unitId === sel.id && j.path === path.id).length;
            const target = lvl + queued + 1;
            const bl = bLevel(st, path.building);
            const cost = target <= 5 ? unitUpCost(sel, target) : null;
            return <article key={path.id} className="glass rounded-3xl p-4">
              <h4 className="font-display font-extrabold">{path.icon} {path.name} · nivel {lvl}/5{queued ? ` (+${queued} en cola)` : ""}</h4>
              <p className="mt-1 text-lg tracking-widest text-[var(--gold2)]">{"●".repeat(lvl)}{"○".repeat(5 - lvl)}</p>
              <p className="text-sm text-[var(--muted)]">{path.effect}. Ahora: {path.id === "arma" ? `+${lvl * 6}% ataque · ${WEAPON_MATERIALS[lvl]}` : path.id === "armadura" ? `+${lvl * 6}% defensa, +${lvl * 2}% vida · ${ARMOR_MATERIALS[lvl]}` : `−${lvl * 4}% entrenamiento, +${lvl * 2}% velocidad`}</p>
              {target <= 5 ? <>
                <p className="mt-2 text-sm">Siguiente: nivel {target}{path.id === "arma" ? ` · material ${WEAPON_MATERIALS[target]}` : path.id === "armadura" ? ` · material ${ARMOR_MATERIALS[target]}` : ""} · ⏱️ {mmss(25 + target * 20)}</p>
                <p className={`text-sm font-bold ${bl >= target ? "text-green-300" : "text-orange-300"}`}>{bl >= target ? "✅" : "🔒"} {bl === 0 ? `Construye una ${BUILDINGS[path.building].name} en un slot libre de tu ciudad` : `Requiere ${BUILDINGS[path.building].name} nivel ${target} (tienes ${bl})`}</p>
                <p className="text-sm font-bold text-[var(--gold2)]">{cost ? costText(cost) : ""}</p>
                <button className={`${btnBlood} mt-3 w-full rounded-full py-2.5`} onClick={() => developUnit(path)}>🔬 Desarrollar {path.name} {target}</button>
              </> : <p className="mt-3 font-extrabold text-green-300">⭐ Nivel máximo alcanzado</p>}
            </article>;
          })}
        </div>
      </>}

      {tab === "forja" && <>
        {researchQueuePanel}
        <p className="glass rounded-2xl px-4 py-3 text-sm font-bold">🔥 Investigación global (0–10 por rama) · Tope por Edificio Principal Nv.{castleLevel(st)}: nivel {Math.min(10, castleLevel(st) + 2)} · {totalBonusText(st)}{bLevel(st, "forge") < 1 ? " · Construye una Herrería en un slot libre de tu ciudad para investigar armas." : ""}</p>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {RESEARCH.map(r => {
            const lvl = resOf(st, r.id);
            const queued = (st.researchQueue ?? []).filter(j => j.kind === "global" && j.path === r.id).length;
            const target = lvl + queued + 1;
            const reqLvl = r.id === "muro" ? Math.ceil(target / 2) : target;
            const bl = bLevel(st, r.building);
            return <article key={r.id} className="glass flex flex-col rounded-3xl p-4">
              <h4 className="font-display font-extrabold">{r.icon} {r.name}</h4>
              <p className="text-sm font-bold text-[var(--gold2)]">Nivel {lvl}/10{queued ? ` (+${queued} en cola)` : ""}</p>
              <div className="mt-1 h-2 overflow-hidden rounded-full bg-black/60"><div className="h-full bg-gradient-to-r from-[var(--gold)] to-[var(--ember)]" style={{ width: `${lvl * 10}%` }} /></div>
              <p className="mt-2 text-sm text-[var(--muted)]">{r.effect}.</p>
              {target <= 10 ? <>
                <p className={`mt-1 text-sm font-bold ${bl >= reqLvl ? "text-green-300" : "text-orange-300"}`}>{bl >= reqLvl ? "✅" : "🔒"} {bl === 0 ? `Construye una ${BUILDINGS[r.building].name} en un slot libre de tu ciudad` : `Requiere ${BUILDINGS[r.building].name} nivel ${reqLvl} (tienes ${bl})`}</p>
                <p className="text-sm">Siguiente nivel {target} · ⏱️ {mmss(30 + target * 25)} · <b className="text-[var(--gold2)]">{costText(researchCost(target))}</b></p>
                <button className={`${btnBlood} mt-auto w-full rounded-full py-2.5`} onClick={() => developGlobal(r)}>🔬 Investigar nivel {target}</button>
              </> : <p className="mt-auto pt-3 font-extrabold text-green-300">⭐ Nivel máximo</p>}
            </article>;
          })}
        </div>
      </>}

      {tab === "edificios" && <>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {Object.entries(BUILDINGS).map(([type, b]) => {
            const lvl = bLevel(st, type);
            const cost = lvl > 0 ? upgradeCostOf(type, lvl) : b.cost;
            return <article key={type} className="glass flex flex-col rounded-3xl p-4">
              <h4 className="font-display font-extrabold">{b.icon} {b.name} <span className="text-[var(--gold2)]">{lvl > 0 ? `· Nv.${lvl}` : "· sin construir"}</span></h4>
              <p className="mt-1 text-sm text-[var(--muted)]">{b.desc}</p>
              <p className="mt-2 text-sm"><b>Ahora:</b> {buildingEffect(type, lvl)}</p>
              <p className="text-sm"><b>Siguiente nivel {lvl + 1}:</b> {buildingEffect(type, lvl + 1)}</p>
              <p className="mt-1 text-sm font-bold text-[var(--gold2)]">{lvl > 0 ? `Mejora: ${costText(cost)}` : `Construir en un slot libre: ${costText(cost)}`}</p>
              <p className="mt-1 text-sm text-[var(--muted)]">Mejoras internas: {(INNER[type] ?? []).map((inn, i) => `${inn.name} ${st.spots.filter(s => s?.type === type).reduce((a, s) => Math.max(a, innerOf(s)[i]), 0)}/5`).join(" · ")}</p>
              <button className={`${lvl > 0 ? btnGold : btnBlood} mt-auto w-full rounded-full py-2.5`} onClick={() => upgradeBuilding(type)}>
                {lvl > 0 ? `⬆️ Mejorar a Nv.${lvl + 1}` : "🏗️ Construir en un slot libre"}</button>
            </article>;
          })}
          <article className="glass flex flex-col rounded-3xl p-4">
            <h4 className="font-display font-extrabold">🧱 Muralla y bastiones <span className="text-[var(--gold2)]">· niveles {st.walls.join("·")}</span></h4>
            <p className="mt-1 text-sm text-[var(--muted)]">Cada nivel de bastión suma +120 de defensa de la ciudad; Muro Vivo añade +{resOf(st, "muro") * 4}%.</p>
            <p className="mt-2 text-sm"><b>Ahora:</b> muralla {fmt(st.walls.reduce((a, b) => a + b, 0) * 120)} · defensa total de la ciudad {fmt(defensePower(st, civ))}</p>
            <p className="text-sm"><b>Siguiente:</b> bastión más débil (Nv.{Math.min(...st.walls)}) → +120 de defensa</p>
            <button className={`${btnGold} mt-auto w-full rounded-full py-2.5`} onClick={() => {
              const i = st.walls.indexOf(Math.min(...st.walls));
              const cost = { clay: 200 * (st.walls[i] + 1), wood: 120 * (st.walls[i] + 1) };
              if (!canPay(st.resources, cost)) return toast(`Recursos insuficientes: ${costText(cost)}`, true);
              setState(s => { s.resources = pay(s.resources, cost); s.walls[i] += 1; return s; });
              toast(`🧱 Bastión ${i + 1} sube a nivel ${st.walls[i] + 1} (+120 defensa)`);
            }}>⬆️ Mejorar bastión más débil · {costText({ clay: 200 * (Math.min(...st.walls) + 1), wood: 120 * (Math.min(...st.walls) + 1) })}</button>
          </article>
        </div>
      </>}
    </div>
  );
}

/* ================= HÉROE ================= */
function HeroView({ me, setState, toast, go }: { me: Governor; setState: (f: (s: GameState) => GameState) => void; toast: (m: string, e?: boolean) => void; go: (v: string) => void }) {
  const st = me.state; const [tab, setTab] = useState<"perfil" | "editar">("perfil");
  const [name, setName] = useState(st.hero.name); const [look, setLook] = useState(st.hero.look);
  const slots = [{ id: "helm", name: "Yelmo" }, { id: "armor", name: "Armadura" }, { id: "banner", name: "Estandarte" }, { id: "weapon", name: "Arma" }, { id: "boots", name: "Botas" }, { id: "mount", name: "Montura" }];
  const equipBonus = Object.values(st.hero.equip).reduce((a, id) => ({ atk: a.atk + (ITEMS[id]?.atk ?? 0), def: a.def + (ITEMS[id]?.def ?? 0) }), { atk: 0, def: 0 });
  const dragonAction = () => {
    const cost = DRAGON_COST[st.dragonStage]; if (cost === undefined) return;
    if (st.resources.gold < cost) return toast(`Necesitas 🪙 ${cost} para ${["incubar", "alimentar", "evolucionar"][st.dragonStage]} al dragón.`, true);
    setState(s => { s.resources.gold -= cost; s.dragonStage += 1; s.reports.unshift({ id: `r${Date.now()}d`, at: Date.now(), title: `🐉 ${DRAGON[s.dragonStage]}`, body: s.dragonStage === 3 ? "Tu dragón adulto acompaña al héroe: +10% velocidad y +25% ataque en marchas con héroe." : "El dragón crece. Sigue alimentándolo.", kind: "victoria" }); return s; });
    toast(`🐉 ¡${DRAGON[st.dragonStage + 1]}!`);
  };
  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        <button className={tab === "perfil" ? btnBlood : btnGhost} onClick={() => setTab("perfil")}>🐉 Perfil</button>
        <button className={tab === "editar" ? btnBlood : btnGhost} onClick={() => { setName(st.hero.name); setLook(st.hero.look); setTab("editar"); }}>✏️ Editar héroe</button>
      </div>
      {tab === "editar" ? (
        <section className={`${panel} max-w-xl p-5`}>
          <label className="block font-bold">Nombre del héroe<input className={`${inputCls} mt-1`} value={name} onChange={e => setName(e.target.value)} /></label>
          <p className="mt-4 font-bold">Apariencia</p>
          <div className="mt-2 flex flex-wrap gap-2">{["🐉", "👑", "⚔️", "🦅", "🐺", "☀️", "🔥", "🛡️"].map(e => <button key={e} onClick={() => setLook(e)} className={`rounded-xl border p-3 text-2xl ${look === e ? "border-[var(--gold)] bg-[#c9a22722]" : "border-[var(--line)] bg-black/40"}`}>{e}</button>)}</div>
          <button className={`${btnGold} mt-5`} onClick={() => { if (name.trim().length < 2) return toast("El nombre necesita al menos 2 letras.", true); setState(s => { s.hero.name = name.trim(); s.hero.look = look; return s; }); setTab("perfil"); toast("✏️ Héroe actualizado"); }}>Guardar héroe</button>
        </section>
      ) : (
        <section className={`${panel} grid gap-4 p-4 lg:grid-cols-3`}>
          <div>
            <h2 className="font-display text-xl font-black">{st.hero.look} {st.hero.name}</h2>
            <p className="text-[var(--muted)]">Nivel {st.hero.level} · XP {st.hero.xp}/{st.hero.level * 100}</p>
            <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-black"><div className="h-full bg-[var(--gold)]" style={{ width: `${Math.min(100, (st.hero.xp / (st.hero.level * 100)) * 100)}%` }} /></div>
            <p className="mt-3 text-sm">⚔️ Ataque del héroe: <b>{40 + st.hero.level * 12 + equipBonus.atk}</b> · 🛡️ Defensa: <b>{30 + st.hero.level * 8 + equipBonus.def}</b></p>
            <h3 className="mt-4 font-bold">Sendas de especialización</h3>
            <div className="mt-2 space-y-2">
              {PATHS.map(p => <button key={p.id} onClick={() => { setState(s => { s.hero.path = p.id; return s; }); toast(`${p.icon} Senda elegida: ${p.name}`); }} className={`w-full rounded-xl border p-3 text-left ${st.hero.path === p.id ? "border-[var(--gold)] bg-[#c9a2271c]" : "border-[var(--line)] bg-black/40"}`}><b>{p.icon} {p.name}</b><span className="block text-sm text-[var(--muted)]">{p.desc}</span></button>)}
            </div>
            <div className="mt-4 rounded-xl border border-[#a4162366] bg-[#a4162314] p-3">
              <b className="text-lg">{DRAGON[st.dragonStage]}</b>
              <p className="text-sm text-[var(--muted)]">Etapa {st.dragonStage}/3{st.dragonStage === 3 ? " · +10% velocidad y +25% ataque con el héroe" : ""}</p>
              {st.dragonStage < 3 && <button className={`${btnBlood} mt-2`} onClick={dragonAction}>{["🥚 Incubar", "🍖 Alimentar", "🔥 Evolucionar"][st.dragonStage]} · 🪙 {DRAGON_COST[st.dragonStage]}</button>}
            </div>
          </div>
          <div className="relative overflow-hidden rounded-2xl border border-[var(--line)]">
            <img src={cityImg} alt="Escena del héroe ante la capital con su dragón" className="h-full min-h-72 w-full object-cover" />
            <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-black/20" />
            <div className="absolute bottom-3 left-0 right-0 text-center">
              <span className="text-6xl drop-shadow">{st.hero.look}</span>
              <p className="font-display font-black text-white">{st.hero.name}</p>
              <p className="text-sm text-[var(--gold2)]">{st.hero.mount ? `${AUCTION_MOUNTS.find(m => m.id === st.hero.mount)?.icon} ${AUCTION_MOUNTS.find(m => m.id === st.hero.mount)?.name}` : "A pie · compra una montura en el Mercado"} · {DRAGON[st.dragonStage]}</p>
            </div>
          </div>
          <div>
            <h3 className="font-bold">Equipo (6 slots)</h3>
            <div className="mt-2 space-y-2">
              {slots.map(slot => {
                const itemId = slot.id === "mount" ? st.hero.mount : st.hero.equip[slot.id];
                const item = slot.id === "mount" ? AUCTION_MOUNTS.find(m => m.id === itemId) : ITEMS[itemId ?? ""];
                return (
                  <div key={slot.id} className="flex items-center gap-3 rounded-xl border border-[var(--line)] bg-black/40 p-2.5">
                    <span className="flex h-11 w-11 items-center justify-center rounded-lg bg-[#ffffff10] text-xl">{item?.icon ?? "·"}</span>
                    <span className="min-w-0 flex-1"><b className="block truncate">{item?.name ?? `Sin ${slot.name.toLowerCase()}`}</b><span className="text-xs text-[var(--muted)]">{slot.name}{item && "bonus" in item ? ` · ${item.bonus}` : item && "desc" in item ? ` · ${item.desc}` : ""}</span></span>
                    {item && <button className={btnGhost} onClick={() => { setState(s => { if (slot.id === "mount") s.hero.mount = ""; else { s.hero.inventory.push(s.hero.equip[slot.id]); delete s.hero.equip[slot.id]; } return s; }); toast(`Desequipado: ${item.name}`); }}>Quitar</button>}
                  </div>);
              })}
            </div>
            <h3 className="mt-4 font-bold">🎒 Inventario</h3>
            {st.hero.inventory.length === 0 ? <p className="mt-1 text-sm text-[var(--muted)]">Vacío. Compra equipo en el Mercado.</p> :
              <div className="mt-2 space-y-2">{st.hero.inventory.map((id, i) => { const it = ITEMS[id]; if (!it) return null; return (
                <div key={`${id}-${i}`} className="flex items-center gap-2 rounded-lg bg-black/40 p-2 text-sm">
                  <span className="flex-1">{it.icon} <b>{it.name}</b> <span className="text-[var(--muted)]">{it.bonus}</span></span>
                  <button className={btnGold} onClick={() => { setState(s => { const prev = s.hero.equip[it.slot]; s.hero.inventory.splice(i, 1); if (prev) s.hero.inventory.push(prev); s.hero.equip[it.slot] = id; return s; }); toast(`${it.icon} Equipado: ${it.name}`); }}>Equipar</button>
                </div>); })}</div>}
            <button className={`${btnBlood} mt-4`} onClick={() => go("mercado")}>⚖️ Comprar monturas y equipo</button>
          </div>
        </section>
      )}
    </div>
  );
}

/* ================= MERCADO ================= */
function MarketView({ me, civ, setState, toast, helpTarget, enterCity }: { me: Governor; civ: Civ; setState: (f: (s: GameState) => GameState) => void; toast: (m: string, e?: boolean) => void; helpTarget: { fromId: string; toId: string; n: number } | null; enterCity: (id: string) => void }) {
  const st = me.state; const [from, setFrom] = useState<keyof Res>("wood"); const [to, setTo] = useState<keyof Res>("food");
  const [mtab, setMtab] = useState<"enviar" | "local">("enviar");
  useEffect(() => { if (helpTarget) setMtab("enviar"); }, [helpTarget?.n]); // eslint-disable-line react-hooks/exhaustive-deps
  const activeName = st.villages.find(v => v.id === st.activeVillage)?.name ?? "tu ciudad";
  const exchangeOut = Math.min(95, 70 + bLevel(st, "market") * 5 + innerSum(st, "market", 2) * 5);
  const exchange = () => {
    if (bLevel(st, "market") < 1) return toast("Construye un Mercado en un slot libre de tu ciudad para intercambiar.", true);
    if (from === to) return toast("Elige recursos distintos para intercambiar.", true);
    if (st.resources[from] < 100) return toast("Necesitas 100 del recurso de origen.", true);
    setState(s => { s.resources[from] -= 100; s.resources[to] += exchangeOut; return s; });
    toast(`⚖️ Intercambio: −100 ${RES_META.find(m => m.k === from)?.name} → +${exchangeOut} ${RES_META.find(m => m.k === to)?.name}`);
  };
  const buyMount = (m: typeof AUCTION_MOUNTS[number]) => {
    if (st.resources.gold < m.price) return toast(`Necesitas 🪙 ${m.price}.`, true);
    setState(s => { s.resources.gold -= m.price; s.hero.mount = m.id; return s; });
    toast(`${m.icon} Montura equipada: ${m.name} (+10% velocidad)`);
  };
  const buyItem = (id: string) => {
    const it = ITEMS[id];
    if (st.resources.gold < it.price) return toast(`Necesitas 🪙 ${it.price}.`, true);
    setState(s => { s.resources.gold -= it.price; s.hero.inventory.push(id); return s; });
    toast(`${it.icon} ${it.name} va a tu inventario (equípalo en Héroe)`);
  };
  return (
    <div className="space-y-4">
      <div className="glass flex w-fit max-w-full flex-wrap rounded-full p-1" role="tablist" aria-label="Mercado">
        <button role="tab" aria-selected={mtab === "enviar"} onClick={() => setMtab("enviar")} className={`rounded-full px-4 py-2 text-sm font-extrabold ${mtab === "enviar" ? "bg-gradient-to-r from-[var(--blood)] to-[var(--ember)] text-white" : "text-[var(--muted)]"}`}>🐪 Enviar a mis ciudades</button>
        <button role="tab" aria-selected={mtab === "local"} onClick={() => setMtab("local")} className={`rounded-full px-4 py-2 text-sm font-extrabold ${mtab === "local" ? "bg-gradient-to-r from-[var(--blood)] to-[var(--ember)] text-white" : "text-[var(--muted)]"}`}>⚖️ Mercado local de {activeName}</button>
      </div>
      {mtab === "enviar" && <EnviarCiudadesPanel me={me} civ={civ} setState={setState} toast={toast} helpTarget={helpTarget} enterCity={enterCity} />}
      {mtab === "local" && (
    <div className="grid gap-4 lg:grid-cols-3">
      <section className={`${panel} p-4`}>
        <h2 className="font-display text-lg font-black">⚖️ Intercambio en {activeName}</h2>
        <p className="text-sm text-[var(--muted)]">{bLevel(st, "market") < 1 ? `Construye un Mercado en un slot libre de ${activeName} para intercambiar aquí. ` : `Mercado nivel ${bLevel(st, "market")} de ${activeName}: precio según su nivel. `}100 de un recurso → {exchangeOut} de otro, solo con los recursos de esta ciudad. Su oro: 🪙 {fmt(st.resources.gold)}</p>
        <label className="mt-3 block text-sm font-bold">Entrego<select className={`${inputCls} mt-1`} value={from} onChange={e => setFrom(e.target.value as keyof Res)}>{RES_META.map(m => <option key={m.k} value={m.k}>{m.icon} {m.name} (tienes {fmt(st.resources[m.k])})</option>)}</select></label>
        <label className="mt-3 block text-sm font-bold">Recibo<select className={`${inputCls} mt-1`} value={to} onChange={e => setTo(e.target.value as keyof Res)}>{RES_META.map(m => <option key={m.k} value={m.k}>{m.icon} {m.name}</option>)}</select></label>
        <button className={`${btnGold} mt-4 w-full`} onClick={exchange}>Intercambiar 100 → {exchangeOut}</button>
      </section>
      <section className={`${panel} p-4`}>
        <h2 className="font-display text-lg font-black">🐎 Subasta de monturas</h2>
        <div className="mt-3 space-y-2">{AUCTION_MOUNTS.map(m => (
          <div key={m.id} className="rounded-xl border border-[var(--line)] bg-black/40 p-3">
            <b>{m.icon} {m.name}</b><span className="block text-sm text-[var(--muted)]">{m.desc}</span>
            <button className={`${st.hero.mount === m.id ? btnGhost : btnBlood} mt-2`} disabled={st.hero.mount === m.id} onClick={() => buyMount(m)}>{st.hero.mount === m.id ? "✅ Equipada" : `Comprar y equipar · 🪙 ${m.price}`}</button>
          </div>))}</div>
      </section>
      <section className={`${panel} p-4`}>
        <h2 className="font-display text-lg font-black">🗡️ Equipo del héroe</h2>
        <div className="mt-3 space-y-2">{Object.entries(ITEMS).map(([id, it]) => (
          <div key={id} className="flex items-center gap-2 rounded-xl border border-[var(--line)] bg-black/40 p-3 text-sm">
            <span className="min-w-0 flex-1"><b>{it.icon} {it.name}</b><span className="block text-[var(--muted)]">{it.bonus} · slot {it.slot}</span></span>
            <button className={btnGold} onClick={() => buyItem(id)}>🪙 {it.price}</button>
          </div>))}</div>
      </section>
    </div>
      )}
    </div>
  );
}

/* ================= MISIONES ================= */
function questProgress(id: string, st: GameState): [number, number] {
  switch (id) {
    case "q1": return [castleLevel(st), 3];
    case "q2": return [troopCount(st), 60];
    case "q3": return [st.stats.marches, 3];
    case "q4": return [st.stats.wins, 2];
    case "q5": return [st.villages.length, 2];
    case "q6": return [st.dragonStage, 1];
    default: return [0, 1];
  }
}
function QuestsView({ me, setState, toast }: { me: Governor; civ: Civ; setState: (f: (s: GameState) => GameState) => void; toast: (m: string, e?: boolean) => void }) {
  const st = me.state;
  return (
    <section className={`${panel} mx-auto max-w-3xl p-4`}>
      <h2 className="font-display text-xl font-black">📜 Misiones del Consejo Real</h2>
      <div className="mt-3 space-y-3">
        {ROYAL_QUESTS.map(q => {
          const [cur, goal] = questProgress(q.id, st); const done = cur >= goal; const claimed = st.claimedQuests.includes(q.id);
          return (
            <div key={q.id} className="rounded-xl border border-[var(--line)] bg-black/40 p-3">
              <div className="flex flex-wrap items-center gap-2"><b className="flex-1">{q.icon} {q.name}</b><span className="text-sm text-[var(--gold2)]">🎁 {costText(q.reward)}</span></div>
              <div className="mt-2 flex items-center gap-3">
                <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-black"><div className="h-full bg-gradient-to-r from-[var(--blood)] to-[var(--gold)]" style={{ width: `${Math.min(100, (cur / goal) * 100)}%` }} /></div>
                <span className="text-sm font-bold">{Math.min(cur, goal)}/{goal}</span>
                <button className={claimed ? btnGhost : btnGold} disabled={!done || claimed}
                  onClick={() => { setState(s => { s.resources = gain(s.resources, q.reward); s.claimedQuests.push(q.id); return s; }); toast(`📜 Recompensa reclamada: ${costText(q.reward)}`); }}>
                  {claimed ? "✅ Reclamada" : done ? "Reclamar" : "En curso"}</button>
              </div>
            </div>);
        })}
      </div>
    </section>
  );
}

/* ================= FORTALEZAS / SUMINISTROS ================= */
function FortsView({ me, civ, setState, toast, go, now }: { me: Governor; civ: Civ; setState: (f: (s: GameState) => GameState) => void; toast: (m: string, e?: boolean) => void; go: (v: string) => void; now: number }) {
  const st = me.state;
  const [destId, setDestId] = useState(st.villages[1]?.id ?? st.villages[0].id);
  const [merchants, setMerchants] = useState(2); const [withHero, setWithHero] = useState(false);
  const [cargo, setCargo] = useState<Res>({ ...emptyRes(), food: 300 });
  const merchant = civ.units.find(u => u.id === "caravana")!;
  const cap = merchants * effUnit(st, civ, merchant).cap * (withHero ? 1.25 : 1);
  const total = RES_META.reduce((a, m) => a + (cargo[m.k] || 0), 0);
  const dest = st.villages.find(v => v.id === destId) ?? st.villages[0];
  const origin = st.villages.find(v => v.id === st.activeVillage) ?? st.villages[0];
  const dist = Math.hypot(dest.x - origin.x, dest.y - origin.y);
  const speed = effUnit(st, civ, merchant).speed * (withHero && st.hero.mount ? 1.1 : 1) * (withHero && st.dragonStage === 3 ? 1.1 : 1);
  const sendSupply = () => {
    if (dest.id === origin.id) return toast("Elige una ciudad destino distinta del origen (cambia de capital activa o funda otra).", true);
    if (merchants < 1 || merchants > (st.troops.caravana ?? 0)) return toast(`Caravanas disponibles: ${st.troops.caravana ?? 0}× ${merchant.name}. Entrena más en ⚔ Legiones.`, true);
    if (total <= 0) return toast("Carga al menos un recurso.", true);
    if (total > cap) return toast(`Sobrecarga: ${fmt(total)} > capacidad ${fmt(cap)} (${merchant.name} cap. ${effUnit(st, civ, merchant).cap}).`, true);
    if (!canPay(st.resources, cargo)) return toast("No tienes esos recursos.", true);
    const durMs = Math.max(4000, (dist / speed) * 3600 / MARCH_TIME_SCALE * 1000);
    setState(s => {
      s.resources = pay(s.resources, cargo); s.troops.caravana -= merchants; s.stats.marches += 1;
      s.marches.push({ id: `m${Date.now()}`, mission: "Suministrar", tx: dest.x, ty: dest.y, label: dest.name, troops: { caravana: merchants }, merchants, cargo: { ...cargo }, withHero, departAt: Date.now(), arriveAt: Date.now() + durMs, durMs, phase: "ida", fromCity: origin.id, toCity: dest.id });
      return s;
    });
    toast(`🐪 Tren de suministros a ${dest.name}: las carretas regresarán tras entregar`);
  };
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <section className={`${panel} p-4`}>
        <h2 className="font-display text-lg font-black">👑 Tus fortalezas ({st.villages.length})</h2>
        <div className="mt-3 space-y-2">
          {st.villages.map(v => (
            <div key={v.id} className={`flex flex-wrap items-center gap-2 rounded-xl border p-3 ${st.activeVillage === v.id ? "border-[var(--gold)] bg-[#c9a22714]" : "border-[var(--line)] bg-black/40"}`}>
              <span className="min-w-0 flex-1"><b>🏰 {v.name}</b><span className="block text-sm text-[var(--muted)]">📍 ({v.x}|{v.y}){st.activeVillage === v.id ? " · capital activa" : ""}</span></span>
              <button className={btnGhost} disabled={st.activeVillage === v.id} onClick={() => { setState(s => { switchCity(s, v.id); return s; }); go("capital"); toast(`🏰 Ahora administras ${v.name}, con sus propios recursos y edificios`); }}>🏰 Entrar / Administrar</button>
              <button className={btnBlood} onClick={() => { setState(s => { switchCity(s, v.id); return s; }); go("mapa", v.x, v.y); toast(`🧭 Viaje rápido a ${v.name} (${v.x}|${v.y})`); }}>🧭 Viaje rápido</button>
            </div>))}
        </div>
        {st.villages.length < 2 && <p className="mt-3 text-sm text-[var(--muted)]">Para fundar otra: en el Mapa, ataca una casilla salvaje hasta liberarla (o elige un bloque vacío) y usa la misión <b>Fundar</b> con 1× {civ.units.find(u => u.id === "fundadora")?.name} + 10 de escolta.</p>}
        <MarchList st={st} now={now} />
      </section>
      <section className={`${panel} p-4`}>
        <h2 className="font-display text-lg font-black">🐪 Carretas de suministros</h2>
        <p className="text-sm text-[var(--muted)]">Origen: <b>{origin.name}</b> ({origin.x}|{origin.y}) · {merchant.icon} {merchant.name}: velocidad efectiva {effUnit(st, civ, merchant).speed}/h, capacidad {effUnit(st, civ, merchant).cap} · disponibles {st.troops.caravana ?? 0}</p>
        <label className="mt-3 block text-sm font-bold">Ciudad destino
          <select className={`${inputCls} mt-1`} value={destId} onChange={e => setDestId(e.target.value)}>
            {st.villages.map(v => <option key={v.id} value={v.id}>🏰 {v.name} ({v.x}|{v.y})</option>)}
          </select></label>
        <label className="mt-3 block text-sm font-bold">Caravanas del tren ({merchant.name})
          <input type="number" min={1} value={merchants} onChange={e => setMerchants(Math.max(1, parseInt(e.target.value) || 1))} className={`${inputCls} mt-1`} /></label>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-5">
          {RES_META.map(m => <label key={m.k} className="text-xs font-bold">{m.icon} {m.name}<input type="number" min={0} value={cargo[m.k] || ""} placeholder="0" onChange={e => setCargo(c => ({ ...c, [m.k]: Math.max(0, parseInt(e.target.value) || 0) }))} className={`${inputCls} mt-1 px-2 py-1`} /></label>)}
        </div>
        <label className="mt-3 flex cursor-pointer items-center gap-2 rounded-lg bg-black/40 p-2.5 font-bold">
          <input type="checkbox" checked={withHero} onChange={e => setWithHero(e.target.checked)} className="h-5 w-5 accent-[#a41623]" />
          🐉 Enviar con el Héroe (+25% capacidad{st.hero.mount ? ", +10% velocidad" : ""})
        </label>
        <p className="mt-2 text-sm">Carga <b className={total > cap ? "text-red-400" : "text-[var(--gold2)]"}>{fmt(total)}/{fmt(cap)}</b> · Distancia {dist.toFixed(1)} · Velocidad {speed.toFixed(1)}/h · ETA x1 {speed ? (dist / speed).toFixed(2) : "—"} h</p>
        <p className="text-xs text-[var(--muted)]">Validación de alimento: los suministros de comida siempre se permiten; los refuerzos se bloquean si el destino está en déficit sin comida suficiente (misión Reforzar en el Mapa).</p>
        <button className={`${btnBlood} mt-3 w-full py-3`} onClick={sendSupply}>🐪 Enviar tren de suministros</button>
      </section>
    </div>
  );
}

/* ================= CÓDICE ================= */
function CodexView({ me }: { me: Governor }) {
  const [sel, setSel] = useState(me.civ); const civ = civOf(sel);
  return (
    <section className={`${panel} p-4`}>
      <h2 className="font-display text-xl font-black">📖 Códice de las 8 Civilizaciones</h2>
      <div className="mt-3 flex flex-wrap gap-2">
        {CIVS.map(c => <button key={c.id} onClick={() => setSel(c.id)} className={sel === c.id ? btnBlood : btnGhost}>{c.icon} {c.name}{c.id === me.civ ? " 🔒 tuya" : ""}</button>)}
      </div>
      <p className="mt-3 text-[var(--muted)]">{civ.icon} <b className="text-[var(--bone)]">{civ.name}</b> — {civ.desc}</p>
      <div className="scroll-thin mt-3 overflow-x-auto">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead><tr className="border-b border-[var(--line)] text-[var(--gold2)]"><th className="p-2">Unidad</th><th className="p-2">Rol</th><th className="p-2">⚔️ Ataque</th><th className="p-2">🛡️ Defensa</th><th className="p-2">❤️ Vida</th><th className="p-2">🏃 Vel. x1</th><th className="p-2">🎒 Carga</th><th className="p-2">🍖 Consumo</th><th className="p-2">⏱️ Entrena</th><th className="p-2">Rinde contra</th><th className="p-2">Coste</th></tr></thead>
          <tbody>{civ.units.map(u => (
            <tr key={u.id} className="border-b border-[#ffffff10]">
              <td className="p-2 font-bold">{u.icon} {u.name}</td><td className="p-2">{u.cat}</td><td className="p-2">{u.atk}</td><td className="p-2">{u.def}</td><td className="p-2">{u.hp}</td>
              <td className="p-2">{u.speed}/h</td><td className="p-2">{u.cap}</td><td className="p-2">{u.eat}</td><td className="p-2">{u.train}s</td><td className="p-2">{u.counter}</td><td className="p-2 text-xs">{costText(u.cost)}</td>
            </tr>))}</tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-[var(--muted)]">Velocidades base servidor x1 por rol: Asedio 3 · Infantería pesada y Fundadora 5 · Tiradora 6 · Infantería ligera 7 · Caballería pesada 10 · Caravana 12, 16 o 24 según civilización · Caballería rápida 16. Las estadísticas efectivas de tu civilización, con Forja, Armería, Academia y mejoras, se ven en ⚔ Legiones.</p>
    </section>
  );
}

/* ================= ESTADÍSTICAS ================= */
function StatsView({ me, governors, cloud }: { me: Governor; governors: Governor[]; cloud: string }) {
  const [tab, setTab] = useState("Top 10");
  const ia = RIVAL_NAMES.map((n, i) => ({ name: n, power: 9000 - i * 640, castle: 9 - Math.floor(i / 2), dragon: i % 4, civ: CIVS[i % 8].name, champ: `Campeón de ${n.replace("Casa ", "")}`, lvl: 12 - i }));
  const real = governors.map(g => ({ name: g.governor, power: g.id === me.id ? me.power : g.power, castle: g.id === me.id ? castleLevel(me.state) : g.castleLevel, dragon: g.id === me.id ? me.state.dragonStage : g.dragonStage, civ: civOf(g.civ).name, champ: g.state?.hero?.name ?? "Héroe", lvl: g.state?.hero?.level ?? 1 }));
  const mine = real.some(r => r.name === me.governor) ? real : [...real, { name: me.governor, power: me.power, castle: castleLevel(me.state), dragon: me.state.dragonStage, civ: civOf(me.civ).name, champ: me.state.hero.name, lvl: me.state.hero.level }];
  const all = [...mine, ...ia].sort((a, b) => b.power - a.power);
  const rows = tab === "Top 10" ? all.slice(0, 10)
    : tab === "Castillos" ? [...all].sort((a, b) => b.castle - a.castle)
    : tab === "Dragones" ? [...all].sort((a, b) => b.dragon - a.dragon)
    : tab === "Campeones" ? [...all].sort((a, b) => b.lvl - a.lvl)
    : all;
  return (
    <section className={`${panel} mx-auto max-w-3xl p-4`}>
      <h2 className="font-display text-xl font-black">🏆 Estadísticas del Reino</h2>
      <p className="text-sm text-[var(--muted)]">{cloud === "conectado" ? "☁️ Ranking con gobernantes guardados + casas IA del reino." : "☁️ Ranking local + IA."}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {["Lores", "Top 10", "Casas", "Castillos", "Campeones", "Dragones"].map(t => <button key={t} onClick={() => setTab(t)} className={tab === t ? btnBlood : btnGhost}>{t}</button>)}
      </div>
      {tab === "Casas" ? (
        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          {CIVS.map(c => { const members = all.filter(a => a.civ === c.name); return (
            <div key={c.id} className="rounded-xl border border-[var(--line)] bg-[#211915] p-3">
              <b>{c.icon} {c.name}</b><span className="block text-sm text-[var(--muted)]">{members.length} lores · poder total ⚡ {fmt(members.reduce((a, m) => a + m.power, 0))}</span>
            </div>); })}
        </div>
      ) : (
        <ol className="mt-4 space-y-2">
          {rows.map((r, i) => (
            <li key={`${r.name}-${i}`} className={`flex flex-wrap items-center gap-2 rounded-xl border p-3 ${r.name === me.governor ? "border-[var(--gold)] bg-[#c9a22714]" : "border-[var(--line)] bg-[#211915]"}`}>
              <b className="w-8 text-[var(--gold2)]">#{i + 1}</b>
              <span className="min-w-0 flex-1"><b className="block truncate">{i === 0 ? "👑 " : ""}{tab === "Campeones" ? `${r.champ} (Nv.${r.lvl})` : r.name}{r.name === me.governor ? " (tú)" : ""}</b>
              <span className="text-sm text-[var(--muted)]">{r.civ} · 🏰 Castillo Nv.{r.castle} · {DRAGON[r.dragon]}</span></span>
              <b className="text-[var(--gold2)]">⚡ {fmt(r.power)}</b>
            </li>))}
        </ol>
      )}
      <p className="mt-3 text-sm text-[var(--muted)]">Tus marcas: ⚔️ {me.state.stats.battles} batallas · 🏆 {me.state.stats.wins} victorias · 🐎 {me.state.stats.marches} marchas · 👑 {me.state.stats.founded} fortalezas fundadas.</p>
    </section>
  );
}

/* ================= MIS CIUDADES ================= */
function CitySummaryLine({ view, civ }: { view: GameState; civ: Civ }) {
  const net = netFoodOf(view, civ);
  return (
    <span className="block text-sm text-[var(--muted)]">
      🏰 Principal Nv.{castleLevel(view)} · 👥 {fmt(poblacionOf(view))} · 😊 {happinessOf(view)}/100 · 🌾 comida neta <b className={net < 0 ? "text-red-300" : "text-green-300"}>{net >= 0 ? "+" : ""}{(net * 3600).toFixed(0)}/h</b> · ⚔️ guarnición {troopCount(view)}
    </span>
  );
}
function CitySelectorPanel({ me, civ, enterCity, helpSend, pedirAyuda, close }: {
  me: Governor; civ: Civ; enterCity: (id: string) => void;
  helpSend: (fromId: string, toId: string) => void; pedirAyuda: (toId: string) => void; close: () => void;
}) {
  const st = me.state;
  return (
    <div className="mx-auto max-w-7xl px-3 pb-3">
      <div className="glass sheet-up max-h-[62dvh] overflow-y-auto rounded-3xl p-3">
        <div className="flex flex-wrap items-center gap-2">
          <b className="font-display">🏰 Tus ciudades ({st.villages.length})</b>
          <span className="text-xs font-bold text-[var(--muted)]">Cada una es independiente: recursos, edificios, colas, salud y guarnición propios.</span>
          <button className="glass-soft ml-auto rounded-full px-3 py-1.5 font-bold" onClick={close}>✕ Cerrar</button>
        </div>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {st.villages.map(v => {
            const view = cityViewState(st, v.id);
            const alerts = cityAlerts(view, civ);
            const activa = v.id === st.activeVillage;
            return (
              <article key={v.id} className={`glass-soft rounded-2xl p-3 ${activa ? "ring-2 ring-[var(--gold2)]" : ""}`}>
                <b className="font-display [overflow-wrap:anywhere]">🏰 {v.name} <span className="text-[var(--muted)]">({v.x}|{v.y})</span>{activa ? " · estás aquí" : ""}{st.heroCity === v.id ? " · 🐉 héroe y dragón" : ""}</b>
                <CitySummaryLine view={view} civ={civ} />
                <span className="block text-sm">{RES_META.map(m => `${m.icon} ${fmt(view.resources[m.k])}`).join(" · ")}</span>
                {alerts.length > 0 && <span className="mt-1 block text-sm font-bold text-red-300">⚠️ {alerts.join(" · ")}</span>}
                <span className="mt-2 flex flex-wrap gap-2">
                  <button className={`${btnBlood} rounded-full px-4`} disabled={activa} onClick={() => enterCity(v.id)}>{activa ? "✅ Ciudad activa" : "🏰 Entrar"}</button>
                  {!activa && <button className={`${btnGold} rounded-full px-4`} onClick={() => helpSend(st.activeVillage, v.id)}>🐪 Enviar recursos</button>}
                  {activa && st.villages.length > 1 && <button className={`${btnGold} rounded-full px-4`} onClick={() => pedirAyuda(v.id)}>🐪 Pedir ayuda</button>}
                </span>
              </article>);
          })}
        </div>
        {st.villages.length < 2 && <p className="mt-2 text-sm text-[var(--muted)]">Aún solo tienes tu capital. Funda otra ciudad en el Mapa (bloque vacío o liberado, misión Fundar) y aparecerá aquí para entrar a administrarla.</p>}
      </div>
    </div>
  );
}
function MisCiudadesView({ me, civ, setState, toast, enterCity, helpSend, pedirAyuda, go }: {
  me: Governor; civ: Civ; setState: SetStateFn; toast: (m: string, e?: boolean) => void;
  enterCity: (id: string) => void; helpSend: (fromId: string, toId: string) => void;
  pedirAyuda: (toId: string) => void; go: (v: string, x?: number, y?: number) => void;
}) {
  const st = me.state;
  const [renameId, setRenameId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState("");
  const rows = st.villages.map(v => ({ v, view: cityViewState(st, v.id) }));
  return (
    <div className="rise space-y-4">
      <section className="glass rounded-3xl p-4">
        <h2 className="font-display text-xl font-black">🏰 Mis Ciudades ({st.villages.length})</h2>
        <p className="mt-1 text-sm text-[var(--muted)]">Cada ciudad subsiste con lo suyo: si una no produce comida, su población pasa hambre aunque la capital tenga de sobra. La investigación de forja y armería es del imperio; entrenar exige el edificio local de cada ciudad. 🐉 Héroe y dragón están en <b className="text-[var(--bone)]">{st.villages.find(v => v.id === st.heroCity)?.name ?? "tu capital"}</b>.</p>
        <div className="scroll-thin mt-3 overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead><tr className="border-b border-[var(--line)] text-[var(--gold2)]">
              <th className="p-2">Ciudad</th><th className="p-2">Recursos propios</th><th className="p-2">🌾 Neto/h</th>
              <th className="p-2">👥 Población</th><th className="p-2">😊 Felicidad</th><th className="p-2">Alertas</th>
            </tr></thead>
            <tbody>
              {rows.map(({ v, view }) => {
                const net = netFoodOf(view, civ);
                const alerts = cityAlerts(view, civ);
                return (
                  <tr key={v.id} className="border-b border-[#ffffff10]">
                    <td className="p-2 font-bold">🏰 {v.name} ({v.x}|{v.y}){v.id === st.activeVillage ? " · activa" : ""}</td>
                    <td className="p-2">{RES_META.map(m => `${m.icon}${fmt(view.resources[m.k])}`).join(" ")}</td>
                    <td className={`p-2 font-bold ${net < 0 ? "text-red-300" : "text-green-300"}`}>{net >= 0 ? "+" : ""}{(net * 3600).toFixed(0)}</td>
                    <td className="p-2">{fmt(poblacionOf(view))}</td>
                    <td className="p-2">{happinessOf(view)}/100</td>
                    <td className="p-2">{alerts.length ? <span className="font-bold text-red-300">{alerts.join(" · ")}</span> : <span className="text-green-300">Sin alertas</span>}</td>
                  </tr>);
              })}
            </tbody>
          </table>
        </div>
      </section>
      <div className="grid gap-3 sm:grid-cols-2">
        {rows.map(({ v, view }) => {
          const prod = production(view);
          const alerts = cityAlerts(view, civ);
          const activa = v.id === st.activeVillage;
          return (
            <article key={v.id} className={`glass rounded-3xl p-4 ${activa ? "ring-2 ring-[var(--gold2)]" : ""}`}>
              <div className="flex flex-wrap items-start gap-2">
                <div className="min-w-0 flex-1">
                  <h3 className="font-display text-lg font-extrabold [overflow-wrap:anywhere]">🏰 {v.name} <span className="text-sm text-[var(--muted)]">({v.x}|{v.y})</span></h3>
                  <CitySummaryLine view={view} civ={civ} />
                </div>
                {activa && <span className="rounded-full bg-[var(--gold)] px-2.5 py-1 text-xs font-black text-black">Estás aquí</span>}
                {st.heroCity === v.id && <span className="rounded-full bg-white/10 px-2.5 py-1 text-xs font-black">🐉 Héroe y dragón</span>}
              </div>
              <p className="mt-2 text-sm">{RES_META.map(m => `${m.icon} ${fmt(view.resources[m.k])}`).join(" · ")} <span className="text-[var(--muted)]">· 📦 capacidad {fmt(storageCap(view))}</span></p>
              <p className="text-sm text-[var(--muted)]">Producción: {RES_META.map(m => `${m.icon} +${prod[m.k].toFixed(1)}/s`).join(" · ")}</p>
              <p className="text-sm text-[var(--muted)]">Edificios {buildingCount(view)}/25 · 🐀 ratas {Math.round(saludOf(view).ratas)}/100 · 🐱 gatos {saludOf(view).gatos} · 🤧 enfermos {fmt(saludOf(view).enfermos)} · {racionOf(view).icon} {racionOf(view).name}{(view.buildQueue ?? []).length ? ` · 🏗️ ${(view.buildQueue ?? []).length} obra(s) en cola` : ""}{(view.trainQueue ?? []).length ? ` · ⚔️ entrenando` : ""}</p>
              {alerts.length > 0 && <p className="mt-1 text-sm font-bold text-red-300">⚠️ {alerts.join(" · ")}</p>}
              {renameId === v.id ? (
                <div className="mt-3 flex flex-wrap gap-2">
                  <input aria-label={`Nuevo nombre para ${v.name}`} className={`${inputCls} min-w-0 flex-1`} value={renameText} onChange={e => setRenameText(e.target.value)} placeholder="Nuevo nombre de la ciudad" />
                  <button className={`${btnGold} rounded-full`} onClick={() => {
                    const name = renameText.trim();
                    if (name.length < 2) return toast("El nombre necesita al menos 2 letras.", true);
                    setState(s => { const vv = s.villages.find(x => x.id === v.id); if (vv) vv.name = name; return s; });
                    setRenameId(null); toast(`✏️ Ciudad renombrada a ${name}`);
                  }}>Guardar nombre</button>
                  <button className={`${btnGhost} rounded-full`} onClick={() => setRenameId(null)}>Cancelar</button>
                </div>
              ) : (
                <div className="mt-3 flex flex-wrap gap-2">
                  <button className={`${btnBlood} rounded-full px-4`} disabled={activa} onClick={() => enterCity(v.id)}>{activa ? "✅ Administrándola" : "🏰 Administrar"}</button>
                  {!activa && <button className={`${btnGold} rounded-full px-4`} onClick={() => helpSend(st.activeVillage, v.id)}>🐪 Enviar recursos</button>}
                  {st.villages.length > 1 && <button className={`${btnGhost} rounded-full px-4`} onClick={() => pedirAyuda(v.id)}>🆘 Pedir ayuda</button>}
                  <button className={`${btnGhost} rounded-full px-4`} onClick={() => { setRenameId(v.id); setRenameText(v.name); }}>✏️ Renombrar</button>
                  <button className={`${btnGhost} rounded-full px-4`} onClick={() => go("mapa", v.x, v.y)}>🗺️ Ver en el mapa</button>
                </div>
              )}
            </article>);
        })}
      </div>
      {st.villages.length < 2 && (
        <section className="glass rounded-3xl p-4 text-center">
          <p className="font-bold">Todavía no has fundado otra ciudad.</p>
          <p className="mt-1 text-sm text-[var(--muted)]">En el Mapa elige un bloque vacío o liberado y usa la misión Fundar con 1 fundadora y 10 de escolta. Al fundarla podrás entrar a administrarla desde aquí.</p>
          <button className={`${btnBlood} mt-3 rounded-full px-5`} onClick={() => go("mapa")}>🗺️ Ir al Mapa a fundar</button>
        </section>)}
    </div>
  );
}
/* ===== Enviar recursos entre tus ciudades (mercado) ===== */
function EnviarCiudadesPanel({ me, civ, setState, toast, helpTarget, enterCity }: {
  me: Governor; civ: Civ; setState: SetStateFn; toast: (m: string, e?: boolean) => void;
  helpTarget: { fromId: string; toId: string; n: number } | null; enterCity: (id: string) => void;
}) {
  const st = me.state;
  const [fromId, setFromId] = useState(helpTarget?.fromId ?? st.activeVillage);
  const [toId, setToId] = useState(helpTarget?.toId ?? st.villages.find(v => v.id !== st.activeVillage)?.id ?? st.activeVillage);
  const [cargo, setCargo] = useState<Res>({ ...emptyRes(), food: 500 });
  const [brigade, setBrigade] = useState(false);
  const [helpJobId, setHelpJobId] = useState("");
  const [routeRes, setRouteRes] = useState<keyof Res>("food");
  const [routeMin, setRouteMin] = useState(1500);
  useEffect(() => {
    if (helpTarget) { setFromId(helpTarget.fromId); setToId(helpTarget.toId); }
  }, [helpTarget?.n]); // eslint-disable-line react-hooks/exhaustive-deps
  const from = st.villages.find(v => v.id === fromId) ?? st.villages[0];
  const to = st.villages.find(v => v.id === toId) ?? st.villages[0];
  const origin = cityViewState(st, from.id);
  const dest = cityViewState(st, to.id);
  const marketLvl = bLevel(origin, "market");
  const capacity = 400 + marketLvl * 600;
  const merchant = civ.units.find(u => u.id === "caravana")!;
  const perCaravan = Math.max(1, effUnit(origin, civ, merchant).cap);
  const total = RES_META.reduce((a, m) => a + (cargo[m.k] || 0), 0);
  const caravansNeeded = Math.max(1, Math.ceil(total / perCaravan));
  const dist = Math.hypot(to.x - from.x, to.y - from.y);
  const speed = Math.max(1, effUnit(origin, civ, merchant).speed);
  const etaSec = Math.max(4, Math.ceil((dist / speed) * 3600 / MARCH_TIME_SCALE));
  const destJobs = dest.buildQueue ?? [];
  const fillAll = () => {
    const next = emptyRes();
    let room = capacity;
    (["food", "wood", "clay", "iron", "gold"] as (keyof Res)[]).forEach(k => {
      const destRoom = Math.max(0, storageCap(dest) - dest.resources[k]);
      const amount = Math.max(0, Math.min(room, Math.floor(origin.resources[k]), k === "gold" ? Math.floor(origin.resources[k]) : destRoom));
      next[k] = amount; room -= amount;
    });
    setCargo(next);
    toast(`🐪 Carga ajustada a lo que cabe: ${fmt(RES_META.reduce((a, m) => a + next[m.k], 0))}/${fmt(capacity)} según el Mercado nivel ${marketLvl} de ${from.name}`);
  };
  const send = () => {
    if (from.id === to.id) return toast("Elige una ciudad destino distinta del origen.", true);
    if (total <= 0) return toast("Carga al menos un recurso con los deslizadores.", true);
    if (total > capacity) return toast(`Sobrecarga: ${fmt(total)} > capacidad ${fmt(capacity)} del Mercado nivel ${marketLvl} de ${from.name}. Sube su mercado o reduce la carga.`, true);
    if (!canPay(origin.resources, cargo)) return toast(`En ${from.name} no hay esos recursos: tiene ${RES_META.map(m => `${m.icon}${fmt(origin.resources[m.k])}`).join(" ")}.`, true);
    if ((origin.troops.caravana ?? 0) < caravansNeeded) return toast(`Faltan caravanas en ${from.name}: necesita ${caravansNeeded}× ${merchant.name} y tiene ${origin.troops.caravana ?? 0}. Entrénalas en su Mercado (Legiones, estando en esa ciudad).`, true);
    if (brigade && origin.resources.gold < (cargo.gold || 0) + 100) return toast("La brigada de constructores cuesta 🪙 100 extra del origen.", true);
    const durMs = etaSec * 1000;
    const jobId = helpJobId || undefined;
    setState(s => {
      ensureCities(s);
      withCity(s, from.id, v => {
        v.resources = pay(v.resources, cargo);
        if (brigade) v.resources.gold = Math.max(0, v.resources.gold - 100);
        v.troops.caravana = Math.max(0, (v.troops.caravana ?? 0) - caravansNeeded);
      });
      s.stats.marches += 1; s.stats.suministros = (s.stats.suministros ?? 0) + 1;
      s.marches.push({
        id: `m${Date.now()}envio`, mission: "Suministrar", tx: to.x, ty: to.y, label: to.name,
        troops: { caravana: caravansNeeded }, merchants: caravansNeeded, cargo: { ...cargo },
        withHero: false, departAt: Date.now(), arriveAt: Date.now() + durMs, durMs, phase: "ida",
        fromCity: from.id, toCity: to.id, brigade, helpJobId: jobId,
      });
      s.reports.unshift({ id: `r${Date.now()}envio`, at: Date.now(), title: `🐪 Caravana enviada: ${from.name} → ${to.name}`, body: `Sale de ${from.name} con ${costText(cargo)}${brigade ? " y brigada de constructores (+30% construcción al llegar)" : ""}. Llega en unos ${etaSec}s reales; se descuenta del origen ahora y suma al destino al llegar, sin duplicarse.`, kind: "info", cat: "Mundo", cityId: from.id });
      return s;
    });
    toast(`🐪 Caravana de ${from.name} a ${to.name} en marcha · llega en ${etaSec}s · mírala en el Mapa`);
  };
  const createRoute = () => {
    if (from.id === to.id) return toast("La ruta necesita origen y destino distintos.", true);
    if (routeMin < 100) return toast("El mínimo a mantener debe ser al menos 100.", true);
    setState(s => {
      ensureCities(s);
      s.supplyRoutes = [...(s.supplyRoutes ?? []), { id: `ruta${Date.now()}`, fromId: from.id, toId: to.id, res: routeRes, min: routeMin, active: true, nextAt: Date.now() + 5000 }];
      return s;
    });
    toast(`🔁 Ruta creada: ${from.name} mantendrá ${RES_META.find(m => m.k === routeRes)?.icon} ${fmt(routeMin)} en ${to.name} enviando su excedente`);
  };
  if (st.villages.length < 2) return (
    <section className={`${panel} p-4`}>
      <h2 className="font-display text-lg font-black">🐪 Enviar a mis ciudades</h2>
      <p className="mt-1 text-sm text-[var(--muted)]">Todavía solo tienes {st.villages[0].name}. Funda otra ciudad en el Mapa y desde aquí podrás enviarle comida, madera, piedra, hierro y oro con caravanas, brigadas de constructores y rutas de suministro.</p>
    </section>
  );
  return (
    <section className={`${panel} p-4`}>
      <h2 className="font-display text-lg font-black">🐪 Enviar a mis ciudades</h2>
      <p className="text-sm text-[var(--muted)]">Se descuenta del origen al salir, viaja como marcha visible en el Mapa y suma al destino al llegar. Nada se duplica al cambiar de ciudad.</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <label className="block text-sm font-bold">Ciudad origen
          <select className={`${inputCls} mt-1`} value={from.id} onChange={e => setFromId(e.target.value)}>
            {st.villages.map(v => <option key={v.id} value={v.id}>🏰 {v.name} ({v.x}|{v.y}){v.id === st.activeVillage ? " · activa" : ""}</option>)}
          </select>
          <span className="mt-1 block text-xs font-semibold text-[var(--muted)]">Mercado Nv.{marketLvl} · capacidad {fmt(capacity)} · caravanas {origin.troops.caravana ?? 0}× {merchant.name} (cap. {perCaravan} c/u)</span>
        </label>
        <label className="block text-sm font-bold">Ciudad destino
          <select className={`${inputCls} mt-1`} value={to.id} onChange={e => { setToId(e.target.value); setHelpJobId(""); }}>
            {st.villages.map(v => <option key={v.id} value={v.id}>🏰 {v.name} ({v.x}|{v.y}){v.id === st.activeVillage ? " · activa" : ""}</option>)}
          </select>
          <span className="mt-1 block text-xs font-semibold text-[var(--muted)]">Tiene {RES_META.map(m => `${m.icon}${fmt(dest.resources[m.k])}`).join(" ")} · 📦 {fmt(storageCap(dest))}</span>
        </label>
      </div>
      <div className="mt-3 space-y-2">
        {RES_META.map(m => {
          const max = Math.max(0, Math.floor(origin.resources[m.k]));
          return (
            <div key={m.k} className="grid grid-cols-[7.5rem_1fr_5.5rem] items-center gap-2 text-sm">
              <label htmlFor={`envio-${m.k}`} className="font-bold">{m.icon} {m.name}<span className="block text-xs font-semibold text-[var(--muted)]">en {from.name}: {fmt(max)}</span></label>
              <input id={`envio-${m.k}`} type="range" min={0} max={Math.max(0, Math.min(max, capacity))} step={10}
                value={Math.min(cargo[m.k] || 0, Math.max(0, Math.min(max, capacity)))}
                onChange={e => setCargo(c => ({ ...c, [m.k]: parseInt(e.target.value) || 0 }))} className="w-full" />
              <input aria-label={`Cantidad de ${m.name}`} type="number" min={0} value={cargo[m.k] || ""} placeholder="0"
                onChange={e => setCargo(c => ({ ...c, [m.k]: Math.max(0, parseInt(e.target.value) || 0) }))} className={`${inputCls} px-2 py-1 text-center`} />
            </div>);
        })}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button className={`${btnGhost} rounded-full`} onClick={fillAll}>📦 Todo lo que quepa</button>
        <span className={`text-sm font-bold ${total > capacity ? "text-red-300" : "text-[var(--gold2)]"}`}>Carga {fmt(total)}/{fmt(capacity)} · {caravansNeeded} caravana(s) · distancia {dist.toFixed(1)} · viaje {etaSec}s reales</span>
      </div>
      <label className="mt-3 flex cursor-pointer items-start gap-2 rounded-xl bg-black/40 p-3 font-bold">
        <input type="checkbox" checked={brigade} onChange={e => setBrigade(e.target.checked)} className="mt-0.5 h-5 w-5 accent-[#a41623]" />
        <span>👷 Mandar brigada de constructores (🪙 100)<span className="block text-sm font-semibold text-[var(--muted)]">Al llegar da a {to.name} +30% de velocidad de construcción durante 12 min: ayuda a subir más rápido.</span></span>
      </label>
      <label className="mt-3 block text-sm font-bold">Ayudar directo a una obra en curso de {to.name}
        <select className={`${inputCls} mt-1`} value={helpJobId} onChange={e => setHelpJobId(e.target.value)}>
          <option value="">Sin obra concreta (solo recursos{brigade ? " y brigada" : ""})</option>
          {destJobs.map(j => <option key={j.id} value={j.id}>🏗️ {j.label} · termina en {Math.max(0, Math.ceil((j.finishAt - Date.now()) / 1000))}s</option>)}
        </select>
        <span className="mt-1 block text-xs font-semibold text-[var(--muted)]">{destJobs.length ? "Si eliges una obra, al llegar los recursos esa obra se completa mucho antes." : `${to.name} no tiene obras en curso ahora mismo.`}</span>
      </label>
      <button className={`${btnBlood} mt-3 w-full rounded-full py-3 text-base`} onClick={send}>🐪 Enviar caravana a {to.name}</button>
      <div className="mt-4 border-t border-white/10 pt-3">
        <h3 className="font-display font-extrabold">🔁 Rutas de suministro recurrentes</h3>
        <p className="text-sm text-[var(--muted)]">Mantén un mínimo en el destino: si baja, el origen envía su excedente en caravana cada cierto tiempo.</p>
        <div className="mt-2 grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
          <label className="text-sm font-bold">Recurso
            <select className={`${inputCls} mt-1`} value={routeRes} onChange={e => setRouteRes(e.target.value as keyof Res)}>
              {RES_META.map(m => <option key={m.k} value={m.k}>{m.icon} {m.name}</option>)}
            </select></label>
          <label className="text-sm font-bold">Mínimo en {to.name}
            <input type="number" min={100} step={100} value={routeMin} onChange={e => setRouteMin(Math.max(0, parseInt(e.target.value) || 0))} className={`${inputCls} mt-1`} /></label>
          <button className={`${btnGold} self-end rounded-full`} onClick={createRoute}>Crear ruta {from.name} → {to.name}</button>
        </div>
        <div className="mt-2 space-y-2">
          {(st.supplyRoutes ?? []).length === 0 && <p className="text-sm text-[var(--muted)]">Sin rutas todavía.</p>}
          {(st.supplyRoutes ?? []).map(r => {
            const rf = st.villages.find(v => v.id === r.fromId); const rt = st.villages.find(v => v.id === r.toId);
            const meta = RES_META.find(m => m.k === r.res);
            return (
              <div key={r.id} className="flex flex-wrap items-center gap-2 rounded-xl bg-black/40 p-2.5 text-sm">
                <span className="min-w-0 flex-1"><b>{meta?.icon} {rf?.name} → {rt?.name}</b> · mantener {fmt(r.min)} de {meta?.name}
                  <span className="block text-xs text-[var(--muted)]">{r.active ? "▶️ Activa" : "⏸️ Pausada"} · último envío: {r.lastSentAt ? new Date(r.lastSentAt).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" }) : "aún ninguno"}</span></span>
                <button className={`${btnGhost} rounded-full`} onClick={() => { setState(s => { const rr = (s.supplyRoutes ?? []).find(x => x.id === r.id); if (rr) { rr.active = !rr.active; rr.nextAt = Date.now() + 3000; } return s; }); toast(r.active ? "⏸️ Ruta pausada" : "▶️ Ruta activada"); }}>{r.active ? "⏸️ Pausar" : "▶️ Activar"}</button>
                <button className={`${btnGhost} rounded-full`} onClick={() => { setState(s => { s.supplyRoutes = (s.supplyRoutes ?? []).filter(x => x.id !== r.id); return s; }); toast("🗑️ Ruta borrada"); }}>Borrar</button>
              </div>);
          })}
        </div>
        <button className={`${btnGhost} mt-3 rounded-full`} onClick={() => enterCity(to.id)}>🏰 Entrar a {to.name}</button>
      </div>
    </section>
  );
}

/* ================= MÁS + REPORTES ================= */
function MasView({ go, unread }: { go: (v: string) => void; unread: number }) {
  const items = [
    { id: "heroe", icon: "🐉", label: "Héroe y Dragón", desc: "Equipo, senda y evolución del dragón" },
    { id: "mercado", icon: "⚖️", label: "Mercado", desc: "Intercambio, monturas y equipo" },
    { id: "misiones", icon: "📜", label: "Misiones", desc: "Encargos del Consejo Real" },
    { id: "ciudades", icon: "🏰", label: "Mis Ciudades", desc: "Entra a cada ciudad fundada y compáralas" },
    { id: "fortalezas", icon: "👑", label: "Fortalezas", desc: "Tus ciudades y suministros" },
    { id: "codice", icon: "📖", label: "Códice", desc: "Las 8 civilizaciones y sus unidades" },
    { id: "stats", icon: "🏆", label: "Estadísticas", desc: "Ranking del reino" },
    { id: "reportes", icon: "📬", label: `Reportes${unread ? ` (${unread} sin leer)` : ""}`, desc: "Todo lo que acontece en tu imperio" },
  ];
  return (
    <div className="rise mx-auto max-w-3xl">
      <div className="grid gap-3 sm:grid-cols-2">
        {items.map(it => (
          <button key={it.id} onClick={() => go(it.id)} className="glass flex min-h-[76px] items-center gap-3 rounded-3xl p-4 text-left transition hover:scale-[1.01]">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/10 text-2xl">{it.icon}</span>
            <span className="min-w-0"><b className="font-display block">{it.label}</b><span className="text-sm text-[var(--muted)]">{it.desc}</span></span>
            <span className="ml-auto text-xl text-[var(--muted)]">›</span>
          </button>))}
      </div>
    </div>
  );
}
const REPORT_FILTERS: ("Todo" | ReportCat)[] = ["Todo", "Batallas", "Ataques", "Construcción", "Mejoras", "Entrenamiento", "Ciudadanos", "Salud", "Mundo"];
const REPORT_COLOR: Record<ReportCat, string> = {
  Batallas: "#ff3355", Ataques: "#ff7a2f", "Construcción": "#4ade80", Mejoras: "#c084fc",
  Entrenamiento: "#f5b544", Ciudadanos: "#ffd970", Salud: "#2dd4bf", Mundo: "#60a5fa",
};
function ReportsView({ me, setState, go, now, toast, enterCity }: { me: Governor; setState: SetStateFn; go: (v: string) => void; now: number; toast: (m: string, e?: boolean) => void; enterCity: (id: string) => void }) {
  const st = me.state;
  const [filter, setFilter] = useState<(typeof REPORT_FILTERS)[number]>("Todo");
  const [openId, setOpenId] = useState<string | null>(null);
  const unread = st.reports.filter(r => !r.read).length;
  const list = st.reports.filter(r => filter === "Todo" || reportCat(r) === filter);
  const markRead = (id: string) => setState(s => { const r = s.reports.find(x => x.id === id); if (r) r.read = true; return s; });
  return (
    <div className="rise mx-auto max-w-3xl">
      <div className="glass rounded-3xl p-4">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-display text-xl font-black">📜 Todo lo que acontece</h2>
          {unread > 0 && <span className="rounded-full bg-[var(--blood)] px-2.5 py-1 text-xs font-black text-white">{unread} sin leer</span>}
          <span className="ml-auto flex flex-wrap gap-2">
            <button className={btnGhost} disabled={!unread} onClick={() => { setState(s => { s.reports.forEach(r => { r.read = true; }); return s; }); toast("📜 Todo marcado como leído"); }}>Marcar todo como leído</button>
            <button className={btnGhost} disabled={!st.reports.some(r => r.read)} onClick={() => { setState(s => { s.reports = s.reports.filter(r => !r.read); return s; }); toast("🗑️ Reportes leídos borrados"); }}>Borrar leídos</button>
          </span>
        </div>
        <div className="scroll-thin mt-3 flex gap-1.5 overflow-x-auto pb-1" role="tablist" aria-label="Filtrar reportes">
          {REPORT_FILTERS.map(f => {
            const n = f === "Todo" ? st.reports.length : st.reports.filter(r => reportCat(r) === f).length;
            return <button key={f} role="tab" aria-selected={filter === f} onClick={() => setFilter(f)}
              className={`min-h-11 shrink-0 rounded-full px-3.5 text-sm font-extrabold ${filter === f ? "bg-[var(--gold)] text-black" : "glass-soft text-[var(--muted)]"}`}>{f} · {n}</button>;
          })}
        </div>
      </div>
      <div className="mt-3 space-y-2.5">
        {list.length === 0 && (
          <div className="glass rounded-3xl p-6 text-center">
            <p className="text-4xl">📭</p>
            <p className="mt-2 font-bold">{filter === "Todo" ? "Aún no ha pasado nada… todavía." : `Sin reportes de ${filter} por ahora.`}</p>
            <p className="mx-auto mt-1 max-w-md text-sm text-[var(--muted)]">Aquí llegará todo: batallas y ataques, edificios y mejoras completadas, entrenamiento, peticiones de ciudadanos, cambios de estación, tu dragón y tus misiones.</p>
            <button className={`${btnBlood} mt-4 rounded-full px-5`} onClick={() => go("capital")}>🏰 Ir a mi Ciudad</button>
          </div>
        )}
        {list.map(r => {
          const cat = reportCat(r);
          const open = openId === r.id;
          const summary = r.body.length > 110 ? `${r.body.slice(0, 110)}…` : r.body;
          return (
            <article key={r.id} className={`glass rounded-3xl p-4 ${r.read ? "opacity-80" : ""}`} style={{ borderLeft: `5px solid ${REPORT_COLOR[cat]}` }}>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full px-2.5 py-1 text-xs font-black text-black" style={{ background: REPORT_COLOR[cat] }}>{cat}</span>
                <span className="rounded-full bg-white/10 px-2.5 py-1 text-xs font-black">🏰 {st.villages.find(v => v.id === (r.cityId ?? st.activeVillage))?.name ?? "Tu ciudad"}</span>
                {!r.read && <span className="rounded-full bg-[var(--blood)] px-2 py-0.5 text-xs font-black text-white">Nuevo</span>}
                <span className="ml-auto text-xs font-bold text-[var(--muted)]">{relTime(r.at, now)} · {new Date(r.at).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" })}</span>
              </div>
              <h3 className="mt-2 font-display font-extrabold [overflow-wrap:anywhere]">{r.title}</h3>
              <p className="mt-1 text-sm text-[var(--muted)] [overflow-wrap:anywhere]">{open ? r.body : summary}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button className={btnGhost} aria-expanded={open} onClick={() => { setOpenId(open ? null : r.id); if (!open) markRead(r.id); }}>{open ? "Cerrar detalle" : "Ver detalle"}</button>
                {(cat === "Batallas" || cat === "Ataques" || cat === "Mundo") && <button className={btnGhost} onClick={() => { markRead(r.id); go("mapa"); }}>🗺️ Ver en el mapa</button>}
                <button className={btnGhost} onClick={() => { markRead(r.id); enterCity(r.cityId ?? st.activeVillage); }}>🏰 Ir a la ciudad</button>
                {(cat === "Construcción" || cat === "Ciudadanos" || cat === "Salud") && <button className={btnGhost} onClick={() => { markRead(r.id); enterCity(r.cityId ?? st.activeVillage); }}>🏗️ Ir al edificio</button>}
                {(cat === "Entrenamiento" || cat === "Mejoras") && <button className={btnGhost} onClick={() => { markRead(r.id); go("legiones"); }}>⚔️ Ver unidades</button>}
                {!r.read && <button className={btnGhost} onClick={() => markRead(r.id)}>Marcar leído</button>}
              </div>
            </article>);
        })}
      </div>
    </div>
  );
}
