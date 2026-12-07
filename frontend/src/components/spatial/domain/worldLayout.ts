import type { ScientistId } from "@/types";
import type {
  InteractionStation,
  RectBounds,
  RoomId,
  RoomZone,
  ScientistDescriptor,
  Vec2,
} from "./contracts";

export const WORLD_BOUNDS = {
  minX: -18.0,
  maxX: 18.0,
  minZ: -8.0,
  maxZ: 8.0,
} as const;

export const PLAYABLE_MARGIN = 0.75;
export const ACTOR_RADIUS = 0.42;
export const NAV_GRID_STEP = 0.45;

export const RESEARCHER_SPAWN: Vec2 = { x: 0, z: 4.2 };

export const ROOM_ZONES: RoomZone[] = [
  {
    id: "pico_coord",
    shortLabel: "01 PICO",
    title: "Sala 01 • Coordenação PI",
    bounds: { minX: -18.0, maxX: -10.8, minZ: -8.0, maxZ: 2.6 },
    lampPosition: { x: -14.4, z: -4.0 },
    accentHex: "#3B82F6",
    floorHexDay: "#EFE7DA",
    floorHexNight: "#202331",
  },
  {
    id: "mining_crossref",
    shortLabel: "02 Busca & DOI",
    title: "Sala 02 • Mineração & Crossref",
    bounds: { minX: -10.8, maxX: -3.6, minZ: -8.0, maxZ: 2.6 },
    lampPosition: { x: -7.2, z: -3.6 },
    accentHex: "#10B981",
    floorHexDay: "#E6ECEB",
    floorHexNight: "#1A252B",
  },
  {
    id: "hitl_hub",
    shortLabel: "03 HITL Hub",
    title: "Sala 03 • Supervisão Humana (HITL)",
    bounds: { minX: -3.6, maxX: 3.6, minZ: -8.0, maxZ: 8.0 },
    lampPosition: { x: 0, z: -2.2 },
    accentHex: "#F59E0B",
    floorHexDay: "#F4F1EA",
    floorHexNight: "#22202A",
  },
  {
    id: "bias_audit",
    shortLabel: "04 RoB 2",
    title: "Sala 04 • Auditoria Estatística & Viés",
    bounds: { minX: 3.6, maxX: 10.8, minZ: -8.0, maxZ: 2.6 },
    lampPosition: { x: 7.2, z: -3.6 },
    accentHex: "#B87333",
    floorHexDay: "#E9ECF2",
    floorHexNight: "#1C212E",
  },
  {
    id: "prisma_library",
    shortLabel: "05 PRISMA",
    title: "Sala 05 • Biblioteca & Síntese PRISMA",
    bounds: { minX: 10.8, maxX: 18.0, minZ: -8.0, maxZ: 2.6 },
    lampPosition: { x: 14.4, z: -4.0 },
    accentHex: "#7C3AED",
    floorHexDay: "#EDE4D8",
    floorHexNight: "#231E2E",
  },
];

export const SCIENTIST_ORDER: ScientistId[] = [
  "turing",
  "ada",
  "cross",
  "fitz",
  "cochrane",
  "rosalind",
];

