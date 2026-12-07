(function (global) {
  "use strict";

  const NB = (global.NB = global.NB || {});

  class InputController {
    constructor(canvas, callbacks) {
      this.canvas = canvas;
      this.callbacks = callbacks || {};

      this.mode = "slingshot"; // "slingshot" | "direct"
      this.showTrajectory = true;
      this.maxDragDist = 210;

      this.isDragging = false;
      this.dragStart = { x: 0, y: 0 };
      this.dragCurrent = { x: 0, y: 0 };
      this.useBallOrigin = true;

      // Default ready aim angle & power (also used for keyboard aiming)
      this.aimAngle = -0.68; // ~ -39 degrees (up and right)
      this.powerRatio = 0.6;
      this.hasAim = true;

      this.keys = new Set();
      this._bound = false;
      this._bindEvents();
    }

    setMode(mode) {
      this.mode = mode === "direct" ? "direct" : "slingshot";
    }

    setShowTrajectory(flag) {
      this.showTrajectory = Boolean(flag);
    }

    resetAim(defaultAngle = -0.68, defaultPower = 0.6) {
      this.isDragging = false;
      this.aimAngle = defaultAngle;
      this.powerRatio = defaultPower;
      this.hasAim = true;
    }

    _toCanvasCoords(clientX, clientY) {
      const rect = this.canvas.getBoundingClientRect();
      const scaleX = NB.PhysicsConfig.WORLD_WIDTH / Math.max(1, rect.width);
      const scaleY = NB.PhysicsConfig.WORLD_HEIGHT / Math.max(1, rect.height);
      return {
        x: (clientX - rect.left) * scaleX,
        y: (clientY - rect.top) * scaleY,
      };
    }

    _bindEvents() {
      if (this._bound) return;
      this._bound = true;

      this.canvas.addEventListener("pointerdown", (e) => {
        if (e.button === 2) {
          // Right-click cancels active drag
          if (this.isDragging) {
            this.isDragging = false;
            this.powerRatio = 0;
            this.hasAim = false;
          }
          return;
        }
        if (e.button !== 0) return;
        if (!this.callbacks.canAim || !this.callbacks.canAim()) return;

        const pt = this._toCanvasCoords(e.clientX, e.clientY);
        const ball = this.callbacks.getBall ? this.callbacks.getBall() : null;

        this.isDragging = true;
        this.dragStart = pt;
        this.dragCurrent = pt;

        if (ball) {
          const distToBall = Math.hypot(pt.x - ball.x, pt.y - ball.y);
          this.useBallOrigin = distToBall <= 115;
        } else {
          this.useBallOrigin = false;
        }

        try {
          this.canvas.setPointerCapture(e.pointerId);
        } catch (_) {
          // Ignore if pointer capture is unavailable
        }

        this._updateDragAim();
      });

      this.canvas.addEventListener("pointermove", (e) => {
        if (!this.isDragging) return;
        this.dragCurrent = this._toCanvasCoords(e.clientX, e.clientY);
        this._updateDragAim();
      });

      const finishDrag = (e) => {
        if (!this.isDragging) return;
        this.isDragging = false;
        try {
          this.canvas.releasePointerCapture(e.pointerId);
        } catch (_) {
          // Ignore
        }

        if (this.powerRatio >= 0.08 && this.callbacks.onLaunch) {
          const vel = this.getLaunchVelocity();
          this.callbacks.onLaunch(vel.vx, vel.vy, this.powerRatio);
        }
      };

      this.canvas.addEventListener("pointerup", finishDrag);
      this.canvas.addEventListener("pointercancel", () => {
        this.isDragging = false;
      });

      this.canvas.addEventListener("contextmenu", (e) => e.preventDefault());

      global.addEventListener("keydown", (e) => {
        if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code)) {
          if (this.callbacks.isGameScreenActive && this.callbacks.isGameScreenActive()) {
            e.preventDefault();
          }
        }

        this.keys.add(e.code);

        if (e.code === "Escape") {
          if (this.callbacks.onTogglePause) this.callbacks.onTogglePause();
          return;
        }

        if (e.code === "KeyR") {
          if (this.callbacks.onRestart) this.callbacks.onRestart();
          return;
        }

        if (e.code === "Space") {
          if (this.callbacks.canAim && this.callbacks.canAim() && this.hasAim && this.powerRatio >= 0.08) {
            this.isDragging = false;
            if (this.callbacks.onLaunch) {
              const vel = this.getLaunchVelocity();
              this.callbacks.onLaunch(vel.vx, vel.vy, this.powerRatio);
            }
          }
        }
      });

      global.addEventListener("keyup", (e) => {
        this.keys.delete(e.code);
      });
    }

    _updateDragAim() {
      const ball = this.callbacks.getBall ? this.callbacks.getBall() : null;
      const origin = this.useBallOrigin && ball ? { x: ball.x, y: ball.y } : this.dragStart;

      let dx = 0;
      let dy = 0;
      if (this.mode === "slingshot") {
        dx = origin.x - this.dragCurrent.x;
        dy = origin.y - this.dragCurrent.y;
      } else {
        dx = this.dragCurrent.x - (ball ? ball.x : origin.x);
        dy = this.dragCurrent.y - (ball ? ball.y : origin.y);
      }

      const dist = Math.hypot(dx, dy);
      if (dist < 10) {
        this.powerRatio = 0;
        this.hasAim = false;
        return;
      }

      this.aimAngle = Math.atan2(dy, dx);
      this.powerRatio = Math.min(1, dist / this.maxDragDist);
      this.hasAim = true;
    }

    updateKeyboardAim(dt) {
      if (!this.callbacks.canAim || !this.callbacks.canAim()) return;
      if (this.isDragging) return;

      const angleSpeed = 1.45;
      const powerSpeed = 0.65;
      let changed = false;

      if (this.keys.has("ArrowUp") || this.keys.has("KeyW")) {
        this.aimAngle -= angleSpeed * dt;
        changed = true;
      }
      if (this.keys.has("ArrowDown") || this.keys.has("KeyS")) {
        this.aimAngle += angleSpeed * dt;
        changed = true;
      }
      if (this.keys.has("ArrowRight") || this.keys.has("KeyD")) {
        this.powerRatio = Math.min(1, this.powerRatio + powerSpeed * dt);
        changed = true;
      }
      if (this.keys.has("ArrowLeft") || this.keys.has("KeyA")) {
        this.powerRatio = Math.max(0.12, this.powerRatio - powerSpeed * dt);
        changed = true;
      }

      if (changed) {
        this.hasAim = true;
      }
    }

    getLaunchVelocity() {
      const minV = NB.PhysicsConfig.MIN_LAUNCH_SPEED;
      const maxV = NB.PhysicsConfig.MAX_LAUNCH_SPEED;
      const speed = minV + (maxV - minV) * this.powerRatio;
      return {
        vx: Math.cos(this.aimAngle) * speed,
        vy: Math.sin(this.aimAngle) * speed,
        speed,
      };
    }

    getRenderState(ball, physicsWorld, levelState) {
      const dirX = Math.cos(this.aimAngle);
      const dirY = Math.sin(this.aimAngle);

      let trajectory = null;
      if (this.showTrajectory && this.hasAim && this.powerRatio >= 0.08 && ball && !ball.inFlight && physicsWorld) {
        const vel = this.getLaunchVelocity();
        trajectory = physicsWorld.predictTrajectory(ball.x, ball.y, vel.vx, vel.vy, levelState, 56);
      }

      const handleDist = this.powerRatio * Math.min(130, this.maxDragDist);
      const dragX = this.useBallOrigin ? this.dragCurrent.x : ball ? ball.x - dirX * handleDist : this.dragCurrent.x;
      const dragY = this.useBallOrigin ? this.dragCurrent.y : ball ? ball.y - dirY * handleDist : this.dragCurrent.y;

      return {
        hasAim: this.hasAim,
        isDragging: this.isDragging,
        mode: this.mode,
        showTrajectory: this.showTrajectory,
        powerRatio: this.powerRatio,
        dirX,
        dirY,
        dragX,
        dragY,
        trajectory,
      };
    }
  }

  NB.InputController = InputController;
})(window);
