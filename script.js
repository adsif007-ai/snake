"use strict";

/* ==================== DOM ==================== */
const canvas = document.querySelector("#game-board");
const ctx    = canvas.getContext("2d");

const SPEED_INPUT     = document.querySelector("#speed");
const WIDTH_INPUT     = document.querySelector("#width");
const HEIGHT_INPUT    = document.querySelector("#height");
const COLOR_INPUT     = document.querySelector("#snake-color");
const GRID_SHOW_INPUT = document.querySelector("#show-grid");
const WRAP_INPUT      = document.querySelector("#wrap");
const RESTART_BUTTON  = document.querySelector("#restart");
const AGAIN_BUTTON    = document.querySelector("#again");
const SCORE_ELEMENT   = document.querySelector("#score");
const BEST_ELEMENT    = document.querySelector("#best");
const FINAL_SCORE     = document.querySelector("#final-score");
const OVERLAY         = document.querySelector("#overlay");
const OVERLAY_TITLE   = document.querySelector("#overlay-title");

/* ==================== Палитра ==================== */
const BG_COLOR    = "#0b0d0e";
const BOARD_COLOR = "#141a1d";
const GRID_COLOR  = "rgba(255, 255, 255, 0.045)";
const FOOD_COLOR  = "#ff5f6d";
const DEAD_COLOR  = "#ff5f6d";

/* ==================== Состояние ==================== */
let WIDTH  = 21;
let HEIGHT = 21;
let CELL   = 20;
let OFFSET_X = 0;
let OFFSET_Y = 0;

let snake = [];
let prevSnake = [];
let dir = { x: 1, y: 0 };
let queue = [];
let food = { x: 0, y: 0 };

let score = 0;
let best = Number(localStorage.getItem("snake-best")) || 0;
let gameOver = false;
let stepMs = 120;
let acc = 0;
let lastTime = 0;

let snakeColor = COLOR_INPUT.value;
let showGrid   = GRID_SHOW_INPUT.checked;
let wrapWalls  = WRAP_INPUT.checked;

/* ==================== Утилиты ==================== */
function clamp(value, min, max) {
	return Math.min(max, Math.max(min, value));
}

function hexToRgb(hex) {
	return [
		parseInt(hex.slice(1, 3), 16),
		parseInt(hex.slice(3, 5), 16),
		parseInt(hex.slice(5, 7), 16)
	];
}

function mixRgb(a, b, t) {
	return [
		Math.round(a[0] + (b[0] - a[0]) * t),
		Math.round(a[1] + (b[1] - a[1]) * t),
		Math.round(a[2] + (b[2] - a[2]) * t)
	];
}

function roundRectPath(c, x, y, w, h, r) {
	r = Math.min(r, w / 2, h / 2);
	c.beginPath();
	if (typeof c.roundRect === "function") {
		c.roundRect(x, y, w, h, r);
		return;
	}
	c.moveTo(x + r, y);
	c.arcTo(x + w, y, x + w, y + h, r);
	c.arcTo(x + w, y + h, x, y + h, r);
	c.arcTo(x, y + h, x, y, r);
	c.arcTo(x, y, x + w, y, r);
	c.closePath();
}

/* ==================== Размеры ==================== */
function Resize() {
	const dpr = window.devicePixelRatio || 1;
	const w = window.innerWidth;
	const h = window.innerHeight;

	canvas.width  = Math.floor(w * dpr);
	canvas.height = Math.floor(h * dpr);
	canvas.style.width  = w + "px";
	canvas.style.height = h + "px";
	ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

	const margin = Math.min(w, h) < 620 ? 16 : 46;
	const availW = Math.max(1, w - margin * 2);
	const availH = Math.max(1, h - margin * 2);

	CELL = Math.max(3, Math.floor(Math.min(availW / WIDTH, availH / HEIGHT)));
	OFFSET_X = Math.round((w - CELL * WIDTH) / 2);
	OFFSET_Y = Math.round((h - CELL * HEIGHT) / 2);
}

