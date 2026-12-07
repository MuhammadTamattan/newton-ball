(function (global) {
  "use strict";

  const NB = (global.NB = global.NB || {});

  const Collision = {
    /**
     * Detect collision between two circles.
     * Normal points from circle B toward circle A (pushing A out of B).
     */
    circleVsCircle(a, b) {
      const dx = a.x - b.x;
      const dy = a.y - b.y;
      const rSum = a.radius + b.radius;
      const distSq = dx * dx + dy * dy;

      if (distSq >= rSum * rSum) {
        return null;
      }

      const dist = Math.sqrt(distSq);
      let nx = 0;
      let ny = -1;
      if (dist > 1e-6) {
        nx = dx / dist;
        ny = dy / dist;
      }

      const penetration = rSum - dist;
      return {
        nx,
        ny,
        penetration,
        contactX: b.x + nx * b.radius,
        contactY: b.y + ny * b.radius,
      };
    },

    /**
     * Detect collision between a circle (ball) and an oriented or axis-aligned rectangle.
     * Rect center is (rect.x + rect.w/2, rect.y + rect.h/2) or explicit center if centered.
     * Normal points out of the rectangle toward the circle.
     */
    circleVsRect(circle, rect) {
      const halfW = rect.w * 0.5;
      const halfH = rect.h * 0.5;
      const cx = rect.x + halfW;
      const cy = rect.y + halfH;
      const angle = rect.angle || 0;

      // Transform circle center into rectangle's local space
      const relX = circle.x - cx;
      const relY = circle.y - cy;

      const cos = Math.cos(-angle);
      const sin = Math.sin(-angle);
      const localX = relX * cos - relY * sin;
      const localY = relX * sin + relY * cos;

      // Closest point on local AABB
      const clampedX = Math.max(-halfW, Math.min(halfW, localX));
      const clampedY = Math.max(-halfH, Math.min(halfH, localY));

      const diffX = localX - clampedX;
      const diffY = localY - clampedY;
      const distSq = diffX * diffX + diffY * diffY;

      if (distSq > circle.radius * circle.radius) {
        return null;
      }

      let localNx = 0;
      let localNy = 0;
      let penetration = 0;

      if (distSq > 1e-8) {
        const dist = Math.sqrt(distSq);
        localNx = diffX / dist;
        localNy = diffY / dist;
        penetration = circle.radius - dist;
      } else {
        // Circle center is inside the rectangle: resolve along minimum penetration axis
        const overlapX = halfW - Math.abs(localX);
        const overlapY = halfH - Math.abs(localY);
        if (overlapX < overlapY) {
          localNx = localX >= 0 ? 1 : -1;
          localNy = 0;
          penetration = overlapX + circle.radius;
        } else {
          localNx = 0;
          localNy = localY >= 0 ? 1 : -1;
          penetration = overlapY + circle.radius;
        }
      }

      // Rotate local normal and contact point back to world space
      const wCos = Math.cos(angle);
      const wSin = Math.sin(angle);
      const nx = localNx * wCos - localNy * wSin;
      const ny = localNx * wSin + localNy * wCos;

      const contactX = cx + (clampedX * wCos - clampedY * wSin);
      const contactY = cy + (clampedX * wSin + clampedY * wCos);

      return {
        nx,
        ny,
        penetration,
        contactX,
        contactY,
      };
    },

    /**
     * Resolve ball collision against a static or kinematic moving obstacle.
     * Applies positional depenetration, momentum impulse with restitution,
     * and tangential Coulomb surface friction.
     * Returns impact metrics { impactSpeed, j, contactX, contactY, nx, ny } or null if separating.
     */
    resolveObstacleCollision(ball, obstacle, manifold) {
      const { nx, ny, penetration, contactX, contactY } = manifold;

      // 1. Positional correction (prevents sinking or getting stuck)
      const slop = 0.05;
      const corrPercent = 1.0;
      if (penetration > slop) {
        const corr = (penetration - slop) * corrPercent;
        ball.x += nx * corr;
        ball.y += ny * corr;
      }

      // 2. Relative velocity including moving obstacle's velocity
      const obsVx = obstacle.vx || 0;
      const obsVy = obstacle.vy || 0;
      const rvx = ball.vx - obsVx;
      const rvy = ball.vy - obsVy;

      const velAlongNormal = rvx * nx + rvy * ny;

      // Already separating
      if (velAlongNormal > 0) {
        return null;
      }

      // 3. Combined coefficient of restitution (suppress micro-bounce jitter at very low speeds)
      const obsRestitution = obstacle.restitution !== undefined ? obstacle.restitution : 0.8;
      let e = Math.min(ball.restitution, obsRestitution);
      if (obstacle.restitutionOverride !== undefined) {
        e = obstacle.restitutionOverride;
      }
      if (Math.abs(velAlongNormal) < 42) {
        e = 0;
      }

      // 4. Impulse magnitude along normal (kinematic/static obstacle has infinite mass => invMass = 0)
      const invMassSum = ball.invMass + (obstacle.invMass || 0);
      let j = -(1 + e) * velAlongNormal / invMassSum;

      // Extra kinetic boost for bumper pads if defined
      if (obstacle.impulseBoost) {
        j += obstacle.impulseBoost * ball.mass;
      }

      const impulseX = j * nx;
      const impulseY = j * ny;

      ball.vx += impulseX * ball.invMass;
      ball.vy += impulseY * ball.invMass;

      // 5. Tangential friction impulse (energy loss + spin coupling)
      const tx = -ny;
      const ty = nx;
      const velAlongTangent = rvx * tx + rvy * ty;
      const mu = obstacle.friction !== undefined ? obstacle.friction : ball.friction;

      let jt = -velAlongTangent / invMassSum;
      const maxFriction = j * mu;
      jt = Math.max(-maxFriction, Math.min(maxFriction, jt));

      ball.vx += jt * tx * ball.invMass;
      ball.vy += jt * ty * ball.invMass;

      // Update angular spin from tangential surface velocity
      ball.angularVelocity = (velAlongTangent * 0.85) / Math.max(8, ball.radius);

      const impactSpeed = Math.abs(velAlongNormal);
      if (impactSpeed > 45) {
        ball.bounceCount += 1;
      }

      return {
        impactSpeed,
        impulse: j,
        nx,
        ny,
        contactX,
        contactY,
      };
    },

    /**
     * Keep ball strictly inside the laboratory chamber walls.
     * Returns collision info if a wall impact occurred, else null.
     */
    resolveArenaBounds(ball, width, height, padding) {
      let hit = null;
      const minX = padding + ball.radius;
      const maxX = width - padding - ball.radius;
      const minY = padding + ball.radius;
      const maxY = height - padding - ball.radius;

      const wallRestitution = 0.78;
      const wallFriction = 0.14;

      if (ball.x < minX) {
        ball.x = minX;
        if (ball.vx < 0) {
          const speed = Math.abs(ball.vx);
          ball.vx = -ball.vx * (speed < 35 ? 0 : wallRestitution);
          ball.vy *= 1 - wallFriction * 0.25;
          hit = { impactSpeed: speed, nx: 1, ny: 0, contactX: padding, contactY: ball.y, material: "wall" };
        }
      } else if (ball.x > maxX) {
        ball.x = maxX;
        if (ball.vx > 0) {
          const speed = Math.abs(ball.vx);
          ball.vx = -ball.vx * (speed < 35 ? 0 : wallRestitution);
          ball.vy *= 1 - wallFriction * 0.25;
          hit = { impactSpeed: speed, nx: -1, ny: 0, contactX: width - padding, contactY: ball.y, material: "wall" };
        }
      }

      if (ball.y < minY) {
        ball.y = minY;
        if (ball.vy < 0) {
          const speed = Math.abs(ball.vy);
          ball.vy = -ball.vy * (speed < 35 ? 0 : wallRestitution);
          ball.vx *= 1 - wallFriction * 0.25;
          hit = { impactSpeed: speed, nx: 0, ny: 1, contactX: ball.x, contactY: padding, material: "wall" };
        }
      } else if (ball.y > maxY) {
        ball.y = maxY;
        if (ball.vy > 0) {
          const speed = Math.abs(ball.vy);
          ball.vy = -ball.vy * (speed < 35 ? 0 : wallRestitution);
          // Floor rolling friction
          ball.vx *= 1 - wallFriction * 0.45;
          ball.angularVelocity = ball.vx / Math.max(8, ball.radius);
          hit = { impactSpeed: speed, nx: 0, ny: -1, contactX: ball.x, contactY: height - padding, material: "wall" };
        }
      }

      if (hit && hit.impactSpeed > 45) {
        ball.bounceCount += 1;
      }

      return hit;
    },
  };

  NB.Collision = Collision;
})(window);
