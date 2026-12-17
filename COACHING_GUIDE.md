# Science Olympiad Division B — Write It Do It (WIDI)
## Intermediate-to-Advanced Coaching Playbook

> **Who this guide is for:** Coaches working with a Division B pair who already know the event rules, have competed at invitationals, and can reliably score 60–75%—and now want to break into the **85–100% medal tier** (State & National-level execution) while winning **time tiebreakers**.

---

## 1. The Mental Shift: From "Good Description" to "Deterministic Protocol"

At the novice/intermediate level, WIDI pairs treat writing like descriptive English and building like puzzle solving. At the medalist level, WIDI is **lossless data compression and transmission over a narrow channel**:

- **The Writer is a compiler:** They translate a 3D physical graph (nodes = parts, edges = connections/transforms) into an unambiguous, zero-guesswork assembly program.
- **The Doer is a blind interpreter:** They execute instructions strictly, quickly, and literally—without "helping" or inventing intent.
- **The Coach is a systems engineer:** Your job is not to say *"be more specific."* Your job is to identify **systematic failure modes** (reference frame drift, angle bias, color collisions, poor triage, slow tiebreaker times) and engineer protocols that eliminate entire classes of errors permanently.

---

## 2. Building Your Team's "Operating System" (Shared Spatial Protocol)

Before doing another full timed mock, lock down a written, memorized **Team OS**. Both partners should agree on every rule below so zero writing seconds are wasted re-explaining conventions during competition.

### 2.1 Canonical Reference Frame (Eliminating "Whose Left?")
Never let "left" or "right" drift as the writer walks around the table.

1. **Declare `FRONT` in Line 1.** The writer chooses the side of the model with the clearest landmark (or the most asymmetric face) and declares it `F` (Front).
   - Example: `BASE: Grn cup upside-down. F = side w/ sticker.`
   - If the base is symmetric (plain foam plate, square LEGO baseplate), immediately anchor `F` using the *first* asymmetric feature attached to it (`F = toward red straw`), or establish a permanent table-relative compass (`N = away from you, S = toward you, E = right, W = left`).
