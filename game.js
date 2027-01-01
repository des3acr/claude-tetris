'use strict';

const COLS = 10;
const ROWS = 20;
const BLOCK = 30;

const COLORS = [
  null,
  '#4dd0e1', // I - cyan
  '#ffd54f', // O - yellow
  '#ba68c8', // T - purple
  '#81c784', // S - green
  '#e57373', // Z - red
  '#90caf9', // J - pale blue
  '#ffb74d', // L - orange
  '#9e9e9e', // N - tuerca (gris metálico)
];

const PIECES = [
  null,
  [[0,0,0,0],[1,1,1,1],[0,0,0,0],[0,0,0,0]], // I
  [[2,2],[2,2]],                               // O
  [[0,3,0],[3,3,3],[0,0,0]],                  // T
  [[0,4,4],[4,4,0],[0,0,0]],                  // S
  [[5,5,0],[0,5,5],[0,0,0]],                  // Z
  [[6,0,0],[6,6,6],[0,0,0]],                  // J
  [[0,0,7],[7,7,7],[0,0,0]],                  // L
  [[8,8,8],[8,0,8],[8,8,8]],                  // N (tuerca)
];

const LINE_SCORES = [0, 100, 300, 500, 800];

const HS_KEY = 'tetris-highscores';
const STATS_KEY = 'tetris-highscores-stats';
const MAX_HIGHSCORES = 5;
const MAX_NAME_LEN = 12;

const canvas = document.getElementById('board');
const ctx = canvas.getContext('2d');
const nextCanvas = document.getElementById('next-canvas');
const nextCtx = nextCanvas.getContext('2d');
const scoreEl = document.getElementById('score');
const linesEl = document.getElementById('lines');
const levelEl = document.getElementById('level');
const overlay = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlay-title');
const overlayScore = document.getElementById('overlay-score');
const restartBtn = document.getElementById('restart-btn');
const startScreen = document.getElementById('start-screen');
const startBtn = document.getElementById('start-btn');
const resetStartBtn = document.getElementById('reset-start-btn');
const resetOverlayBtn = document.getElementById('reset-overlay-btn');
const highscoresStartEl = document.getElementById('highscores-start');
const highscoresOverlayEl = document.getElementById('highscores-overlay-list');
const nameInputWrap = document.getElementById('name-input-wrap');
const nameInput = document.getElementById('name-input');
const saveScoreBtn = document.getElementById('save-score-btn');
const highscoresPanel = document.getElementById('highscores-panel');

let board, current, next, score, lines, level, paused, gameOver, lastTime, dropAccum, dropInterval, animId;
let combo, bestComboInGame;
let started = false;

function createBoard() {
  return Array.from({ length: ROWS }, () => new Array(COLS).fill(0));
}

function randomPiece() {
  const type = Math.floor(Math.random() * 8) + 1;
  const shape = PIECES[type].map(row => [...row]);
  return { type, shape, x: Math.floor(COLS / 2) - Math.floor(shape[0].length / 2), y: 0 };
}

function collide(shape, ox, oy) {
  for (let r = 0; r < shape.length; r++) {
    for (let c = 0; c < shape[r].length; c++) {
      if (!shape[r][c]) continue;
      const nx = ox + c;
      const ny = oy + r;
      if (nx < 0 || nx >= COLS || ny >= ROWS) return true;
      if (ny >= 0 && board[ny][nx]) return true;
    }
  }
  return false;
}

function rotateCW(shape) {
  const rows = shape.length, cols = shape[0].length;
  const result = Array.from({ length: cols }, () => new Array(rows).fill(0));
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++)
      result[c][rows - 1 - r] = shape[r][c];
  return result;
}

function tryRotate() {
  const rotated = rotateCW(current.shape);
  const kicks = [0, -1, 1, -2, 2];
  for (const kick of kicks) {
    if (!collide(rotated, current.x + kick, current.y)) {
      current.shape = rotated;
      current.x += kick;
      return;
    }
  }
}

function merge() {
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      if (current.shape[r][c])
        board[current.y + r][current.x + c] = current.shape[r][c];
}

function clearLines() {
  let cleared = 0;
  for (let r = ROWS - 1; r >= 0; r--) {
    if (board[r].every(v => v !== 0)) {
      board.splice(r, 1);
      board.unshift(new Array(COLS).fill(0));
      cleared++;
      r++;
    }
  }
  if (cleared) {
    lines += cleared;
    score += (LINE_SCORES[cleared] || 0) * level;
    level = Math.floor(lines / 10) + 1;
    dropInterval = Math.max(100, 1000 - (level - 1) * 90);
    updateHUD();
  }
  return cleared;
}

