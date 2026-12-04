import { EASES, type EaseName } from './ease';

/** A movement inside a scene. `at` counts seconds from the start of its scene. */
export interface Cue {
  at: number;
  length: number;
  ease?: EaseName;
}

export interface Scene {
  name: string;
  length: number;
  cues: Record<string, Cue>;
}

/** Where the film is at one instant. */
export interface Moment {
  /** Seconds since the film started. */
  time: number;
  scene: string;
  /** Seconds since the current scene started. */
  local: number;
  /**
   * Eased progress from 0 to 1 of a cue. A bare name looks in the current scene;
   * "scene.cue" reaches any scene, so something that persists can keep the state another scene left it in.
   * `frames` reads the cue that many frames later, or earlier if negative.
   */
  cue(name: string, frames?: number): number;
}

interface PlacedScene extends Scene {
  start: number;
}

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

/** Scenes play back to back, so changing one scene's length moves everything after it. */
export class Timeline {
  readonly fps: number;
  readonly duration: number;
  readonly frames: number;
  private readonly scenes: PlacedScene[];
  private readonly byName = new Map<string, PlacedScene>();

  constructor(scenes: Scene[], fps: number) {
    if (scenes.length === 0) throw new Error('A timeline needs at least one scene.');
    let start = 0;
    this.scenes = scenes.map((scene) => {
      if (!(scene.length > 0)) throw new Error(`Scene "${scene.name}" needs a positive length.`);
      if (this.byName.has(scene.name)) throw new Error(`There are two scenes named "${scene.name}".`);
      for (const [name, cue] of Object.entries(scene.cues)) {
        if (!(cue.at >= 0) || !(cue.length >= 0)) throw new Error(`Cue "${scene.name}.${name}" has a negative time.`);
      }
      const placed = { ...scene, start };
      this.byName.set(scene.name, placed);
      start += scene.length;
      return placed;
    });
    this.fps = fps;
    this.duration = start;
    this.frames = Math.round(start * fps);
  }

  get sceneNames(): string[] {
    return this.scenes.map((scene) => scene.name);
  }

  timeOf(frame: number): number {
    return frame / this.fps;
  }

  at(time: number): Moment {
    const t = Math.min(Math.max(time, 0), this.duration);
    const scene = this.scenes.findLast((candidate) => candidate.start <= t) ?? this.scenes[0];
    return {
      time: t,
      scene: scene.name,
      local: t - scene.start,
      cue: (name, frames = 0) => this.progress(name.includes('.') ? name : `${scene.name}.${name}`, t + frames / this.fps),
    };
  }

  private progress(qualified: string, time: number): number {
    const [sceneName, cueName] = qualified.split('.');
    const scene = this.byName.get(sceneName);
    const cue = scene?.cues[cueName];
    if (!scene || !cue) throw new Error(`There is no cue "${qualified}".`);
    // Rounded so that a cue reads the same at a frame however that frame's time was summed up.
    const elapsed = Math.round((time - scene.start - cue.at) * 1e9) / 1e9;
    const linear = cue.length === 0 ? (elapsed >= 0 ? 1 : 0) : clamp01(elapsed / cue.length);
    return EASES[cue.ease ?? 'linear'](linear);
  }
}

export function mix(from: number, to: number, amount: number): number {
  return from + (to - from) * amount;
}
