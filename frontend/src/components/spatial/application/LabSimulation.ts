import type { ReviewSnapshot, ScientistCardInfo, ScientistId } from "@/types";
import type {
  ActorKind,
  ActorRuntimeState,
  FacingDir,
  RoomId,
  Vec2,
  WorldVisualState,
} from "../domain/contracts";
import { mapLabIntent } from "../domain/labStateMapper";
import { computeNavPath } from "../domain/navGrid";
import {
  HANDOFF_DESTINATIONS,
  RESEARCHER_SPAWN,
  SCIENTISTS,
  SCIENTIST_ORDER,
  findNearestStation,
  isPointWalkable,
  roomAt,
} from "../domain/worldLayout";

export type LabMilestone = "screening_ready" | "bias_ready" | "prisma_ready";

type AgentChoreoPhase =
  | "idle"
  | "working"
  | "delivering"
  | "returning"
  | "done"
  | "waiting_human"
  | "error";

interface AgentChoreoInternal {
  phase: AgentChoreoPhase;
  phaseStartedAtMs: number;
  targetStatus: ScientistCardInfo["status"];
  waypoints: Vec2[];
  delivered: boolean;
}

export interface ResearcherInput {
  moveX: number; // -1..1
  moveZ: number; // -1..1
  sprinting: boolean;
}

const SCIENTIST_SPEED = 4.6;
const RESEARCHER_WALK_SPEED = 4.8;
const RESEARCHER_RUN_SPEED = 7.4;
const MIN_WORK_DURATION_MS = 1050;
const WAYPOINT_EPSILON = 0.08;

function facingFromDelta(dx: number, dz: number, fallback: FacingDir): FacingDir {
  if (Math.abs(dx) < 1e-4 && Math.abs(dz) < 1e-4) return fallback;
  if (Math.abs(dx) > Math.abs(dz)) {
    return dx < 0 ? "left" : "right";
  }
  return dz < 0 ? "up" : "down";
}

function moveToward(
  pos: Vec2,
  waypoints: Vec2[],
  maxStep: number
): { next: Vec2; facing: FacingDir | null; arrived: boolean } {
  if (waypoints.length === 0) {
    return { next: pos, facing: null, arrived: true };
  }

  let remaining = maxStep;
  let cx = pos.x;
  let cz = pos.z;
  let lastFacing: FacingDir | null = null;

  while (waypoints.length > 0 && remaining > 0) {
    const target = waypoints[0];
    const dx = target.x - cx;
    const dz = target.z - cz;
    const dist = Math.hypot(dx, dz);
    lastFacing = facingFromDelta(dx, dz, lastFacing ?? "down");

    if (dist <= remaining + WAYPOINT_EPSILON) {
      cx = target.x;
      cz = target.z;
      remaining -= dist;
      waypoints.shift();
    } else {
      cx += (dx / dist) * remaining;
      cz += (dz / dist) * remaining;
      remaining = 0;
    }
  }

  return {
    next: { x: cx, z: cz },
    facing: lastFacing,
    arrived: waypoints.length === 0,
  };
}

export class LabSimulation {
  private actors: Record<ActorKind, ActorRuntimeState>;
  private choreo: Record<ScientistId, AgentChoreoInternal>;
  private researcherPath: Vec2[] = [];
  private clickTarget: Vec2 | null = null;
  private input: ResearcherInput = { moveX: 0, moveZ: 0, sprinting: false };
  private checkpointTarget: "screening" | "bias_arbitration" | null = null;
  private prismaCompleted = false;
  private reducedMotion = false;
  private clockMs = 0;
  private replayMode = false;

  private firedMilestones = new Set<LabMilestone>();
  private onMilestone?: (milestone: LabMilestone) => void;

  constructor(onMilestone?: (milestone: LabMilestone) => void) {
    this.onMilestone = onMilestone;
    this.actors = this.createInitialActors();
    this.choreo = this.createInitialChoreo();
  }

  private createInitialActors(): Record<ActorKind, ActorRuntimeState> {
    const record = {} as Record<ActorKind, ActorRuntimeState>;
    for (const id of SCIENTIST_ORDER) {
      const desc = SCIENTISTS[id];
      record[id] = {
        id,
        position: { ...desc.homePosition },
        facing: desc.workFacing,
        pose: "idle",
        walkPhase: 0,
        carryingDossier: false,
        status: "IDLE",
        room: desc.room,
        emote: "none",
      };
    }

    record.researcher = {
      id: "researcher",
      position: { ...RESEARCHER_SPAWN },
      facing: "up",
      pose: "idle",
      walkPhase: 0,
      carryingDossier: false,
      status: "IDLE",
      room: roomAt(RESEARCHER_SPAWN),
      emote: "none",
    };

    return record;
  }

