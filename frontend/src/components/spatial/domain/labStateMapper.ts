import type { ReviewSnapshot, ScientistCardInfo, ScientistId } from "@/types";
import type { MappedAgentIntent } from "./contracts";
import { SCIENTIST_ORDER } from "./worldLayout";

export function mapLabIntent(
  scientists: Record<ScientistId, ScientistCardInfo>,
  snapshot: ReviewSnapshot | null
): MappedAgentIntent {
  const scientistStatuses: Record<ScientistId, ScientistCardInfo["status"]> = {
    turing: scientists.turing?.status ?? "IDLE",
    ada: scientists.ada?.status ?? "IDLE",
    cross: scientists.cross?.status ?? "IDLE",
    fitz: scientists.fitz?.status ?? "IDLE",
    cochrane: scientists.cochrane?.status ?? "IDLE",
    rosalind: scientists.rosalind?.status ?? "IDLE",
  };

  const checkpoint =
    snapshot?.status === "AWAITING_HUMAN" ? snapshot.hitl?.checkpoint ?? null : null;

  const prismaCompleted =
    snapshot?.status === "COMPLETED" || scientistStatuses.rosalind === "COMPLETED";

  const hasError =
    snapshot?.status === "ERROR" ||
    SCIENTIST_ORDER.some((id) => scientistStatuses[id] === "ERROR");

  const hasWorking = SCIENTIST_ORDER.some(
    (id) => scientistStatuses[id] === "WORKING"
  );

  let overallStatusLabel = "Laboratório Pronto • Modo Livre";
  let overallTone: MappedAgentIntent["overallTone"] = "idle";

  if (hasError) {
    overallStatusLabel = "Erro em Etapa • Verificar Telemetria";
    overallTone = "error";
  } else if (prismaCompleted) {
    overallStatusLabel = "Matriz PRISMA 2020 Pronta";
    overallTone = "done";
  } else if (checkpoint === "screening") {
    overallStatusLabel = "Triagem Humana Solicitada (Estação 03)";
    overallTone = "alert";
  } else if (checkpoint === "bias_arbitration") {
    overallStatusLabel = "Arbitragem de Viés RoB 2 Solicitada";
    overallTone = "alert";
  } else if (hasWorking || snapshot?.status === "RUNNING") {
    overallStatusLabel = "Agentes Executando Revisão ao Vivo";
    overallTone = "working";
  }

  return {
    scientistStatuses,
    checkpoint,
    prismaCompleted,
    overallStatusLabel,
    overallTone,
  };
}