export const SCIENTISTS: Record<ScientistId, ScientistDescriptor> = {
  turing: {
    id: "turing",
    name: "Dr. Turing",
    fullTitle: "Dr. Alan Turing — Coordenador de Protocolo (PI)",
    role: "Protocolo PICO",
    explanation:
      "Estrutura a pergunta científica no modelo PICO (População, Intervenção, Comparador e Desfecho) e monta as equações booleanas que guiam a busca.",
    accentColor: "#3B6EA5",
    room: "pico_coord",
    homePosition: { x: -14.4, z: -5.0 },
    workFacing: "down",
    deskPosition: { x: -14.4, z: -3.5 },
    deskSize: { w: 2.6, d: 1.3 },
    palette: {
      skin: "#EAB98E",
      skinShade: "#D19768",
      hair: "#4A3426",
      hairShade: "#332218",
      coat: "#8B6D4C",
      coatShade: "#6E5338",
      shirt: "#F4EFE6",
      tieOrAccent: "#9E2A2B",
      pants: "#333845",
      shoes: "#201D1F",
      labCoat: false,
    },
  },
  ada: {
    id: "ada",
    name: "Dra. Ada",
    fullTitle: "Dra. Ada Lovelace — Mineradora de Literatura",
    role: "Busca OpenAlex & PMC",
    explanation:
      "Executa buscas federadas simultâneas no OpenAlex (250M+ artigos) e no Europe PMC / PubMed, removendo duplicatas automaticamente.",
    accentColor: "#2A7B6F",
    room: "mining_crossref",
    homePosition: { x: -8.8, z: -4.9 },
    workFacing: "down",
    deskPosition: { x: -8.8, z: -3.5 },
    deskSize: { w: 1.7, d: 1.2 },
    palette: {
      skin: "#F0C49E",
      skinShade: "#D6A178",
      hair: "#261C1A",
      hairShade: "#16100F",
      coat: "#2A7B6F",
      coatShade: "#1D5A51",
      shirt: "#FFFDF8",
      tieOrAccent: "#34D399",
      pants: "#2B323A",
      shoes: "#1C181A",
      longHair: true,
      labCoat: false,
    },
  },
  cross: {
    id: "cross",
    name: "Dr. Cross",
    fullTitle: "Dr. Cross — Auditor de Proveniência & DOIs",
    role: "Validação Crossref",
    explanation:
      "Consulta a API oficial da Crossref para cada artigo encontrado, garantindo que o DOI existe de verdade e que o título confere (zero alucinação).",
    accentColor: "#4A558F",
    room: "mining_crossref",
    homePosition: { x: -5.6, z: -4.9 },
    workFacing: "down",
    deskPosition: { x: -5.6, z: -3.5 },
    deskSize: { w: 1.7, d: 1.2 },
    palette: {
      skin: "#D69F76",
      skinShade: "#B67C53",
      hair: "#2A2D34",
      hairShade: "#181A1F",
      coat: "#F4F1EA",
      coatShade: "#D5CEC2",
      shirt: "#FFFFFF",
      tieOrAccent: "#2B5B84",
      pants: "#2F3A4A",
      shoes: "#241F20",
      glasses: "#4A558F",
      labCoat: true,
    },
  },
  fitz: {
    id: "fitz",
    name: "Dr. Fitz",
    fullTitle: "Dr. Fitz — Extrator de Dados Metodológicos",
    role: "Extração N & p-valor",
    explanation:
      "Lê o texto dos artigos aprovados na triagem para extrair tamanho da amostra (N), resultados estatísticos (p-valores) e citações literais (verbatim).",
    accentColor: "#B87333",
    room: "bias_audit",
    homePosition: { x: 5.6, z: -4.9 },
    workFacing: "down",
    deskPosition: { x: 5.6, z: -3.5 },
    deskSize: { w: 1.7, d: 1.2 },
    palette: {
      skin: "#EBC19D",
      skinShade: "#CF9E76",
      hair: "#8C4A27",
      hairShade: "#663216",
      coat: "#4E6E58",
      coatShade: "#3B5443",
      shirt: "#F4EFE6",
      tieOrAccent: "#D9B45A",
      pants: "#433831",
      shoes: "#262020",
      glasses: "#2B2024",
      labCoat: false,
    },
  },
  cochrane: {
    id: "cochrane",
    name: "Dra. Cochrane",
    fullTitle: "Dra. Cochrane — Auditora de Risco de Viés (RoB 2)",
    role: "Auditoria RoB 2",
    explanation:
      "Inspeciona falhas metodológicas (falta de cegamento, amostra reduzida, viés de seleção) segundo a ferramenta Cochrane Risk of Bias 2.",
    accentColor: "#9E2A3B",
    room: "bias_audit",
    homePosition: { x: 8.8, z: -4.9 },
    workFacing: "down",
    deskPosition: { x: 8.8, z: -3.5 },
    deskSize: { w: 1.7, d: 1.2 },
    palette: {
      skin: "#DFAA82",
      skinShade: "#BF875E",
      hair: "#D8CFC2",
      hairShade: "#B3A89A",
      coat: "#9E2A3B",
      coatShade: "#781E2B",
      shirt: "#FFFDF8",
      tieOrAccent: "#D9B45A",
      pants: "#3A3238",
      shoes: "#221D1F",
      longHair: true,
      labCoat: false,
    },
  },
  rosalind: {
    id: "rosalind",
    name: "Dra. Rosalind",
    fullTitle: "Dra. Rosalind Franklin — Sintetizadora PRISMA 2020",
    role: "Síntese PRISMA 2020",
    explanation:
      "Consolida todas as evidências auditadas na Matriz Comparativa PRISMA 2020, mapeia Lacunas de Conhecimento (Knowledge Gaps) e gera os arquivos CSV e BibTeX.",
    accentColor: "#6B3FA0",
    room: "prisma_library",
    homePosition: { x: 14.4, z: -5.0 },
    workFacing: "down",
    deskPosition: { x: 14.4, z: -3.5 },
    deskSize: { w: 2.8, d: 1.3 },
    palette: {
      skin: "#F2C9A0",
      skinShade: "#D6A478",
      hair: "#3A231E",
      hairShade: "#241411",
      coat: "#F4F1EA",
      coatShade: "#D9D2C8",
      shirt: "#5B3256",
      tieOrAccent: "#D9B45A",
      pants: "#2E2930",
      shoes: "#1F1A1C",
      longHair: true,
      labCoat: true,
    },
  },
};

