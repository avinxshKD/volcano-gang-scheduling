import { drawDefault } from './default';
import { drawEndCard } from './endCard';
import { drawHook } from './hook';
import type { DrawScene } from './scene';
import { drawTurn } from './turn';
import { drawVolcano } from './volcano';

export const SCENE_DRAWINGS: Record<string, DrawScene> = {
  hook: drawHook,
  default: drawDefault,
  turn: drawTurn,
  volcano: drawVolcano,
  endCard: drawEndCard,
};