function ghostY() {
  let gy = current.y;
  while (!collide(current.shape, current.x, gy + 1)) gy++;
  return gy;
}

function hardDrop() {
  const gy = ghostY();
  score += (gy - current.y) * 2;
  current.y = gy;
  lockPiece();
}

function softDrop() {
  if (!collide(current.shape, current.x, current.y + 1)) {
    current.y++;
    score += 1;
    updateHUD();
  } else {
    lockPiece();
  }
}

function lockPiece() {
  merge();
  const cleared = clearLines();
  if (cleared > 0) {
    combo++;
    if (combo > bestComboInGame) bestComboInGame = combo;
  } else {
    combo = 0;
  }
  spawn();
}

function spawn() {
  current = next;
  next = randomPiece();
  if (collide(current.shape, current.x, current.y)) {
    endGame();
    return;
  }
  drawNext();
}

function updateHUD() {
  scoreEl.textContent = score.toLocaleString();
  linesEl.textContent = lines;
  levelEl.textContent = level;
}

function drawBlock(context, x, y, colorIndex, size, alpha) {
  if (!colorIndex) return;
  const color = COLORS[colorIndex];
  context.globalAlpha = alpha ?? 1;
  context.fillStyle = color;
  context.fillRect(x * size + 1, y * size + 1, size - 2, size - 2);
  // highlight
  context.fillStyle = 'rgba(255,255,255,0.12)';
  context.fillRect(x * size + 1, y * size + 1, size - 2, 4);
  context.globalAlpha = 1;
}

function drawGrid() {
  ctx.strokeStyle = getComputedStyle(document.body).getPropertyValue('--grid-line').trim();
  ctx.lineWidth = 0.5;
  for (let c = 1; c < COLS; c++) {
    ctx.beginPath();
    ctx.moveTo(c * BLOCK, 0);
    ctx.lineTo(c * BLOCK, ROWS * BLOCK);
    ctx.stroke();
  }
  for (let r = 1; r < ROWS; r++) {
    ctx.beginPath();
    ctx.moveTo(0, r * BLOCK);
    ctx.lineTo(COLS * BLOCK, r * BLOCK);
    ctx.stroke();
  }
}

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawGrid();

  // board
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++)
      drawBlock(ctx, c, r, board[r][c], BLOCK);

  // ghost
  const gy = ghostY();
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      if (current.shape[r][c])
        drawBlock(ctx, current.x + c, gy + r, current.shape[r][c], BLOCK, 0.2);

  // current piece
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      drawBlock(ctx, current.x + c, current.y + r, current.shape[r][c], BLOCK);
}

function drawNext() {
  const NB = 30;
  nextCtx.clearRect(0, 0, nextCanvas.width, nextCanvas.height);
  const shape = next.shape;
  const offX = Math.floor((4 - shape[0].length) / 2);
  const offY = Math.floor((4 - shape.length) / 2);
  for (let r = 0; r < shape.length; r++)
    for (let c = 0; c < shape[r].length; c++)
      drawBlock(nextCtx, offX + c, offY + r, shape[r][c], NB);
}

function endGame() {
  gameOver = true;
  cancelAnimationFrame(animId);
  let summary = `Puntuación: ${score.toLocaleString()}  ·  Líneas: ${lines}`;
  if (bestComboInGame > 0) summary += `  ·  Combo: ${bestComboInGame}`;
  overlayTitle.textContent = 'GAME OVER';
  overlayScore.textContent = summary;
  highscoresPanel.classList.remove('hidden');
  resetOverlayBtn.classList.remove('hidden');

  updateStatsFromGame(lines, bestComboInGame);

  const qualifies = qualifiesForTop(score);
  if (qualifies) {
    nameInputWrap.classList.remove('hidden');
    nameInput.value = '';
    renderHighscores(highscoresOverlayEl, null);
    setTimeout(() => nameInput.focus(), 0);
  } else {
    nameInputWrap.classList.add('hidden');
    renderHighscores(highscoresOverlayEl, null);
  }
  overlay.classList.remove('hidden');
}

