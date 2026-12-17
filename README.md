# SciOly WIDI Pro — Division B Coaching & Practice Toolkit

> **Live Interactive Web App:** [**Launch WIDI Pro Coach & Practice Studio**](https://ychenzgithub.github.io/SciOlyWIDI/)

An intermediate-to-advanced coaching playbook, resource library, printable shorthand reference sheet, and interactive 3D practice web application for **Science Olympiad Division B: Write It Do It (WIDI)**.

## What's Included

1. **[COACHING_GUIDE.md](COACHING_GUIDE.md)** — Intermediate-to-medalist coaching playbook covering:
   - Shared Spatial Operating System (`BEV`/`FV` views, clock-face vs. stud grid, calibrated body/material metrology)
   - Hierarchical `[BASE] / [SPINE] / [SA]` architecture & 22:30 `[REM]` Emergency Dump triage
   - Material-family playbooks (LEGO, K'NEX, Craft Chaos, Decoy Traps)
   - Doer tiebreaker speed strategy & 20-second stall rule
   - Progressive 8-week training plan, 7-category Root-Cause Post-Mortem, and Coach's $35 DIY Chaos Bin + 50-point Rubric Template

2. **[RESOURCES.md](RESOURCES.md)** — Vetted list of official & community hubs, past tournament archives, spatial-reasoning/assembly books, free 3D CAD tools, and duplicate physical build kits.

3. **[SHORTHAND_LEXICON.md](SHORTHAND_LEXICON.md)** — Printable, collision-free starter shorthand dictionary, anatomy calibration table, and official rule-safety checklist.

4. **[index.html](index.html) — WIDI Pro Coach & Practice Studio (Interactive Web App)**
   Zero build step, zero external dependencies—open locally in any browser or deploy straight to GitHub Pages:
   - **3D Virtual Studio:** Seeded procedural 3D models (*Mixed-Media*, *LEGO-style Grid*, *K'NEX-style Truss*) with 360° orbit inspection, Writer live rule/ambiguity linter, Handoff Privacy Curtain, blind 3D Doer workspace (with hidden decoy parts!), auto-grader, and synchronized side-by-side 3D diff.
   - **Physical Coach Runner:** Dual-stage official timer (`25/20`, `18/14`, `10/8`) with audio milestone chimes, Coach's "Evil ES" physical chaos-model prompt generator, and an interactive rubric + root-cause scorer.
   - **Precision Micro-Drills:** 3D Clock & Tilt Calibration, Ambiguity Hunter (8 realistic intermediate failure cases), and a 20-second Shorthand Speed Compressor.
   - **Team Shorthand Lexicon:** Customizable table with live duplicate-code collision detection, JSON export, and clean print layout.
   - **Performance Analytics & Debrief Log:** Tracks accuracy trends, tiebreaker build times, and root-cause error breakdowns over the season (`localStorage` + JSON backup).

## Quick Start

- **Run locally:** Double-click `index.html` (or run `python3 -m http.server 8000` in this folder and visit `http://localhost:8000`).
- **Deploy on GitHub Pages:** Push this repository to GitHub and enable Pages on the `main` branch root (`/`).
- **2-Computer / Remote Practice (GitHub Pages — Full Round-Trip):**
  1. **Writer** generates a model, writes instructions, clicks **Lock Instructions & Handoff to Doer**, and clicks **Copy Doer Share Link** (`#doer=WIDI1:...`).
  2. **Doer** opens that link on their own computer — the page opens straight to a locked blind-build screen with the Target Model completely hidden until **Finish & Grade**.
  3. On the **Diff & Grade** screen, the **Doer** clicks **Copy Debrief Link (3D + Answers)** (`#review=WIDIR1:...`) and sends it back to the Writer or Coach — opening it on *any* computer loads the complete interactive **3D Target vs. Doer Diff**, **Rubric Audit**, **Writer Text vs. Example Correct Answer**, and **Save to Analytics**. All session data lives inside the URL hash itself (zero backend/server needed!).
