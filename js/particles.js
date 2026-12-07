(function (global) {
  "use strict";

  const NB = (global.NB = global.NB || {});

  class ParticleSystem {
    constructor() {
      this.particles = [];
      this.rings = [];
      this.texts = [];
      this.trailPoints = [];
      this.maxTrailLength = 26;
    }

    clear() {
      this.particles.length = 0;
      this.rings.length = 0;
      this.texts.length = 0;
      this.trailPoints.length = 0;
    }

    clearTrail() {
      this.trailPoints.length = 0;
    }

    pushTrail(x, y, speed) {
      this.trailPoints.push({
        x,
        y,
        life: 0.42,
        maxLife: 0.42,
        speedRatio: Math.min(1, speed / 950),
      });
      if (this.trailPoints.length > this.maxTrailLength) {
        this.trailPoints.shift();
      }
    }

    emitSparks(x, y, nx, ny, count = 14, color = "#38bdf8") {
      const baseAngle = Math.atan2(ny, nx);
      for (let i = 0; i < count; i++) {
        const spread = (Math.random() - 0.5) * 1.9;
        const angle = baseAngle + spread;
        const speed = 90 + Math.random() * 290;
        const life = 0.22 + Math.random() * 0.28;
        this.particles.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          size: 1.8 + Math.random() * 2.8,
          color,
          life,
          maxLife: life,
          gravity: 300,
        });
      }
      this.rings.push({
        x,
        y,
        radius: 6,
        maxRadius: 34,
        color,
        life: 0.24,
        maxLife: 0.24,
        lineWidth: 2.5,
      });
    }

    emitTargetExplosion(x, y, color = "#34d399") {
      for (let i = 0; i < 36; i++) {
        const angle = (Math.PI * 2 * i) / 36 + (Math.random() - 0.5) * 0.25;
        const speed = 110 + Math.random() * 340;
        const life = 0.38 + Math.random() * 0.42;
        this.particles.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          size: 2.5 + Math.random() * 4,
          color: i % 3 === 0 ? "#ffffff" : i % 2 === 0 ? color : "#fbbf24",
          life,
          maxLife: life,
          gravity: 220,
        });
      }

      this.rings.push({
        x,
        y,
        radius: 10,
        maxRadius: 88,
        color,
        life: 0.48,
        maxLife: 0.48,
        lineWidth: 4,
      });
      this.rings.push({
        x,
        y,
        radius: 6,
        maxRadius: 56,
        color: "#ffffff",
        life: 0.34,
        maxLife: 0.34,
        lineWidth: 2.5,
      });
    }

    emitHazardZap(x, y) {
      this.emitSparks(x, y, 0, -1, 22, "#f87171");
      this.rings.push({
        x,
        y,
        radius: 10,
        maxRadius: 68,
        color: "#f87171",
        life: 0.36,
        maxLife: 0.36,
        lineWidth: 3.5,
      });
    }

    emitLaunchBurst(x, y, dirX, dirY) {
      for (let i = 0; i < 16; i++) {
        const angle = Math.atan2(-dirY, -dirX) + (Math.random() - 0.5) * 0.9;
        const speed = 70 + Math.random() * 200;
        const life = 0.2 + Math.random() * 0.25;
        this.particles.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          size: 2 + Math.random() * 2.5,
          color: i % 2 === 0 ? "#38bdf8" : "#fbbf24",
          life,
          maxLife: life,
          gravity: 100,
        });
      }
    }

    emitFloatingText(x, y, text, color = "#fbbf24") {
      this.texts.push({
        x,
        y,
        vy: -55,
        text,
        color,
        life: 1.15,
        maxLife: 1.15,
      });
    }

    update(dt) {
      for (let i = this.trailPoints.length - 1; i >= 0; i--) {
        this.trailPoints[i].life -= dt;
        if (this.trailPoints[i].life <= 0) {
          this.trailPoints.splice(i, 1);
        }
      }

      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.life -= dt;
        if (p.life <= 0) {
          this.particles.splice(i, 1);
          continue;
        }
        p.vy += p.gravity * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 0.985;
      }

      for (let i = this.rings.length - 1; i >= 0; i--) {
        const r = this.rings[i];
        r.life -= dt;
        if (r.life <= 0) {
          this.rings.splice(i, 1);
        }
      }

      for (let i = this.texts.length - 1; i >= 0; i--) {
        const t = this.texts[i];
        t.life -= dt;
        if (t.life <= 0) {
          this.texts.splice(i, 1);
          continue;
        }
        t.y += t.vy * dt;
        t.vy *= 0.96;
      }
    }

    renderTrail(ctx) {
      if (this.trailPoints.length < 2) return;
      ctx.save();
      ctx.lineCap = "round";
      for (let i = 1; i < this.trailPoints.length; i++) {
        const prev = this.trailPoints[i - 1];
        const curr = this.trailPoints[i];
        const alpha = Math.max(0, curr.life / curr.maxLife) * 0.55;
        const width = (i / this.trailPoints.length) * (8 + curr.speedRatio * 6);

        ctx.strokeStyle = `rgba(56, 189, 248, ${alpha.toFixed(3)})`;
        ctx.lineWidth = width;
        ctx.beginPath();
        ctx.moveTo(prev.x, prev.y);
        ctx.lineTo(curr.x, curr.y);
        ctx.stroke();
      }
      ctx.restore();
    }

    renderEffects(ctx) {
      ctx.save();

      // Shockwave rings
      for (let i = 0; i < this.rings.length; i++) {
        const r = this.rings[i];
        const progress = 1 - r.life / r.maxLife;
        const radius = r.radius + (r.maxRadius - r.radius) * progress;
        const alpha = Math.max(0, r.life / r.maxLife);

        ctx.globalAlpha = alpha;
        ctx.strokeStyle = r.color;
        ctx.lineWidth = r.lineWidth * (1 - progress * 0.65);
        ctx.beginPath();
        ctx.arc(r.x, r.y, radius, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Sparks & particles
      for (let i = 0; i < this.particles.length; i++) {
        const p = this.particles[i];
        const alpha = Math.max(0, p.life / p.maxLife);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (0.4 + 0.6 * alpha), 0, Math.PI * 2);
        ctx.fill();
      }

      // Floating score & event popups
      ctx.font = 'bold 15px "Cascadia Code", Consolas, monospace';
      ctx.textAlign = "center";
      for (let i = 0; i < this.texts.length; i++) {
        const t = this.texts[i];
        const alpha = Math.min(1, (t.life / t.maxLife) * 1.4);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = "rgba(7, 11, 20, 0.75)";
        ctx.fillText(t.text, t.x + 1, t.y + 1);
        ctx.fillStyle = t.color;
        ctx.fillText(t.text, t.x, t.y);
      }

      ctx.restore();
    }
  }

  NB.ParticleSystem = ParticleSystem;
})(window);