/* ==================== Логика игры ==================== */
function PlaceFood() {
	const occupied = new Set(snake.map(s => s.x + ":" + s.y));
	const free = [];

	for (let x = 0; x < WIDTH; x++) {
		for (let y = 0; y < HEIGHT; y++) {
			if (!occupied.has(x + ":" + y)) free.push({ x, y });
		}
	}

	if (free.length === 0) {
		EndGame(true);
		return;
	}

	food = free[Math.floor(Math.random() * free.length)];
}

function QueueDir(d) {
	if (gameOver) return;
	if (queue.length >= 2) return;

	const last = queue.length ? queue[queue.length - 1] : dir;
	if (d.x === last.x && d.y === last.y) return;
	if (d.x === -last.x && d.y === -last.y) return;

	queue.push(d);
}

function Step() {
	if (queue.length) dir = queue.shift();

	const head = snake[0];
	let nx = head.x + dir.x;
	let ny = head.y + dir.y;

	if (wrapWalls) {
		nx = (nx + WIDTH)  % WIDTH;
		ny = (ny + HEIGHT) % HEIGHT;
	} else if (nx < 0 || ny < 0 || nx >= WIDTH || ny >= HEIGHT) {
		EndGame(false);
		return;
	}

	const willEat = (nx === food.x && ny === food.y);
	const limit = willEat ? snake.length : snake.length - 1;

	for (let i = 0; i < limit; i++) {
		if (snake[i].x === nx && snake[i].y === ny) {
			EndGame(false);
			return;
		}
	}

	prevSnake = snake.map(s => ({ x: s.x, y: s.y }));
	snake.unshift({ x: nx, y: ny });

	if (willEat) {
		score++;
		UpdateHud();
		PlaceFood();
	} else {
		snake.pop();
	}
}

function UpdateHud() {
	SCORE_ELEMENT.textContent = score;
	BEST_ELEMENT.textContent = best;
}

function EndGame(win) {
	gameOver = true;

	if (score > best) {
		best = score;
		localStorage.setItem("snake-best", String(best));
	}

	UpdateHud();

	OVERLAY_TITLE.textContent = win ? "Победа!" : "Игра окончена";
	FINAL_SCORE.textContent = score;
	OVERLAY.classList.remove("hidden");
}

function Reset() {
	WIDTH  = clamp(Number(WIDTH_INPUT.value)  || 21, 8, 60);
	HEIGHT = clamp(Number(HEIGHT_INPUT.value) || 21, 8, 60);
	WIDTH_INPUT.value  = WIDTH;
	HEIGHT_INPUT.value = HEIGHT;

	stepMs = clamp(Number(SPEED_INPUT.value) || 120, 20, 1000);

	const cx = Math.floor(WIDTH / 2);
	const cy = Math.floor(HEIGHT / 2);

	snake = [];
	for (let i = 0; i < 4; i++) snake.push({ x: cx - i, y: cy });
	prevSnake = snake.map(s => ({ x: s.x, y: s.y }));

	dir = { x: 1, y: 0 };
	queue = [];
	score = 0;
	gameOver = false;
	acc = 0;
	lastTime = 0;

	PlaceFood();
	UpdateHud();
	OVERLAY.classList.add("hidden");
	Resize();
}

/* ==================== Отрисовка ==================== */
function DrawEyes(cx, cy, d, cell) {
	if (cell < 10) return;

	const perpX = -d.y;
	const perpY = d.x;
	const side = cell * 0.17;
	const fwd  = cell * 0.11;
	const r    = Math.max(1.2, cell * 0.10);
	const pr   = Math.max(0.7, cell * 0.05);

	for (const s of [-1, 1]) {
		const ex = cx + perpX * side * s + d.x * fwd;
		const ey = cy + perpY * side * s + d.y * fwd;

		ctx.beginPath();
		ctx.arc(ex, ey, r, 0, Math.PI * 2);
		ctx.fillStyle = "#ffffff";
		ctx.fill();

		ctx.beginPath();
		ctx.arc(ex + d.x * pr * 0.7, ey + d.y * pr * 0.7, pr, 0, Math.PI * 2);
		ctx.fillStyle = "#10161a";
		ctx.fill();
	}
}

