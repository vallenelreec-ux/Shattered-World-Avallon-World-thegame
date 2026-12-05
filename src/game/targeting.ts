/**
 * Pure target-selection helpers.
 *
 * This module owns no scene objects, reads no game state, and performs no
 * side effects. The engine feeds it candidate snapshots and keeps the result.
 */

export type TargetPriority = 'nearest' | 'lowestHp' | 'threat';

export interface TargetCandidate {
  id: string;
  x: number;
  z: number;
  hp: number;
  maxHp: number;
  level: number;
  /** Higher is more dangerous. The engine supplies the value. */
  threat: number;
  /** Distance from the player, in world units. */
  distance: number;
}

export interface Point2 {
  x: number;
  z: number;
}

const EPSILON = 1e-6;

/**
 * Picks the best living candidate for the requested priority.
 * Ties are always broken by distance.
 */
export function pickTarget(
  candidates: readonly TargetCandidate[],
  priority: TargetPriority
): TargetCandidate | null {
  const alive = candidates.filter(
    (candidate) =>
      candidate.hp > 0 &&
      Number.isFinite(candidate.distance) &&
      candidate.distance >= 0
  );
  if (alive.length === 0) return null;

  const sorted = [...alive].sort((a, b) => {
    if (priority === 'lowestHp') {
      const aRatio = a.hp / Math.max(1, a.maxHp);
      const bRatio = b.hp / Math.max(1, b.maxHp);
      if (Math.abs(aRatio - bRatio) > EPSILON) return aRatio - bRatio;
    } else if (priority === 'threat') {
      if (Math.abs(a.threat - b.threat) > EPSILON) return b.threat - a.threat;
    }
    return a.distance - b.distance;
  });

  return sorted[0];
}

/**
 * Holds one locked target id. Validation is explicit so the engine can clear
 * the lock on death, range loss, or any other gameplay rule.
 */
export class TargetLock {
  private targetId: string | null = null;

  public get id(): string | null {
    return this.targetId;
  }

  public has(id: string): boolean {
    return this.targetId === id;
  }

  /** Locks the id, or unlocks it when it is already locked. */
  public toggle(id: string): boolean {
    this.targetId = this.targetId === id ? null : id;
    return this.targetId !== null;
  }

  public clear(): void {
    this.targetId = null;
  }

  /**
   * Returns the locked candidate when it is still alive and inside range.
   * Clears the lock and returns null otherwise.
   */
  public validate(
    candidates: readonly TargetCandidate[],
    maxDistance: number
  ): TargetCandidate | null {
    if (!this.targetId) return null;
    const found = candidates.find(
      (candidate) => candidate.id === this.targetId
    );
    if (
      !found ||
      found.hp <= 0 ||
      !Number.isFinite(found.distance) ||
      found.distance > maxDistance
    ) {
      this.targetId = null;
      return null;
    }
    return found;
  }
}

/**
 * Clamps a ground point to a maximum distance from the caster.
 * Used by aimed ground skills so their impact stays inside the skill range.
 */
export function clampAimPoint(
  origin: Point2,
  point: Point2,
  maxRange: number
): Point2 {
  const dx = point.x - origin.x;
  const dz = point.z - origin.z;
  const distance = Math.hypot(dx, dz);
  if (
    !Number.isFinite(distance) ||
    distance <= maxRange ||
    distance < EPSILON
  ) {
    return { x: point.x, z: point.z };
  }
  const scale = maxRange / distance;
  return {
    x: origin.x + dx * scale,
    z: origin.z + dz * scale,
  };
}