  private createInitialChoreo(): Record<ScientistId, AgentChoreoInternal> {
    const out = {} as Record<ScientistId, AgentChoreoInternal>;
    for (const id of SCIENTIST_ORDER) {
      out[id] = {
        phase: "idle",
        phaseStartedAtMs: 0,
        targetStatus: "IDLE",
        waypoints: [],
        delivered: false,
      };
    }
    return out;
  }

  public setReducedMotion(reduced: boolean): void {
    this.reducedMotion = reduced;
  }

  public setResearcherInput(next: Partial<ResearcherInput>): void {
    this.input = { ...this.input, ...next };
    if (Math.abs(this.input.moveX) > 0.01 || Math.abs(this.input.moveZ) > 0.01) {
      // Manual keyboard movement cancels click-to-walk
      this.researcherPath = [];
      this.clickTarget = null;
    }
  }

  public setResearcherClickGoal(goal: Vec2): boolean {
    const path = computeNavPath(this.actors.researcher.position, goal, isPointWalkable);
    if (!path || path.length === 0) return false;
    this.researcherPath = path;
    this.clickTarget = path[path.length - 1];
    return true;
  }

  public clearResearcherMovement(): void {
    this.input = { moveX: 0, moveZ: 0, sprinting: false };
    this.researcherPath = [];
    this.clickTarget = null;
  }

  public resetChoreography(): void {
    this.replayMode = false;
    this.firedMilestones.clear();
    this.checkpointTarget = null;
    this.prismaCompleted = false;
    this.choreo = this.createInitialChoreo();
    for (const id of SCIENTIST_ORDER) {
      const desc = SCIENTISTS[id];
      this.actors[id] = {
        ...this.actors[id],
        position: { ...desc.homePosition },
        facing: desc.workFacing,
        pose: "idle",
        walkPhase: 0,
        carryingDossier: false,
        status: "IDLE",
        room: desc.room,
        emote: "none",
        speech: undefined,
      };
    }
  }

  public triggerReplay(): void {
    this.resetChoreography();
    this.replayMode = true;
    for (const id of SCIENTIST_ORDER) {
      this.choreo[id].targetStatus = "COMPLETED";
    }
  }

  public syncBackendState(
    scientists: Record<ScientistId, ScientistCardInfo>,
    snapshot: ReviewSnapshot | null
  ): void {
    if (this.replayMode && snapshot?.status !== "RUNNING") {
      // Allow live running reviews to take over immediately if user starts a new run
      return;
    }
    this.replayMode = false;

    const intent = mapLabIntent(scientists, snapshot);
    this.checkpointTarget = intent.checkpoint;
    for (const id of SCIENTIST_ORDER) {
      this.choreo[id].targetStatus = intent.scientistStatuses[id];
    }
  }

  private emitMilestoneOnce(milestone: LabMilestone): void {
    if (this.replayMode) return;
    if (!this.firedMilestones.has(milestone)) {
      this.firedMilestones.add(milestone);
      this.onMilestone?.(milestone);
    }
  }

  public step(dtSeconds: number): WorldVisualState {
    const dt = Math.min(Math.max(dtSeconds, 0), 0.1);
    this.clockMs += dt * 1000;

    this.stepResearcher(dt);
    this.stepScientists(dt);

    const nearbyStation = findNearestStation(this.actors.researcher.position);

    const roomActivity: Record<RoomId, "idle" | "working" | "alert" | "done"> = {
      pico_coord: "idle",
      mining_crossref: "idle",
      hitl_hub: "idle",
      bias_audit: "idle",
      prisma_library: "idle",
    };

    // Room status from actors in their home rooms
    for (const id of SCIENTIST_ORDER) {
      const homeRoom = SCIENTISTS[id].room;
      const ph = this.choreo[id].phase;
      if (ph === "waiting_human") {
        roomActivity[homeRoom] = "alert";
      } else if (ph === "working" || ph === "delivering" || ph === "returning") {
        if (roomActivity[homeRoom] !== "alert") roomActivity[homeRoom] = "working";
      } else if (ph === "done" && roomActivity[homeRoom] === "idle") {
        roomActivity[homeRoom] = "done";
      }
    }

    if (this.checkpointTarget === "screening" || this.checkpointTarget === "bias_arbitration") {
      roomActivity.hitl_hub = "alert";
    } else if (this.prismaCompleted) {
      roomActivity.hitl_hub = "done";
      roomActivity.prisma_library = "done";
    }

    return {
      actors: { ...this.actors },
      roomActivity,
      prismaCompleted: this.prismaCompleted,
      nearbyStation,
      clickTarget: this.clickTarget ? { ...this.clickTarget } : null,
    };
  }

