(function (global) {
  "use strict";

  const NB = (global.NB = global.NB || {});

  class GameRenderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d");
      this.width = NB.PhysicsConfig.WORLD_WIDTH;
      this.height = NB.PhysicsConfig.WORLD_HEIGHT;
      this.padding = NB.PhysicsConfig.WALL_PADDING;
      this.shakeTime = 0;
      this.shakeIntensity = 0;
      this.shakeEnabled = true;
    }

    setShakeEnabled(enabled) {
      this.shakeEnabled = Boolean(enabled);
    }

    triggerShake(intensity = 6, duration = 0.16) {
      if (!this.shakeEnabled) return;
      this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
      this.shakeTime = Math.max(this.shakeTime, duration);
    }

    update(dt) {
      if (this.shakeTime > 0) {
        this.shakeTime = Math.max(0, this.shakeTime - dt);
        if (this.shakeTime === 0) this.shakeIntensity = 0;
      }
    }

    render(state) {
      const ctx = this.ctx;
      const { levelMeta, levelState, ball, particles, aimState, time } = state;

      ctx.save();
      ctx.clearRect(0, 0, this.width, this.height);

      // Apply screen shake if active
      if (this.shakeTime > 0 && this.shakeIntensity > 0) {
        const mag = this.shakeIntensity * (this.shakeTime / 0.18);
        const sx = (Math.random() - 0.5) * 2 * mag;
        const sy = (Math.random() - 0.5) * 2 * mag;
        ctx.translate(sx, sy);
      }

      this._drawBackdrop(ctx, levelMeta, time);
      this._drawArenaWalls(ctx);

      if (levelState) {
        this._drawMotionTracks(ctx, levelState);
        this._drawLauncherPad(ctx, levelState.spawn, aimState, time);
        this._drawObstacles(ctx, levelState.obstacles, time);
        this._drawHazards(ctx, levelState.hazards, time);
        this._drawTargets(ctx, levelState.targets, time);
      }

      if (particles) {
        particles.renderTrail(ctx);
      }

      if (aimState && !ball.inFlight) {
        this._drawAimOverlay(ctx, ball, aimState, levelState);
      }

      if (ball) {
        this._drawBall(ctx, ball);
      }

      if (particles) {
        particles.renderEffects(ctx);
      }

      ctx.restore();
    }

    _drawBackdrop(ctx, levelMeta, time) {
      const grad = ctx.createRadialGradient(
        this.width * 0.48,
        this.height * 0.42,
        80,
        this.width * 0.5,
        this.height * 0.5,
        this.width * 0.72
      );
      grad.addColorStop(0, "#101d36");
      grad.addColorStop(0.55, "#091122");
      grad.addColorStop(1, "#050913");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, this.width, this.height);

      // Blueprint grid
      ctx.strokeStyle = "rgba(56, 189, 248, 0.055)";
      ctx.lineWidth = 1;
      const step = 40;
      ctx.beginPath();
      for (let x = this.padding; x <= this.width - this.padding; x += step) {
        ctx.moveTo(x, this.padding);
        ctx.lineTo(x, this.height - this.padding);
      }
      for (let y = this.padding; y <= this.height - this.padding; y += step) {
        ctx.moveTo(this.padding, y);
        ctx.lineTo(this.width - this.padding, y);
      }
      ctx.stroke();

      // Major grid intersections
      ctx.strokeStyle = "rgba(56, 189, 248, 0.11)";
      ctx.beginPath();
      for (let x = this.padding; x <= this.width - this.padding; x += step * 5) {
        ctx.moveTo(x, this.padding);
        ctx.lineTo(x, this.height - this.padding);
      }
      for (let y = this.padding; y <= this.height - this.padding; y += step * 5) {
        ctx.moveTo(this.padding, y);
        ctx.lineTo(this.width - this.padding, y);
      }
      ctx.stroke();

      // Subtle laboratory watermark
      if (levelMeta) {
        ctx.save();
        ctx.fillStyle = "rgba(148, 163, 184, 0.055)";
        ctx.font = '800 44px "Segoe UI", sans-serif';
        ctx.textAlign = "left";
        ctx.fillText(`${levelMeta.code} // ${levelMeta.name}`, 42, 86);
        ctx.restore();
      }

      // Subtle animated scanner line
      const scanY = ((time * 42) % (this.height - 60)) + 30;
      const scanGrad = ctx.createLinearGradient(0, scanY - 12, 0, scanY + 12);
      scanGrad.addColorStop(0, "rgba(56, 189, 248, 0)");
      scanGrad.addColorStop(0.5, "rgba(56, 189, 248, 0.04)");
      scanGrad.addColorStop(1, "rgba(56, 189, 248, 0)");
      ctx.fillStyle = scanGrad;
      ctx.fillRect(this.padding, scanY - 12, this.width - this.padding * 2, 24);
    }

    _drawArenaWalls(ctx) {
      const p = this.padding;
      const w = this.width - p * 2;
      const h = this.height - p * 2;

      // Outer chamber frame
      ctx.strokeStyle = "#1e293b";
      ctx.lineWidth = p;
      ctx.strokeRect(p * 0.5, p * 0.5, this.width - p, this.height - p);

      // Inner neon boundary seam
      ctx.strokeStyle = "rgba(56, 189, 248, 0.45)";
      ctx.lineWidth = 2;
      ctx.strokeRect(p, p, w, h);

      // Corner bracket highlights
      const cLen = 22;
      ctx.strokeStyle = "#38bdf8";
      ctx.lineWidth = 3;
      const corners = [
        [p, p, 1, 1],
        [this.width - p, p, -1, 1],
        [p, this.height - p, 1, -1],
        [this.width - p, this.height - p, -1, -1],
      ];
      ctx.beginPath();
      corners.forEach(([cx, cy, dx, dy]) => {
        ctx.moveTo(cx, cy + dy * cLen);
        ctx.lineTo(cx, cy);
        ctx.lineTo(cx + dx * cLen, cy);
      });
      ctx.stroke();
    }

    _drawMotionTracks(ctx, levelState) {
      const drawTrack = (ent, color) => {
        if (!ent.motion) return;
        const m = ent.motion;
        ctx.save();
        ctx.strokeStyle = color;
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 6]);
        ctx.beginPath();
        if (m.type === "linear") {
          const cxOffset = ent.shape === "rect" ? ent.w * 0.5 : 0;
          const cyOffset = ent.shape === "rect" ? ent.h * 0.5 : 0;
          ctx.moveTo(m.originX + cxOffset - (m.ampX || 0), m.originY + cyOffset - (m.ampY || 0));
          ctx.lineTo(m.originX + cxOffset + (m.ampX || 0), m.originY + cyOffset + (m.ampY || 0));
        } else if (m.type === "orbit") {
          ctx.ellipse(m.originX, m.originY, m.radiusX || 80, m.radiusY || 80, 0, 0, Math.PI * 2);
        }
        ctx.stroke();
        ctx.restore();
      };

      if (levelState.obstacles) {
        levelState.obstacles.forEach((o) => drawTrack(o, "rgba(56, 189, 248, 0.25)"));
      }
      if (levelState.hazards) {
        levelState.hazards.forEach((h) => drawTrack(h, "rgba(248, 113, 113, 0.25)"));
      }
      if (levelState.targets) {
        levelState.targets.forEach((t) => {
          if (!t.destroyed) drawTrack(t, "rgba(251, 191, 36, 0.35)");
        });
      }
    }

    _drawLauncherPad(ctx, spawn, aimState, time) {
      ctx.save();
      const pulse = 0.65 + 0.35 * Math.sin(time * 4);

      // Base emitter ring on the spawn chamber
      ctx.strokeStyle = `rgba(56, 189, 248, ${(0.3 + 0.25 * pulse).toFixed(2)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(spawn.x, spawn.y, 26, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = "rgba(251, 191, 36, 0.25)";
      ctx.setLineDash([4, 5]);
      ctx.beginPath();
      ctx.arc(spawn.x, spawn.y, 35, time * 0.8, time * 0.8 + Math.PI * 2);
      ctx.stroke();

      if (aimState && aimState.active) {
        ctx.fillStyle = "rgba(56, 189, 248, 0.12)";
        ctx.beginPath();
        ctx.arc(spawn.x, spawn.y, 32, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    _drawObstacles(ctx, obstacles, time) {
      if (!obstacles) return;
      for (let i = 0; i < obstacles.length; i++) {
        const obs = obstacles[i];
        ctx.save();

        if (obs.shape === "circle") {
          const grad = ctx.createRadialGradient(
            obs.x - obs.radius * 0.3,
            obs.y - obs.radius * 0.3,
            4,
            obs.x,
            obs.y,
            obs.radius
          );
          if (obs.material === "moving") {
            grad.addColorStop(0, "#bae6fd");
            grad.addColorStop(0.55, "#0284c7");
            grad.addColorStop(1, "#0f172a");
          } else {
            grad.addColorStop(0, "#fde68a");
            grad.addColorStop(0.55, "#d97706");
            grad.addColorStop(1, "#451a03");
          }

          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(obs.x, obs.y, obs.radius, 0, Math.PI * 2);
          ctx.fill();

          ctx.strokeStyle = obs.material === "moving" ? "#38bdf8" : "#fbbf24";
          ctx.lineWidth = 2.5;
          ctx.stroke();

          // Inner resonance ring
          ctx.strokeStyle = "rgba(255, 255, 255, 0.45)";
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(obs.x, obs.y, obs.radius * 0.56, time * 2, time * 2 + Math.PI * 1.4);
          ctx.stroke();
        } else {
          const cx = obs.x + obs.w * 0.5;
          const cy = obs.y + obs.h * 0.5;
          ctx.translate(cx, cy);
          ctx.rotate(obs.angle || 0);

          const hw = obs.w * 0.5;
          const hh = obs.h * 0.5;

          const grad = ctx.createLinearGradient(0, -hh, 0, hh);
          if (obs.material === "bumper") {
            grad.addColorStop(0, "#0ea5e9");
            grad.addColorStop(0.5, "#1e3a5f");
            grad.addColorStop(1, "#0c4a6e");
          } else if (obs.material === "moving") {
            grad.addColorStop(0, "#0284c7");
            grad.addColorStop(0.5, "#172554");
            grad.addColorStop(1, "#0f172a");
          } else {
            grad.addColorStop(0, "#334155");
            grad.addColorStop(0.5, "#1e293b");
            grad.addColorStop(1, "#0f172a");
          }

          ctx.fillStyle = grad;
          this._roundRect(ctx, -hw, -hh, obs.w, obs.h, 5);
          ctx.fill();

          ctx.strokeStyle =
            obs.material === "bumper"
              ? "#fbbf24"
              : obs.material === "moving"
              ? "#38bdf8"
              : "rgba(148, 163, 184, 0.6)";
          ctx.lineWidth = 2;
          ctx.stroke();

          // Specular highlight strip
          ctx.fillStyle = "rgba(255, 255, 255, 0.14)";
          ctx.fillRect(-hw + 4, -hh + 2, Math.max(4, obs.w - 8), 3);

          // Decorative laboratory bolts
          if (obs.w >= 50 && obs.h >= 18) {
            ctx.fillStyle = "rgba(203, 213, 225, 0.5)";
            ctx.beginPath();
            ctx.arc(-hw + 9, 0, 2.3, 0, Math.PI * 2);
            ctx.arc(hw - 9, 0, 2.3, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        ctx.restore();
      }
    }

    _drawHazards(ctx, hazards, time) {
      if (!hazards) return;
      for (let i = 0; i < hazards.length; i++) {
        const hz = hazards[i];
        ctx.save();
        const pulse = 0.5 + 0.5 * Math.sin(time * 7 + i);

        if (hz.kind === "repulsor") {
          // Magnetic force field aura
          const fieldR = hz.fieldRadius || 115;
          const fieldGrad = ctx.createRadialGradient(hz.x, hz.y, hz.radius, hz.x, hz.y, fieldR);
          fieldGrad.addColorStop(0, "rgba(244, 63, 94, 0.25)");
          fieldGrad.addColorStop(0.6, "rgba(168, 85, 247, 0.12)");
          fieldGrad.addColorStop(1, "rgba(168, 85, 247, 0)");
          ctx.fillStyle = fieldGrad;
          ctx.beginPath();
          ctx.arc(hz.x, hz.y, fieldR, 0, Math.PI * 2);
          ctx.fill();

          ctx.strokeStyle = `rgba(192, 132, 252, ${(0.25 + 0.25 * pulse).toFixed(2)})`;
          ctx.lineWidth = 1.5;
          ctx.setLineDash([7, 7]);
          ctx.beginPath();
          ctx.arc(hz.x, hz.y, fieldR * (0.72 + 0.1 * pulse), time * 1.4, time * 1.4 + Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        if (hz.shape === "circle") {
          const coreGrad = ctx.createRadialGradient(hz.x, hz.y, 2, hz.x, hz.y, hz.radius);
          coreGrad.addColorStop(0, "#fef2f2");
          coreGrad.addColorStop(0.45, "#f87171");
          coreGrad.addColorStop(1, "#7f1d1d");
          ctx.fillStyle = coreGrad;
          ctx.beginPath();
          ctx.arc(hz.x, hz.y, hz.radius, 0, Math.PI * 2);
          ctx.fill();

          ctx.strokeStyle = hz.kind === "repulsor" ? "#c084fc" : "#fca5a5";
          ctx.lineWidth = 2.2;
          ctx.stroke();

          // Rotating energy spikes
          ctx.strokeStyle = "#fda4af";
          ctx.lineWidth = 2;
          for (let k = 0; k < 4; k++) {
            const a = time * 3.5 + (k * Math.PI) / 2;
            ctx.beginPath();
            ctx.moveTo(hz.x + Math.cos(a) * (hz.radius - 2), hz.y + Math.sin(a) * (hz.radius - 2));
            ctx.lineTo(hz.x + Math.cos(a) * (hz.radius + 7), hz.y + Math.sin(a) * (hz.radius + 7));
            ctx.stroke();
          }
        } else {
          const cx = hz.x + hz.w * 0.5;
          const cy = hz.y + hz.h * 0.5;
          ctx.translate(cx, cy);
          ctx.rotate(hz.angle || 0);
          const hw = hz.w * 0.5;
          const hh = hz.h * 0.5;

          ctx.shadowColor = "#ef4444";
          ctx.shadowBlur = 14 * (0.6 + 0.4 * pulse);
          ctx.fillStyle = "rgba(239, 68, 68, 0.82)";
          this._roundRect(ctx, -hw, -hh, hz.w, hz.h, 4);
          ctx.fill();

          ctx.shadowBlur = 0;
          ctx.strokeStyle = "#fecaca";
          ctx.lineWidth = 2;
          ctx.stroke();

          // End-cap warning emitters
          ctx.fillStyle = "#1e293b";
          ctx.fillRect(-hw - 2, -hh, hz.w + 4, 10);
          ctx.fillRect(-hw - 2, hh - 10, hz.w + 4, 10);
        }

        ctx.restore();
      }
    }

    _drawTargets(ctx, targets, time) {
      if (!targets) return;
      for (let i = 0; i < targets.length; i++) {
        const t = targets[i];
        if (t.destroyed) continue;

        ctx.save();
        const pulse = 0.5 + 0.5 * Math.sin(time * 5 + i);
        const r = t.radius;
        const color = t.color || "#34d399";

        // Outer ambient glow
        ctx.shadowColor = color;
        ctx.shadowBlur = 16 + pulse * 10;

        // Rotating outer segmented arc
        ctx.strokeStyle = color;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(t.x, t.y, r + 5, time * 2.2, time * 2.2 + Math.PI * 0.75);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(t.x, t.y, r + 5, time * 2.2 + Math.PI, time * 2.2 + Math.PI * 1.75);
        ctx.stroke();

        // Main target body
        ctx.shadowBlur = 0;
        const grad = ctx.createRadialGradient(t.x - r * 0.25, t.y - r * 0.25, 3, t.x, t.y, r);
        grad.addColorStop(0, "#ffffff");
        grad.addColorStop(0.35, color);
        grad.addColorStop(1, "#064e3b");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(t.x, t.y, r, 0, Math.PI * 2);
        ctx.fill();

        // Crosshair markings
        ctx.strokeStyle = "rgba(255, 255, 255, 0.75)";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(t.x, t.y, r * 0.52, 0, Math.PI * 2);
        ctx.moveTo(t.x - r * 0.8, t.y);
        ctx.lineTo(t.x - r * 0.3, t.y);
        ctx.moveTo(t.x + r * 0.3, t.y);
        ctx.lineTo(t.x + r * 0.8, t.y);
        ctx.moveTo(t.x, t.y - r * 0.8);
        ctx.lineTo(t.x, t.y - r * 0.3);
        ctx.moveTo(t.x, t.y + r * 0.3);
        ctx.lineTo(t.x, t.y + r * 0.8);
        ctx.stroke();

        // Point value badge below target
        if (t.points) {
          ctx.fillStyle = "rgba(8, 14, 28, 0.8)";
          this._roundRect(ctx, t.x - 24, t.y + r + 10, 48, 16, 4);
          ctx.fill();
          ctx.fillStyle = color;
          ctx.font = '700 11px "Cascadia Code", Consolas, monospace';
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(`+${t.points}`, t.x, t.y + r + 18);
        }

        ctx.restore();
      }
    }

    _drawBall(ctx, ball) {
      ctx.save();
      const speed = ball.getSpeed();
      const speedRatio = Math.min(1, speed / 900);

      // Kinetic speed aura
      if (ball.inFlight && speedRatio > 0.15) {
        ctx.shadowColor = "#38bdf8";
        ctx.shadowBlur = 12 + speedRatio * 14;
      }

      const grad = ctx.createRadialGradient(
        ball.x - ball.radius * 0.35,
        ball.y - ball.radius * 0.35,
        2,
        ball.x,
        ball.y,
        ball.radius
      );
      grad.addColorStop(0, "#f0f9ff");
      grad.addColorStop(0.35, "#7dd3fc");
      grad.addColorStop(0.75, "#0284c7");
      grad.addColorStop(1, "#082f49");

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(ball.x, ball.y, ball.radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.shadowBlur = 0;

      // Rotating internal gyroscope lines to visualize angular spin
      ctx.translate(ball.x, ball.y);
      ctx.rotate(ball.angle);
      ctx.strokeStyle = "rgba(255, 255, 255, 0.38)";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, ball.radius * 0.56, 0, Math.PI);
      ctx.moveTo(-ball.radius * 0.65, 0);
      ctx.lineTo(ball.radius * 0.65, 0);
      ctx.stroke();

      // Specular glint
      ctx.rotate(-ball.angle);
      ctx.fillStyle = "rgba(255, 255, 255, 0.58)";
      ctx.beginPath();
      ctx.ellipse(-ball.radius * 0.34, -ball.radius * 0.34, ball.radius * 0.28, ball.radius * 0.16, -0.5, 0, Math.PI * 2);
      ctx.fill();

      // Outer rim
      ctx.strokeStyle = "#bae6fd";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, 0, ball.radius, 0, Math.PI * 2);
      ctx.stroke();

      ctx.restore();
    }

    _drawAimOverlay(ctx, ball, aimState, levelState) {
      if (!aimState.hasAim || aimState.powerRatio < 0.04) return;

      ctx.save();
      const bx = ball.x;
      const by = ball.y;
      const p = aimState.powerRatio;

      // Color shifts from emerald -> cyan -> amber -> red with launch power
      const color =
        p < 0.4 ? "#34d399" : p < 0.75 ? "#38bdf8" : p < 0.92 ? "#fbbf24" : "#f87171";

      // 1. Predictive physics trajectory arc
      if (aimState.showTrajectory && aimState.trajectory && aimState.trajectory.length > 1) {
        const pts = aimState.trajectory;
        for (let i = 1; i < pts.length; i++) {
          const pt = pts[i];
          const fade = Math.max(0.12, 1 - i / pts.length);

          if (pt.bounce) {
            ctx.strokeStyle = "#fbbf24";
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, 7, 0, Math.PI * 2);
            ctx.stroke();
          }

          ctx.fillStyle = color;
          ctx.globalAlpha = fade * 0.85;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, 2.2 + fade * 1.8, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }

      // 2. Pull-back tension line (if dragging in slingshot mode) or forward vector
      if (aimState.isDragging && aimState.mode === "slingshot" && aimState.dragX !== undefined) {
        ctx.strokeStyle = "rgba(251, 191, 36, 0.7)";
        ctx.lineWidth = 2.5;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(aimState.dragX, aimState.dragY);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = "rgba(251, 191, 36, 0.85)";
        ctx.beginPath();
        ctx.arc(aimState.dragX, aimState.dragY, 6, 0, Math.PI * 2);
        ctx.fill();
      }

      // 3. Forward launch direction arrow
      const arrowLen = 36 + p * 68;
      const tipX = bx + aimState.dirX * arrowLen;
      const tipY = by + aimState.dirY * arrowLen;

      ctx.strokeStyle = color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(bx + aimState.dirX * (ball.radius + 4), by + aimState.dirY * (ball.radius + 4));
      ctx.lineTo(tipX, tipY);
      ctx.stroke();

      // Arrowhead
      const angle = Math.atan2(aimState.dirY, aimState.dirX);
      const headLen = 10;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(tipX, tipY);
      ctx.lineTo(tipX - headLen * Math.cos(angle - 0.45), tipY - headLen * Math.sin(angle - 0.45));
      ctx.lineTo(tipX - headLen * Math.cos(angle + 0.45), tipY - headLen * Math.sin(angle + 0.45));
      ctx.closePath();
      ctx.fill();

      // 4. Radial power gauge around launcher
      ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(bx, by, 38, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = color;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(bx, by, 38, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * p);
      ctx.stroke();

      // 5. Compact vector telemetry label
      const deg = Math.round((-angle * 180) / Math.PI);
      const pct = Math.round(p * 100);
      const label = `${pct}%  |  ${deg}°`;
      const lx = Math.max(80, Math.min(this.width - 80, bx));
      const ly = Math.max(46, by - 54);

      ctx.fillStyle = "rgba(8, 14, 28, 0.85)";
      this._roundRect(ctx, lx - 56, ly - 15, 112, 22, 6);
      ctx.fill();
      ctx.strokeStyle = "rgba(56, 189, 248, 0.4)";
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = "#eaf3ff";
      ctx.font = '700 12px "Cascadia Code", Consolas, monospace';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(label, lx, ly - 4);

      ctx.restore();
    }

    _roundRect(ctx, x, y, w, h, r) {
      const radius = Math.min(r, w * 0.5, h * 0.5);
      ctx.beginPath();
      ctx.moveTo(x + radius, y);
      ctx.lineTo(x + w - radius, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
      ctx.lineTo(x + w, y + h - radius);
      ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
      ctx.lineTo(x + radius, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
      ctx.lineTo(x, y + radius);
      ctx.quadraticCurveTo(x, y, x + radius, y);
      ctx.closePath();
    }
  }

  NB.GameRenderer = GameRenderer;
})(window);
