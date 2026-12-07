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
  };

  NB.Collision = Collision;
})(window);