  private stepResearcher(dt: number): void {
    const player = this.actors.researcher;
    const { moveX, moveZ, sprinting } = this.input;
    const mag = Math.hypot(moveX, moveZ);

    if (mag > 0.01) {
      const nx = moveX / mag;
      const nz = moveZ / mag;
      const speed = sprinting ? RESEARCHER_RUN_SPEED : RESEARCHER_WALK_SPEED;
      const stepX = nx * speed * dt;
      const stepZ = nz * speed * dt;

      let px = player.position.x;
      let pz = player.position.z;

      if (isPointWalkable(px + stepX, pz)) px += stepX;
      if (isPointWalkable(px, pz + stepZ)) pz += stepZ;

      const moved = Math.hypot(px - player.position.x, pz - player.position.z);
      player.position = { x: px, z: pz };
      player.facing = facingFromDelta(nx, nz, player.facing);
      player.pose = moved > 1e-4 ? "walk" : "idle";
      player.walkPhase = moved > 1e-4 ? (player.walkPhase + dt * (sprinting ? 11 : 7.5)) % 4 : 0;
      player.room = roomAt(player.position);
      return;
    }

    if (this.researcherPath.length > 0) {
      const speed = sprinting ? RESEARCHER_RUN_SPEED : RESEARCHER_WALK_SPEED;
      const res = moveToward(player.position, this.researcherPath, speed * dt);
      player.position = res.next;
      if (res.facing) player.facing = res.facing;
      player.pose = "walk";
      player.walkPhase = (player.walkPhase + dt * (sprinting ? 11 : 7.5)) % 4;
      player.room = roomAt(player.position);
      if (res.arrived) {
        this.researcherPath = [];
        this.clickTarget = null;
        player.pose = "idle";
        player.walkPhase = 0;
      }
      return;
    }

    player.pose = "idle";
    player.walkPhase = 0;
  }

  private isPredecessorReady(idx: number): boolean {
    if (idx === 0) return true;
    const prevId = SCIENTIST_ORDER[idx - 1];
    const prevPhase = this.choreo[prevId].phase;
    return prevPhase === "done" || prevPhase === "returning";
  }