function togglePause() {
  if (gameOver) return;
  paused = !paused;
  if (!paused) {
    lastTime = performance.now();
    overlay.classList.add('hidden');
    animId = requestAnimationFrame(loop);
  } else {
    cancelAnimationFrame(animId);
    overlayTitle.textContent = 'PAUSA';
    overlayScore.textContent = '';
    highscoresPanel.classList.add('hidden');
    resetOverlayBtn.classList.add('hidden');
    overlay.classList.remove('hidden');
  }
}

function loop(ts) {
  const dt = ts - lastTime;
  lastTime = ts;
  dropAccum += dt;
  if (dropAccum >= dropInterval) {
    dropAccum = 0;
    if (!collide(current.shape, current.x, current.y + 1)) {
      current.y++;
    } else {
      lockPiece();
    }
  }
  if (gameOver) return;
  draw();
  animId = requestAnimationFrame(loop);
}

function init() {
  board = createBoard();
  score = 0;
  lines = 0;
  level = 1;
  paused = false;
  gameOver = false;
  combo = 0;
  bestComboInGame = 0;
  dropInterval = 1000;
  dropAccum = 0;
  lastTime = performance.now();
  next = randomPiece();
  spawn();
  updateHUD();
  overlay.classList.add('hidden');
  nameInputWrap.classList.add('hidden');
  started = true;
  cancelAnimationFrame(animId);
  animId = requestAnimationFrame(loop);
}

document.addEventListener('keydown', e => {
  if (!started) return;
  if (e.code === 'KeyP') { togglePause(); return; }
  if (paused || gameOver) return;
  switch (e.code) {
    case 'ArrowLeft':
      if (!collide(current.shape, current.x - 1, current.y)) current.x--;
      break;
    case 'ArrowRight':
      if (!collide(current.shape, current.x + 1, current.y)) current.x++;
      break;
    case 'ArrowDown':
      softDrop();
      break;
    case 'ArrowUp':
    case 'KeyX':
      tryRotate();
      break;
    case 'Space':
      e.preventDefault();
      hardDrop();
      break;
  }
  updateHUD();
});

restartBtn.addEventListener('click', () => {
  // If the name prompt is still visible (qualifying game, name not saved),
  // auto-save with whatever is typed (sanitizeName falls back to 'ANON').
  if (gameOver && !nameInputWrap.classList.contains('hidden')) {
    submitScore();
  }
  init();
});

const themeToggle = document.getElementById('theme-toggle');
const toggleIcon = themeToggle.querySelector('.toggle-icon');
const toggleLabel = themeToggle.querySelector('.toggle-label');

function applyTheme(isLight) {
  if (isLight) {
    document.body.classList.add('light-mode');
    toggleIcon.textContent = '☀';
    toggleLabel.textContent = 'DARK';
  } else {
    document.body.classList.remove('light-mode');
    toggleIcon.textContent = '☾';
    toggleLabel.textContent = 'LIGHT';
  }
}

const savedTheme = localStorage.getItem('tetris-theme');
applyTheme(savedTheme === 'light');

themeToggle.addEventListener('click', () => {
  const isLight = !document.body.classList.contains('light-mode');
  applyTheme(isLight);
  localStorage.setItem('tetris-theme', isLight ? 'light' : 'dark');
});

/* ---------- High scores ---------- */

