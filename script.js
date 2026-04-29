// === CONSTANTS ===
const COLORS = {
    bg: '#020208',
    player: '#00f0ff',
    playerGlow: 'rgba(0, 240, 255, 0.3)',
    bullet: '#00ff88',
    enemy: '#ff2266',
    enemyGlow: 'rgba(255, 34, 102, 0.4)',
    enemyBullet: '#ff6600',
    particle: '#ffffff',
    powerup: '#ffcc00',
    shield: '#8050ff'
};

const EPS = 0.01;

// === CANVAS SETUP ===
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

let W, H;
function resize() {
    W = canvas.width = window.innerWidth;
    H = canvas.height = window.innerHeight;
}
resize();
window.addEventListener('resize', resize);

// === GAME STATE ===
let gameState = 'menu'; // menu, playing, gameover
let score = 0;
let highScore = 0;
let wave = 1;
let kills = 0;
let lastTime = 0;
let waveTimer = 0;
let spawnTimer = 0;

// Load high score
try {
    highScore = parseInt(localStorage.getItem('neonVoidHighScore') || '0');
} catch (e) { highScore = 0; }
document.getElementById('highScoreDisplay').textContent = highScore;

// === PLAYER ===
const player = {
    x: 0, y: 0,
    width: 40, height: 50,
    speed: 8,
    health: 100,
    maxHealth: 100,
    fireRate: 150,
    lastShot: 0,
    powerLevel: 1,
    shieldActive: false,
    shieldTimer: 0,
    invincible: false,
    invincibleTimer: 0
};

// === ENTITIES ===
let bullets = [];
let enemies = [];
let enemyBullets = [];
let particles = [];
let powerups = [];
let stars = [];

// Initialize stars
function initStars() {
    stars = [];
    for (let i = 0; i < 150; i++) {
        stars.push({
            x: Math.random() * W,
            y: Math.random() * H,
            size: Math.random() * 2 + 0.5,
            speed: Math.random() * 2 + 0.5,
            brightness: Math.random()
        });
    }
}
initStars();

// === INPUT ===
const mouse = { x: W / 2, y: H - 100 };

function handleMove(x, y) {
    mouse.x = x;
    mouse.y = y;
}

canvas.addEventListener('mousemove', e => handleMove(e.clientX, e.clientY));
canvas.addEventListener('touchmove', e => {
    e.preventDefault();
    handleMove(e.touches[0].clientX, e.touches[0].clientY);
}, { passive: false });
canvas.addEventListener('touchstart', e => {
    e.preventDefault();
    handleMove(e.touches[0].clientX, e.touches[0].clientY);
}, { passive: false });

// === CLASSES ===
class Bullet {
    constructor(x, y, vx, vy, color = COLORS.bullet, damage = 10) {
        this.x = x;
        this.y = y;
        this.vx = vx;
        this.vy = vy;
        this.width = 4;
        this.height = 16;
        this.color = color;
        this.damage = damage;
        this.alive = true;
    }

    update() {
        this.x += this.vx;
        this.y += this.vy;
        if (this.y < -20 || this.y > H + 20 || this.x < -20 || this.x > W + 20) {
            this.alive = false;
        }
    }

    draw() {
        ctx.save();
        ctx.fillStyle = this.color;
        ctx.shadowColor = this.color;
        ctx.shadowBlur = 15;
        ctx.fillRect(this.x - this.width / 2, this.y - this.height / 2, this.width, this.height);
        ctx.restore();
    }
}

class Enemy {
    constructor(type = 'basic') {
        this.type = type;
        this.x = Math.random() * (W - 100) + 50;
        this.y = -50;
        this.alive = true;
        this.phase = Math.random() * Math.PI * 2;

        if (type === 'basic') {
            this.width = 36;
            this.height = 36;
            this.health = 20;
            this.speed = 2 + wave * 0.2;
            this.points = 100;
            this.color = '#ff3366';
        } else if (type === 'tank') {
            this.width = 50;
            this.height = 50;
            this.health = 60;
            this.speed = 1.5 + wave * 0.1;
            this.points = 250;
            this.color = '#aa2255';
        } else if (type === 'fast') {
            this.width = 28;
            this.height = 28;
            this.health = 10;
            this.speed = 4 + wave * 0.3;
            this.points = 150;
            this.color = '#ff6688';
        } else if (type === 'shooter') {
            this.width = 40;
            this.height = 40;
            this.health = 30;
            this.speed = 1.8;
            this.points = 200;
            this.color = '#cc4466';
            this.lastShot = 0;
            this.fireRate = 2000;
        }
    }

