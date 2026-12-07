(function (global) {
  "use strict";

  const NB = (global.NB = global.NB || {});

  document.addEventListener("DOMContentLoaded", () => {
    const canvas = document.getElementById("game-canvas");
    if (!canvas) {
      console.error("Newton Ball: #game-canvas element not found.");
      return;
    }

    const game = new NB.NewtonBallGame(canvas);
    NB.gameInstance = game;

    // Unlock Web Audio API on first user gesture
    const unlockAudio = () => {
      if (NB.Audio) NB.Audio.unlock();
      global.removeEventListener("pointerdown", unlockAudio);
      global.removeEventListener("keydown", unlockAudio);
    };
    global.addEventListener("pointerdown", unlockAudio, { passive: true });
    global.addEventListener("keydown", unlockAudio, { passive: true });

    game.startLoop();
  });
})(window);

