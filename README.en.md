# Doyungu Graph

[한국어](README.md) · [MIT license](LICENSE)

Explore how a formula, its graph and its tangent change together. This Korean-language graphing tool runs in the browser without a build step or a sign-in.

## A one-minute experiment

1. A fresh workspace starts with `y=a(x-b)^2+c` and `y=0.5x+2`. Leave `a=1` and `c=0`, and change `b` to 2.
2. The vertex moves to (2, 0). **관계 탐구** (relations) shows intersections at (0.5, 2.25) and (4, 4).
3. Choose **+ 특수함수 → 접하는 점과 접선** (special functions → tangent). Use the first curve and set the contact x-coordinate to 0. The contact point is (0, 4) and the slope is −4.
4. Set `b` to 3. The point becomes (0, 9) and the slope becomes −6. Choose **되돌리기** (undo) to compare. Why is the slope always −2b?

## Run locally

Download and extract the repository. From the directory containing `index.html`, start any static HTTP server. For example, with Python 3:

```sh
python -m http.server 8000 --bind 127.0.0.1
```

Open [the local app](http://127.0.0.1:8000/). Use `python3` or `py` if needed. Stop with Ctrl+C. Native JavaScript modules need HTTP rather than opening the file directly. Relative asset paths also support hosting under a subdirectory.

## More experiments

- Enter `x^2 {-2 ≤ x ≤ 3}` to compare the endpoints and vertex. Explicit domain restrictions use closed boundaries.
- Compare the left and right slopes of `abs(x)` at zero: −1 and 1.
- Use **+ 특수함수** to explore area between curves, extrema on a moving interval or the distance between points.
- Drag the background to pan, scroll to zoom, or focus a graph handle and use the arrow keys.

Angles are in radians. Numerical estimates of intersections, extrema and integrals are not proofs. Rapid oscillations and discontinuities can hide solutions or make an estimate unreliable.

## Data and architecture

**실험 저장** (save) stores expressions, parameters and ink in this browser's local storage. Clear site data to remove it. Pages on the same origin and people sharing the browser profile may access saved work. Do not enter personal information. The app has no login, synchronization, photo uploads, analytics or remote API.

`index.html` and `app.js` start the workspace. `engine.js` parses expressions, `plot.js` draws SVG graphs and `math-display.js` renders MathML. No external libraries or fonts are bundled.

## Test and contribute

Run `node --test` with Node.js 22.7 or later, without installing packages. See `test/math.test.js` for numerical cases, undefined values, domains and restored settings. For UI changes, repeat the experiment above and verify **실험 저장 → reload** restores the tangent and source curve together.

For a calculation issue, include the shortest formula, domain, parameter values, expected result and observed result. Use synthetic examples instead of real student records.
