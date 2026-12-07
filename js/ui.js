(function (global) {
  "use strict";

  const NB = (global.NB = global.NB || {});

  const STORAGE_KEY_SCORES = "newton_ball_g0403_scores_v1";
  const STORAGE_KEY_SETTINGS = "newton_ball_g0403_settings_v1";

  class UIController {
    constructor(handlers = {}) {
      this.handlers = handlers;
      this.activeScreen = "menu";

      this.settings = this.loadSettings();
      this.scores = this.loadScores();

      this.screens = {
        menu: document.getElementById("screen-menu"),
        levels: document.getElementById("screen-levels"),
        howto: document.getElementById("screen-howto"),
        settings: document.getElementById("screen-settings"),
        credits: document.getElementById("screen-credits"),
        game: document.getElementById("screen-game"),
      };

      this.overlays = {
        pause: document.getElementById("overlay-pause"),
        levelComplete: document.getElementById("overlay-level-complete"),
        gameComplete: document.getElementById("overlay-game-complete"),
        gameOver: document.getElementById("overlay-game-over"),
      };

      this._bindMenuEvents();
      this._bindSettingsEvents();
      this._bindInGameEvents();
      this.syncSettingsToUI();
      this.renderLevelCards();
      this.refreshMenuBestScore();
    }

    loadSettings() {
      const defaults = {
        volume: 75,
        sfx: true,
        muted: false,
        trajectory: true,
        shake: true,
        aimMode: "slingshot",
      };
      try {
        const raw = localStorage.getItem(STORAGE_KEY_SETTINGS);
        return raw ? { ...defaults, ...JSON.parse(raw) } : defaults;
      } catch (_) {
        return defaults;
      }
    }

    saveSettings() {
      try {
        localStorage.setItem(STORAGE_KEY_SETTINGS, JSON.stringify(this.settings));
      } catch (_) {
        // Ignore storage quota errors
      }
    }

    loadScores() {
      const defaults = { levels: {} };
      try {
        const raw = localStorage.getItem(STORAGE_KEY_SCORES);
        return raw ? { ...defaults, ...JSON.parse(raw) } : defaults;
      } catch (_) {
        return defaults;
      }
    }

    saveScores() {
      try {
        localStorage.setItem(STORAGE_KEY_SCORES, JSON.stringify(this.scores));
      } catch (_) {
        // Ignore
      }
    }

    getLevelBest(levelId) {
      return (this.scores.levels && this.scores.levels[levelId]) || 0;
    }

    recordLevelScore(levelId, score) {
      const prev = this.getLevelBest(levelId);
      const isNewBest = score > prev;
      if (isNewBest) {
        this.scores.levels[levelId] = score;
        this.saveScores();
      }
      this.refreshMenuBestScore();
      this.renderLevelCards();
      return isNewBest;
    }

    getTotalBestScore() {
      return NB.Levels.list.reduce((sum, lvl) => sum + this.getLevelBest(lvl.id), 0);
    }

    refreshMenuBestScore() {
      const el = document.getElementById("menu-best-score");
      if (el) el.textContent = this.getTotalBestScore().toLocaleString();
    }

    showScreen(name) {
      this.activeScreen = name;
      Object.entries(this.screens).forEach(([key, el]) => {
        if (!el) return;
        el.classList.toggle("active", key === name);
      });
      if (name === "levels") {
        this.renderLevelCards();
      } else if (name === "menu") {
        this.refreshMenuBestScore();
      }
    }

    _bindMenuEvents() {
      const clickSound = () => {
        if (NB.Audio) NB.Audio.playButton();
      };

      document.getElementById("btn-play")?.addEventListener("click", () => {
        clickSound();
        this.handlers.onStartGame?.(1);
      });

      document.getElementById("btn-levels")?.addEventListener("click", () => {
        clickSound();
        this.showScreen("levels");
      });

      document.getElementById("btn-howto")?.addEventListener("click", () => {
        clickSound();
        this.showScreen("howto");
      });

      document.getElementById("btn-settings")?.addEventListener("click", () => {
        clickSound();
        this.showScreen("settings");
      });

      document.getElementById("btn-credits")?.addEventListener("click", () => {
        clickSound();
        this.showScreen("credits");
      });

      document.querySelectorAll(".btn-back").forEach((btn) => {
        btn.addEventListener("click", () => {
          clickSound();
          const target = btn.getAttribute("data-target") || "menu";
          this.showScreen(target);
        });
      });
    }

    _bindSettingsEvents() {
      const volInput = document.getElementById("setting-volume");
      const volVal = document.getElementById("setting-volume-val");
      const sfxInput = document.getElementById("setting-sfx");
      const trajInput = document.getElementById("setting-trajectory");
      const shakeInput = document.getElementById("setting-shake");
      const aimSelect = document.getElementById("setting-aim-mode");
      const resetBtn = document.getElementById("btn-reset-scores");

      volInput?.addEventListener("input", () => {
        this.settings.volume = Number(volInput.value);
        if (volVal) volVal.textContent = `${this.settings.volume}%`;
        this.saveSettings();
        this.handlers.onSettingsChanged?.(this.settings);
      });

      sfxInput?.addEventListener("change", () => {
        this.settings.sfx = sfxInput.checked;
        this.saveSettings();
        this.handlers.onSettingsChanged?.(this.settings);
        if (this.settings.sfx && NB.Audio) NB.Audio.playButton();
      });

      trajInput?.addEventListener("change", () => {
        this.settings.trajectory = trajInput.checked;
        this.saveSettings();
        this.handlers.onSettingsChanged?.(this.settings);
        if (NB.Audio) NB.Audio.playButton();
      });

      shakeInput?.addEventListener("change", () => {
        this.settings.shake = shakeInput.checked;
        this.saveSettings();
        this.handlers.onSettingsChanged?.(this.settings);
        if (NB.Audio) NB.Audio.playButton();
      });

      aimSelect?.addEventListener("change", () => {
        this.settings.aimMode = aimSelect.value;
        this.saveSettings();
        this.handlers.onSettingsChanged?.(this.settings);
        if (NB.Audio) NB.Audio.playButton();
      });

      resetBtn?.addEventListener("click", () => {
        if (NB.Audio) NB.Audio.playButton();
        this.scores = { levels: {} };
        this.saveScores();
        this.refreshMenuBestScore();
        this.renderLevelCards();
        resetBtn.textContent = "SCORES CLEARED";
        setTimeout(() => {
          resetBtn.textContent = "RESET SAVED SCORES";
        }, 1200);
      });
    }

    syncSettingsToUI() {
      const volInput = document.getElementById("setting-volume");
      const volVal = document.getElementById("setting-volume-val");
      const sfxInput = document.getElementById("setting-sfx");
      const trajInput = document.getElementById("setting-trajectory");
      const shakeInput = document.getElementById("setting-shake");
      const aimSelect = document.getElementById("setting-aim-mode");

      if (volInput) volInput.value = String(this.settings.volume);
      if (volVal) volVal.textContent = `${this.settings.volume}%`;
      if (sfxInput) sfxInput.checked = Boolean(this.settings.sfx);
      if (trajInput) trajInput.checked = Boolean(this.settings.trajectory);
      if (shakeInput) shakeInput.checked = Boolean(this.settings.shake);
      if (aimSelect) aimSelect.value = this.settings.aimMode;

      this.updateMuteIcon();
    }

    updateMuteIcon() {
      const icon = document.getElementById("hud-mute-icon");
      if (!icon) return;
      const muted = this.settings.muted || !this.settings.sfx || this.settings.volume === 0;
      icon.innerHTML = muted ? "&#128263;" : "&#128266;";
    }

    renderLevelCards() {
      const container = document.getElementById("level-cards-container");
      if (!container) return;
      container.innerHTML = "";

      NB.Levels.list.forEach((lvl) => {
        const best = this.getLevelBest(lvl.id);
        const card = document.createElement("article");
        card.className = "level-card";
        card.innerHTML = `
          <div class="level-card-top">
            <span class="level-num">${lvl.code}</span>
            <span class="level-diff">${lvl.difficulty}</span>
          </div>
          <h3>${lvl.name}</h3>
          <p>${lvl.description}</p>
          <div class="level-meta">
            <span>LIMIT: ${lvl.maxLaunches} LAUNCHES &bull; ${lvl.timeLimit}s</span>
            <span>BEST: <strong>${best.toLocaleString()}</strong></span>
          </div>
          <button class="btn btn-primary" data-level="${lvl.id}">PLAY ${lvl.code}</button>
        `;
        card.querySelector("button")?.addEventListener("click", () => {
          if (NB.Audio) NB.Audio.playButton();
          this.handlers.onStartGame?.(lvl.id);
        });
        container.appendChild(card);
      });
    }

    _bindInGameEvents() {
      const click = () => {
        if (NB.Audio) NB.Audio.playButton();
      };

      document.getElementById("btn-hud-mute")?.addEventListener("click", () => {
        this.settings.muted = !this.settings.muted;
        this.saveSettings();
        this.updateMuteIcon();
        this.handlers.onSettingsChanged?.(this.settings);
        if (!this.settings.muted) click();
      });

      document.getElementById("btn-hud-restart")?.addEventListener("click", () => {
        click();
        this.handlers.onRestart?.();
      });

      document.getElementById("btn-hud-pause")?.addEventListener("click", () => {
        click();
        this.handlers.onTogglePause?.();
      });

      // Pause overlay
      document.getElementById("btn-resume")?.addEventListener("click", () => {
        click();
        this.handlers.onTogglePause?.();
      });
      document.getElementById("btn-pause-restart")?.addEventListener("click", () => {
        click();
        this.handlers.onRestart?.();
      });
      document.getElementById("btn-pause-menu")?.addEventListener("click", () => {
        click();
        this.handlers.onExitToMenu?.();
      });

      // Level complete overlay
      document.getElementById("btn-next-level")?.addEventListener("click", () => {
        click();
        this.handlers.onNextLevel?.();
      });
      document.getElementById("btn-lc-restart")?.addEventListener("click", () => {
        click();
        this.handlers.onRestart?.();
      });
      document.getElementById("btn-lc-menu")?.addEventListener("click", () => {
        click();
        this.handlers.onExitToMenu?.();
      });

      // Game complete overlay
      document.getElementById("btn-gc-replay")?.addEventListener("click", () => {
        click();
        this.handlers.onStartGame?.(1);
      });
      document.getElementById("btn-gc-levels")?.addEventListener("click", () => {
        click();
        this.handlers.onExitToLevels?.();
      });
      document.getElementById("btn-gc-menu")?.addEventListener("click", () => {
        click();
        this.handlers.onExitToMenu?.();
      });

      // Game over overlay
      document.getElementById("btn-go-retry")?.addEventListener("click", () => {
        click();
        this.handlers.onRestart?.();
      });
      document.getElementById("btn-go-levels")?.addEventListener("click", () => {
        click();
        this.handlers.onExitToLevels?.();
      });
      document.getElementById("btn-go-menu")?.addEventListener("click", () => {
        click();
        this.handlers.onExitToMenu?.();
      });
    }

    hideAllOverlays() {
      Object.values(this.overlays).forEach((el) => el?.classList.add("hidden"));
    }

    showOverlay(name, payload = {}) {
      this.hideAllOverlays();
      const el = this.overlays[name];
      if (!el) return;
      el.classList.remove("hidden");

      if (name === "levelComplete") {
        this._fillStatsGrid("lc-stats", payload.stats || []);
      } else if (name === "gameComplete") {
        this._fillStatsGrid("gc-stats", payload.stats || []);
      } else if (name === "gameOver") {
        const reasonEl = document.getElementById("go-reason");
        if (reasonEl && payload.reason) reasonEl.textContent = payload.reason;
        this._fillStatsGrid("go-stats", payload.stats || []);
      }
    }

    _fillStatsGrid(containerId, items) {
      const container = document.getElementById(containerId);
      if (!container) return;
      container.innerHTML = items
        .map(
          (item) => `
          <div class="result-stat-item">
            <span>${item.label}</span>
            <strong>${item.value}</strong>
          </div>
        `
        )
        .join("");
    }

    updateHUD({ levelLabel, score, best, timeLeft, remainingTargets, totalTargets, launchesUsed, maxLaunches }) {
      const setText = (id, val) => {
        const el = document.getElementById(id);
        if (el) el.textContent = val;
      };

      setText("hud-level", levelLabel);
      setText("hud-score", score.toLocaleString());
      setText("hud-best", best.toLocaleString());

      const secs = Math.max(0, Math.ceil(timeLeft));
      const mm = String(Math.floor(secs / 60)).padStart(2, "0");
      const ss = String(secs % 60).padStart(2, "0");
      const timerEl = document.getElementById("hud-timer");
      if (timerEl) {
        timerEl.textContent = `${mm}:${ss}`;
        timerEl.classList.toggle("accent-red", secs <= 15);
      }

      setText("hud-targets", `${remainingTargets} / ${totalTargets}`);
      setText("hud-launches", `${launchesUsed} / ${maxLaunches}`);
    }

    updateStepBanner(title, instruction, visible = true) {
      const banner = document.getElementById("step-banner");
      const badge = document.getElementById("step-badge");
      const text = document.getElementById("step-text");
      if (!banner) return;
      banner.classList.toggle("hidden", !visible);
      if (badge) badge.textContent = title;
      if (text) text.textContent = instruction;
    }

    updateTelemetry(speed, momentum) {
      const sEl = document.getElementById("tel-speed");
      const pEl = document.getElementById("tel-momentum");
      if (sEl) sEl.textContent = Math.round(speed).toString();
      if (pEl) pEl.textContent = Math.round(momentum).toString();
    }
  }

  NB.UIController = UIController;
})(window);