function Draw(t, now) {
	const W = window.innerWidth;
	const H = window.innerHeight;

	ctx.fillStyle = BG_COLOR;
	ctx.fillRect(0, 0, W, H);

	const boardW = CELL * WIDTH;
	const boardH = CELL * HEIGHT;

	/* подложка поля */
	roundRectPath(ctx, OFFSET_X - 6, OFFSET_Y - 6, boardW + 12, boardH + 12, 14);
	ctx.fillStyle = BOARD_COLOR;
	ctx.fill();
	ctx.strokeStyle = "rgba(255, 255, 255, 0.07)";
	ctx.lineWidth = 1;
	ctx.stroke();

	/* сетка */
	if (showGrid && CELL >= 9) {
		ctx.beginPath();
		for (let x = 1; x < WIDTH; x++) {
			const px = OFFSET_X + x * CELL + 0.5;
			ctx.moveTo(px, OFFSET_Y);
			ctx.lineTo(px, OFFSET_Y + boardH);
		}
		for (let y = 1; y < HEIGHT; y++) {
			const py = OFFSET_Y + y * CELL + 0.5;
			ctx.moveTo(OFFSET_X, py);
			ctx.lineTo(OFFSET_X + boardW, py);
		}
		ctx.strokeStyle = GRID_COLOR;
		ctx.lineWidth = 1;
		ctx.stroke();
	}

	/* еда */
	const pulse = 0.5 + 0.5 * Math.sin(now / 260);
	const fx = OFFSET_X + (food.x + 0.5) * CELL;
	const fy = OFFSET_Y + (food.y + 0.5) * CELL;

	ctx.save();
	ctx.shadowColor = "rgba(255, 95, 109, 0.9)";
	ctx.shadowBlur = CELL * (0.5 + 0.6 * pulse);
	ctx.fillStyle = FOOD_COLOR;
	ctx.beginPath();
	ctx.arc(fx, fy, CELL * (0.27 + 0.05 * pulse), 0, Math.PI * 2);
	ctx.fill();
	ctx.restore();

	/* змейка */
	const base = hexToRgb(snakeColor);
	const headColor = mixRgb(base, [255, 255, 255], 0.35);
	const tailColor = mixRgb(base, [8, 12, 14], 0.55);

	const gap  = Math.max(1, CELL * 0.07);
	const size = Math.max(2, CELL - gap * 2);
	const radius = Math.max(1.5, size * 0.32);
	const n = snake.length;

	for (let i = n - 1; i >= 0; i--) {
		const cur  = snake[i];
		const prev = prevSnake[i] || cur;

		let ix = prev.x;
		let iy = prev.y;

		/* «телепорт» через край — не интерполируем */
		if (Math.abs(cur.x - ix) > 1 || Math.abs(cur.y - iy) > 1) {
			ix = cur.x;
			iy = cur.y;
		}

		const px = OFFSET_X + (ix + (cur.x - ix) * t) * CELL + CELL / 2;
		const py = OFFSET_Y + (iy + (cur.y - iy) * t) * CELL + CELL / 2;

		const k = n === 1 ? 0 : i / (n - 1);
		const col = mixRgb(headColor, tailColor, k);

		if (i === 0) {
			ctx.save();
			ctx.shadowColor = `rgba(${col.join(",")}, 0.75)`;
			ctx.shadowBlur = CELL * 0.9;
		}

		ctx.fillStyle = `rgb(${col.join(",")})`;
		roundRectPath(ctx, px - size / 2, py - size / 2, size, size, radius);
		ctx.fill();

		if (i === 0) ctx.restore();
	}

	/* голова: глаза */
	const headCur  = snake[0];
	const headPrev = prevSnake[0] || headCur;

	let hix = headPrev.x;
	let hiy = headPrev.y;
	let facing = dir;

	if (Math.abs(headCur.x - hix) > 1 || Math.abs(headCur.y - hiy) > 1) {
		hix = headCur.x;
		hiy = headCur.y;
	} else if (headCur.x !== hix || headCur.y !== hiy) {
		facing = { x: headCur.x - hix, y: headCur.y - hiy };
	}

	const hx = OFFSET_X + (hix + (headCur.x - hix) * t) * CELL + CELL / 2;
	const hy = OFFSET_Y + (hiy + (headCur.y - hiy) * t) * CELL + CELL / 2;

	if (gameOver) {
		ctx.globalAlpha = 0.85;
		DrawEyes(hx, hy, facing, CELL);
		ctx.globalAlpha = 1;
	} else {
		DrawEyes(hx, hy, facing, CELL);
	}
}

