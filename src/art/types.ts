import type { Job } from '../look';
import type { FontRole } from '../text/fonts';

export interface Point {
  x: number;
  y: number;
}

/**
 * pending: not bound to a node. running: bound. stalled: running, but its job cannot start.
 * finished: its work is done, so it is solid like a running token but carries no phase word.
 */
type TokenState = 'pending' | 'running' | 'stalled' | 'finished';

/** PodGroup phases, spelled as the API spells them. */
export type Phase = 'Pending' | 'Running' | 'Completed';

export interface TokenProps extends Point {
  job: Job;
  state: TokenState;
  /** For a pending token, 0 to 1: how far it has turned from an outline into a token. */
  materialize?: number;
  /**
   * 0 to 1: how far the mark of the state has come on. For a running token the job colour floods
   * from the stub across the pending face, for a stalled token the red border is pressed on.
   */
  stamp?: number;
  /** 0 to 1: how far the token is folded down to its stub, the form it travels in. */
  compact?: number;
  /** 0 to 1: how far the token has shrunk away to nothing. It stays solid, so it never tints what is under it. */
  leave?: number;
}

export interface ShipProps extends Point {
  name: string;
  /** One entry per GPU: null for a free berth, a job for a berth marked as free for that job. */
  berths: (Job | null)[];
}

export interface GangwayProps {
  ship: Point;
  /** The y of the quay edge the plank comes down to. */
  quay: number;
  closed: boolean;
}

export interface PodGroupProps {
  /** Outer edges of the Pods the rope goes around. */
  left: number;
  right: number;
  /** The y of the rope's top run, which is also the middle of the tag. */
  y: number;
  job: Job;
  minMember: number;
  phase?: Phase;
  /** 0 to 1: how far the phase stamp has been pressed on. */
  stamp?: number;
}

export interface CounterProps extends Point {
  job: Job;
  placed: number;
  needed: number;
}

export interface HarbourProps {
  /** The y the waves rise and fall around. */
  seaTop: number;
  quay: number;
  /** How far the waves have travelled to the right, in pixels. */
  drift?: number;
}

/** One line of text. Sizes are font sizes in pixels, with the baseline at y. */
export interface TextLine extends Point {
  text: string;
  role: FontRole;
  size: number;
  color?: string;
  align?: 'left' | 'center' | 'right';
}