  private stepScientists(dt: number): void {
    for (let idx = 0; idx < SCIENTIST_ORDER.length; idx++) {
      const id = SCIENTIST_ORDER[idx];
      const desc = SCIENTISTS[id];
      const actor = this.actors[id];
      const state = this.choreo[id];
      const elapsedMs = this.clockMs - state.phaseStartedAtMs;

      // Immediate Error Handling
      if (state.targetStatus === "ERROR") {
        state.phase = "error";
        actor.status = "ERROR";
        actor.pose = "wait";
        actor.emote = "error";
        actor.carryingDossier = false;
        actor.speech = "Erro na etapa";
        continue;
      }

      // Immediate Reset to IDLE
      if (state.targetStatus === "IDLE" && state.phase !== "idle") {
        state.phase = "idle";
        state.waypoints = [];
        state.delivered = false;
        actor.position = { ...desc.homePosition };
        actor.facing = desc.workFacing;
        actor.pose = "idle";
        actor.walkPhase = 0;
        actor.carryingDossier = false;
        actor.status = "IDLE";
        actor.emote = "none";
        actor.speech = undefined;
        continue;
      }

      if (state.phase === "idle") {
        if (state.targetStatus !== "IDLE" && this.isPredecessorReady(idx)) {
          state.phase = "working";
          state.phaseStartedAtMs = this.clockMs;
          actor.status = state.targetStatus;
          actor.pose = "work";
          actor.facing = desc.workFacing;
          actor.emote = "working";
          actor.speech = undefined;
        }
        continue;
      }

      if (state.phase === "working") {
        actor.status = state.targetStatus;
        actor.pose = "work";
        actor.emote = "working";

        const minWait = this.reducedMotion ? 80 : MIN_WORK_DURATION_MS;
        if (elapsedMs < minWait) continue;

        if (state.targetStatus === "WAITING_HUMAN") {
          state.phase = "waiting_human";
          state.phaseStartedAtMs = this.clockMs;
          actor.pose = "wait";
          actor.emote = "alert";
          actor.speech = "Arbitrar Viés RoB 2!";
          if (id === "cochrane") this.emitMilestoneOnce("bias_ready");
          continue;
        }

        if (state.targetStatus === "COMPLETED") {
          const deliveryDest = HANDOFF_DESTINATIONS[id];
          if (deliveryDest && !state.delivered && !this.reducedMotion) {
            const path = computeNavPath(actor.position, deliveryDest, isPointWalkable);
            if (path && path.length > 0) {
              state.phase = "delivering";
              state.phaseStartedAtMs = this.clockMs;
              state.waypoints = path;
              actor.carryingDossier = true;
              actor.pose = "carry";
              actor.emote = "none";
              continue;
            }
          }

          // No handoff walk (Rosalind or reducedMotion): mark done
          this.completeAgentWork(id);
        }
        continue;
      }

      if (state.phase === "waiting_human") {
        actor.status = state.targetStatus;
        actor.pose = "wait";
        actor.emote = "alert";
        if (state.targetStatus === "WORKING") {
          state.phase = "working";
          state.phaseStartedAtMs = this.clockMs;
          actor.speech = undefined;
        } else if (state.targetStatus === "COMPLETED") {
          const deliveryDest = HANDOFF_DESTINATIONS[id];
          if (deliveryDest && !state.delivered && !this.reducedMotion) {
            const path = computeNavPath(actor.position, deliveryDest, isPointWalkable);
            if (path && path.length > 0) {
              state.phase = "delivering";
              state.phaseStartedAtMs = this.clockMs;
              state.waypoints = path;
              actor.carryingDossier = true;
              actor.pose = "carry";
              actor.emote = "none";
              actor.speech = undefined;
              continue;
            }
          }
          this.completeAgentWork(id);
        }
        continue;
      }

      if (state.phase === "delivering") {
        const res = moveToward(actor.position, state.waypoints, SCIENTIST_SPEED * dt);
        actor.position = res.next;
        if (res.facing) actor.facing = res.facing;
        actor.pose = "carry";
        actor.walkPhase = (actor.walkPhase + dt * 7.5) % 4;
        actor.room = roomAt(actor.position);

        if (res.arrived) {
          state.delivered = true;
          actor.carryingDossier = false;
          if (id === "cross" && this.checkpointTarget === "screening") {
            this.emitMilestoneOnce("screening_ready");
          }
          const returnPath = computeNavPath(actor.position, desc.homePosition, isPointWalkable);
          if (returnPath && returnPath.length > 0) {
            state.phase = "returning";
            state.waypoints = returnPath;
            actor.pose = "walk";
          } else {
            actor.position = { ...desc.homePosition };
            this.completeAgentWork(id);
          }
        }
        continue;
      }

      if (state.phase === "returning") {
        const res = moveToward(actor.position, state.waypoints, SCIENTIST_SPEED * dt);
        actor.position = res.next;
        if (res.facing) actor.facing = res.facing;
        actor.pose = "walk";
        actor.walkPhase = (actor.walkPhase + dt * 7.5) % 4;
        actor.room = roomAt(actor.position);

        if (res.arrived) {
          actor.position = { ...desc.homePosition };
          actor.facing = desc.workFacing;
          actor.walkPhase = 0;
          this.completeAgentWork(id);
        }
        continue;
      }

      if (state.phase === "done") {
        actor.status = state.targetStatus;
        if (state.targetStatus === "WAITING_HUMAN") {
          state.phase = "waiting_human";
          state.phaseStartedAtMs = this.clockMs;
          actor.pose = "wait";
          actor.emote = "alert";
          actor.speech = "Arbitrar Viés RoB 2!";
        } else if (id === "cross" && this.checkpointTarget === "screening") {
          actor.speech = "Triagem Humana!";
          actor.emote = "alert";
          this.emitMilestoneOnce("screening_ready");
        } else {
          actor.pose = "idle";
          actor.emote = "done";
          actor.speech = id === "rosalind" ? "Matriz PRISMA Pronta!" : undefined;
        }
      }
    }
  }

  private completeAgentWork(id: ScientistId): void {
    const desc = SCIENTISTS[id];
    const actor = this.actors[id];
    const state = this.choreo[id];
    state.phase = "done";
    state.phaseStartedAtMs = this.clockMs;
    state.delivered = true;
    actor.carryingDossier = false;
    actor.facing = desc.workFacing;
    actor.pose = "idle";
    actor.walkPhase = 0;
    actor.room = desc.room;
    actor.status = "COMPLETED";
    actor.emote = "done";

    if (id === "cross" && this.checkpointTarget === "screening") {
      actor.emote = "alert";
      actor.speech = "Triagem Humana!";
      this.emitMilestoneOnce("screening_ready");
    }
    if (id === "rosalind") {
      this.prismaCompleted = true;
      actor.speech = "Matriz PRISMA Pronta!";
      this.emitMilestoneOnce("prisma_ready");
    }
  }

  public getSnapshotState(): WorldVisualState {
    return this.step(0);
  }
}
