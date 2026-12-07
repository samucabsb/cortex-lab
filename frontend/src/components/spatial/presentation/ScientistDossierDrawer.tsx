"use client";

import React, { useMemo } from "react";
import type { ScientistCardInfo, ScientistId } from "@/types";
import { ArrowRight, X } from "lucide-react";
import { SCIENTISTS } from "../domain/worldLayout";
import { renderActorPortraitDataUrl } from "../infrastructure/spriteAtlas32";

interface ScientistDossierDrawerProps {
  scientistId: ScientistId;
  cardInfo?: ScientistCardInfo;
  onClose: () => void;
  onJumpToStage?: (step: 1 | 2 | 3 | 4) => void;
  targetStep?: 1 | 2 | 3 | 4;
  canJump?: boolean;
}

export const ScientistDossierDrawer: React.FC<ScientistDossierDrawerProps> = ({
  scientistId,
  cardInfo,
  onClose,
  onJumpToStage,
  targetStep,
  canJump = false,
}) => {
  const desc = SCIENTISTS[scientistId];
  const portraitUrl = useMemo(() => renderActorPortraitDataUrl(scientistId), [scientistId]);

  return (
    <div
      role="region"
      aria-label={`Ficha técnica de ${desc.name}`}
      className="rounded-2xl border border-slate-200 bg-slate-900 text-white p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm stage-enter"
    >
      <div className="flex items-start gap-3.5 min-w-0">
        <div
          className="w-12 h-12 rounded-xl bg-slate-800 border border-slate-700 shrink-0 flex items-center justify-center overflow-hidden"
          style={{ boxShadow: `inset 0 0 0 1px ${desc.accentColor}40` }}
        >
          {portraitUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={portraitUrl}
              alt={desc.name}
              className="w-10 h-10 object-contain"
              style={{ imageRendering: "pixelated" }}
            />
          ) : (
            <span className="text-xs font-mono font-bold text-slate-300">
              {cardInfo?.avatarInitials ?? desc.name.slice(0, 2).toUpperCase()}
            </span>
          )}
        </div>

        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className="w-2.5 h-2.5 rounded-sm shrink-0"
              style={{ backgroundColor: desc.accentColor }}
            />
            <span className="text-xs font-bold text-amber-300 uppercase tracking-wider">
              {desc.fullTitle}
            </span>
          </div>
          <p className="text-xs text-slate-200 leading-relaxed max-w-2xl">
            {desc.explanation}
          </p>
          {cardInfo?.lastAction && (
            <p className="text-[11px] font-mono text-emerald-400 pt-0.5 truncate">
              Telemetria: {cardInfo.lastAction}
            </p>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
        {targetStep && canJump && onJumpToStage && (
          <button
            type="button"
            onClick={() => onJumpToStage(targetStep)}
            className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
          >
            <span>Abrir Etapa {targetStep}</span>
            <ArrowRight size={13} aria-hidden="true" />
          </button>
        )}
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar ficha do cientista"
          className="text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-slate-800 transition cursor-pointer"
        >
          <X size={15} />
        </button>
      </div>
    </div>
  );
};
