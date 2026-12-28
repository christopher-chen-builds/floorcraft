# Geometry and timing

Coordinates are meters from the upper left of a 12 × 7.4 m rectangle. Positive x points right and positive y points down. A counterclockwise turn decreases the heading continuously through π boundaries. Offsets of ±0.29 m along the tangent hold the partners 0.58 m apart. Their facing marks point inward. Each circle has radius 0.23 m.

## Opening fixture

| Pair | Start (x, y) | Initial heading | Entry | Radius | Travel | Start count |
| --- | --- | --- | --- | --- | --- | --- |
| A | (1.20, 5.85) | Right | 5.80 | 2.60 | 12.00 | 1 |
| B | (5.20, 3.95) | Right | 3.00 | 2.40 | 6.90 | 1 |
| C | (8.30, 1.25) | Left | 4.15 | 2.75 | 8.65 | 1 |

The straight entry ends at arc length `entry`. The next `π × radius / 2` meters turn left. Remaining distance follows the exit tangent. The four fixtures are defined in [model.ts](../src/model.ts).

The foxtrot ruler measures the seven intervals between counts 1 and 8. At count t, distance is `travel × max(0, t − start) / 7`. A delayed start holds the pair in place, with no catch-up. The waltz uses two complete bars ending just after the sixth beat. Each bar advances by 1.2, 1.0 and 0.8 units, with six units covering the full route. Delayed beats are skipped. This is a fictional rhythm.

The fixed clock advances 120 ticks per count at 1.6 counts per second or half that rate. Display frames sample the elapsed tick index from a fixed play origin. Skipping frames cannot skip a collision check. Motion is evaluated from the route at arbitrary fractional counts. Edits recompute the whole phrase. A shorter turn can lower the travel cap to keep the frame center at least 0.30 m from the top edge. A partner can still reach a wall.

## Swept intervals

Split at every clock tick, start, beat, arc entry and exit. On each interval, each body follows either a line or a circular arc at constant angular speed. Approximate each arc by its time-matched chord. For relative starting position p and relative displacement v, minimize squared distance at

```text
u = clamp(−dot(p, v) / dot(v, v), 0, 1)
gap = length(p + u v) − 0.46 m
```

For zero relative speed use u = 0. A wall gap is signed perpendicular distance minus 0.23 m. Its linear minimum is at an endpoint. The display prioritizes the closest inter-pair gap, switching to the wall if it is closer and below 0.30 m. Negative values indicate overlap. Nonnegative gaps below 0.30 m trigger a warning. The classification uses unrounded geometry with a 10⁻⁹ m tolerance for floating-point noise. The display rounds to centimeters.

## Accuracy

For turn radius R and center speed s, a body traces radius √(R² + 0.29²) with angular speed s/R. Linear interpolation error is bounded by maximum acceleration times interval duration squared divided by eight. With R ≥ 1 m, s ≤ 14 × 1.2 / 6 = 2.8 m per count and Δt ≤ 1/120 count, the bound per body is

```text
√(1 + 0.29²) × 2.8² / (8 × 120²) < 0.000071 m.
```

Separation error is below 0.000142 m for two bodies, half that for a wall. Classification near a threshold inherits this uncertainty. No angular discontinuity lies inside a chord. This bound covers the editable ranges, independent of the drawing resolution.

The [numerical tests](../tests/model.test.mjs) also reconstruct positions in local coordinates every 0.0001 count, measuring all walls and inter-pair distances directly. The fixture comparison tolerance is 0.0003 m. Dense sampling itself can miss a minimum by up to 0.000292 m at the maximum relative speed. The tolerance is a regression criterion on these fixtures. The analytical bound above applies to the solver independently of the sampled oracle.
