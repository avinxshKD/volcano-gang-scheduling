# Gang scheduling in Volcano

A 22-second explainer of gang scheduling in Volcano, drawn with Canvas and rendered to MP4.

![A frame from the film: job-a's four pods running on two nodes, job-b pending with no GPUs held](docs/poster.png)

## Running it

You need Node 22.12 or newer, ffmpeg and ffprobe on your PATH (an ffmpeg build with the
`rubberband` filter, for the music), and Microsoft Edge for the headless capture.

```
npm install
npm run dev       # plays the film in the browser
npm run music     # downloads the track and builds music/track.wav
npm run export    # writes export/volcano-gang-scheduling.mp4
```

In the browser, space pauses, the arrow keys step a frame (a second with Shift), and Home and End
jump to either end. `?t=12.5` opens at a given second, `?paused` starts paused and `?guides` draws
the text-safe area.

`npm run export -- --frames 120` encodes only the first 120 frames. `npm run still -- --t 13` saves
single frames to `stills/`. `npm run check` type-checks and steps through every frame looking for
overlapping tokens and words that fade too fast to read.

## How it works

Each shot is a plain Canvas2D drawing function of its local time. `src/timing.ts` lists the shots
and the cues inside them, and the timeline turns a frame number into a shot and a set of eased cue
values. A WebGL pass then prints the flat drawing onto paper: fibres, grain, and ink edges that
wander a little.

The export script opens the page in headless Edge, asks it for each frame in turn and pipes the
raw pixels into ffmpeg, which encodes H.264 and adds the music. The film is 1080x1080 at 30 fps,
660 frames. Rendering is deterministic: the same frame number always gives the same pixels.

## Sources

- Volcano PodGroup and `minMember`: https://volcano.sh/docs/concepts/podgroup/
- Volcano gang plugin: https://volcano.sh/docs/scheduler/plugins/gang/
- Kthena creates a PodGroup for each ServingGroup: https://kthena.volcano.sh/docs/user-guide/gang-scheduling

## Credits

Fonts: Big Shoulders, Big Shoulders Stencil and JetBrains Mono, all under the SIL Open Font
License 1.1 (texts in `public/fonts/`).

Music: "Champ de tournesol" by Komiku (Loyalty Freak Music), CC0,
https://opengameart.org/content/champ-de-tournesol. See `music/SOURCES.md` for how it was cut.

## Licence

MIT, see [LICENSE](LICENSE). The fonts and music keep their own licences.