export const HANDOFF_DESTINATIONS: Partial<Record<ScientistId, Vec2>> = {
  turing: { x: -8.8, z: -1.8 }, // Delivers PICO protocol to Dra. Ada's bench
  ada: { x: -5.6, z: -1.8 }, // Delivers mined records to Dr. Cross
  cross: { x: 0.0, z: -1.6 }, // Delivers validated DOIs to Central HITL Hub
  fitz: { x: 8.8, z: -1.8 }, // Delivers extracted stats to Dra. Cochrane
  cochrane: { x: 14.4, z: -1.7 }, // Delivers RoB 2 reports to Dra. Rosalind
};

// Static physical colliders (desks, interior partition walls with doorways, server rack, bookshelves, plants)
export const LAB_OBSTACLES: RectBounds[] = [
  // Partition walls between rooms (doorway open from z = -2.4 to z = +0.4)
  ...[-10.8, -3.6, 3.6, 10.8].flatMap((wx, idx) => [
    { id: `wall-north-${idx}`, minX: wx - 0.18, maxX: wx + 0.18, minZ: -8.0, maxZ: -2.4 },
    { id: `wall-south-${idx}`, minX: wx - 0.18, maxX: wx + 0.18, minZ: 0.4, maxZ: 2.6 },
  ]),
  // Scientist desks
  ...SCIENTIST_ORDER.map((id) => {
    const s = SCIENTISTS[id];
    return {
      id: `desk-${id}`,
      minX: s.deskPosition.x - s.deskSize.w / 2,
      maxX: s.deskPosition.x + s.deskSize.w / 2,
      minZ: s.deskPosition.z - s.deskSize.d / 2,
      maxZ: s.deskPosition.z + s.deskSize.d / 2,
    };
  }),
  // Central HITL Supervision Desk
  { id: "desk-hitl-hub", minX: -1.5, maxX: 1.5, minZ: -4.15, maxZ: -2.65 },
  // OpenAlex / PubMed server rack (Sala 02)
  { id: "prop-server-rack", minX: -10.1, maxX: -8.5, minZ: -7.6, maxZ: -6.6 },
  // PRISMA Library bookshelves (Sala 05)
  { id: "prop-bookshelf-back", minX: 12.1, maxX: 16.7, minZ: -7.55, maxZ: -6.65 },
  // Corner botanical plants
  { id: "prop-plant-hub-left", minX: -3.1, maxX: -2.3, minZ: -7.4, maxZ: -6.6 },
  { id: "prop-plant-hub-right", minX: 2.3, maxX: 3.1, minZ: -7.4, maxZ: -6.6 },
  { id: "prop-plant-east", minX: 16.4, maxX: 17.3, minZ: 6.1, maxZ: 7.0 },
];

