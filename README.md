# Floorcraft

Can a one-count wait open up a crowded turn? Move a pair through four fictional ballroom exercises, scrub the next few steps, then compare the route with the original. An independent personal experiment by Christopher Chen.

![Three pairs on walnut parquet at count five. A mint route bends toward a dashed gold route, with a predicted gap of 0.11 m.](docs/desktop.png)

## Run locally

Use Node.js 24 or newer and npm.

```sh
npm ci --ignore-scripts
npm run build
npm start
```

Open the printed loopback address. The server chooses a free port. The seven files in `dist/` also work unchanged under a static subdirectory. There are no runtime packages, network data requests or saved sessions.

## Try a turn

Choose an exercise from the title. Click the predicted count to inspect the closest approach. Use the ruler, previous and next controls, or the focused slider’s arrow keys for a still walkthrough. Shift plus left or right moves one simulation tick. Drag either ring horizontally or use the buttons under **Edit Pair A**. Undo keeps the current playhead. Reset restores the example.

| Exercise | One adjustment from reset | Closest pair gap before → after |
| --- | --- | --- |
| Crowded corner | Wait one count | 0.115 → 0.851 m |
| Timed crossing | Start on count 3 | 0.179 → 0.871 m |
| Outside pass | Increase turn entry to 7.0 m | −0.439 → 0.385 m |
| Waltz turn | Wait one count | −0.077 → 0.880 m |

To reproduce the first result, reset **Crowded corner**. A starts on count 1 with 5.8 m entry, 2.6 m radius and 12 m travel. The tightest gap is 0.114797 m at count 6.55229. Moving the start to count 2 keeps the speed and shortens the portion traveled by count 8. The closest pair gap becomes 0.851434 m. The nearest wall is then 0.68 m away.

## Model and limits

Each pair is a rigid frame with two facing circles. The center travels straight, rounds a quarter circle, then travels along the tangent. The solver checks the four partner combinations for every pair of frames and tests each circle against all walls. A line crossing alone says nothing about timing. [Model details and error bounds](docs/model.md) include the full opening inputs and an independent numerical check.

The 0.30 m warning buffer, body dimensions, timing and routes are illustrative choices. These idealized paths omit body shape, momentum, reaction, footwork and floor conditions. The experiment cannot assess real dancing or advise on safety.

## Verify

```sh
npx playwright install chromium
npm run check
npm audit
```

The browser suite also supports an installed Chrome when the bundled browser is absent. Run `npm test` after building for the numerical tests alone. To refresh the three screenshots from a built copy, run `node tests/browser.mjs --capture`.

[Sources and licenses](docs/sources.md) · [Mobile view](docs/mobile.png) · [Share image](docs/share.png) · [Caption and alt text](docs/caption.md) · [MIT license](LICENSE)
