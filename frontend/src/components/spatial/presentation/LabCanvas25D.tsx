"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ReviewSnapshot, ScientistCardInfo, ScientistId } from "@/types";
import {
  BookOpen,
  Compass,
  Eye,
  Info,
  Moon,
  RotateCcw,
  Sparkles,
  Sun,
  UserCheck,
  X,
  ZoomIn,
  ZoomOut,
  HelpCircle,
} from "lucide-react";
import { LabSimulation, type LabMilestone } from "../application/LabSimulation";
import type {
  CameraMode,
  GraphicsQuality,
  InteractionStation,
  LightingTheme,
  RoomId,
} from "../domain/contracts";
import { mapLabIntent } from "../domain/labStateMapper";
import { ROOM_ZONES, SCIENTISTS, SCIENTIST_ORDER } from "../domain/worldLayout";
import { ThreeLabRenderer } from "../infrastructure/ThreeLabRenderer";
import { renderActorPortraitDataUrl } from "../infrastructure/spriteAtlas32";
import { ScientistDossierDrawer } from "./ScientistDossierDrawer";

export interface LabCanvas25DProps {
  scientists: Record<ScientistId, ScientistCardInfo>;
  snapshot: ReviewSnapshot | null;
  onMilestoneReached?: (milestone: LabMilestone) => void;
  onRequestStageStep?: (step: 1 | 2 | 3 | 4) => void;
  unlockedSteps?: { step1: boolean; step2: boolean; step3: boolean; step4: boolean };
  reducedMotion?: boolean;
  defaultCompact?: boolean;
}

const ROOM_LABELS: Record<RoomId, string> = Object.fromEntries(
  ROOM_ZONES.map((z) => [z.id, z.title])
) as Record<RoomId, string>;

