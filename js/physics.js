(function (global) {
  "use strict";

  const NB = (global.NB = global.NB || {});

  const Vec2 = {
    create(x = 0, y = 0) {
      return { x, y };
    },
    add(a, b) {
      return { x: a.x + b.x, y: a.y + b.y };
    },
    sub(a, b) {
      return { x: a.x - b.x, y: a.y - b.y };
    },
    scale(v, s) {
      return { x: v.x * s, y: v.y * s };
    },
    dot(a, b) {
      return a.x * b.x + a.y * b.y;
    },
    lenSq(v) {
      return v.x * v.x + v.y * v.y;
    },
    len(v) {
      return Math.hypot(v.x, v.y);
    },
    normalize(v) {
      const l = Math.hypot(v.x, v.y);
      if (l < 1e-8) return { x: 0, y: 0 };
      return { x: v.x / l, y: v.y / l };
    },
    clamp(val, min, max) {
      return Math.max(min, Math.min(max, val));
    },
    rotate(v, angleRad) {
      const c = Math.cos(angleRad);
      const s = Math.sin(angleRad);
      return {
        x: v.x * c - v.y * s,
        y: v.x * s + v.y * c,
      };
    },
  };

  const PhysicsConfig = {
    WORLD_WIDTH: 1200,
    WORLD_HEIGHT: 700,
    WALL_PADDING: 18,
    GRAVITY: 560,
    AIR_DRAG: 0.12,
    MAX_SPEED: 1450,
    MIN_LAUNCH_SPEED: 200,
    MAX_LAUNCH_SPEED: 1120,
    REST_SPEED_THRESHOLD: 22,
    REST_TIME_REQUIRED: 0.55,
    MAX_FLIGHT_SECONDS: 9.5,
    BASE_SUBSTEPS: 6,
  };

  class PhysicsBall {
    constructor(x, y, options = {}) {
      this.spawnX = x;
      this.spawnY = y;
      this.x = x;
      this.y = y;
      this.vx = 0;
      this.vy = 0;
      this.ax = 0;
      this.ay = 0;
      this.radius = options.radius || 16;
      this.mass = options.mass || 2.0;
      this.invMass = 1 / this.mass;
      this.restitution = options.restitution !== undefined ? options.restitution : 0.84;
      this.friction = options.friction !== undefined ? options.friction : 0.16;

      this.angle = 0;
      this.angularVelocity = 0;

      this.inFlight = false;
      this.bounceCount = 0;
      this.restTimer = 0;
      this.flightTimer = 0;
      this.hazardCooldown = 0;
      this.lastPos = { x, y };
      this.stuckTimer = 0;
    }

    resetToSpawn(x = this.spawnX, y = this.spawnY) {
      this.spawnX = x;
      this.spawnY = y;
      this.x = x;
      this.y = y;
      this.vx = 0;
      this.vy = 0;
      this.ax = 0;
      this.ay = 0;
      this.angle = 0;
      this.angularVelocity = 0;
      this.inFlight = false;
      this.bounceCount = 0;
      this.restTimer = 0;
      this.flightTimer = 0;
      this.hazardCooldown = 0;
      this.lastPos.x = x;
      this.lastPos.y = y;
      this.stuckTimer = 0;
    }

    launch(vx, vy) {
      const speed = Math.hypot(vx, vy);
      if (speed > PhysicsConfig.MAX_LAUNCH_SPEED) {
        const scale = PhysicsConfig.MAX_LAUNCH_SPEED / speed;
        vx *= scale;
        vy *= scale;
      }
      this.vx = vx;
      this.vy = vy;
      this.ax = 0;
      this.ay = PhysicsConfig.GRAVITY;
      this.inFlight = true;
      this.bounceCount = 0;
      this.restTimer = 0;
      this.flightTimer = 0;
      this.stuckTimer = 0;
      this.lastPos.x = this.x;
      this.lastPos.y = this.y;
    }

    getSpeed() {
      return Math.hypot(this.vx, this.vy);
    }

    getMomentum() {
      return this.mass * this.getSpeed();
    }

    getKineticEnergy() {
      const vSq = this.vx * this.vx + this.vy * this.vy;
      return 0.5 * this.mass * vSq;
    }

    applyForce(fx, fy) {
      this.ax += fx * this.invMass;
      this.ay += fy * this.invMass;
    }

    integrateSubstep(dt, gravity = PhysicsConfig.GRAVITY) {
      if (!this.inFlight) return;

      // Acceleration from gravity + any external forces accumulated
      const totalAx = this.ax;
      const totalAy = this.ay + gravity;

      // Semi-implicit Euler integration
      this.vx += totalAx * dt;
      this.vy += totalAy * dt;

      // Viscous air resistance (energy loss)
      const dragFactor = Math.max(0, 1 - PhysicsConfig.AIR_DRAG * dt);
      this.vx *= dragFactor;
      this.vy *= dragFactor;

      // Clamp maximum velocity to prevent tunneling / instability
      const speed = Math.hypot(this.vx, this.vy);
      if (speed > PhysicsConfig.MAX_SPEED) {
        const s = PhysicsConfig.MAX_SPEED / speed;
        this.vx *= s;
        this.vy *= s;
      }

      this.x += this.vx * dt;
      this.y += this.vy * dt;

      // Visual spin driven by horizontal velocity and angular velocity
      this.angle += this.angularVelocity * dt;
      this.angularVelocity *= Math.max(0, 1 - 1.5 * dt);

      // Clear per-step force accumulator
      this.ax = 0;
      this.ay = 0;
    }
  }

  NB.Vec2 = Vec2;
  NB.PhysicsConfig = PhysicsConfig;
  NB.PhysicsBall = PhysicsBall;
})(window);