    update(dt) {
        this.phase += dt * 0.003;
        this.y += this.speed;

        if (this.type === 'fast') {
            this.x += Math.sin(this.phase * 3) * 3;
        } else if (this.type === 'basic') {
            this.x += Math.sin(this.phase) * 1.5;
        }

        // Shooter enemy fires
        if (this.type === 'shooter' && player.health > 0) {
            const now = Date.now();
            if (now - this.lastShot > this.fireRate) {
                this.lastShot = now;
                const angle = Math.atan2(player.y - this.y, player.x - this.x);
                enemyBullets.push(new Bullet(
                    this.x, this.y + this.height / 2,
                    Math.cos(angle) * 5,
                    Math.sin(angle) * 5,
                    COLORS.enemyBullet, 15
                ));
            }
        }

        if (this.y > H + 60) {
            this.alive = false;
        }
    }

    draw() {
        ctx.save();
        ctx.translate(this.x, this.y);

        // Glow
        const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, Math.max(EPS, this.width));
        gradient.addColorStop(0, this.color);
        gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.arc(0, 0, this.width, 0, Math.PI * 2);
        ctx.fill();

        // Shape
        ctx.fillStyle = this.color;
        ctx.shadowColor = this.color;
        ctx.shadowBlur = 20;
        ctx.beginPath();
        const sides = this.type === 'tank' ? 6 : this.type === 'fast' ? 3 : 4;
        const r = this.width / 2;
        for (let i = 0; i < sides; i++) {
            const angle = (i / sides) * Math.PI * 2 - Math.PI / 2;
            const px = Math.cos(angle) * r;
            const py = Math.sin(angle) * r;
            i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();

        ctx.restore();
    }

    takeDamage(dmg) {
        this.health -= dmg;
        if (this.health <= 0) {
            this.alive = false;
            return true;
        }
        return false;
    }
}

class Particle {
    constructor(x, y, color, count = 1) {
        for (let i = 0; i < count; i++) {
            particles.push({
                x: x,
                y: y,
                vx: (Math.random() - 0.5) * 8,
                vy: (Math.random() - 0.5) * 8,
                size: Math.random() * 4 + 2,
                color: color,
                alpha: 1,
                decay: 0.02 + Math.random() * 0.02
            });
        }
    }

    static update() {
        for (let i = particles.length - 1; i >= 0; i--) {
            const p = particles[i];
            p.x += p.vx;
            p.y += p.vy;
            p.alpha -= p.decay;
            if (p.alpha <= 0) particles.splice(i, 1);
        }
    }

    static draw() {
        particles.forEach(p => {
            ctx.save();
            ctx.globalAlpha = p.alpha;
            ctx.fillStyle = p.color;
            ctx.shadowColor = p.color;
            ctx.shadowBlur = 10;
            ctx.beginPath();
            ctx.arc(p.x, p.y, Math.max(EPS, p.size), 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        });
    }
}

class Powerup {
    constructor(x, y, type) {
        this.x = x;
        this.y = y;
        this.type = type; // 'health', 'power', 'shield'
        this.size = 20;
        this.speed = 2;
        this.phase = 0;
        this.alive = true;
    }

    update() {
        this.y += this.speed;
        this.phase += 0.1;
        if (this.y > H + 50) this.alive = false;
    }