export const LabCanvas25D: React.FC<LabCanvas25DProps> = ({
  scientists,
  snapshot,
  onMilestoneReached,
  onRequestStageStep,
  unlockedSteps = { step1: true, step2: false, step3: false, step4: false },
  reducedMotion = false,
  defaultCompact = false,
}) => {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const rendererRef = useRef<ThreeLabRenderer | null>(null);
  const simRef = useRef<LabSimulation | null>(null);
  const milestoneRef = useRef(onMilestoneReached);
  milestoneRef.current = onMilestoneReached;

  const [isCompact, setIsCompact] = useState(defaultCompact);
  const [webglFailed, setWebglFailed] = useState(false);
  const [theme, setTheme] = useState<LightingTheme>("daylight");
  const [quality, setQuality] = useState<GraphicsQuality>("high");
  const [cameraMode, setCameraMode] = useState<CameraMode>("overview");
  const [showDocsModal, setShowDocsModal] = useState(false);
  const [selectedScientist, setSelectedScientist] = useState<ScientistId | null>(null);
  const [nearbyStation, setNearbyStation] = useState<InteractionStation | null>(null);
  const [playerRoom, setPlayerRoom] = useState<RoomId>("hitl_hub");

  const prevReviewIdRef = useRef<string | null>(null);
  const heldKeysRef = useRef<Set<string>>(new Set());
  const pointerDownRef = useRef<{ x: number; y: number; t: number } | null>(null);

  const intent = useMemo(() => mapLabIntent(scientists, snapshot), [scientists, snapshot]);

  const portraits = useMemo(() => {
    const out: Partial<Record<ScientistId, string>> = {};
    for (const id of SCIENTIST_ORDER) {
      out[id] = renderActorPortraitDataUrl(id);
    }
    return out;
  }, []);

  const canJumpToStep = useCallback(
    (step?: 1 | 2 | 3 | 4) => {
      if (!step) return false;
      if (step === 1) return unlockedSteps.step1;
      if (step === 2) return unlockedSteps.step2;
      if (step === 3) return unlockedSteps.step3;
      return unlockedSteps.step4;
    },
    [unlockedSteps]
  );

  // Initialize simulation + Three.js WebGL renderer once
  useEffect(() => {
    const sim = new LabSimulation((milestone) => milestoneRef.current?.(milestone));
    sim.setReducedMotion(reducedMotion);
    sim.syncBackendState(scientists, snapshot);
    simRef.current = sim;

    if (isCompact || webglFailed || !viewportRef.current) {
      return () => {
        simRef.current = null;
      };
    }

    let renderer: ThreeLabRenderer | null = null;
    try {
      renderer = new ThreeLabRenderer();
      renderer.mount(viewportRef.current);
      renderer.setTheme(theme);
      renderer.setQuality(quality);
      renderer.setCameraMode(cameraMode);
      rendererRef.current = renderer;
    } catch {
      setWebglFailed(true);
      renderer?.dispose();
      rendererRef.current = null;
      return;
    }

    let rafId = 0;
    let lastTime = performance.now();
    let lastUiSync = 0;

    const frame = (now: number) => {
      const dt = (now - lastTime) / 1000;
      lastTime = now;

      const worldState = sim.step(dt);
      rendererRef.current?.render(worldState, dt);

      if (now - lastUiSync > 90) {
        lastUiSync = now;
        const stationId = worldState.nearbyStation?.id ?? null;
        setNearbyStation((prev) =>
          (prev?.id ?? null) === stationId ? prev : worldState.nearbyStation
        );
        setPlayerRoom((prev) =>
          prev === worldState.actors.researcher.room
            ? prev
            : worldState.actors.researcher.room
        );
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);

    const observer = new ResizeObserver(() => {
      rendererRef.current?.resize();
    });
    observer.observe(viewportRef.current);

    return () => {
      cancelAnimationFrame(rafId);
      observer.disconnect();
      rendererRef.current?.dispose();
      rendererRef.current = null;
      simRef.current = null;
    };
    // Intentionally mount/unmount cleanly on compact/webgl state only
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isCompact, webglFailed]);

  // Keep renderer options synced without recreating WebGL context
  useEffect(() => {
    rendererRef.current?.setTheme(theme);
  }, [theme]);

  useEffect(() => {
    rendererRef.current?.setQuality(quality);
  }, [quality]);

  useEffect(() => {
    rendererRef.current?.setCameraMode(cameraMode);
  }, [cameraMode]);

  useEffect(() => {
    simRef.current?.setReducedMotion(reducedMotion);
  }, [reducedMotion]);

  // Reset choreography on new review
  useEffect(() => {
    const curId = snapshot?.review_id ?? null;
    if (prevReviewIdRef.current && curId !== prevReviewIdRef.current) {
      simRef.current?.resetChoreography();
    }
    prevReviewIdRef.current = curId;
  }, [snapshot?.review_id]);

  // Sync live SSE + snapshot states into LabSimulation
  useEffect(() => {
    simRef.current?.syncBackendState(scientists, snapshot);
  }, [scientists, snapshot]);

  // Interact with nearby station (keyboard 'E' or HUD button)
  const triggerStationAction = useCallback(
    (station: InteractionStation) => {
      if (station.scientistId) {
        setSelectedScientist(station.scientistId);
      }
      if (station.targetWizardStep && canJumpToStep(station.targetWizardStep)) {
        onRequestStageStep?.(station.targetWizardStep);
      }
    },
    [canJumpToStep, onRequestStageStep]
  );

  // Keyboard movement (WASD / Arrows + Shift sprint + E interact)
  const syncHeldMovement = useCallback(() => {
    const keys = heldKeysRef.current;
    let mx = 0;
    let mz = 0;
    if (keys.has("KeyA") || keys.has("ArrowLeft")) mx -= 1;
    if (keys.has("KeyD") || keys.has("ArrowRight")) mx += 1;
    if (keys.has("KeyW") || keys.has("ArrowUp")) mz -= 1;
    if (keys.has("KeyS") || keys.has("ArrowDown")) mz += 1;
    const sprinting = keys.has("ShiftLeft") || keys.has("ShiftRight");
    simRef.current?.setResearcherInput({ moveX: mx, moveZ: mz, sprinting });
  }, []);

  useEffect(() => {
    if (isCompact || webglFailed) return;

    const isTypingInForm = (target: EventTarget | null): boolean => {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName;
      return (
        tag === "INPUT" ||
        tag === "TEXTAREA" ||
        tag === "SELECT" ||
        target.isContentEditable
      );
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (isTypingInForm(e.target)) return;

      if (
        e.code === "KeyW" ||
        e.code === "KeyA" ||
        e.code === "KeyS" ||
        e.code === "KeyD" ||
        e.code === "ArrowUp" ||
        e.code === "ArrowDown" ||
        e.code === "ArrowLeft" ||
        e.code === "ArrowRight" ||
        e.code === "ShiftLeft" ||
        e.code === "ShiftRight"
      ) {
        if (e.code.startsWith("Arrow")) e.preventDefault();
        heldKeysRef.current.add(e.code);
        syncHeldMovement();
        if (e.code !== "ShiftLeft" && e.code !== "ShiftRight") {
          setCameraMode("follow");
        }
        return;
      }

      if (!e.repeat && e.code === "KeyE" && nearbyStation) {
        e.preventDefault();
        triggerStationAction(nearbyStation);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (heldKeysRef.current.delete(e.code)) {
        syncHeldMovement();
      }
    };

    const clearKeys = () => {
      heldKeysRef.current.clear();
      simRef.current?.clearResearcherMovement();
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", clearKeys);
    document.addEventListener("visibilitychange", clearKeys);

    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", clearKeys);
      document.removeEventListener("visibilitychange", clearKeys);
    };
  }, [isCompact, webglFailed, nearbyStation, syncHeldMovement, triggerStationAction]);

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    pointerDownRef.current = { x: e.clientX, y: e.clientY, t: performance.now() };
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const down = pointerDownRef.current;
    pointerDownRef.current = null;
    if (!down) return;

    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
    const elapsed = performance.now() - down.t;
    if (moved > 10 || elapsed > 380) return;

    // 1. Direct click on a scientist sprite opens/toggles their technical dossier
    const clickedSci = rendererRef.current?.pickScientistAt(e.clientX, e.clientY);
    if (clickedSci && SCIENTIST_ORDER.includes(clickedSci as ScientistId)) {
      const id = clickedSci as ScientistId;
      setSelectedScientist((prev) => (prev === id ? null : id));
      return;
    }

    // 2. Otherwise click floor to walk via A*
    const pt = rendererRef.current?.pickFloorPoint(e.clientX, e.clientY);
    if (pt && simRef.current?.setResearcherClickGoal(pt)) {
      setCameraMode("follow");
    }
  };

  const handleReplay = () => {
    setIsCompact(false);
    simRef.current?.triggerReplay();
  };

  const getPhaseLabel = (id: ScientistId) => {
    const st = scientists[id]?.status ?? "IDLE";
    if (st === "WAITING_HUMAN") return "Sua Revisão";
    if (st === "WORKING") return "Analisando...";
    if (st === "COMPLETED") return id === "rosalind" ? "Dossiê Pronto" : "Concluído";
    if (st === "ERROR") return "Atenção";
    return "Pronto";
  };

  const selectedTargetStep = selectedScientist
    ? selectedScientist === "turing"
      ? 1
      : selectedScientist === "ada" || selectedScientist === "cross" || selectedScientist === "fitz"
      ? 2
      : selectedScientist === "cochrane"
      ? 3
      : 4
    : undefined;

  return (
    <section
      aria-label="Laboratório Espacial 2.5D dos Agentes Científicos"
      className="bg-white a11y-card border border-slate-200/90 rounded-2xl p-4 sm:p-5 shadow-editorial space-y-3.5"
    >
      {/* Top Bar: Status + Environmental Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="text-xs font-extrabold uppercase tracking-widest text-slate-800 flex items-center gap-1.5">
            <Sparkles size={14} className="text-amber-600" aria-hidden="true" />
            LABORATÓRIO 2.5D • CORTEXLAB
          </span>

          <span
            role="status"
            aria-live="polite"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 bg-slate-100 px-2.5 py-0.5 rounded-full border border-slate-200"
          >
            <span
              className={`w-2 h-2 rounded-full ${
                intent.overallTone === "done"
                  ? "bg-emerald-500"
                  : intent.overallTone === "alert"
                  ? "bg-amber-500"
                  : intent.overallTone === "working"
                  ? "bg-blue-600 animate-pulse"
                  : intent.overallTone === "error"
                  ? "bg-rose-500"
                  : "bg-slate-400"
              }`}
            />
            {intent.overallStatusLabel}
          </span>

          {!isCompact && !webglFailed && (
            <span className="hidden md:inline-flex items-center gap-1 text-[11px] font-mono text-slate-500 bg-slate-50 px-2 py-0.5 rounded-md border border-slate-200/80">
              {ROOM_LABELS[playerRoom]}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {!isCompact && !webglFailed && (
            <>
              <button
                type="button"
                onClick={() => setTheme((t) => (t === "daylight" ? "night" : "daylight"))}
                className="px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 transition cursor-pointer flex items-center gap-1.5"
                title="Alternar iluminação Daylight Acadêmico / Night Lab"
              >
                {theme === "daylight" ? (
                  <>
                    <Moon size={12} aria-hidden="true" />
                    <span className="hidden sm:inline">Night Lab</span>
                  </>
                ) : (
                  <>
                    <Sun size={12} aria-hidden="true" />
                    <span className="hidden sm:inline">Daylight</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() =>
                  setCameraMode((m) => (m === "overview" ? "follow" : "overview"))
                }
                className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer flex items-center gap-1.5 ${
                  cameraMode === "follow"
                    ? "bg-blue-50 text-blue-800 border-blue-200"
                    : "bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200"
                }`}
                title="Alternar câmera entre Visão Geral e Seguir Pesquisador"
              >
                {cameraMode === "follow" ? (
                  <Compass size={12} aria-hidden="true" />
                ) : (
                  <Eye size={12} aria-hidden="true" />
                )}
                <span className="hidden sm:inline">
                  {cameraMode === "follow" ? "Seguir" : "Visão Geral"}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setQuality((q) => (q === "high" ? "eco" : "high"))}
                className="px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 transition cursor-pointer"
                title="Qualidade gráfica (Alta: sombras e transparência Bayer / Eco: leve)"
              >
                {quality === "high" ? "Graf: Alta" : "Graf: Eco"}
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => setIsCompact((prev) => !prev)}
            className="px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 transition cursor-pointer"
            aria-expanded={!isCompact}
          >
            {isCompact ? "Abrir Lab 2.5D" : "Compacto"}
          </button>

          <button
            type="button"
            onClick={() => setShowDocsModal((prev) => !prev)}
            aria-expanded={showDocsModal}
            className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer border ${
              showDocsModal
                ? "bg-blue-600 text-white border-blue-600"
                : "bg-blue-50 hover:bg-blue-100 text-blue-800 border-blue-200"
            }`}
          >
            <BookOpen size={12} aria-hidden="true" />
            <span className="hidden sm:inline">Guia</span>
          </button>

          <button
            type="button"
            onClick={handleReplay}
            className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer shadow-sm active:scale-95"
            title="Reproduzir a coreografia de entrega de artigos entre as 5 salas"
          >
            <RotateCcw size={12} aria-hidden="true" />
            <span>Animar Equipe</span>
          </button>
        </div>
      </div>

      {/* Quick Guide Panel */}
      {showDocsModal && (
        <div className="p-4 rounded-2xl bg-slate-50 border border-blue-200 space-y-3 text-xs stage-enter">
          <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
            <div className="flex items-center gap-2 font-bold text-slate-900 text-sm">
              <HelpCircle size={16} className="text-blue-600" />
              <span>Como explorar o Laboratório 2.5D e conduzir a Revisão</span>
            </div>
            <button
              type="button"
              onClick={() => setShowDocsModal(false)}
              aria-label="Fechar guia rápido"
              className="text-slate-400 hover:text-slate-700 cursor-pointer p-1"
            >
              <X size={16} />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="p-3 rounded-xl bg-white border border-slate-200 space-y-1">
              <span className="font-bold text-blue-700 block">1. Explore Livremente</span>
              <p className="text-slate-600 leading-relaxed">
                Use <kbd className="px-1 bg-slate-100 border rounded">WASD</kbd> / Setas (ou clique no piso) para caminhar pelas 5 salas. Segure <kbd className="px-1 bg-slate-100 border rounded">Shift</kbd> para correr.
              </p>
            </div>
            <div className="p-3 rounded-xl bg-white border border-slate-200 space-y-1">
              <span className="font-bold text-emerald-700 block">2. Busca & Crossref</span>
              <p className="text-slate-600 leading-relaxed">
                <strong>Dra. Ada</strong> consulta OpenAlex/PMC e <strong>Dr. Cross</strong> valida DOIs na Crossref antes de caminhar até a Estação HITL.
              </p>
            </div>
            <div className="p-3 rounded-xl bg-white border border-slate-200 space-y-1">
              <span className="font-bold text-amber-700 block">3. Interaja com [E]</span>
              <p className="text-slate-600 leading-relaxed">
                Aproxime-se de qualquer bancada e pressione <kbd className="px-1 bg-slate-100 border rounded">E</kbd> (ou clique no cientista) para inspecionar ou abrir a etapa.
              </p>
            </div>
            <div className="p-3 rounded-xl bg-white border border-slate-200 space-y-1">
              <span className="font-bold text-purple-700 block">4. Síntese PRISMA 2020</span>
              <p className="text-slate-600 leading-relaxed">
                <strong>Dr. Fitz</strong>, <strong>Dra. Cochrane</strong> e <strong>Dra. Rosalind</strong> consolidam a matriz final com exportação CSV e BibTeX.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* 2.5D Three.js Stage */}
      {!isCompact && !webglFailed && (
        <div
          className={`relative w-full h-[360px] sm:h-[430px] lg:h-[470px] rounded-2xl overflow-hidden border transition-colors ${
            theme === "night"
              ? "border-slate-800 bg-[#0A0D14]"
              : "border-slate-200 bg-[#EBE6DC]"
          }`}
        >
          <div
            ref={viewportRef}
            onPointerDown={handleCanvasPointerDown}
            onPointerUp={handleCanvasPointerUp}
            className="w-full h-full cursor-crosshair select-none touch-none"
            aria-label="Cenário 2.5D interativo do laboratório com 5 salas"
          />

          {/* Top-right Zoom Controls */}
          <div className="absolute top-3 right-3 flex items-center gap-1 bg-white/85 backdrop-blur-md border border-slate-200/80 rounded-xl p-1 shadow-sm">
            <button
              type="button"
              onClick={() => rendererRef.current?.zoomBy(0.88)}
              className="p-1.5 rounded-lg text-slate-700 hover:bg-slate-100 transition cursor-pointer"
              aria-label="Aproximar câmera"
            >
              <ZoomIn size={14} />
            </button>
            <button
              type="button"
              onClick={() => rendererRef.current?.zoomBy(1.14)}
              className="p-1.5 rounded-lg text-slate-700 hover:bg-slate-100 transition cursor-pointer"
              aria-label="Afastar câmera"
            >
              <ZoomOut size={14} />
            </button>
          </div>

          {/* Nearby Station Contextual Prompt (bottom-left) */}
          {nearbyStation && (
            <div className="absolute bottom-3 left-3 max-w-xs sm:max-w-sm">
              <button
                type="button"
                onClick={() => triggerStationAction(nearbyStation)}
                className="flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-slate-900/90 hover:bg-slate-900 text-white backdrop-blur-md border border-white/15 shadow-lg transition cursor-pointer text-left"
              >
                <span className="px-2 py-0.5 rounded-md bg-amber-400 text-slate-950 font-mono text-[11px] font-extrabold shrink-0">
                  E
                </span>
                <div className="min-w-0">
                  <div className="text-xs font-bold truncate">{nearbyStation.label}</div>
                  <div className="text-[11px] text-slate-300 truncate">
                    {nearbyStation.actionHint}
                  </div>
                </div>
              </button>
            </div>
          )}

          {/* HITL Action Pill (bottom-center) */}
          {intent.checkpoint && onRequestStageStep && (
            <div className="absolute bottom-3 left-1/2 -translate-x-1/2 hidden md:block">
              <button
                type="button"
                onClick={() => onRequestStageStep(3)}
                className="px-4 py-2 rounded-full bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs shadow-lg flex items-center gap-2 transition cursor-pointer"
              >
                <UserCheck size={14} aria-hidden="true" />
                <span>
                  {intent.checkpoint === "screening"
                    ? "Triagem Humana Pronta • Abrir Etapa 3"
                    : "Arbitragem de Viés Solicitada • Abrir Etapa 3"}
                </span>
              </button>
            </div>
          )}

          {/* Subtle Control Hint (bottom-right) */}
          <div className="hidden lg:flex items-center gap-2 absolute bottom-3 right-3 px-3 py-1.5 rounded-xl bg-slate-950/70 backdrop-blur-md text-[11px] font-mono text-slate-200 border border-white/10 pointer-events-none">
            <span>WASD / Clique andar</span>
            <span className="text-slate-500">·</span>
            <span>Shift correr</span>
            <span className="text-slate-500">·</span>
            <span>E interagir</span>
          </div>
        </div>
      )}

      {/* Selected Scientist Dossier */}
      {selectedScientist && (
        <ScientistDossierDrawer
          scientistId={selectedScientist}
          cardInfo={scientists[selectedScientist]}
          onClose={() => setSelectedScientist(null)}
          targetStep={selectedTargetStep}
          canJump={canJumpToStep(selectedTargetStep)}
          onJumpToStage={onRequestStageStep}
        />
      )}

      {/* Synchronized 6-Agent Operations Strip */}
      <ol className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 pt-1 list-none m-0 p-0">
        {SCIENTIST_ORDER.map((id) => {
          const desc = SCIENTISTS[id];
          const info = scientists[id];
          const st = info?.status ?? "IDLE";
          const isWorking = st === "WORKING";
          const isDone = st === "COMPLETED";
          const isPaused = st === "WAITING_HUMAN";
          const isSelected = selectedScientist === id;

          return (
            <li key={id} className="m-0 p-0">
              <button
                type="button"
                onClick={() => setSelectedScientist((prev) => (prev === id ? null : id))}
                aria-pressed={isSelected}
                className={`w-full text-left flex flex-col justify-between gap-1.5 p-2.5 rounded-xl border transition cursor-pointer ${
                  isSelected
                    ? "ring-2 ring-blue-600 bg-blue-50/40 border-blue-400"
                    : isWorking
                    ? "bg-blue-50/50 border-blue-400 shadow-sm"
                    : isPaused
                    ? "bg-amber-50/60 border-amber-400 shadow-sm"
                    : isDone
                    ? "bg-white border-emerald-200"
                    : "bg-slate-50/70 border-slate-200/80 hover:border-slate-300"
                }`}
              >
                <div className="flex items-center justify-between gap-1.5 w-full">
                  <div className="flex items-center gap-2 min-w-0">
                    {portraits[id] ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={portraits[id]}
                        alt=""
                        className="w-6 h-6 rounded bg-slate-100 border border-slate-200 shrink-0"
                        style={{ imageRendering: "pixelated" }}
                      />
                    ) : (
                      <span
                        className="w-2.5 h-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: desc.accentColor }}
                      />
                    )}
                    <span className="text-[11px] font-bold text-slate-900 truncate">
                      {desc.name}
                    </span>
                  </div>
                  {info && (
                    <span className="text-[10px] font-mono font-bold tabular-nums px-1.5 py-0.5 rounded bg-slate-200/70 text-slate-700 shrink-0">
                      {info.metricValue}
                    </span>
                  )}
                </div>

                <p className="text-[11px] text-slate-500 truncate">{desc.role}</p>

                <div
                  className={`w-full text-[11px] font-semibold pt-1 border-t border-slate-100 flex items-center justify-between ${
                    isWorking
                      ? "text-blue-700"
                      : isPaused
                      ? "text-amber-700"
                      : isDone
                      ? "text-emerald-700"
                      : "text-slate-500"
                  }`}
                >
                  <span>{getPhaseLabel(id)}</span>
                  <Info size={10} className="text-slate-400" aria-hidden="true" />
                </div>
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
};
