# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

Vanilla HTML/CSS/JavaScript with no dependencies, `package.json`, build step, linter or test suite.

```bash
open index.html                # run directly
python3 -m http.server 8000    # or serve at http://localhost:8000
node --check game.js           # syntax check only
```

Verify behavior changes by playing the game in a browser.

## Language

The README, the in-game strings (`PAUSA`, `Puntuación`, `Reiniciar`, the control hints) and `<html lang>` are in Spanish. Keep new user-facing text in Spanish. The HUD labels (`SCORE`, `LINES`, `LEVEL`, `NEXT`, `CONTROLS`) and `GAME OVER` are in English.

## Architecture

All game logic is in `game.js`, loaded as a classic script by `index.html`. State lives in module-level globals that `init()` resets; `init()` is used both for first load and for restart.

- **Color index is the shared encoding.** A piece type (1–7) indexes both `PIECES` and `COLORS`, and the same number fills the cells of the piece's matrix and of `board` (`0` = empty). Adding or reordering a piece means updating both arrays and the `* 7` in `randomPiece()`.
- **Collision is the only movement rule.** Moves, rotation (with horizontal wall kicks in `tryRotate`), gravity, ghost piece and game-over detection all go through `collide(shape, x, y)`.
- **Lock sequence:** `lockPiece()` runs `merge()`, `clearLines()`, then `spawn()`. `spawn()` calls `endGame()` if the new piece already collides.
- **Two paths advance the piece:** `loop()` (gravity, via `requestAnimationFrame` and `dropInterval`) and the `keydown` handler. Only the `loop()` path redraws the board, so input shows on the next frame.
- **HUD is updated explicitly.** Code that changes `score`, `lines` or `level` must end up calling `updateHUD()`.
- **One overlay, two states.** `#overlay` is shared by pause and game over and is toggled with the `hidden` class.

## Changing board dimensions

`COLS`, `ROWS` and `BLOCK` must match the `width`/`height` of `<canvas id="board">` in `index.html` (`COLS × BLOCK` by `ROWS × BLOCK`). The next-piece preview has its own cell size (`NB` in `drawNext()`) and assumes a 4×4 grid on a 120×120 canvas.