/* ==================== Игровой цикл ==================== */
function Loop(now) {
	if (!lastTime) lastTime = now;

	let dt = now - lastTime;
	lastTime = now;
	if (dt > 200) dt = 200;

	if (!gameOver) {
		acc += dt;
		while (acc >= stepMs && !gameOver) {
			acc -= stepMs;
			Step();
		}
		if (gameOver) acc = 0;
	}

	const t = gameOver ? 1 : Math.min(acc / stepMs, 1);
	Draw(t, now);
	requestAnimationFrame(Loop);
}

/* ==================== Управление ==================== */
const KEY_DIRS = {
	ArrowUp:    { x: 0,  y: -1 },
	ArrowDown:  { x: 0,  y: 1  },
	ArrowLeft:  { x: -1, y: 0  },
	ArrowRight: { x: 1,  y: 0  },
	KeyW:       { x: 0,  y: -1 },
	KeyS:       { x: 0,  y: 1  },
	KeyA:       { x: -1, y: 0  },
	KeyD:       { x: 1,  y: 0  }
};

window.addEventListener("keydown", function (event) {
	if (event.code === "Space" || event.code === "Enter") {
		event.preventDefault();
		if (gameOver) Reset();
		return;
	}

	const d = KEY_DIRS[event.code];
	if (!d) return;

	event.preventDefault();
	QueueDir(d);
});

/* свайпы */
let touchStart = null;

canvas.addEventListener("touchstart", function (event) {
	const t = event.changedTouches[0];
	touchStart = { x: t.clientX, y: t.clientY };
}, { passive: true });

canvas.addEventListener("touchend", function (event) {
	if (!touchStart) return;

	const t = event.changedTouches[0];
	const dx = t.clientX - touchStart.x;
	const dy = t.clientY - touchStart.y;
	touchStart = null;

	if (Math.hypot(dx, dy) < 24) return;

	if (Math.abs(dx) > Math.abs(dy)) {
		QueueDir({ x: Math.sign(dx), y: 0 });
	} else {
		QueueDir({ x: 0, y: Math.sign(dy) });
	}
}, { passive: true });

/* ==================== Интерфейс ==================== */
SPEED_INPUT.addEventListener("input", function () {
	stepMs = clamp(Number(this.value) || 120, 20, 1000);
});

WIDTH_INPUT.addEventListener("change", Reset);
HEIGHT_INPUT.addEventListener("change", Reset);

COLOR_INPUT.addEventListener("input", function () {
	snakeColor = this.value;
});

GRID_SHOW_INPUT.addEventListener("change", function () {
	showGrid = this.checked;
});

WRAP_INPUT.addEventListener("change", function () {
	wrapWalls = this.checked;
});

RESTART_BUTTON.addEventListener("click", Reset);
AGAIN_BUTTON.addEventListener("click", Reset);

window.addEventListener("resize", Resize);

/* ==================== Старт ==================== */
Reset();
requestAnimationFrame(Loop);