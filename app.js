const canvas = document.getElementById("cellCanvas");

if (!canvas) {
	console.error("Canvas with id 'cellCanvas' not found.");
	throw new Error("Canvas not found");
}
const ctx = canvas.getContext("2d");

// Hi-DPI support
const dpr = window.devicePixelRatio || 1;
function resizeCanvas() {
	canvas.width = Math.floor(canvas.clientWidth * dpr);
	canvas.height = Math.floor(canvas.clientHeight * dpr);
	// draw scale so subsequent draws use CSS pixels
	ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener("resize", resizeCanvas, { passive: true });
resizeCanvas();

// simulation params
const cells = [];
const SPLIT_COOLDOWN = 200; // ms
const MAX_CELLS = 400;
const MIN_SPEED = 0.6;
const MAX_SPEED = 1.2;
const MIN_RADIUS = 10;
const MAX_RADIUS = 28;
const DAMP = 0.18; // velocity damping on collision

// helpers
function randFloat(min, max) {
	return Math.random() * (max - min) + min;
}
function randVel() {
	const speed = randFloat(MIN_SPEED, MAX_SPEED);
	return (Math.random() < 0.5 ? -1 : 1) * speed;
}

// create state object for a new virus
function createState(posX, posY, velocityX, velocityY, radius) {
	const r = radius ?? randFloat(MIN_RADIUS, MAX_RADIUS);
	const px = posX ?? randFloat(r, canvas.clientWidth - r);
	const py = posY ?? randFloat(r, canvas.clientHeight - r);
	const vx = velocityX ?? randVel();
	const vy = velocityY ?? randVel();

	const state = { posX: px, posY: py, velocityX: vx, velocityY: vy, radius: r, lastSplit: 0 };
	cells.push(state);
	return state;
}

function createCell({ posX = null, posY = null, velocityX = null, velocityY = null, radius = null } = {}) {
	if (cells.length >= MAX_CELLS) return null;
	return createState(posX, posY, velocityX, velocityY, radius);
}

function splitCell(state) {
	if (cells.length >= MAX_CELLS) return;
	const now = Date.now();
	if (now - state.lastSplit < SPLIT_COOLDOWN) return;
	state.lastSplit = now;

	// nudge original to avoid perfect overlap
	state.posX += (Math.random() - 0.5) * 8;
	state.posY += (Math.random() - 0.5) * 8;

	const offset = 10 + Math.random() * 20;
	const angle = Math.random() * Math.PI * 2;
	const posX = state.posX + Math.cos(angle) * offset;
	const posY = state.posY + Math.sin(angle) * offset;

	const velocityX = -state.velocityX + (Math.random() - 0.5);
	const velocityY = -state.velocityY + (Math.random() - 0.5);

	// child radius slightly smaller or similar
	const newRadius = Math.max(MIN_RADIUS, state.radius * randFloat(0.8, 1.25));
	const child = createState(posX, posY, velocityX, velocityY, newRadius);
	child.lastSplit = now;
}

// physics and rendering
function animate() {
	const width = canvas.clientWidth;
	const height = canvas.clientHeight;

	// update positions & wall bounces
	for (const v of cells) {
		v.posX += v.velocityX;
		v.posY += v.velocityY;

		// wall collisions (account for radius)
		if (v.posX + v.radius > width) {
			v.posX = width - v.radius;
			v.velocityX = -Math.abs(v.velocityX);
		} else if (v.posX - v.radius < 0) {
			v.posX = v.radius;
			v.velocityX = Math.abs(v.velocityX);
		}

		if (v.posY + v.radius > height) {
			v.posY = height - v.radius;
			v.velocityY = -Math.abs(v.velocityY);
		} else if (v.posY - v.radius < 0) {
			v.posY = v.radius;
			v.velocityY = Math.abs(v.velocityY);
		}
	}

	// collision detection & response + splitting
	const now = Date.now();
	for (let i = 0; i < cells.length; i++) {
		for (let j = i + 1; j < cells.length; j++) {
			const a = cells[i];
			const b = cells[j];

			// broad-phase skip
			if (Math.abs(a.posX - b.posX) > a.radius + b.radius + 20 || Math.abs(a.posY - b.posY) > a.radius + b.radius + 1200) continue;

			const dx = b.posX - a.posX;
			const dy = b.posY - a.posY;
			const dist = Math.hypot(dx, dy) || 1;
			const minDist = a.radius + b.radius;

			if (dist < minDist) {
				// normal
				const nx = dx / dist;
				const ny = dy / dist;

				// separate to avoid sticking
				const separation = minDist - dist + 0.5;
				a.posX -= nx * separation * 0.5;
				a.posY -= ny * separation * 0.5;
				b.posX += nx * separation * 0.5;
				b.posY += ny * separation * 0.5;

				// reflect velocities about normal
				const reflect = (vx, vy, nx, ny) => {
					const dot = vx * nx + vy * ny;
					return {
						x: vx - 2 * dot * nx,
						y: vy - 2 * dot * ny,
					};
				};

				const aRef = reflect(a.velocityX, a.velocityY, nx, ny);
				const bRef = reflect(b.velocityX, b.velocityY, nx, ny);

				a.velocityX = aRef.x * DAMP + (Math.random() - 0.5) * 0.2;
				a.velocityY = aRef.y * DAMP + (Math.random() - 0.5) * 0.2;
				b.velocityX = bRef.x * DAMP + (Math.random() - 0.5) * 0.2;
				b.velocityY = bRef.y * DAMP + (Math.random() - 0.5) * 0.2;

				// split on collision respecting cooldowns
				if (now - a.lastSplit >= SPLIT_COOLDOWN) splitCell(a);
				if (now - b.lastSplit >= SPLIT_COOLDOWN) splitCell(b);
			}
		}
	}

	// draw
	ctx.clearRect(0, 0, canvas.clientWidth, canvas.clientHeight);
	for (const v of cells) {
		ctx.beginPath();
		ctx.fillStyle = "#b92b00ff";
		ctx.strokeStyle = "#00000066";
		ctx.lineWidth = 5;
		ctx.arc(v.posX, v.posY, v.radius, 0, Math.PI * 2);
		ctx.fill();
		ctx.stroke();
	}

	requestAnimationFrame(animate);
}

// click to add at cursor relative to canvas
canvas.addEventListener("click", (e) => {
	const rect = canvas.getBoundingClientRect();
	const x = e.clientX - rect.left;
	const y = e.clientY - rect.top;
	createCell({ posX: x, posY: y });
});

// optional: seed a few cells to start
for (let i = 0; i < 2 && cells.length < MAX_CELLS; i++) {
	createCell();
}

requestAnimationFrame(animate);