2. **Lock Two Standard Views Only:**
   - **`BEV` (Bird's-Eye View):** Looking straight down from above (`12` = away/North, `3` = right/East, `6` = toward/South, `9` = left/West).
   - **`FV` (Front View):** Looking straight horizontally at the `F` face (`U` = up, `D` = down, `L` = left, `R` = right).
3. **Rule of Thumb:** Use **Clock-Face (`1:00–12:00`)** on circular/radial bases (cups, plates, foam balls, K'NEX hubs) and **Grid Coordinates `(x, y)`** from bottom-left `(0,0)` on rectangular/studded bases (LEGO plates, index cards, foam blocks).

### 2.2 Calibrated Metrology (Measuring Without Rulers)
Rulers and measuring tools are prohibited, yet scoring rubrics routinely deduct points for offsets > 1–2 cm or wrong tilt angles.

1. **Body-Calibrated Units (Calibrate Together!):**
   - Sit both partners down with a ruler and compare their fingers.
   - Standardize **`1 FW`** (index Finger Width, typically ~1.3–1.6 cm for middle schoolers), **`1 PK`** (pinky width, ~1 cm), **`1 TH`** (thumb length from knuckle to tip, ~2.5–3 cm), and **`1 HS`** (hand span).
   - **Critical technique:** Because the Writer *cannot touch* the model, teach them to **hover** their hand ~2–3 cm above/beside the model with one eye closed to minimize parallax, and verify that the Doer's corresponding unit matches (if the Writer's finger is 10% wider than the Doer's, note it once during calibration!).
2. **Material-Relative Units (Even More Accurate!):**
   - Whenever possible, measure using parts already in the kit: *"protrudes 1/3 straw length"*, *"2 studs right of edge"*, *"1 bead-width gap"*, *"1/2 popsicle stick above rim."* Material-relative units have **zero calibration drift** between partners.
3. **Standardized Angle Vocabulary:**
   - Agree on 5 clean buckets for 3D tilt (elevation from horizontal):
     - `0°` = flat / horizontal (`HOR`)
     - `30°` = shallow tilt
     - `45°` = diagonal / half-upright
     - `60°` = steep tilt
     - `90°` = straight up / vertical (`VERT`)
   - For direction in 3D, combine **Clock + Tilt**: `pt 2:00, tilt 45°U` (points toward 2 o'clock on the clock face, angled 45 degrees upward).

### 2.3 Hierarchical Tree Architecture (vs. Flat Streams)
Intermediate teams often fail on 35+ piece models because they write a flat wall of text (`1... 2... 3... ... 42`). If the Doer misses step 14, steps 15–30 cascade into total collapse.

Switch to **Modular Sub-Assemblies (`SA`)**:
- **`[BASE]`** — The anchor piece and orientation lock.
- **`[SPINE]`** — The primary load-bearing / highest-connection core structure.
- **`[SA1]`, `[SA2]`, `[SA3]`** — Self-contained sub-clusters (e.g., a beaded pipe-cleaner arm, a LEGO turret, a K'NEX wheel assembly).
  - Build `[SA1]` on the table first, then attach `[SA1]` to `[BASE]` at a single clearly defined joint!
  - **Why this wins medals:** Even if `[SA2]` fails or runs out of time, `[SA1]` and `[SA3]` still earn full internal-connection points *and* attachment points independently. Error isolation stops cascading point loss.

### 2.4 Conflict-Free Shorthand & Rule-Safe Formatting
Under current Science Olympiad rules, **abbreviations are permitted without needing to be defined**, and standard keyboard/text symbols are permitted—**HOWEVER, any symbol, spacing layout, or sketch that functions as a drawing, diagram, or visual map triggers severe penalties (tier drop or disqualification).**

- **Rule-Safe Formatting Habits:**
  - Use numbered steps (`1.`, `2.`) and sub-steps (`2a.`, `2b.`), blank lines between sub-assemblies, and bracketed headers (`[SA1]`).
  - **Do NOT** draw arrows (`→` as spatial paths), boxes around words, ASCII art, bullet alignments shaped like the model, or little circles/triangles instead of words. When in doubt, use plain letters (`tri`, `circ`, `sq`, `pt to 3:00`).
- **Eliminate Color & Part Collisions:**
  - Never use `B` alone (could be Blue, Black, Brown, Beige, Back, Bottom). Enforce fixed 3-letter codes: `BLU`, `BLK`, `BRN`, `RED`, `YEL`, `GRN`, `ORG`, `PUR`, `PNK`, `WHT`, `GRY`, `CLR` (clear), `GLD`, `SLV`.
- **Telegraphic Syntax:**
  - Drop all articles (`a`, `an`, `the`) and filler verbs (`you should take and place`).
  - Enforce a strict **Order of Fields** in every step so the Doer's brain parses it automatically:
    > **`[PART + COLOR]` -> `[ACTION]` -> `[TARGET ANCHOR]` -> `[POSITION]` -> `[ORIENTATION/TILT]`**
  - *Before (24 words):* "Take the green plastic straw and poke it into the top of the styrofoam cup near the back right, leaning outward a little bit."
  - *After (10 tokens):* `GRN straw: INS top cup @ 1:30, 1FW in, tilt 60°U out.`

---

## 3. High-Leverage Competition Tactics

### 3.1 The Writer's 25-Minute Pacing Script
Do not start writing at `00:00`. Rushing the first 2 minutes causes bad frame-of-reference choices that cost 10 minutes later.

| Elapsed Time | Remaining | Writer's Mission |
| :--- | :--- | :--- |
| **0:00 – 2:00** | 25:00 – 23:00 | **360° Recon & Architecture Plan.** Walk completely around the model. Crouch to table level (spot hidden pieces *under* plates or *inside* cups!). Identify the Base, Spine, and 2–4 Sub-Assemblies. Mentally flag likely **decoys/traps** (almost-identical shades, asymmetric offsets). |
| **2:00 – 4:00** | 23:00 – 21:00 | **Anchor & Spine Lock.** Write `[BASE]`, orientation rule, and the core load-bearing structure with extreme precision. |
| **4:00 – 19:00** | 21:00 – 6:00 | **Priority-Ordered Sub-Assemblies.** Describe sub-assemblies from **highest point density to lowest** (large structural connections before tiny decorative stickers/beads). |
| **19:00 – 22:00** | 6:00 – 3:00 | **Detail Sweep & Symmetry Check.** Re-walk 360° checking *every* piece in the physical model against your written steps. Catch omitted parts and verify Left/Right handedness (a #1 source of mirror-image errors!). |
| **22:00 – 24:00** | 3:00 – 1:00 | **Emergency Dump / Unfinished Triage.** If you cannot finish the whole model cleanly, **STOP detailed prose at 22:30**. Write a rapid-fire `[REMAINING PARTS]` section listing exact unused/undescribed parts and rough target zones (e.g., `On top plate: 2 RED beads, 1 BLU clip`). Many rubrics award partial points just for correct piece presence and rough attachment! |
| **24:00 – 25:00** | 1:00 – 0:00 | **Final Readability Pass.** Clearly slash out any errors with a single line (never waste time erasing cleanly). Circle nothing; ensure step numbers are unambiguous. |

### 3.2 The Doer's 20-Minute Execution & Tiebreaker Script
**Remember:** Ties in WIDI are broken by **shortest construction time**. At competitive invitationals and State, 3–6 teams often tie on score or sit within 1–2 points; a fast, disciplined Doer turns a 5th-place finish into 1st.

1. **0:00 – 0:45 — High-Speed Triage & Parts Dump:**
   - Do **not** read the whole essay first (wastes 2–3 minutes).
   - Dump the kit cleanly onto the table (keep beads/tiny items inside a cup lid or tray so they don't roll off!). Group parts visually by type/color in 30–40 seconds while skimming `[BASE]` and `[SPINE]`.
2. **Execute Top-Down with Zero Second-Guessing:**
   - **The "Turn Off Your Brain" Rule:** If the Writer says "bend the pipe cleaner into an uneven hook pointing to 7:00," do *not* make it symmetrical because you think it's supposed to be a butterfly. Event Supervisors intentionally make ugly, asymmetric models to punish builders who "autofill."
3. **Physical Check-Off Discipline:**
   - Keep a pencil in your off-hand (or track with your thumb) and slash off each numbered step as you finish it. Skipping a single line in dense shorthand is devastating.
4. **The 20-Second Stall Rule (Anomaly Recovery):**
   - If a step makes no sense or a referenced piece seems missing, spend **at most 20 seconds** re-reading it. If still blocked, **put a `?` next to it, skip it, and keep building everything else.** Often a later step clarifies the missing part (e.g., you accidentally used the `light blue` piece earlier when you needed `dark blue`!). Return to `?` items at the end.
5. **Temporary Before Permanent (Gravity & Tape Strategy):**
   - Dry-fit delicate balance joints before committing tape or pushing toothpicks deep into foam (repeated poking destroys foam stability).
   - For tape/adhesives: tear strips cleanly and pre-stick them to the table edge if multiple tape steps appear in a row.
6. **Clean Finish & Instant Stop:**
   - Do a 15-second final check of every `?` item and verify `F` orientation matches the Writer's `[BASE]`. The second you are satisfied, **raise your hand and call time**—do not nervously fiddle for 90 extra seconds and lose the tiebreaker!

---

## 4. Material-Family Playbooks (Beyond the Basics)

Different tournaments favor very different material families. Intermediate teams get blindsided when they practice only craft supplies and hit a K'NEX or LEGO tournament (or vice versa).

### A. Modular Grid Kits (LEGO, Mega Bloks, Lincoln Logs)
- **Count studs explicitly, never eyeball.** Always name bricks as `WxL` + height (`2x4 brk` vs `2x4 plt` flat plate vs `2x4 tile` smooth top).
- **Define a Stud Origin `(col, row)`:** Example: `Base 8x8 GRN plt. (1,1) = front-left stud.`
  - Then placement becomes mathematical and 100% lossless: `RED 2x4 brk on (2,3)-(3,6)` (covers columns 2–3, rows 3–6!).
- **Layer-by-Layer (`L1`, `L2`, `L3`)** beats part-by-part for vertical towers. Watch for **overhangs** (note how many studs overhang and in which direction).

### B. Rod-and-Connector Systems (K'NEX, Tinkertoys, Zometool, Molecular Models)
- **Describe the Hub/Connector First, Then Its Slots.**
  - For K'NEX: Specify connector color/type (e.g., `GRY 1-way`, `ORG 2-way`, `RED 3-way 90°`, `YEL 5-way 180°`, `WHT 8-way snowflake`).
  - Number the slots clockwise starting from the flat/notched reference edge (or use clock-face positions while holding the connector flat in `BEV` or upright in `FV`).
- **Distinguish "Snapped-In" vs. "Pushed-Through":** K'NEX rods can clip into the open end *or* slide through the center hole, and connectors can interlock perpendicularly at the center slot (`X-lock`). Name these explicitly!
- **Watch Rod Lengths:** K'NEX color = length (`GRN` shortest -> `WHT` -> `BLU` -> `YEL` -> `RED` -> `GRY` longest). Memorize the exact K'NEX color-to-length order so you never confuse `YEL` and `RED`.

### C. Craft & Mixed Media (The Classic Division B "Chaos Model")
- **Pliable Parts (Pipe Cleaners, Wire, Foil, String):**
  - Describe shape using **unambiguous letter/number silhouettes** (`S-curve`, `L-bend`, `U-loop`, `spiral w/ 3 coils`) + plane of bend (`in FV` vs `in BEV`) + exact bend point (`bend @ 1/3 from top`).
  - For **twists/wraps**: specify number of full turns (`wrap 2x around rim`) and **twist direction** if it matters (`CW` / `CCW`).
- **Piercing Parts (Toothpicks, Skewers, Pushpins, Paperclips):**
  - Specify **entry point**, **exit/depth** (`halfway in`, `pokes out 1FW on opp side`), and **pointed vs blunt end** (yes—ESs *do* put rubric points on whether the flat end or sharp end of a skewer points up!).
- **Clips & Fasteners (Binder Clips, Clothespins, Paperclips):**
  - Specify **handle state** on binder clips! Are the silver wire handles folded flat against the clip, flipped up together, or one up / one down? That is a classic Nationals-level 2-point rubric detail.
  - Specify **orientation of paperclips** (large loop vs small loop on top/outside).
- **Beads, Stickers, & Text/Logos:**
  - Always check if a cup, playing card, or box has **printing/logos**—it is both a rubric item AND your best free anchor for `F`.
  - For beaded strings/straws, list color sequences explicitly using shorthand chains: `from base->tip: R-Y-Y-B-G`.

### D. Trap & Decoy Countermeasures
Event Supervisors at strong invitationals and State love adding traps:
1. **Unused Decoy Parts:** The Writer should note total counts when helpful (`Use ONLY 2 of the 3 RED clips`) or add `[UNUSED]` if they spot obvious spares—though remember the Writer *cannot* see the Doer's bag, so the Writer only sees what's on the model! That's why the Doer must **never assume all pieces in the bag must be used.**
2. **Near-Identical Shades / Sizes:** If the model has both a *navy* bead and a *black* bead, or a *medium* and *large* paperclip, the Writer MUST qualify them (`L-clip` vs `S-clip`, `dk-BLU` vs `lt-BLU`).
3. **Hidden Sub-Structures:** Writers must squat down to eye-level and look *underneath* inverted cups, behind walls, and inside tubes.

---

## 5. The Coach's Structured 8-Week Improvement Plan

Rather than just repeating 45-minute full simulations every week (which plateaus quickly), structure practices into **targeted skill sprints + full mocks + quantitative audits**.

### Weekly Cadence (2 Sessions/Week, ~60 min each)
- **Session A (Skill Isolation — 45–60 min):**
  - 10 min: Warm-up **Micro-Drills** (use the *Precision Micro-Drills* tab in the interactive web app: Clock/Angle calibration, Ambiguity Hunter, Shorthand compression).
  - 25 min: **Specialized Mini-Build** targeting *one* weakness from last week's error log (e.g., "Only pliable craft materials," or "LEGO stud coordinates only," or "Asymmetric K'NEX angles").
  - 15 min: **Role Reversal Mini-Round** (every 2 weeks, swap Writer & Doer for a 10-min/8-min mini-build—nothing improves a Writer's clarity faster than feeling the pain of building from vague text!).
- **Session B (Full Competition Simulation + Quantitative Debrief — 60 min):**
  - 25 min Write + 20 min Do (strict rules, no talking, timed to the second).
  - 15 min **Side-by-Side Rubric Scoring & Root-Cause Tagging** (details below).

### Progressive 8-Week Arc
- **Weeks 1–2: Protocol Lock & Calibration.** Finalize the Team Shorthand Lexicon, calibrate finger/hand measurements, establish `[BASE]/[SPINE]/[SA]` structure, and eliminate ambiguous filler language.
- **Weeks 3–4: Material Mastery.** Rotate deliberately through 4 archetypes: (1) LEGO/grid, (2) K'NEX/rod-node, (3) Pipe-cleaner/foam/cup chaos craft, (4) Hybrid multi-material with tape & fasteners.
- **Weeks 5–6: Evil-ES Inoculation.** Introduce 15–20% decoy parts in the Doer's bag, hidden interior pieces, binder-clip handle orientations, asymmetric 30°/60° angles, and near-duplicate colors. Have the *students* build a model and write a **50-point Event Supervisor Rubric** so they internalize how points are actually weighted.
- **Weeks 7–8: Speed & Stress Peaking.** Run **Time-Crunch Drills** (18-min Write / 14-min Do) to build reserve margin, practice in a noisy room (play classroom chatter audio!), and optimize Doer tiebreaker speed while maintaining >90% accuracy.

---

## 6. How to Run a Championship-Grade Post-Mortem Debrief

**Never just give a percentage score and pack up.** The debrief is where 80% of the learning happens.

1. Place the **Original Model** and the **Doer's Model** side by side facing the same `FRONT`.
2. Score strictly using a standardized point breakdown (see template below).
3. **Tag EVERY single missed point with one of 7 Root Causes** (logged in the interactive web app's *Analytics* tab):
   - **`W-Omission`:** Writer forgot to mention a part, detail, or feature.
   - **`W-Ambiguity`:** Writer described it, but two reasonable people could interpret it differently (e.g., missing frame of reference or vague preposition).
   - **`W-Measurement`:** Position, length, or angle drifted significantly (>2 cm or >20° off).
   - **`D-Misread`:** Instructions were accurate, but Doer misread, skipped a line, or mixed up colors/numbers.
   - **`D-Assumption`:** Doer overrode the text and "guessed" what looked prettier or more symmetrical.
   - **`Time-Out`:** Writer didn't finish describing it, or Doer ran out of build time.
   - **`Lexicon-Gap`:** Partners disagreed on what a shorthand term meant (fix immediately in `SHORTHAND_LEXICON.md`!).
4. **Rule of One Fix:** End every debrief by agreeing on **1–2 concrete protocol updates** to test in the next session.

---

## 7. Coach's Guide: Building Tournament-Hard Practice Models in 10 Minutes

You don't need expensive kits. Buy **two identical sets** (one for the Coach's Original Model, one for the Doer's Bag—plus a few extra decoy items for the Doer's bag!).

### The $35 Coach's "Chaos Bin" (Buy 2x of Everything)
- 1 pack colorful foam cups / paper plates / index cards
- 1 pack multi-color pipe cleaners (chenille stems) & jumbo craft sticks (colored)
- 1 pack plastic drinking straws (bendy straws are *great* for orientation tests!)
- 1 box paperclips (2 sizes) + binder clips (2 sizes) + clothespins
- 1 pack pony beads (multiple distinct & similar colors) + toothpicks / wooden skewers
- 1 roll masking tape (pre-measure a fixed strip length for the Doer's bag!) + stickers/dots
- 1–2 medium mixed bags of LEGO bricks/plates (duplicate sets) + optional K'NEX starter pack

### Checklist for Designing a "State-Level" Practice Model (25–40 pieces)
Ensure your model tests at least **5 of these 8 scoring dimensions**:
1. **Clear but non-trivial base orientation** (e.g., inverted cup or folded index card with a crease).
2. **At least 2 distinct sub-assemblies** connected to the main spine.
3. **Vertical layering / stacking** (3D height, not just flat on the table).
4. **Non-90° angles** (30°, 45°, or 60° tilts, or off-axis clock positions like `4:30`).
5. **Pliable topology** (one pipe cleaner twisted, looped, or folded in a specific plane).
6. **Micro-orientation detail** (binder clip handle position, bendy-straw elbow direction, sharp vs blunt toothpick end).
7. **Sequence/order dependency** (4–5 beads threaded in exact order, or overlapping sticks where top vs bottom matters).
8. **3–5 decoy pieces** placed in the Doer's bag that are *not* used in the original model.

### Standard 50-Point Event Supervisor Rubric Template
When scoring a practice model, assign points across every piece/connection using this realistic ES weighting:

| Category | Typical Weight | What Earns the Point |
| :--- | :--- | :--- |
| **Correct Part & Color** | 1 pt per part | Exact part type, size, and color selected (no decoys used). |
| **Correct Connection / Joint** | 2 pts per joint | Attached to the right parent piece using the right method (pierced vs taped vs clipped vs wrapped). |
| **Relative Position** | 1–2 pts per part | Correct quadrant/clock/stud/layer within ~1–2 cm tolerance. |
| **Orientation & Angle** | 1–2 pts per part | Correct facing (`F/B/L/R`), vertical/horizontal/tilt angle within ~15–20°, clip handle or bend direction. |
| **Order / Topology** | 1–2 pts per feature | Correct bead order, overlap order (A over B), twist count, or sub-assembly handedness. |
| **Structural Bonus / Penalty** | ±2–5 pts | Stands/holds together as original; **deduct** if illegal diagram/sketch appears! |
