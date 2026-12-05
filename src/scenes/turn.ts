import { TURN } from '../art/layout';
import { drawRule } from '../art/text';
import type { SceneFrame } from './scene';
import { line, setIn } from './staging';

const LINES = ['The whole crew', 'boards,', 'or nobody sails.'];

export function drawTurn({ context, at }: SceneFrame): void {
  setIn(context, at.cue('turn.headline'), () => LINES.forEach((text, i) => line(context, TURN.lines[i], text)));
  setIn(context, at.cue('turn.small'), () => {
    drawRule(context, TURN.rule);
    line(context, TURN.term, 'gang scheduling');
  });
}