function loadHighscores() {
  try {
    const raw = localStorage.getItem(HS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(e => e && typeof e.score === 'number');
  } catch (e) {
    return [];
  }
}

function saveHighscores(list) {
  try {
    localStorage.setItem(HS_KEY, JSON.stringify(list));
  } catch (e) {
    /* storage disabled or quota exceeded — keep running */
  }
}

function loadStats() {
  try {
    const raw = localStorage.getItem(STATS_KEY);
    if (!raw) return { bestCombo: 0, maxLines: 0 };
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return { bestCombo: 0, maxLines: 0 };
    return {
      bestCombo: Number.isFinite(parsed.bestCombo) ? parsed.bestCombo : 0,
      maxLines: Number.isFinite(parsed.maxLines) ? parsed.maxLines : 0,
    };
  } catch (e) {
    return { bestCombo: 0, maxLines: 0 };
  }
}

function saveStats(stats) {
  try {
    localStorage.setItem(STATS_KEY, JSON.stringify(stats));
  } catch (e) {
    /* storage disabled or quota exceeded — keep running */
  }
}

function updateStatsFromGame(gameLines, gameCombo) {
  const stats = loadStats();
  let changed = false;
  if (gameLines > stats.maxLines) { stats.maxLines = gameLines; changed = true; }
  if (gameCombo > stats.bestCombo) { stats.bestCombo = gameCombo; changed = true; }
  if (changed) saveStats(stats);
  return stats;
}

function qualifiesForTop(sc) {
  if (sc <= 0) return false;
  const list = loadHighscores();
  if (list.length < MAX_HIGHSCORES) return true;
  return sc >= list[list.length - 1].score;
}

function addHighscore(entry) {
  const list = loadHighscores();
  // Unshift so a tied new entry stays above the older tied entry under stable sort,
  // which means truncate drops the oldest tie — not the just-earned one.
  list.unshift(entry);
  list.sort((a, b) => b.score - a.score);
  if (list.length > MAX_HIGHSCORES) list.length = MAX_HIGHSCORES;
  saveHighscores(list);
  return list;
}

function sanitizeName(name) {
  const trimmed = (name || '').replace(/\s+/g, ' ').trim().slice(0, MAX_NAME_LEN);
  return trimmed || 'ANON';
}

function escapeHTML(str) {
  return String(str).replace(/[&<>"']/g, ch => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[ch]));
}

function entriesEqual(a, b) {
  if (!a || !b) return false;
  return a.name === b.name && a.score === b.score && a.lines === b.lines
    && a.combo === b.combo && a.date === b.date;
}

function renderHighscores(container, highlightEntry) {
  const list = loadHighscores();
  const parts = [];
  parts.push('<div class="hs-header">TOP 5 RECORDS</div>');
  if (list.length === 0) {
    parts.push('<div class="hs-empty">Sin records todavía</div>');
  } else {
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      const highlight = entriesEqual(e, highlightEntry) ? ' highlight' : '';
      const safeLines = Number(e.lines) || 0;
      const safeCombo = Number(e.combo) || 0;
      parts.push(
        '<div class="hs-row' + highlight + '">' +
          '<span class="hs-rank">' + (i + 1) + '.</span>' +
          '<span class="hs-name">' + escapeHTML(e.name) + '</span>' +
          '<span class="hs-score">' + Number(e.score).toLocaleString() + '</span>' +
          '<span class="hs-meta">L:' + safeLines + ' · Combo:' + safeCombo +
            ' · ' + escapeHTML(e.date || '') + '</span>' +
        '</div>'
      );
    }
  }
  const stats = loadStats();
  let bestCombo = stats.bestCombo;
  let maxLines = stats.maxLines;
  for (const e of list) {
    const c = Number(e.combo) || 0;
    const l = Number(e.lines) || 0;
    if (c > bestCombo) bestCombo = c;
    if (l > maxLines) maxLines = l;
  }
  parts.push(
    '<div class="hs-footer">' +
      '<span>MEJOR COMBO <strong>' + bestCombo + '</strong></span>' +
      '<span>MAX LÍNEAS <strong>' + maxLines + '</strong></span>' +
    '</div>'
  );
  container.innerHTML = parts.join('');
}

function todayLocal() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return y + '-' + m + '-' + day;
}

function submitScore() {
  const entry = {
    name: sanitizeName(nameInput.value),
    score: score,
    lines: lines,
    combo: bestComboInGame,
    date: todayLocal(),
  };
  addHighscore(entry);
  nameInputWrap.classList.add('hidden');
  renderHighscores(highscoresOverlayEl, entry);
  renderHighscores(highscoresStartEl, entry);
}

function resetHighscores() {
  if (!confirm('¿Borrar todos los records guardados?')) return;
  localStorage.removeItem(HS_KEY);
  localStorage.removeItem(STATS_KEY);
  renderHighscores(highscoresStartEl, null);
  renderHighscores(highscoresOverlayEl, null);
}

function showStartScreen() {
  started = false;
  cancelAnimationFrame(animId);
  renderHighscores(highscoresStartEl, null);
  startScreen.classList.remove('hidden');
  overlay.classList.add('hidden');
}

saveScoreBtn.addEventListener('click', () => {
  if (!gameOver) return;
  submitScore();
});

nameInput.addEventListener('keydown', e => {
  if (e.key === 'Enter') {
    e.preventDefault();
    submitScore();
  }
});

startBtn.addEventListener('click', () => {
  startScreen.classList.add('hidden');
  init();
});

resetStartBtn.addEventListener('click', () => {
  resetHighscores();
});

resetOverlayBtn.addEventListener('click', () => {
  resetHighscores();
});

showStartScreen();