export const INTERACTION_STATIONS: InteractionStation[] = [
  {
    id: "station-turing",
    room: "pico_coord",
    scientistId: "turing",
    label: "Dr. Turing • Quadro PICO",
    subtitle: "Definição do protocolo PICO e queries booleanas",
    actionHint: "Inspecionar ou editar Etapa 1 (PICO)",
    position: { x: -14.4, z: -2.1 },
    radius: 2.4,
    targetWizardStep: 1,
  },
  {
    id: "station-ada",
    room: "mining_crossref",
    scientistId: "ada",
    label: "Dra. Ada • Terminal OpenAlex",
    subtitle: "Mineração federada OpenAlex, Europe PMC & PubMed",
    actionHint: "Inspecionar busca federada",
    position: { x: -8.8, z: -2.1 },
    radius: 2.0,
    targetWizardStep: 2,
  },
  {
    id: "station-cross",
    room: "mining_crossref",
    scientistId: "cross",
    label: "Dr. Cross • Auditoria Crossref",
    subtitle: "Validação de DOIs e título contra Crossref REST",
    actionHint: "Ver telemetria de validação",
    position: { x: -5.6, z: -2.1 },
    radius: 2.0,
    targetWizardStep: 2,
  },
  {
    id: "station-hitl",
    room: "hitl_hub",
    label: "Estação HITL • Triagem & Viés",
    subtitle: "Supervisão humana soberana dos artigos e arbitragem RoB 2",
    actionHint: "Abrir Etapa 3 (Triagem Humana)",
    position: { x: 0.0, z: -1.8 },
    radius: 2.6,
    targetWizardStep: 3,
  },
  {
    id: "station-fitz",
    room: "bias_audit",
    scientistId: "fitz",
    label: "Dr. Fitz • Bancada Estatística",
    subtitle: "Extração de amostra N, p-valores e citações literais",
    actionHint: "Inspecionar extrator metodológico",
    position: { x: 5.6, z: -2.1 },
    radius: 2.0,
    targetWizardStep: 2,
  },
  {
    id: "station-cochrane",
    room: "bias_audit",
    scientistId: "cochrane",
    label: "Dra. Cochrane • Auditoria RoB 2",
    subtitle: "Julgamento de risco de viés Cochrane RoB 2",
    actionHint: "Inspecionar auditoria RoB 2",
    position: { x: 8.8, z: -2.1 },
    radius: 2.0,
    targetWizardStep: 3,
  },
  {
    id: "station-rosalind",
    room: "prisma_library",
    scientistId: "rosalind",
    label: "Dra. Rosalind • Arquivo PRISMA 2020",
    subtitle: "Matriz PRISMA comparativa, Knowledge Gaps, CSV & BibTeX",
    actionHint: "Abrir Etapa 4 (Matriz PRISMA 2020)",
    position: { x: 14.4, z: -2.0 },
    radius: 2.5,
    targetWizardStep: 4,
  },
];

export function roomAt(pos: Vec2): RoomId {
  if (pos.x < -10.8 && pos.z < 2.8) return "pico_coord";
  if (pos.x < -3.6 && pos.z < 2.8) return "mining_crossref";
  if (pos.x > 10.8 && pos.z < 2.8) return "prisma_library";
  if (pos.x > 3.6 && pos.z < 2.8) return "bias_audit";
  return "hitl_hub";
}

export function isPointWalkable(x: number, z: number, radius = ACTOR_RADIUS): boolean {
  if (
    x < WORLD_BOUNDS.minX + PLAYABLE_MARGIN ||
    x > WORLD_BOUNDS.maxX - PLAYABLE_MARGIN ||
    z < WORLD_BOUNDS.minZ + PLAYABLE_MARGIN ||
    z > WORLD_BOUNDS.maxZ - PLAYABLE_MARGIN
  ) {
    return false;
  }

  for (const box of LAB_OBSTACLES) {
    if (
      x >= box.minX - radius &&
      x <= box.maxX + radius &&
      z >= box.minZ - radius &&
      z <= box.maxZ + radius
    ) {
      return false;
    }
  }
  return true;
}

export function findNearestStation(pos: Vec2): InteractionStation | null {
  let closest: InteractionStation | null = null;
  let bestDist = Infinity;

  for (const station of INTERACTION_STATIONS) {
    const d = Math.hypot(pos.x - station.position.x, pos.z - station.position.z);
    if (d <= station.radius && d < bestDist) {
      bestDist = d;
      closest = station;
    }
  }
  return closest;
}
