import { drawHarbour } from '../art/harbour';
import { END_CARD } from '../art/layout';
import { drawRule } from '../art/text';
import type { SceneFrame } from './scene';
import { line, setIn } from './staging';

export function drawEndCard({ context, at }: SceneFrame): void {
  const cue = (name: string) => at.cue(`endCard.${name}`);
  setIn(context, cue('headline'), () => {
    line(context, END_CARD.title, 'Gang scheduling');
    drawRule(context, END_CARD.rule);
  });
  setIn(context, cue('api'), () => line(context, END_CARD.api, 'PodGroup · minMember'));
  setIn(context, cue('body'), () => {
    line(context, END_CARD.body[0], "Volcano binds a group's Pods only");
    line(context, END_CARD.body[1], 'when minMember of them fit.');
  });
  setIn(context, cue('kthena'), () => {
    line(context, END_CARD.kthena[0], 'With Volcano, Kthena creates');
    line(context, END_CARD.kthena[1], 'a PodGroup for each ServingGroup.');
  });
  setIn(context, cue('footer'), () => {
    // Still water: nothing on the card moves once it has set in.
    drawHarbour(context, { seaTop: END_CARD.seaTop, quay: END_CARD.quay });
    line(context, END_CARD.footer, 'volcano.sh');
  });
}
