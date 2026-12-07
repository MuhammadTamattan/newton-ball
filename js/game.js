(function (global) {
  "use strict";

  const NB = (global.NB = global.NB || {});

  class NewtonBallGame {
    constructor(canvas) {
      this.canvas = canvas;
      this.physics = new NB.PhysicsWorld();
      this.particles = new NB.ParticleSystem();
      this.renderer = new NB.GameRenderer(canvas);

      this.state = "MENU"; // MENU | PLAYING | PAUSED | STEP_TRANSITION | LEVEL_COMPLETE | GAME_COMPLETE | GAME_OVER
      this.currentLevelId = 1;
      this.levelMeta = null;
      this.stepIndex = 0;
      this.levelState = null;
      this.ball = new NB.PhysicsBall(160, 520);

      this.score = 0;
      this.launchesUsed = 0;
      this.timeLeft = 90;
      this.totalElapsed = 0;
      this.transitionTimer = 0;
      this.trailTimer = 0;
      this.campaignScores = {};

      this.ui = new NB.UIController({
        onStartGame: (levelId) => this.startLevel(levelId),
        onSettingsChanged: (settings) => this.applySettings(settings),
        onRestart: () => this.restartLevel(),
        onTogglePause: () => this.togglePause(),
        onNextLevel: () => this.startLevel(this.currentLevelId + 1),
        onExitToMenu: () => this.exitToMenu(),
        onExitToLevels: () => this.exitToLevels(),
      });

      this.controls = new NB.InputController(canvas, {
        canAim: () => this.state === "PLAYING" && !this.ball.inFlight && this.launchesUsed < (this.levelMeta?.maxLaunches || 0),
        getBall: () => this.ball,
        isGameScreenActive: () => this.ui.activeScreen === "game",
        onLaunch: (vx, vy, powerRatio) => this.handleLaunch(vx, vy, powerRatio),
        onTogglePause: () => {
          if (this.ui.activeScreen === "game" && (this.state === "PLAYING" || this.state === "PAUSED")) {
            this.togglePause();
          }
        },
        onRestart: () => {
          if (this.ui.activeScreen === "game" && this.state !== "MENU") {
            this.restartLevel();
          }
        },
      });

      this.applySettings(this.ui.settings);
      this.lastFrameTime = 0;
      this._rafId = null;
    }

    applySettings(settings) {
      if (NB.Audio) {
        NB.Audio.setVolume((settings.volume ?? 75) / 100);
        NB.Audio.setEnabled(settings.sfx !== false);
        NB.Audio.setMuted(Boolean(settings.muted));
      }
      this.renderer.setShakeEnabled(settings.shake !== false);
      this.controls.setShowTrajectory(settings.trajectory !== false);
      this.controls.setMode(settings.aimMode || "slingshot");
    }

    startLoop() {
      if (this._rafId) return;
      this.lastFrameTime = performance.now();
      const loop = (now) => {
        const dt = Math.min(0.05, Math.max(0, (now - this.lastFrameTime) / 1000));
        this.lastFrameTime = now;
        this.update(dt);
        this.render();
        this._rafId = requestAnimationFrame(loop);
      };
      this._rafId = requestAnimationFrame(loop);
    }

    startLevel(levelId) {
      this.currentLevelId = levelId;
      this.levelMeta = NB.Levels.getById(levelId);
      this.stepIndex = 0;
      this.score = 0;
      this.launchesUsed = 0;
      this.timeLeft = this.levelMeta.timeLimit;
      this.transitionTimer = 0;

      if (levelId === 1) {
        this.campaignScores = {};
      }

      this.ui.hideAllOverlays();
      this.ui.showScreen("game");
      this._loadStep(0);
      this.state = "PLAYING";
      this._syncHUD();
    }

    restartLevel() {
      if (!this.levelMeta) return;
      this.startLevel(this.levelMeta.id);
    }

    _loadStep(index) {
      const stepTemplate = this.levelMeta.steps[index];
      this.levelState = NB.Levels.cloneStepData(stepTemplate);
      this.levelState.gravity = this.levelMeta.gravity;
      this.levelState.elapsedSimTime = 0;

      this.ball.resetToSpawn(this.levelState.spawn.x, this.levelState.spawn.y);
      this.particles.clear();
      this.controls.resetAim(-0.68, 0.6);

      this.ui.updateStepBanner(this.levelState.title, this.levelState.instruction, true);
      this._syncHUD();
    }

    togglePause() {
      if (this.state === "PLAYING") {
        this.state = "PAUSED";
        this.ui.showOverlay("pause");
      } else if (this.state === "PAUSED") {
        this.state = "PLAYING";
        this.ui.hideAllOverlays();
      }
    }

    exitToMenu() {
      this.state = "MENU";
      this.ui.hideAllOverlays();
      this.ui.showScreen("menu");
    }

    exitToLevels() {
      this.state = "MENU";
      this.ui.hideAllOverlays();
      this.ui.showScreen("levels");
    }

    handleLaunch(vx, vy, powerRatio) {
      if (this.state !== "PLAYING" || this.ball.inFlight) return;
      if (this.launchesUsed >= this.levelMeta.maxLaunches) return;

      this.launchesUsed += 1;
      this.particles.clearTrail();
      this.ball.launch(vx, vy);

      if (NB.Audio) NB.Audio.playLaunch(powerRatio);
      this.particles.emitLaunchBurst(this.ball.x, this.ball.y, Math.cos(this.controls.aimAngle), Math.sin(this.controls.aimAngle));
      this._syncHUD();
    }

    update(dt) {
      this.totalElapsed += dt;

      if (this.state === "PLAYING") {
        this.timeLeft = Math.max(0, this.timeLeft - dt);
        if (this.timeLeft <= 0) {
          this._triggerGameOver("Laboratory timer expired before clearing all targets.");
          return;
        }

        this.controls.updateKeyboardAim(dt);

        this.physics.step(dt, this.ball, this.levelState, {
          onCollision: (impact, source) => {
            const mat = source?.material || impact.material || "steel";
            if (NB.Audio) NB.Audio.playCollision(impact.impactSpeed, mat);
            const sparkColor = mat === "bumper" ? "#fbbf24" : mat === "moving" ? "#38bdf8" : "#cbd5e1";
            this.particles.emitSparks(impact.contactX, impact.contactY, impact.nx, impact.ny, 12, sparkColor);
            if (impact.impactSpeed > 420) {
              this.renderer.triggerShake(Math.min(7, impact.impactSpeed / 140), 0.12);
            }
          },
          onHazardHit: (hazard, contact) => {
            if (NB.Audio) NB.Audio.playHazard();
            this.particles.emitHazardZap(contact.contactX || this.ball.x, contact.contactY || this.ball.y);
            this.renderer.triggerShake(8, 0.2);

            if (hazard.launchPenalty && hazard.launchPenalty > 0) {
              this.launchesUsed = Math.min(this.levelMeta.maxLaunches, this.launchesUsed + hazard.launchPenalty);
              this.particles.emitFloatingText(this.ball.x, this.ball.y - 24, `HAZARD -${hazard.launchPenalty} LAUNCH`, "#f87171");
            } else {
              this.particles.emitFloatingText(this.ball.x, this.ball.y - 24, "ENERGY DISRUPTED", "#f87171");
            }
            this._syncHUD();
          },
          onTargetHit: (target) => {
            const bounceBonus = this.ball.bounceCount >= 1 ? 250 * Math.min(3, this.ball.bounceCount) : 0;
            const gained = (target.points || 500) + bounceBonus;
            this.score += gained;

            if (NB.Audio) NB.Audio.playTargetDestroy();
            this.particles.emitTargetExplosion(target.x, target.y, target.color || "#34d399");
            this.renderer.triggerShake(7, 0.18);

            const label = bounceBonus > 0 ? `BANK SHOT +${gained}` : `+${gained}`;
            this.particles.emitFloatingText(target.x, target.y - 20, label, bounceBonus > 0 ? "#fbbf24" : "#34d399");

            this._syncHUD();
            this._checkStepOrLevelCompletion();
          },
          onBallSettled: () => {
            if (this.state !== "PLAYING") return;
            this.ball.resetToSpawn(this.levelState.spawn.x, this.levelState.spawn.y);
            this.particles.clearTrail();

            const remaining = this._getRemainingTargetsCount();
            if (remaining > 0 && this.launchesUsed >= this.levelMeta.maxLaunches) {
              this._triggerGameOver("Out of launches before clearing all targets.");
            }
            this._syncHUD();
          },
        });

        if (this.ball.inFlight) {
          this.trailTimer += dt;
          if (this.trailTimer >= 0.016) {
            this.trailTimer = 0;
            this.particles.pushTrail(this.ball.x, this.ball.y, this.ball.getSpeed());
          }
        }

        this.particles.update(dt);
        this.renderer.update(dt);
        this.ui.updateTelemetry(this.ball.getSpeed(), this.ball.getMomentum());
        this._syncHUD();
      } else if (this.state === "STEP_TRANSITION") {
        this.particles.update(dt);
        this.renderer.update(dt);
        this.transitionTimer -= dt;
        if (this.transitionTimer <= 0) {
          this.stepIndex += 1;
          this._loadStep(this.stepIndex);
          this.state = "PLAYING";
        }
      }
    }

    _getRemainingTargetsCount() {
      if (!this.levelState || !this.levelState.targets) return 0;
      return this.levelState.targets.filter((t) => !t.destroyed).length;
    }

    _checkStepOrLevelCompletion() {
      if (this._getRemainingTargetsCount() > 0) return;

      if (this.stepIndex + 1 < this.levelMeta.steps.length) {
        this.state = "STEP_TRANSITION";
        this.transitionTimer = 1.05;
        this.ball.inFlight = false;
        if (NB.Audio) NB.Audio.playStepComplete();
        this.ui.updateStepBanner("STEP CLEARED!", "Advancing to Step 2 — Collision Bank Shot...", true);
        return;
      }

      // Level Completed!
      const launchesLeft = Math.max(0, this.levelMeta.maxLaunches - this.launchesUsed);
      const launchBonus = launchesLeft * 200;
      const timeBonus = Math.ceil(this.timeLeft) * 10;
      this.score += launchBonus + timeBonus;

      this.campaignScores[this.levelMeta.id] = this.score;
      const isNewBest = this.ui.recordLevelScore(this.levelMeta.id, this.score);
      this.ball.inFlight = false;

      if (NB.Audio) NB.Audio.playVictory();
      this._syncHUD();

      const stats = [
        { label: "FINAL SCORE", value: `${this.score.toLocaleString()}${isNewBest ? " (NEW BEST)" : ""}` },
        { label: "EFFICIENCY BONUS", value: `+${launchBonus.toLocaleString()}` },
        { label: "TIME BONUS", value: `+${timeBonus.toLocaleString()}` },
        { label: "LAUNCHES USED", value: `${this.launchesUsed} / ${this.levelMeta.maxLaunches}` },
      ];

      if (this.levelMeta.id < NB.Levels.list.length) {
        this.state = "LEVEL_COMPLETE";
        this.ui.showOverlay("levelComplete", { stats });
      } else {
        this.state = "GAME_COMPLETE";
        const totalBest = this.ui.getTotalBestScore();
        stats.push({ label: "TOTAL LAB BEST", value: totalBest.toLocaleString() });
        this.ui.showOverlay("gameComplete", { stats });
      }
    }

    _triggerGameOver(reason) {
      this.state = "GAME_OVER";
      this.ball.inFlight = false;
      if (NB.Audio) NB.Audio.playGameOver();

      const remaining = this._getRemainingTargetsCount();
      this.ui.showOverlay("gameOver", {
        reason,
        stats: [
          { label: "SCORE", value: this.score.toLocaleString() },
          { label: "BEST SCORE", value: this.ui.getLevelBest(this.levelMeta.id).toLocaleString() },
          { label: "TARGETS LEFT", value: String(remaining) },
          { label: "LAUNCHES", value: `${this.launchesUsed} / ${this.levelMeta.maxLaunches}` },
        ],
      });
    }

    _syncHUD() {
      if (!this.levelMeta || !this.levelState) return;
      const stepSuffix = this.levelMeta.steps.length > 1 ? ` · S${this.stepIndex + 1}` : "";
      this.ui.updateHUD({
        levelLabel: `${this.levelMeta.code}${stepSuffix}`,
        score: this.score,
        best: Math.max(this.score, this.ui.getLevelBest(this.levelMeta.id)),
        timeLeft: this.timeLeft,
        remainingTargets: this._getRemainingTargetsCount(),
        totalTargets: this.levelState.targets.length,
        launchesUsed: this.launchesUsed,
        maxLaunches: this.levelMeta.maxLaunches,
      });
    }

    render() {
      if (this.ui.activeScreen !== "game") return;
      const aimState =
        this.state === "PLAYING" && !this.ball.inFlight
          ? this.controls.getRenderState(this.ball, this.physics, this.levelState)
          : null;

      this.renderer.render({
        levelMeta: this.levelMeta,
        levelState: this.levelState,
        ball: this.ball,
        particles: this.particles,
        aimState,
        time: this.totalElapsed,
      });
    }
  }

  NB.NewtonBallGame = NewtonBallGame;
})(window);