    draw() {
        ctx.save();
        ctx.translate(this.x, this.y);
        
        const color = this.type === 'health' ? '#00ff88' : 
                      this.type === 'shield' ? '#8050ff' : COLORS.powerup;
        
        // Glow
        ctx.fillStyle = color;
        ctx.shadowColor = color;
        ctx.shadowBlur = 20;
        
        // Rotating effect
        ctx.rotate(this.phase);
        
        ctx.beginPath();
        for (let i = 0; i < 4; i++) {
            const angle = (i / 4) * Math.PI * 2;
            ctx.lineTo(Math.cos(angle) * this.size, Math.sin(angle) * this.size);
        }
        ctx.closePath();
        ctx.fill();
        
        // Inner symbol
        ctx.fillStyle = '#ffffff';
        ctx.font = '12px Orbitron'; /* Fallback font added */
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(this.type === 'health' ? '+' : this.type === 'shield' ? 'S' : 'P', 0, 0);
        
        ctx.restore();
    }
}

// === GAME FUNCTIONS ===
function startGame() {
    gameState = 'playing';
    score = 0;
    wave = 1;
    kills = 0;
    waveTimer = 0;
    spawnTimer = 0;
    
    player.x = W / 2;
    player.y = H - 100;
    player.health = 100;
    player.powerLevel = 1;
    player.shieldActive = false;
    player.invincible = false;
    
    bullets = [];
    enemies = [];
    enemyBullets = [];
    particles = [];
    powerups = [];
    
    document.getElementById('startOverlay').classList.add('hidden');
    document.getElementById('gameOverOverlay').classList.add('hidden');
    
    lastTime = performance.now();
    requestAnimationFrame(gameLoop);
}

function endGame() {
    gameState = 'gameover';
    
    if (score > highScore) {
        highScore = score;
        try { localStorage.setItem('neonVoidHighScore', highScore); } catch(e) {}
    }
    
    document.getElementById('finalScore').textContent = score;
    document.getElementById('finalWave').textContent = wave;
    document.getElementById('finalKills').textContent = kills;
    document.getElementById('highScoreDisplay').textContent = highScore;
    document.getElementById('gameOverOverlay').classList.remove('hidden');
}

function spawnEnemy() {
    const roll = Math.random();
    let type = 'basic';
    
    if (wave >= 3 && roll > 0.85) type = 'shooter';
    else if (wave >= 2 && roll > 0.7) type = 'tank';
    else if (roll > 0.5) type = 'fast';
    
    enemies.push(new Enemy(type));
}

function playerShoot() {
    const now = Date.now();
    const fireRate = player.fireRate / player.powerLevel;
    
    if (now - player.lastShot > fireRate) {
        player.lastShot = now;
        
        const baseX = player.x;
        const baseY = player.y - player.height / 2;
        
        if (player.powerLevel >= 3) {
            bullets.push(new Bullet(baseX, baseY, -2, -12));
            bullets.push(new Bullet(baseX, baseY, 0, -14));
            bullets.push(new Bullet(baseX, baseY, 2, -12));
        } else if (player.powerLevel >= 2) {
            bullets.push(new Bullet(baseX - 8, baseY, 0, -13));
            bullets.push(new Bullet(baseX + 8, baseY, 0, -13));
        } else {
            bullets.push(new Bullet(baseX, baseY, 0, -14));
        }
    }
}

function checkCollisions() {
    // Player bullets vs enemies
    for (let i = bullets.length - 1; i >= 0; i--) {
        const b = bullets[i];
        for (let j = enemies.length - 1; j >= 0; j--) {
            const e = enemies[j];
            if (Math.abs(b.x - e.x) < e.width / 2 && Math.abs(b.y - e.y) < e.height / 2) {
                b.alive = false;
                if (e.takeDamage(b.damage)) {
                    score += e.points;
                    kills++;
                    new Particle(e.x, e.y, e.color, 15);
                    
                    // Powerup drop chance
                    if (Math.random() < 0.15) {
                        const types = ['health', 'power', 'shield'];
                        powerups.push(new Powerup(e.x, e.y, types[Math.floor(Math.random() * types.length)]));
                    }
                } else {
                    new Particle(b.x, b.y, b.color, 3);
                }
                break;
            }
        }
    }
    
    bullets = bullets.filter(b => b.alive);
    enemies = enemies.filter(e => e.alive);
    
    // Enemy bullets vs player
    if (!player.invincible) {
        for (let i = enemyBullets.length - 1; i >= 0; i--) {
            const b = enemyBullets[i];
            if (Math.abs(b.x - player.x) < player.width / 2 && 
                Math.abs(b.y - player.y) < player.height / 2) {
                b.alive = false;
                
                if (player.shieldActive) {
                    player.shieldActive = false;
                    new Particle(player.x, player.y, COLORS.shield, 20);
                } else {
                    player.health -= b.damage;
                    player.invincible = true;
                    player.invincibleTimer = 1000;
                    new Particle(player.x, player.y, COLORS.danger, 10);
                }
            }
        }
    }
    
    enemyBullets = enemyBullets.filter(b => b.alive);
    
    // Enemies vs player
    if (!player.invincible) {
        for (const e of enemies) {
            if (Math.abs(e.x - player.x) < (e.width + player.width) / 2 && 
                Math.abs(e.y - player.y) < (e.height + player.height) / 2) {
                if (player.shieldActive) {
                    player.shieldActive = false;
                    e.alive = false;
                    new Particle(player.x, player.y, COLORS.shield, 20);
                } else {
                    player.health -= 30;
                    player.invincible = true;
                    player.invincibleTimer = 1000;
                    e.alive = false;
                    new Particle(e.x, e.y, e.color, 15);
                }
            }
        }
        enemies = enemies.filter(e => e.alive);
    }
    
    // Powerups vs player
    for (let i = powerups.length - 1; i >= 0; i--) {
        const p = powerups[i];
        if (Math.abs(p.x - player.x) < player.width && Math.abs(p.y - player.y) < player.height) {
            p.alive = false;
            new Particle(p.x, p.y, p.type === 'health' ? '#00ff88' : p.type === 'shield' ? '#8050ff' : COLORS.powerup, 10);
            
            if (p.type === 'health') {
                player.health = Math.min(player.maxHealth, player.health + 30);
            } else if (p.type === 'power') {
                player.powerLevel = Math.min(3, player.powerLevel + 0.5);
            } else if (p.type === 'shield') {
                player.shieldActive = true;
                player.shieldTimer = 10000;
            }
        }
    }
    powerups = powerups.filter(p => p.alive);
}

// === DRAW FUNCTIONS ===
function drawBackground() {
    ctx.fillStyle = COLORS.bg;
    ctx.fillRect(0, 0, W, H);
    
    // Stars
    stars.forEach(s => {
        s.y += s.speed;
        if (s.y > H) {
            s.y = 0;
            s.x = Math.random() * W;
        }
        
        ctx.fillStyle = `rgba(255, 255, 255, ${0.3 + s.brightness * 0.5})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, Math.max(EPS, s.size), 0, Math.PI * 2);
        ctx.fill();
    });
}

function drawPlayer() {
    if (player.health <= 0) return;
    
    ctx.save();
    ctx.translate(player.x, player.y);
    
    // Flicker when invincible
    if (player.invincible && Math.floor(Date.now() / 50) % 2 === 0) {
        ctx.globalAlpha = 0.4;
    }
    
    // Shield
    if (player.shieldActive) {
        ctx.strokeStyle = COLORS.shield;
        ctx.lineWidth = 3;
        ctx.shadowColor = COLORS.shield;
        ctx.shadowBlur = 20;
        ctx.beginPath();
        ctx.arc(0, 0, player.width, 0, Math.PI * 2);
        ctx.stroke();
    }
    
    // Engine glow
    ctx.fillStyle = COLORS.playerGlow;
    ctx.beginPath();
    ctx.ellipse(0, player.height / 2 + 10, 15, 25 + Math.random() * 5, 0, 0, Math.PI * 2);
    ctx.fill();
    
    // Ship body
    ctx.fillStyle = COLORS.player;
    ctx.shadowColor = COLORS.player;
    ctx.shadowBlur = 20;
    
    ctx.beginPath();
    ctx.moveTo(0, -player.height / 2);
    ctx.lineTo(-player.width / 2, player.height / 2);
    ctx.lineTo(-player.width / 4, player.height / 3);
    ctx.lineTo(0, player.height / 2);
    ctx.lineTo(player.width / 4, player.height / 3);
    ctx.lineTo(player.width / 2, player.height / 2);
    ctx.closePath();
    ctx.fill();
    
    // Cockpit
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(0, -5, 5, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    
    ctx.restore();
}

function updateHUD() {
    document.getElementById('scoreDisplay').textContent = score;
    document.getElementById('waveDisplay').textContent = `Wave ${wave}`;
    document.getElementById('healthFill').style.width = `${player.health}%`;
}

// === MAIN GAME LOOP ===
function gameLoop(timestamp) {
    if (gameState !== 'playing') return;
    
    const dt = Math.min(32, timestamp - lastTime);
    lastTime = timestamp;
    
    // Update player position (smooth follow)
    player.x += (mouse.x - player.x) * 0.15;
    player.y += (mouse.y - player.y) * 0.1;
    
    // Clamp player position
    player.x = Math.max(player.width / 2, Math.min(W - player.width / 2, player.x));
    player.y = Math.max(player.height / 2, Math.min(H - player.height / 2, player.y));
    
    // Update timers
    if (player.invincible) {
        player.invincibleTimer -= dt;
        if (player.invincibleTimer <= 0) player.invincible = false;
    }
    if (player.shieldActive) {
        player.shieldTimer -= dt;
        if (player.shieldTimer <= 0) player.shieldActive = false;
    }
    
    // Auto-fire
    playerShoot();
    
    // Spawn enemies
    spawnTimer += dt;
    const spawnRate = Math.max(500, 2000 - wave * 150);
    if (spawnTimer > spawnRate) {
        spawnTimer = 0;
        const count = Math.min(3, 1 + Math.floor(wave / 3));
        for (let i = 0; i < count; i++) {
            setTimeout(() => spawnEnemy(), i * 200);
        }
    }
    
    // Wave progression
    waveTimer += dt;
    if (waveTimer > 20000) {
        waveTimer = 0;
        wave++;
    }
    
    // Update entities
    bullets.forEach(b => b.update());
    enemies.forEach(e => e.update(dt));
    enemyBullets.forEach(b => b.update());
    powerups.forEach(p => p.update());
    Particle.update();
    
    // Check collisions
    checkCollisions();
    
    // Check death
    if (player.health <= 0) {
        endGame();
        return;
    }
    
    // Draw
    drawBackground();
    
    bullets.forEach(b => b.draw());
    enemyBullets.forEach(b => b.draw());
    enemies.forEach(e => e.draw());
    powerups.forEach(p => p.draw());
    Particle.draw();
    drawPlayer();
    
    updateHUD();
    
    requestAnimationFrame(gameLoop);
}

// === EVENT LISTENERS ===
document.getElementById('startBtn').addEventListener('click', startGame);
document.getElementById('restartBtn').addEventListener('click', startGame);

// Initial draw
drawBackground();