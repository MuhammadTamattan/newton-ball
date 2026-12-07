(function (global) {
  "use strict";

  const NB = (global.NB = global.NB || {});

  const LEVELS = [
    {
      id: 1,
      code: "LVL 1",
      name: "FIRST IMPACT",
      difficulty: "MEDIUM // INTRO",
      description:
        "Two-stage laboratory calibration. Master momentum and parabolic arcs in Step 1, then execute a static-obstacle bank shot in Step 2.",
      timeLimit: 90,
      maxLaunches: 8,
      gravity: 560,
      steps: [
        {
          stepNumber: 1,
          title: "STEP 1 / 2 — DIRECT MOMENTUM",
          instruction: "Drag to aim and set power, then release (or press SPACE) to hit the resonance target.",
          spawn: { x: 165, y: 515 },
          obstacles: [
            // Launch pedestal
            {
              id: "pedestal-1",
              shape: "rect",
              x: 90,
              y: 545,
              w: 170,
              h: 26,
              angle: 0,
              restitution: 0.72,
              friction: 0.22,
              material: "steel",
            },
            // Mid-field momentum bridge
            {
              id: "bridge-1",
              shape: "rect",
              x: 380,
              y: 470,
              w: 210,
              h: 24,
              angle: -0.1,
              restitution: 0.82,
              friction: 0.16,
              material: "steel",
            },
            // Target platform shelf
            {
              id: "shelf-1",
              shape: "rect",
              x: 690,
              y: 410,
              w: 260,
              h: 26,
              angle: 0,
              restitution: 0.78,
              friction: 0.2,
              material: "steel",
            },
            // Right backstop
            {
              id: "backstop-1",
              shape: "rect",
              x: 1055,
              y: 170,
              w: 26,
              h: 410,
              angle: 0,
              restitution: 0.85,
              friction: 0.12,
              material: "bumper",
            },
          ],
          hazards: [],
          targets: [
            {
              id: "t1-1",
              x: 820,
              y: 315,
              radius: 28,
              points: 500,
              color: "#34d399",
              destroyed: false,
              hitRegistered: false,
            },
          ],
        },
        {
          stepNumber: 2,
          title: "STEP 2 / 2 — COLLISION BANK SHOT",
          instruction: "Direct path is blocked! Bounce the ball off the angled deflectors to strike behind the shield.",
          spawn: { x: 160, y: 525 },
          obstacles: [
            // Launch pedestal
            {
              id: "pedestal-2",
              shape: "rect",
              x: 85,
              y: 555,
              w: 165,
              h: 26,
              angle: 0,
              restitution: 0.72,
              friction: 0.22,
              material: "steel",
            },
            // Vertical shield wall blocking direct shot
            {
              id: "shield-wall",
              shape: "rect",
              x: 500,
              y: 265,
              w: 30,
              h: 417,
              angle: 0,
              restitution: 0.8,
              friction: 0.16,
              material: "steel",
            },
            // Roof overhang protecting target from straight drop
            {
              id: "shield-roof",
              shape: "rect",
              x: 500,
              y: 265,
              w: 350,
              h: 26,
              angle: 0,
              restitution: 0.8,
              friction: 0.16,
              material: "steel",
            },
            // Upper-center angled deflector guiding high shots toward the right bumper
            {
              id: "top-deflector",
              shape: "rect",
              x: 720,
              y: 105,
              w: 215,
              h: 22,
              angle: 0.28,
              restitution: 0.88,
              friction: 0.1,
              material: "bumper",
            },
            // Right angled bank wall reflecting shots back left under the roof
            {
              id: "right-bank-wall",
              shape: "rect",
              x: 1020,
              y: 230,
              w: 28,
              h: 285,
              angle: 0.26,
              restitution: 0.9,
              friction: 0.08,
              material: "bumper",
            },
            // High-elasticity kinetic bumper node on upper right
            {
              id: "corner-bumper",
              shape: "circle",
              x: 1005,
              y: 165,
              radius: 32,
              restitution: 0.94,
              friction: 0.05,
              material: "bumper",
            },
            // Floor ramp inside target bay to keep balls rolling smoothly
            {
              id: "bay-floor",
              shape: "rect",
              x: 530,
              y: 590,
              w: 440,
              h: 24,
              angle: 0.06,
              restitution: 0.78,
              friction: 0.16,
              material: "steel",
            },
          ],
          hazards: [],
          targets: [
            {
              id: "t1-2",
              x: 695,
              y: 455,
              radius: 28,
              points: 750,
              color: "#34d399",
              destroyed: false,
              hitRegistered: false,
            },
          ],
        },
      ],
    },
  ];

  function cloneStepData(step) {
    return {
      stepNumber: step.stepNumber,
      title: step.title,
      instruction: step.instruction,
      spawn: { x: step.spawn.x, y: step.spawn.y },
      obstacles: step.obstacles.map((o) => ({
        ...o,
        vx: 0,
        vy: 0,
        motion: o.motion ? { ...o.motion } : null,
      })),
      hazards: step.hazards.map((h) => ({
        ...h,
        vx: 0,
        vy: 0,
        motion: h.motion ? { ...h.motion } : null,
      })),
      targets: step.targets.map((t) => ({
        ...t,
        vx: 0,
        vy: 0,
        destroyed: false,
        hitRegistered: false,
        motion: t.motion ? { ...t.motion } : null,
      })),
    };
  }

  NB.Levels = {
    list: LEVELS,
    getById(id) {
      return LEVELS.find((lvl) => lvl.id === id) || LEVELS[0];
    },
    cloneStepData,
  };
})(window);
