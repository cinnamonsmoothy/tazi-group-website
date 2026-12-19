# Active neon artwork: wall photograph

Generated using the bundled Image API CLI with `gpt-image-2`, native `3840x2160`, quality `high`. The ON photograph was generated from a written brief with no input/reference images; the OFF photograph is a lighting-only edit of that new master.

## Complete prompts

- output/imagegen/neon-wall-on-prompt.txt
- output/imagegen/neon-wall-off-prompt.txt

The brief requires exactly "The people" / "behind" / "the power.", lime hand-bent glass, hidden supports, physical wall shadows and light falling over rough charcoal concrete. It forbids cables, wires, screws, brackets, clips, backboards and visible mounting hardware.

## Active files

- assets/neon/sign-wall-on.png
- assets/neon/sign-wall-off.png

Both files are native 3840 x 2160 RGB. The previous isolated black-background sign files remain archived but are not used by the site.

## Rendering and alignment

The native source photos are unchanged. Inline SVG filters create transparency at render time, preserving the existing glass pixels while removing the dark surrounding wall pixels. The ON matte uses green-channel intensity; the OFF matte uses luminance. This replaces the old opaque rectangular wall patch and whole-box feathering. The original hero wall remains visible between and inside the letters. Thin off-state drop shadows retain a small amount of mounting depth.

CSS displays a 2700 x 1700 window starting at source (300,200). Three soft-masked strips let the lines be placed independently without resampling the files. Measured tube contour left edges were [598,619,594]; measured upright stem left edges were [697,620,638]. Final shifts are [-55,-21,+4] source pixels. This intentionally hangs the capital T crossbar left while aligning its upright stem with the lowercase t upright at x=642. The b and lowercase t contour edges remain at x=598, aligned with the hero content. All shifts apply equally to ON and OFF states. Detailed values are in alignment.json.

The sign switches between the ON/OFF states and respects reduced motion. Source images remain native 4K. The real HTML heading stays accessible and selectable. No additional image generation or API calls were made for the transparency/alignment corrections.

API credentials were held only in process memory in earlier generation runs; no credentials were written to the project.
