import { describe, expect, it, vi } from "vitest";
import type { ReviewSnapshot, ScientistCardInfo, ScientistId } from "@/types";
import { LabSimulation } from "../application/LabSimulation";
import { RESEARCHER_SPAWN, SCIENTISTS } from "../domain/worldLayout";

function makeScientists(
  overrides: Partial<Record<ScientistId, ScientistCardInfo["status"]>> = {}
): Record<ScientistId, ScientistCardInfo> {
  const ids: ScientistId[] = ["turing", "ada", "cross", "fitz", "cochrane", "rosalind"];
  return Object.fromEntries(
    ids.map((id) => [
      id,
      {
        id,
        agentKey: id,
        name: id,
        role: id,
        affiliation: id,
        avatarInitials: id.slice(0, 2).toUpperCase(),
        status: overrides[id] ?? "IDLE",
        lastAction: "",
      },
    ])
  ) as Record<ScientistId, ScientistCardInfo>;
}

describe("LabSimulation", () => {
  it("moves playable researcher with WASD and blocks walking through desks", () => {
    const sim = new LabSimulation();
    sim.setResearcherInput({ moveX: 0, moveZ: -1, sprinting: false });

    for (let i = 0; i < 60; i++) {
      sim.step(0.05);
    }

    const state = sim.getSnapshotState();
    expect(state.actors.researcher.position.z).toBeLessThan(RESEARCHER_SPAWN.z);
    // HITL desk ends at z = -2.65 + ACTOR_RADIUS = -2.21, so researcher must stop before entering desk
    expect(state.actors.researcher.position.z).toBeGreaterThan(-2.3);
    expect(state.nearbyStation?.id).toBe("station-hitl");
  });

  it("navigates playable researcher via click-to-walk and cancels on keyboard input", () => {
    const sim = new LabSimulation();
    const ok = sim.setResearcherClickGoal({ x: -14.4, z: -1.8 });
    expect(ok).toBe(true);

    for (let i = 0; i < 120; i++) {
      sim.step(0.05);
    }
    const arrived = sim.getSnapshotState();
    expect(arrived.actors.researcher.room).toBe("pico_coord");
    expect(arrived.nearbyStation?.scientistId).toBe("turing");

    sim.setResearcherClickGoal({ x: 14.4, z: -1.8 });
    sim.setResearcherInput({ moveX: 1, moveZ: 0 });
    const afterOverride = sim.step(0.05);
    expect(afterOverride.clickTarget).toBeNull();
  });

  it("paces scientist dossier handoffs and fires HITL and PRISMA milestones once", () => {
    const onMilestone = vi.fn();
    const sim = new LabSimulation(onMilestone);

    const screeningSnapshot: ReviewSnapshot = {
      review_id: "rev-1",
      status: "AWAITING_HUMAN",
      hitl: { checkpoint: "screening", message: "Review" },
    };

    sim.syncBackendState(
      makeScientists({
        turing: "COMPLETED",
        ada: "COMPLETED",
        cross: "COMPLETED",
      }),
      screeningSnapshot
    );

    // Advance enough simulated seconds for turing -> ada -> cross handoff walks
    for (let i = 0; i < 240; i++) {
      sim.step(0.08);
    }

    expect(onMilestone).toHaveBeenCalledWith("screening_ready");
    expect(onMilestone).toHaveBeenCalledTimes(1);

    // Resume to completion
    const completedSnapshot: ReviewSnapshot = {
      review_id: "rev-1",
      status: "COMPLETED",
    };
    sim.syncBackendState(
      makeScientists({
        turing: "COMPLETED",
        ada: "COMPLETED",
        cross: "COMPLETED",
        fitz: "COMPLETED",
        cochrane: "COMPLETED",
        rosalind: "COMPLETED",
      }),
      completedSnapshot
    );

    for (let i = 0; i < 260; i++) {
      sim.step(0.08);
    }

    expect(onMilestone).toHaveBeenCalledWith("prisma_ready");
    expect(sim.getSnapshotState().prismaCompleted).toBe(true);
    expect(sim.getSnapshotState().actors.rosalind.position.x).toBeCloseTo(
      SCIENTISTS.rosalind.homePosition.x,
      1
    );
  });
});
