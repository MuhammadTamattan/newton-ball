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

  class PhysicsWorld {
    constructor() {
      this.config = PhysicsConfig;
    }

    updateDynamicEntities(dt, levelState) {
      if (!levelState) return;
      const t = (levelState.elapsedSimTime = (levelState.elapsedSimTime || 0) + dt);

      const updateEntity = (ent) => {
        if (!ent.motion) {
          ent.vx = 0;
          ent.vy = 0;
          return;
        }
        const m = ent.motion;
        const prevX = ent.x;
        const prevY = ent.y;
        const phase = m.phase || 0;

        if (m.type === "linear") {
          const omega = m.speed || 1.5;
          const s = Math.sin(t * omega + phase);
          ent.x = m.originX + s * (m.ampX || 0);
          ent.y = m.originY + s * (m.ampY || 0);
        } else if (m.type === "orbit") {
          const omega = m.speed || 1.8;
          const a = t * omega + phase;
          ent.x = m.originX + Math.cos(a) * (m.radiusX || 80);
          ent.y = m.originY + Math.sin(a) * (m.radiusY || 80);
        } else if (m.type === "pendulum") {
          const omega = m.speed || 2.0;
          const swing = Math.sin(t * omega + phase);
          ent.angle = (m.baseAngle || 0) + swing * (m.ampAngle || 0.45);
        }

        if (dt > 1e-6) {
          ent.vx = (ent.x - prevX) / dt;
          ent.vy = (ent.y - prevY) / dt;
        }
      };

      if (levelState.obstacles) {
        for (let i = 0; i < levelState.obstacles.length; i++) {
          updateEntity(levelState.obstacles[i]);
        }
      }
      if (levelState.hazards) {
        for (let i = 0; i < levelState.hazards.length; i++) {
          updateEntity(levelState.hazards[i]);
        }
      }
      if (levelState.targets) {
        for (let i = 0; i < levelState.targets.length; i++) {
          const target = levelState.targets[i];
          if (!target.destroyed) {
            updateEntity(target);
          }
        }
      }
    }

    step(rawDt, ball, levelState, callbacks = {}) {
      const dt = Math.min(rawDt, 0.05);
      if (dt <= 0) return;

      if (!ball.inFlight) {
        // Keep moving obstacles & hazards animated while player aims
        this.updateDynamicEntities(dt, levelState);
        return;
      }

      ball.flightTimer += dt;
      if (ball.hazardCooldown > 0) {
        ball.hazardCooldown = Math.max(0, ball.hazardCooldown - dt);
      }

      const speed = ball.getSpeed();
      const maxDisp = Math.max(3, ball.radius * 0.25);
      const needed = Math.ceil((speed * dt) / maxDisp);
      const substeps = Math.max(this.config.BASE_SUBSTEPS, Math.min(24, needed));
      const subDt = dt / substeps;

      const gravity = levelState && levelState.gravity !== undefined ? levelState.gravity : this.config.GRAVITY;

      for (let s = 0; s < substeps; s++) {
        this.updateDynamicEntities(subDt, levelState);

        // Apply dynamic force fields (e.g., magnetic/repulsor fields in Level 2)
        if (levelState && levelState.hazards) {
          for (let i = 0; i < levelState.hazards.length; i++) {
            const hz = levelState.hazards[i];
            if (hz.kind === "repulsor") {
              const dx = ball.x - hz.x;
              const dy = ball.y - hz.y;
              const dist = Math.hypot(dx, dy);
              const fieldR = hz.fieldRadius || 120;
              if (dist > 4 && dist < fieldR) {
                const falloff = 1 - dist / fieldR;
                const forceMag = (hz.forceStrength || 1800) * falloff;
                ball.applyForce((dx / dist) * forceMag, (dy / dist) * forceMag);
              }
            }
          }
        }

        ball.integrateSubstep(subDt, gravity);

        // 1. Arena chamber boundary collision
        const wallHit = NB.Collision.resolveArenaBounds(
          ball,
          this.config.WORLD_WIDTH,
          this.config.WORLD_HEIGHT,
          this.config.WALL_PADDING
        );
        if (wallHit && wallHit.impactSpeed > 45 && callbacks.onCollision) {
          callbacks.onCollision(wallHit, { material: "wall" });
        }

        // 2. Obstacles (circle & rect/OBB, static & moving)
        if (levelState && levelState.obstacles) {
          for (let i = 0; i < levelState.obstacles.length; i++) {
            const obs = levelState.obstacles[i];
            const manifold =
              obs.shape === "circle"
                ? NB.Collision.circleVsCircle(ball, obs)
                : NB.Collision.circleVsRect(ball, obs);

            if (manifold) {
              const impact = NB.Collision.resolveObstacleCollision(ball, obs, manifold);
              if (impact && impact.impactSpeed > 40 && callbacks.onCollision) {
                callbacks.onCollision(impact, obs);
              }
            }
          }
        }

        // 3. Dynamic Hazards (kinetic deflectors / plasma barriers)
        if (levelState && levelState.hazards) {
          for (let i = 0; i < levelState.hazards.length; i++) {
            const hz = levelState.hazards[i];
            const manifold =
              hz.shape === "circle"
                ? NB.Collision.circleVsCircle(ball, hz)
                : NB.Collision.circleVsRect(ball, hz);

            if (manifold) {
              const impact = NB.Collision.resolveObstacleCollision(ball, hz, manifold);
              // Apply strong kinetic disruption and energy loss
              if (hz.disruptImpulse) {
                ball.vx += manifold.nx * hz.disruptImpulse;
                ball.vy += manifold.ny * hz.disruptImpulse;
              }
              if (hz.energyDrain) {
                ball.vx *= hz.energyDrain;
                ball.vy *= hz.energyDrain;
              }
              if (ball.hazardCooldown <= 0) {
                ball.hazardCooldown = 0.5;
                if (callbacks.onHazardHit) {
                  callbacks.onHazardHit(hz, impact || manifold);
                }
              }
            }
          }
        }

        // 4. Resonance Targets (atomic single-hit registration)
        if (levelState && levelState.targets) {
          for (let i = 0; i < levelState.targets.length; i++) {
            const target = levelState.targets[i];
            if (target.destroyed || target.hitRegistered) continue;
            const manifold = NB.Collision.circleVsCircle(ball, target);
            if (manifold) {
              target.hitRegistered = true;
              target.destroyed = true;
              // Slight momentum transfer / pass-through slowdown on shatter
              ball.vx *= 0.88;
              ball.vy *= 0.88;
              if (callbacks.onTargetHit) {
                callbacks.onTargetHit(target, manifold);
              }
            }
          }
        }
      }

      // 5. Rest & stuck-ball recovery checks
      const endSpeed = ball.getSpeed();
      if (endSpeed < this.config.REST_SPEED_THRESHOLD) {
        ball.restTimer += dt;
      } else {
        ball.restTimer = 0;
      }

      const moved = Math.hypot(ball.x - ball.lastPos.x, ball.y - ball.lastPos.y);
      if (moved < 2.2) {
        ball.stuckTimer += dt;
      } else {
        ball.stuckTimer = 0;
        ball.lastPos.x = ball.x;
        ball.lastPos.y = ball.y;
      }

      if (ball.restTimer >= this.config.REST_TIME_REQUIRED) {
        if (callbacks.onBallSettled) callbacks.onBallSettled("rest");
      } else if (ball.stuckTimer >= 1.5) {
        if (callbacks.onBallSettled) callbacks.onBallSettled("stuck");
      } else if (ball.flightTimer >= this.config.MAX_FLIGHT_SECONDS) {
        if (callbacks.onBallSettled) callbacks.onBallSettled("timeout");
      }
    }

    /**
     * Predict trajectory arc (including first static bounce) for aiming feedback.
     */
    predictTrajectory(startX, startY, vx, vy, levelState, maxSteps = 56) {
      const simBall = new PhysicsBall(startX, startY, {
        radius: 16,
        mass: 2.0,
        restitution: 0.84,
        friction: 0.16,
      });
      simBall.vx = vx;
      simBall.vy = vy;
      simBall.inFlight = true;

      const points = [{ x: startX, y: startY, bounce: false }];
      const stepDt = 1 / 60;
      const gravity = levelState && levelState.gravity !== undefined ? levelState.gravity : this.config.GRAVITY;
      let bouncedOnce = false;

      for (let i = 0; i < maxSteps; i++) {
        const sub = 3;
        const sdt = stepDt / sub;
        let hitThisStep = false;

        for (let s = 0; s < sub; s++) {
          simBall.integrateSubstep(sdt, gravity);

          const wallHit = NB.Collision.resolveArenaBounds(
            simBall,
            this.config.WORLD_WIDTH,
            this.config.WORLD_HEIGHT,
            this.config.WALL_PADDING
          );
          if (wallHit && wallHit.impactSpeed > 30) hitThisStep = true;

          if (levelState && levelState.obstacles) {
            for (let k = 0; k < levelState.obstacles.length; k++) {
              const obs = levelState.obstacles[k];
              if (obs.motion) continue; // Only predict deterministic static surfaces
              const manifold =
                obs.shape === "circle"
                  ? NB.Collision.circleVsCircle(simBall, obs)
                  : NB.Collision.circleVsRect(simBall, obs);
              if (manifold) {
                NB.Collision.resolveObstacleCollision(simBall, obs, manifold);
                hitThisStep = true;
              }
            }
          }
        }

        if (i % 2 === 0 || hitThisStep) {
          points.push({ x: simBall.x, y: simBall.y, bounce: hitThisStep });
        }

        if (hitThisStep) {
          if (bouncedOnce) break;
          bouncedOnce = true;
        }
      }

      return points;
    }
  }

  NB.Vec2 = Vec2;
  NB.PhysicsConfig = PhysicsConfig;
  NB.PhysicsBall = PhysicsBall;
  NB.PhysicsWorld = PhysicsWorld;
})(window);
