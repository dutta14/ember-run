// M4.5 A2: type-only, so config stays import-free at runtime.
import type { Species } from '../../../sim/model';

/**
 * Art direction (M4.5 actor-fidelity spec): outlines, halos, actor looks and airborne motion.
 * Render-side, never read by the sim. Colour triples are [calm, n = 0.5, n = 1] (§A.2).
 */
export const ACTOR_ART = {
  /**
   * §G fox/rabbit outlines and the refuge ring backing. M3.6 owner bug: the dark line is thin and soft in calm
   * (≈1 px at 1×, colour `*Soft`) and thickens to the full width and ink colour only as the fire nears (`fox`/`rabbit`
   * are [calm, fire] widths in local units). Parts smaller than `minPart` (eyes, nose) get no hull of their own.
   */
  OUTLINE: { fox: [0.01, 0.03], rabbit: [0.01, 0.028], minPart: 0.03 },
  /**
   * Dual outline (fire-scene contrast): warm-white outer halo beyond the dark line, ≈2 px at 1× when full.
   * M3.6 owner bug: fully off in calm; ramps in from `rampM[0]` metres of fire gap to full at `rampM[1]`.
   */
  HALO: { color: 0xfff1dc, fox: 0.065, rabbit: 0.06, rampM: [30, 15] },
  /**
   * The actor look that replaces the halo. Rows are [calm n<0.15, approaching n≈0.45, crown n≥0.8], blended
   * with grade.ts smoothstep; `smoke` and `soak` rows override by s and soak. Colours sRGB hex.
   */
  LOOK: {
    /** k [calm, fire]: the contour darkens toward 0.30 × coat in fire (art review §3.6). */
    contour: { px: [1.0, 1.25], pxSmall: [0.85, 1.1], k: [0.22, 0.3], maxL: 0.03, alpha: [0.85, 1] },
    /** Spec §2.2 table, tuned by the A1 probe and the art review §3.2 (warm rim wider and stronger in fire). */
    warm: { col: [0xffcf9a, 0xffb36b, 0xffa04d], pow: [2.4, 2.0, 1.8], i: [0.4, 1.2, 1.6] },
    cool: { col: [0xbcd6f2, 0xb0c4dc, 0x9fb2c8], pow: [2.0, 2.4, 3.0], i: [0.65, 0.35, 0.14] },
    smoke: { warm: 0xff9a5a, warmPow: 2.6, warmI: 0.55, cool: 0xc8b8a8, coolPow: 3.0, coolI: 0.12, s: [0.35, 0.6] },
    /** Cool rim on the lower legs, ramped in by fire nearness so legs separate from orange ground (A1-16).
     *  `h`: the band fades out between h[0] and h[1] × body length above the feet. */
    leg: { col: 0xa8c6e4, pow: 1.8, i: [0, 0.6], h: [0.2, 0.36] },
    /** Soak: cool-rim blend (coolPow/coolI) plus an always-on wet sheen (`sheenPow`/`sheenI`, not gated by facing). */
    soak: { warmK: 0.6, cool: 0x8fd3dc, coolPow: 3.0, coolI: 0.45, sheenPow: 3.0, sheenI: 0.45 },
    /** Carried-ember glow on the fox body: radius (m) and peak intensity. */
    ember: { r: 0.6, i: 0.9 },
    /** Albedo lift [calm, fire] for a family with no row in `liftBy`, capped at liftMax. */
    lift: [0.2, 0.25],
    /** Per-species body lift (art review §3.3): mid-brown coats sit at the ground value, so they lift more. */
    /** A [calm, fire] pair blends with fire nearness (art review 2 §2: fox 0.20 → 0.24 in fire). */
    // M4.5 A2 code review: keyed by actor family (no `as Record<string, …>`), so a missing species fails tsc.
    liftBy: { fox: [0.2, 0.24], rabbit: 0.28, deer: 0.28, owlet: 0.3 } as const satisfies Record<Species | 'fox', number | readonly [number, number]>,
    /** Parent owl (decorative, no follower row): mid-coat for its look. */
    parentCoat: 0x6e5440,
    liftMax: 0.3,
    /** R5a: backlit edge colour, ramp bgL 0.12 → 0.30 to intensity 0 → max, 250 ms fade. */
    backlit: { col: 0xffe2bf, bgL: [0.12, 0.3], max: 1.6, fadeS: 0.25 },
    /** R5b: local backdrop in every mood (art review §3.4): on below `on`, off above `off`, α [calm, fire/smoke] (art review 2: fire 0.6). */
    backdrop: { col: 0x0d0a08, on: 3.5, off: 3.9, a: [0.3, 0.6], inS: 0.3, outS: 0.6, size: 1.8, push: 0.6 },
    /** R4: contact shadow peak α [calm, fire], size × body length, colour. */
    shadow: { a: [0.55, 0.4], w: 1.15, h: 0.45, col: 0x0b0806 },
    /** Contact-zone stage: a wide feathered ellipse that darkens the ground under each actor by α (≈ 15% L). */
    stage: { a: 0.15, w: 3.0, h: 1.5 },
    /** CPU body-luminance light factor [calm, fire] and the no-sensor background curve [calm, fire, smoke]. */
    bodyLight: [0.9, 0.7],
    fireBgL: [0.06, 0.16, 0.12],
    /** Contrast sensor: async framebuffer readback every `every` frames, ≤ `cap` device px per side per actor. */
    sensor: { every: 10, cap: 96, timeout: 8 },
  },
  /** M96-10 owlet read at 12 px (render only): scale ×, facial disc, disc radii (y, z), rim ramp [lo, width], pupils, eye spacing, ear tufts (r, h), colour, splay (°), ride seat scale. */
  OWLET_LOOK: {
    scale: 1.3,
    disc: 0xe2d6c2,
    discR: [0.08, 0.09] as readonly [number, number],
    rim: [0.2, 0.2] as readonly [number, number],
    pupilR: 0.042,
    eyeZ: 0.041,
    tuft: [0.026, 0.07] as readonly [number, number],
    tuftCol: 0x2e2419,
    tuftSplay: 26,
    /** Tuft centre height (× head scale; was 0.105): raised so the taller, splayed tips clear the crown by ≥ 0.05·s. */
    tuftY: 0.124,
    ride: 0.8,
  },
  /** M96-10 owl swoop wings: dark leading edge, primaries and their tips, fan (° start, step), primary width, flap-0 hold either side of the pickup (s). */
  OWL_WING: { edge: 0x241a12, primary: 0x3b2e24, tip: 0x5a4a3c, fan: [-10, 16] as readonly [number, number], primaryW: 0.02, holdS: 0.15 },
  /** M4.9 Track P (physics audit §8): gait and landing, driven by the actual ground speed (m/s), never by MOVE constants. */
  MOTION: {
    /**
     * Fox gallop. Cadence (Hz) = hz0 + perV·v, soft-capped at hzMax (knee width hzKnee): above the trot→gallop
     * transition, stride length carries the speed (Heglund 1974, ≈ 3.5 Hz for a 6 kg fox). Duty factor falls
     * walk → trot → fast gallop over dutyV. `suspension` is the gallop's centre-of-mass lift (fox-local units),
     * blended in over gallopV; `swingLift` the swing paw's lift (× leg reach); `crouchMax` caps the run crouch
     * that keeps every stance paw on the ground.
     */
    fox: {
      hz0: 1.1, perV: 0.3, hzMax: 3.8, hzKnee: 0.5,
      duty: [0.62, 0.32, 0.2] as readonly [number, number, number], dutyV: [0, 4, 12] as readonly [number, number, number],
      suspension: 0.022, suspensionU: 0.875, trotBob: 0.0125, gallopV: [6, 10] as readonly [number, number], swingLift: 0.3, crouchMax: 0.075,
      /** Body-bob shape: trot low point (cycle phase) and the gallop's 2nd/1st harmonic weights. */
      trotLowU: 0.05, galH2: 0.6, galH1: 0.4,
      /** Body pitch nod and haunch (spine) flex amplitudes (rad) and their cycle phases; trot bob gain per carried animal. */
      nod: (3 * Math.PI) / 180, nodU: 0.2, flex: (6 * Math.PI) / 180, flexU: 0.82, trotLoadK: 0.2,
      /** Swing fraction over which a fore leg's elbow flips to fold the carpus back. */
      kneeFlip: 0.25,
    },
    /** Landing squash = base + perImpact·clamp((impact − i0) / range) (audit §8.3), held then eased back (s). */
    land: { base: 0.06, perImpact: 0.12, i0: 6, range: 10, holdS: 0.09, recoverS: 0.14, loadK: 0.12 },
    /**
     * Follower leg-cycle cadence (Hz, one 2π gait phase; hoppers bounce twice per cycle) = hz0 + perV·v ≤ max.
     * Rabbits hop at 2× this (≈ 4.1 Hz at 7.5 m/s); deer stride ≈ 2.7 Hz. `strideMax` caps the leg swing
     * scale a jointed follower may take to keep its hooves planted; hoppers ramp to full swing by `hopRampV` m/s.
     */
    cadence: {
      rabbit: { hz0: 1.5, perV: 0.075, max: 2.6 },
      deer: { hz0: 1.6, perV: 0.15, max: 3.4 },
      owlet: { hz0: 1, perV: 0.17, max: 3 },
    },
    strideMax: 2.4,
    hopRampV: 2.5,
    /**
     * Gate P1-2 (stream bank exit): within `margin` m of the water the fox's slope/air body pitch is clamped to
     * ±pitchMax rad (23°), eased in and out over easeS s, so climbing a bank reads as stepping out, not sitting up.
     */
    wade: { pitchMax: 0.4, margin: 1, easeS: 0.15 },
    /**
     * Owner bug (M4.9): an airborne pose instead of the gait clock. `jump` phase 0 take-off … 0.5 apex … 1 landing is
     * read from the vertical speed (0.5 − 0.5·vy / vRef); the gait phase holds in the air and the pose blends in/out
     * over blendS. Animals count as airborne `airH` m above the ground. Keys are [take-off, apex, landing] angles
     * (rad, bone-local, + swings forward / nose up); `legs` only where the rig has jointed legs. Landing: the body
     * dips landDip × its height (and squashes, if it squashes) by the impact speed, over MOTION.land's hold/recover.
     */
    air: {
      blendS: 0.1, airH: 0.12, vRef: 6, jumpTau: 0.04, earBack: -0.35, landDip: 0.06,
      fox: {
        pitch: [0, 0, 0] as Key3,
        legs: { foreUp: [0.75, 0.6, 0.62] as Key3, foreLo: [-1.5, -1.7, -0.15] as Key3, hindUp: [-1, -0.85, -0.12] as Key3, hindLo: [0.2, 0.32, 0.95] as Key3 },
      },
      deer: {
        pitch: [0.18, 0, -0.14] as Key3,
        legs: { foreUp: [0.9, 0.75, 0.75] as Key3, foreLo: [-1.9, -2.3, 0.05] as Key3, hindUp: [-0.8, -1, 0.4] as Key3, hindLo: [0.15, 0.08, 0.7] as Key3 },
      },
      rabbit: { pitch: [0.3, 0.05, -0.25] as Key3 },
      owlet: { pitch: [0.15, 0, -0.1] as Key3 },
    },
  },
} as const;

/** Airborne-pose keyframes [take-off, apex, landing]. */
type Key3 = readonly [number, number, number];
