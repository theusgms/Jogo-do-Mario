// Inicializa o canvas e o contexto 2D
const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');

canvas.width = 1024;
canvas.height = 576;

// Constantes do jogo
const gravity = 0.5;
const TOTAL_LEVELS = 3;

// Variáveis de estado do jogo
let player;
let platforms = [];
let enemies = [];
let coins = [];
let powerUpBlocks = []; // Array para os novos blocos
let clouds = [];
let hills = [];
let bats = [];
let boss;
let goal;
let keys = {
    right: { pressed: false },
    left: { pressed: false }
};
let scrollOffset = 0;
let currentLevel = 1;
let score = 0;
let isGameActive = false;
let animationFrameId = 0;
let bossFightStarted = false;

// Elemento do DOM para o cronómetro
const powerUpTimerDisplay = document.getElementById('power-up-timer');

// --- Efeitos Sonoros com Tone.js ---
const jumpSound = () => new Tone.Synth({ oscillator: { type: "square" } }).toDestination().triggerAttackRelease("C5", "16n");
const coinSound = () => new Tone.Synth({ oscillator: { type: "triangle" } }).toDestination().triggerAttackRelease("E6", "16n");
const powerUpSound = () => new Tone.Synth({ oscillator: { type: "sawtooth" } }).toDestination().triggerAttackRelease("G5", "8n");
const enemyStompSound = () => new Tone.MembraneSynth().toDestination().triggerAttackRelease("G2", "8n");
const bossHitSound = () => new Tone.MembraneSynth({pitchDecay : 0.1, octaves : 5}).toDestination().triggerAttackRelease("C3", "4n");
const fireballSound = () => new Tone.NoiseSynth({noise: {type: 'pink'}, envelope: {attack: 0.01, decay: 0.1, sustain: 0}}).toDestination().triggerAttackRelease("8n");
const hurtSound = () => new Tone.NoiseSynth({ noise: { type: 'brown' }, envelope: { attack: 0.005, decay: 0.1, sustain: 0 } }).toDestination().triggerAttackRelease("8n");
const levelCompleteSound = () => {
    const synth = new Tone.PolySynth(Tone.Synth, { oscillator: { type: "fmsquare" }, volume: -5 }).toDestination();
    const now = Tone.now();
    synth.triggerAttackRelease(["C4", "E4", "G4"], "8n", now);
    synth.triggerAttackRelease(["G4", "B4", "D5"], "8n", now + 0.2);
    synth.triggerAttackRelease(["C5", "E5", "G5"], "4n", now + 0.4);
};

// --- Classes do Jogo ---

class SceneryObject {
    constructor({ x, y, speed, color, segments }) {
        this.position = { x, y };
        this.speed = speed;
        this.color = color;
        this.segments = segments;
    }
    draw() {
        ctx.fillStyle = this.color;
        ctx.beginPath();
        ctx.moveTo(this.position.x, this.position.y);
        this.segments.forEach(seg => {
            ctx.quadraticCurveTo(this.position.x + seg.cpX, this.position.y + seg.cpY, this.position.x + seg.endX, this.position.y);
        });
        const lastSegment = this.segments[this.segments.length - 1];
        const endX = lastSegment ? lastSegment.endX : 0;
        ctx.lineTo(this.position.x + endX, canvas.height);
        ctx.lineTo(this.position.x, canvas.height);
        ctx.closePath();
        ctx.fill();
    }
}

class Cloud {
    constructor({ x, y, speed }) {
        this.position = { x, y };
        this.speed = speed;
        this.radius1 = Math.random() * 10 + 20;
        this.radius2 = Math.random() * 15 + 25;
        this.radius3 = Math.random() * 10 + 20;
        this.width = this.radius1 + this.radius2 + this.radius3;
    }
    draw() {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
        ctx.beginPath();
        ctx.arc(this.position.x, this.position.y, this.radius2, 0, Math.PI * 2);
        ctx.arc(this.position.x - this.radius2 * 0.7, this.position.y, this.radius1, 0, Math.PI * 2);
        ctx.arc(this.position.x + this.radius2 * 0.7, this.position.y, this.radius3, 0, Math.PI * 2);
        ctx.closePath();
        ctx.fill();
    }
    update() {
        this.position.x -= this.speed;
        if (this.position.x + this.width < 0) {
            this.position.x = canvas.width + this.radius2;
            this.position.y = Math.random() * (canvas.height / 2);
        }
    }
}

class Player {
    constructor() {
        this.position = { x: 100, y: 100 };
        this.velocity = { x: 0, y: 0 };
        this.width = 48;
        this.height = 48;
        this.onGround = false;
        this.isDying = false; // Estado para a animação de morte

        this.images = {
            idle: new Image(),
            jump: new Image(),
            run: [new Image(), new Image(), new Image(), new Image()],
            gameOver: new Image() // Imagem para a animação de morte
        };
        
        this.images.idle.src = 'img/mario/mario_andando3.png';
        this.images.jump.src = 'img/mario/mario_andando5.png';
        this.images.run[0].src = 'img/mario/mario_andando1.png';
        this.images.run[1].src = 'img/mario/mario_andando2.png';
        this.images.run[2].src = 'img/mario/mario_andando4.png';
        this.images.run[3].src = 'img/mario/mario_andando5.png';
        this.images.gameOver.src = 'img/mario/game_over.png';
        
        this.currentImage = this.images.idle;
        this.currentFrame = 0;
        this.frameTimer = 0;
        this.frameInterval = 8;
        this.facingLeft = false;

        this.hasDoubleJump = false;
        this.jumpsMade = 0;
        this.powerUpInterval = null;
    }

    draw() {
        ctx.save();
        if (this.facingLeft && !this.isDying) {
            ctx.scale(-1, 1);
            ctx.translate(-this.position.x - this.width, this.position.y);
        } else {
            ctx.translate(this.position.x, this.position.y);
        }
        
        const originalFilter = ctx.filter;
        if (this.hasDoubleJump) {
             ctx.filter = 'hue-rotate(180deg) brightness(1.2)';
        }

        if (this.currentImage && this.currentImage.complete && this.currentImage.naturalHeight !== 0) {
            ctx.drawImage(this.currentImage, 0, 0, this.width, this.height);
        } else {
            ctx.fillStyle = this.hasDoubleJump ? '#3498db' : '#d9534f';
            ctx.fillRect(0, 0, this.width, this.height);
        }
        
        ctx.filter = originalFilter;
        ctx.restore();
    }

    update() {
        if (this.isDying) {
            this.position.y += this.velocity.y;
            this.velocity.y += gravity;
            return;
        }

        this.position.x += this.velocity.x;
        this.position.y += this.velocity.y;
        this.velocity.y += gravity;

        if (this.velocity.x > 0) this.facingLeft = false;
        else if (this.velocity.x < 0) this.facingLeft = true;
        
        const isRunning = this.velocity.x !== 0 && this.onGround;

        if (!this.onGround) {
            this.currentImage = this.images.jump;
        } else if (isRunning) {
            this.frameTimer++;
            if (this.frameTimer >= this.frameInterval) {
                this.frameTimer = 0;
                this.currentFrame = (this.currentFrame + 1) % this.images.run.length;
            }
            this.currentImage = this.images.run[this.currentFrame];
        } else {
            this.currentImage = this.images.idle;
            this.currentFrame = 0;
        }
    }

    activateDoubleJump() {
        this.hasDoubleJump = true;
        powerUpSound();
        let timeLeft = 5;

        if (this.powerUpInterval) clearInterval(this.powerUpInterval);

        powerUpTimerDisplay.style.display = 'block';
        powerUpTimerDisplay.innerText = `Pulo Duplo: ${timeLeft}s`;

        this.powerUpInterval = setInterval(() => {
            timeLeft--;
            powerUpTimerDisplay.innerText = `Pulo Duplo: ${timeLeft}s`;
            if (timeLeft <= 0) {
                clearInterval(this.powerUpInterval);
                this.hasDoubleJump = false;
                powerUpTimerDisplay.style.display = 'none';
            }
        }, 1000);
    }
}

class Platform {
    constructor({ x, y, width = 200, height = 20, theme = 'grass' }) {
        this.position = { x, y };
        this.width = width;
        this.height = height;
        this.theme = theme;
    }
    draw() {
        if (this.theme === 'grass') {
            ctx.fillStyle = '#8B4513';
            ctx.fillRect(this.position.x, this.position.y, this.width, this.height);
            ctx.fillStyle = '#228B22';
            ctx.fillRect(this.position.x, this.position.y, this.width, 5);
            ctx.strokeStyle = '#A0522D';
            ctx.lineWidth = 1;
            for(let i = 10; i < this.height; i+=10) {
                ctx.beginPath();
                ctx.moveTo(this.position.x, this.position.y + i);
                ctx.lineTo(this.position.x + this.width, this.position.y + i);
                ctx.stroke();
            }
        } else if (this.theme === 'castle') {
            ctx.fillStyle = '#696969';
            ctx.fillRect(this.position.x, this.position.y, this.width, this.height);
            ctx.strokeStyle = '#808080';
            ctx.lineWidth = 2;
            for (let i = 0; i < this.width; i += 40) {
                ctx.beginPath();
                ctx.moveTo(this.position.x + i, this.position.y);
                ctx.lineTo(this.position.x + i, this.position.y + this.height);
                ctx.stroke();
            }
            for (let i = 0; i < this.height; i += 20) {
                ctx.beginPath();
                ctx.moveTo(this.position.x, this.position.y + i);
                ctx.lineTo(this.position.x + this.width, this.position.y + i);
                ctx.stroke();
            }
        }
    }
}

class PowerUpBlock {
    constructor({ x, y }) {
        this.position = { x, y };
        this.width = 40;
        this.height = 40;
        this.active = true;
    }
    draw() {
        ctx.fillStyle = this.active ? '#f7b42c' : '#a9a9a9';
        ctx.fillRect(this.position.x, this.position.y, this.width, this.height);
        if(this.active) {
            ctx.fillStyle = 'white';
            ctx.font = '24px "Press Start 2P"';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('?', this.position.x + this.width / 2, this.position.y + this.height / 2 + 2);
        }
    }
}

class Enemy {
    constructor({ x, y }) {
        this.position = { x, y };
        this.velocity = { x: -1, y: 0 };
        this.width = 40;
        this.height = 40;
        this.originalX = x;
        this.walkDistance = 100;
        
        this.images = [new Image(), new Image(), new Image(), new Image()];
        this.images[0].src = 'img/inimigo/inimigo_andando1.png';
        this.images[1].src = 'img/inimigo/inimigo_andando2.png';
        this.images[2].src = 'img/inimigo/inimigo_andando3.png';
        this.images[3].src = 'img/inimigo/inimigo_andando3.png';

        this.currentFrame = 0;
        this.frameTimer = 0;
        this.frameInterval = 10;
        this.facingLeft = true;
    }
    draw() {
        const currentImage = this.images[this.currentFrame];

        ctx.save();
        if (this.facingLeft) {
            ctx.scale(-1, 1);
            ctx.translate(-this.position.x - this.width, this.position.y);
        } else {
            ctx.translate(this.position.x, this.position.y);
        }

        if (currentImage && currentImage.complete && currentImage.naturalHeight !== 0) {
            ctx.drawImage(currentImage, 0, 0, this.width, this.height);
        } else {
            ctx.fillStyle = '#996515';
            ctx.fillRect(0, 0, this.width, this.height);
        }
        ctx.restore();
    }
    update() {
        this.position.x += this.velocity.x;
        this.facingLeft = this.velocity.x < 0;

        this.frameTimer++;
        if (this.frameTimer >= this.frameInterval) {
            this.frameTimer = 0;
            this.currentFrame = (this.currentFrame + 1) % this.images.length;
        }

        if (this.position.x < this.originalX - this.walkDistance || this.position.x > this.originalX + this.walkDistance) {
            this.velocity.x *= -1;
        }
    }
}

class Bat {
    constructor({ x, y }) {
        this.position = { x, y };
        this.width = 40;
        this.height = 20;
        this.originalY = y;
        this.direction = 1;
        this.speed = 1;
    }
    draw() {
        ctx.fillStyle = '#4b0082';
        ctx.beginPath();
        ctx.moveTo(this.position.x, this.position.y + this.height / 2);
        ctx.lineTo(this.position.x + this.width / 2, this.position.y);
        ctx.lineTo(this.position.x + this.width, this.position.y + this.height / 2);
        ctx.lineTo(this.position.x + this.width / 2, this.position.y + this.height);
        ctx.closePath();
        ctx.fill();
    }
    update() {
        this.position.y += this.speed * this.direction;
        if (this.position.y > this.originalY + 50 || this.position.y < this.originalY - 50) {
            this.direction *= -1;
        }
    }
}

class Fireball {
    constructor({x, y, direction}) {
        this.position = {x, y};
        this.velocity = {x: direction * 5, y: 0};
        this.width = 15;
        this.height = 15;
    }
    draw() {
        ctx.fillStyle = '#ff4500';
        ctx.beginPath();
        ctx.arc(this.position.x + this.width/2, this.position.y + this.height/2, this.width/2, 0, Math.PI * 2);
        ctx.fill();
    }
    update() {
        this.position.x += this.velocity.x;
    }
}

class Boss {
    constructor({ x, y }) {
        this.position = { x, y };
        this.velocity = { x: 1, y: 0 };
        this.width = 80;
        this.height = 100;
        this.maxHealth = 3;
        this.health = this.maxHealth;
        this.onGround = false;
        this.isInvincible = false;
        this.fireballs = [];
        this.facingLeft = false;

        this.images = [
            new Image(), new Image(), new Image(), new Image(),
            new Image(), new Image()
        ];
        this.images[0].src = 'img/chefao/chefao andando 1.png';
        this.images[1].src = 'img/chefao/chefao andando 2.png';
        this.images[2].src = 'img/chefao/chefao andando3.png';
        this.images[3].src = 'img/chefao/chefao anadando 4.png';
        this.images[4].src = 'img/chefao/chefao anadndo5.png';
        this.images[5].src = 'img/chefao/chefao andando6.png';
        
        this.currentFrame = 0;
        this.frameTimer = 0;
        this.frameInterval = 12;
    }

    draw() {
        const currentImage = this.images[this.currentFrame];
        ctx.save();
        if (this.facingLeft) {
            ctx.scale(-1, 1);
            ctx.translate(-this.position.x - this.width, this.position.y);
        } else {
            ctx.translate(this.position.x, this.position.y);
        }
        
        const originalAlpha = ctx.globalAlpha;
        if (this.isInvincible) ctx.globalAlpha = 0.5;

        if (currentImage && currentImage.complete && currentImage.naturalHeight !== 0) {
            ctx.drawImage(currentImage, 0, 0, this.width, this.height);
        } else {
            const bodyColor = this.isInvincible ? '#ff8c00' : '#8b0000';
            ctx.fillStyle = bodyColor;
            ctx.fillRect(0, 20, this.width, this.height - 20);
        }
        ctx.globalAlpha = originalAlpha;
        ctx.restore();
    }

    drawHealthBar() {
        ctx.fillStyle = 'grey';
        ctx.fillRect(this.position.x, this.position.y - 20, this.width, 10);
        ctx.fillStyle = 'red';
        const healthPercentage = this.health / this.maxHealth;
        ctx.fillRect(this.position.x, this.position.y - 20, this.width * healthPercentage, 10);
    }

    /**
     * NOVO MÉTODO: Verifica se o chefe está atualmente virado na direção do jogador.
     * @returns {boolean} - True se estiver virado para o jogador, senão false.
     */
    isFacingPlayer() {
        // Condição 1: O jogador está à direita E o chefe está virado para a direita
        const facingRightTowardsPlayer = !this.facingLeft && player.position.x > this.position.x;

        // Condição 2: O jogador está à esquerda E o chefe está virado para a esquerda
        const facingLeftTowardsPlayer = this.facingLeft && player.position.x < this.position.x;

        return facingRightTowardsPlayer || facingLeftTowardsPlayer;
    }

    update() {
        // ATUALIZAÇÃO 1: Lógica de orientação corrigida.
        if (player.position.x < this.position.x) {
            this.velocity.x = -1.8;
            this.facingLeft = true;
        } else {
            this.velocity.x = 1.8;
            this.facingLeft = false;
        }

        this.position.y += this.velocity.y;
        this.position.x += this.velocity.x;

        // Animação do sprite
        this.frameTimer++;
        if (this.frameTimer >= this.frameInterval) {
            this.frameTimer = 0;
            this.currentFrame = (this.currentFrame + 1) % this.images.length;
        }

        // Comportamento de IA (pulos e ataques)
        if (this.onGround) {
            // Lógica de pulo
            if (Math.random() < 0.03) {
                this.velocity.y = this.health > 1 ? -20 : -25;
                this.onGround = false;
            }

            // ATUALIZAÇÃO 2: Condição de tiro aprimorada.
            // Só atira se a chance aleatória ocorrer E se estiver virado para o Mário.
            if (Math.random() < 0.02 && this.isFacingPlayer()) {
                this.shootFireball();
            }
        } else {
             this.velocity.y += gravity * 1.2;
        }
    }

    shootFireball() {
        fireballSound();
        const direction = this.facingLeft ? -1 : 1;
        this.fireballs.push(new Fireball({
            x: this.position.x + this.width / 2,
            y: this.position.y + this.height / 2,
            direction
        }));
    }

    takeDamage() {
        if(this.isInvincible) return;
        
        this.health--;
        this.isInvincible = true;
        bossHitSound();
        
        if (this.health <= 0) {
            goal = new Goal({x: this.position.x + 20, y: 556});
        }
        
        setTimeout(() => {
            this.isInvincible = false;
        }, 1000);
    }
}

class Coin {
    constructor({ x, y }) {
        this.position = { x, y };
        this.width = 20;
        this.height = 20;
        this.active = true;
        this.frame = Math.random() * 10;
    }
    draw() {
        if(this.active) {
            const scaleX = Math.cos(this.frame * 0.1);
            ctx.save();
            ctx.translate(this.position.x + this.width/2, this.position.y + this.height/2);
            ctx.scale(scaleX, 1);
            ctx.fillStyle = '#f0ad4e';
            ctx.beginPath();
            ctx.arc(0, 0, this.width / 2, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#eea236';
            ctx.beginPath();
            ctx.arc(0, 0, this.width / 3, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        }
    }
}

class Goal {
    constructor({ x, y }) {
        this.position = { x, y };
        this.width = 10;
        this.height = 100;
    }
    draw() {
        ctx.fillStyle = '#c0c0c0';
        ctx.fillRect(this.position.x, this.position.y - this.height, this.width, this.height);
        ctx.fillStyle = '#f0ad4e';
        ctx.beginPath();
        ctx.moveTo(this.position.x + this.width, this.position.y - this.height);
        ctx.lineTo(this.position.x + this.width + 40, this.position.y - this.height + 20);
        ctx.lineTo(this.position.x + this.width, this.position.y - this.height + 40);
        ctx.fill();
    }
}


// --- Funções de Inicialização e Jogo ---

function updateScore(points) {
    score += points;
    document.getElementById('score-display').innerText = `Score: ${score}`;
}

function initLevel() {
    scrollOffset = 0;
    bossFightStarted = false;
    player = new Player();
    platforms = [];
    enemies = [];
    coins = [];
    powerUpBlocks = [];
    clouds = [];
    hills = [];
    bats = [];
    boss = null;
    goal = null;

    keys.right.pressed = false;
    keys.left.pressed = false;
    player.jumpsMade = 0;

    for (let i = 0; i < 7; i++) {
        clouds.push(new Cloud({ x: Math.random() * canvas.width * 2, y: Math.random() * (canvas.height / 2), speed: Math.random() * 0.3 + 0.1 }));
    }
    hills.push(new SceneryObject({ x: -10, y: canvas.height - 250, speed: 0.2, color: '#2b9d44', segments: [{cpX: 150, cpY: -100, endX: 300}, {cpX: 450, cpY: 100, endX: 600}]}));
    hills.push(new SceneryObject({ x: 600, y: canvas.height - 300, speed: 0.2, color: '#2b9d44', segments: [{cpX: 200, cpY: -150, endX: 400}]}));
    hills.push(new SceneryObject({ x: 1200, y: canvas.height - 200, speed: 0.2, color: '#2b9d44', segments: [{cpX: 250, cpY: -50, endX: 500}]}));


    if (currentLevel === 1) {
        platforms.push(
            new Platform({ x: 0, y: 556, width: 580 }),
            new Platform({ x: 700, y: 450 }),
            new Platform({ x: 1000, y: 350 }),
            new Platform({ x: 1300, y: 556, width: 600 }),
            new Platform({ x: 2000, y: 450 }),
            new Platform({ x: 2300, y: 350, width: 400 }),
            new Platform({ x: 2800, y: 556, width: 500 })
        );
        powerUpBlocks.push(new PowerUpBlock({x: 400, y: 450}));
        enemies.push(new Enemy({x: 400, y: 526}), new Enemy({x: 1500, y: 526}), new Enemy({x: 2400, y: 320}));
        coins.push(new Coin({x: 750, y: 400}), new Coin({x: 1050, y: 300}), new Coin({x: 2050, y: 400}));
        goal = new Goal({x: 3100, y: 556});

    } else if (currentLevel === 2) {
         platforms.push(
            new Platform({ x: 0, y: 556, width: 200 }),
            new Platform({ x: 300, y: 450 }),
            new Platform({ x: 600, y: 350 }),
            new Platform({ x: 750, y: 250 }),
            new Platform({ x: 1100, y: 556, width: 50 }),
            new Platform({ x: 1250, y: 480, width: 50 }),
            new Platform({ x: 1400, y: 400, width: 50 }),
            new Platform({ x: 1700, y: 556, width: 400 }),
            new Platform({ x: 2200, y: 450 }),
            new Platform({ x: 2500, y: 350, width: 300 }),
            new Platform({ x: 3000, y: 556, width: 400 })
        );
        powerUpBlocks.push(new PowerUpBlock({x: 1750, y: 450}));
        enemies.push(new Enemy({x: 350, y: 420}), new Enemy({x: 1800, y: 526}), new Enemy({x: 2600, y: 320}));
        coins.push(new Coin({x: 650, y: 300}), new Coin({x: 780, y: 200}), new Coin({x: 2250, y: 400}));
        goal = new Goal({x: 3200, y: 556});

    } else if (currentLevel === 3) {
        platforms.push(
            new Platform({ x: 0, y: 556, width: 400, theme: 'castle'}),
            new Platform({ x: 500, y: 450, theme: 'castle'}),
            new Platform({ x: 600, y: 350, theme: 'castle', width: 50}),
            new Platform({ x: 800, y: 250, theme: 'castle'}),
            new Platform({ x: 1200, y: 400, theme: 'castle', width: 300}),
            new Platform({ x: 1800, y: 556, width: 200, theme: 'castle'}),
            new Platform({ x: 2100, y: 450, theme: 'castle', width: 200}),
            new Platform({ x: 2600, y: 556, width: 1000, theme: 'castle'})
        );
        powerUpBlocks.push(new PowerUpBlock({x: 1300, y: 250}));
        bats.push(new Bat({x: 550, y: 250}), new Bat({x: 1300, y: 200}));
        boss = new Boss({x: 3000, y: 456});
    }

    updateScore(0);
}

function animate() {
    if (!isGameActive) {
        // Se o jogador estiver a morrer, continua a animá-lo
        if (player && player.isDying) {
            ctx.fillStyle = '#3a3a3a';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.save();
            ctx.translate(-scrollOffset, 0);
            player.update();
            player.draw();
            ctx.restore();
            if (player.position.y > canvas.height) {
                endGame();
            } else {
                 requestAnimationFrame(animate);
            }
        }
        return;
    }
    animationFrameId = requestAnimationFrame(animate);
    ctx.fillStyle = '#3a3a3a';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    clouds.forEach(cloud => { cloud.update(); cloud.draw(); });
    ctx.save();
    ctx.translate(-scrollOffset * 0.3, 0);
    hills.forEach(hill => hill.draw());
    ctx.restore();

    if (keys.right.pressed) player.velocity.x = 5;
    else if (keys.left.pressed && player.position.x > scrollOffset) player.velocity.x = -5;
    else player.velocity.x = 0;

    player.update();
    player.onGround = false;

    platforms.forEach(platform => {
        if (player.position.y + player.height <= platform.position.y &&
            player.position.y + player.height + player.velocity.y >= platform.position.y &&
            player.position.x + player.width >= platform.position.x &&
            player.position.x <= platform.position.x + platform.width) {
            if (player.velocity.y > 0) {
                player.isJumping = false;
                player.velocity.y = 0;
                player.jumpsMade = 0;
                player.onGround = true;
                player.position.y = platform.position.y - player.height;
            }
        }
    });
    coins.forEach(coin => coin.frame++);

    let cameraTargetX = player.position.x - 300;
    if (cameraTargetX < 0) cameraTargetX = 0;
    if (bossFightStarted) {
         cameraTargetX = 2600 - 300;
    }
    scrollOffset += (cameraTargetX - scrollOffset) * 0.1;

    ctx.save();
    ctx.translate(-scrollOffset, 0);

    platforms.forEach(platform => platform.draw());
    powerUpBlocks.forEach(block => block.draw());
    coins.forEach(coin => coin.draw());
    enemies.forEach(enemy => { enemy.draw(); enemy.update(); });
    bats.forEach(bat => { bat.draw(); bat.update(); });
    if(goal) goal.draw();

    if(boss) {
        if(player.position.x > 2700 && !bossFightStarted) {
            bossFightStarted = true;
        }
        if(bossFightStarted && boss.health > 0) {
            boss.update();
            boss.draw();
            boss.drawHealthBar();
            boss.fireballs.forEach((fireball, index) => {
                fireball.draw();
                fireball.update();
                if(fireball.position.x < scrollOffset || fireball.position.x > scrollOffset + canvas.width * 2) {
                    boss.fireballs.splice(index, 1);
                }
            });
            const bossPlatform = platforms[platforms.length -1];
            if(boss.position.y + boss.height >= bossPlatform.position.y) {
                boss.position.y = bossPlatform.position.y - boss.height;
                boss.velocity.y = 0;
                boss.onGround = true;
            }
            if (boss.position.x < bossPlatform.position.x) boss.position.x = bossPlatform.position.x;
            if (boss.position.x + boss.width > bossPlatform.position.x + bossPlatform.width) boss.position.x = bossPlatform.position.x + bossPlatform.width - boss.width;
        }
    }

    player.draw();
    ctx.restore();

    powerUpBlocks.forEach(block => {
        if (block.active &&
            player.velocity.y < 0 && // Jogador está a subir
            player.position.y <= block.position.y + block.height &&
            player.position.y >= block.position.y &&
            player.position.x + player.width >= block.position.x &&
            player.position.x <= block.position.x + block.width
        ) {
            block.active = false;
            player.activateDoubleJump();
            player.velocity.y = 1; // Pequeno ressalto para baixo
        }
    });

    coins.forEach((coin) => {
        if (coin.active && checkCollision(player, coin)) {
            coin.active = false;
            updateScore(100);
            coinSound();
        }
    });

    enemies.forEach((enemy, index) => {
        if (checkCollision(player, enemy)) {
            if (player.velocity.y > 0 && (player.position.y + player.height) < (enemy.position.y + 20)) {
                 enemies.splice(index, 1);
                 updateScore(200);
                 enemyStompSound();
                 player.velocity.y = -10;
            } else {
                handlePlayerHurt();
            }
        }
    });

    bats.forEach((bat, index) => {
        if (checkCollision(player, bat)) {
            handlePlayerHurt();
        }
    });

    if(boss && boss.health > 0) {
        if (checkCollision(player, boss)) {
            if (player.velocity.y > 0 && (player.position.y + player.height) < (boss.position.y + 35) && !boss.isInvincible) {
                player.velocity.y = -10;
                boss.takeDamage();
            } else if (!boss.isInvincible) {
                handlePlayerHurt();
            }
        }
        boss.fireballs.forEach((fireball) => {
            if(checkCollision(player, fireball)) {
                handlePlayerHurt();
            }
        });
    }

    if (goal && player.position.x > goal.position.x) levelComplete();
    if (player.position.y > canvas.height + 100) handlePlayerHurt(); // Adiciona uma margem
}

function checkCollision(obj1, obj2) {
    return (
        obj1.position.x < obj2.position.x + obj2.width &&
        obj1.position.x + obj1.width > obj2.position.x &&
        obj1.position.y < obj2.position.y + obj2.height &&
        obj1.position.y + obj1.height > obj2.position.y
    );
}

function handlePlayerHurt() {
    if (!isGameActive && !player.isDying) return;
    isGameActive = false;
    player.isDying = true;
    player.currentImage = player.images.gameOver;
    player.velocity.y = -10; // Pulo de morte
    player.velocity.x = 0;
    hurtSound();
    // A chamada para endGame() agora é feita quando o jogador sai do ecrã
}

// --- Funções de Controle de Estado do Jogo ---
function startGame() {
    if (Tone.context.state !== 'running') {
        Tone.start();
    }
    document.getElementById('start-screen').style.display = 'none';
    isGameActive = true;
    currentLevel = 1;
    score = 0;
    initLevel();
    animate();
}

function restartGame() {
    document.getElementById('game-over-screen').style.display = 'none';
    isGameActive = true;
    score = 0;
    initLevel();
    animate();
}

function endGame() {
    cancelAnimationFrame(animationFrameId);
    document.getElementById('game-over-screen').style.display = 'flex';
}

function levelComplete() {
    isGameActive = false;
    levelCompleteSound();
    if (currentLevel < TOTAL_LEVELS) {
        document.getElementById('level-complete-score').innerText = `Sua Pontuação: ${score}`;
        document.getElementById('level-complete-screen').style.display = 'flex';
    } else {
        document.getElementById('win-score').innerText = `Pontuação Final: ${score}`;
        document.getElementById('win-screen').style.display = 'flex';
    }
}

function nextLevel() {
    document.getElementById('level-complete-screen').style.display = 'none';
    currentLevel++;
    isGameActive = true;
    initLevel();
    animate();
}

function playAgain() {
    document.getElementById('win-screen').style.display = 'none';
    startGame();
}


// --- Event Listeners ---
document.getElementById('start-button').addEventListener('click', startGame);
document.getElementById('restart-button').addEventListener('click', restartGame);
document.getElementById('next-level-button').addEventListener('click', nextLevel);
document.getElementById('play-again-button').addEventListener('click', playAgain);


window.addEventListener('keydown', ({ keyCode }) => {
    if (!isGameActive) return;
    switch (keyCode) {
        case 37: keys.left.pressed = true; break;
        case 39: keys.right.pressed = true; break;
        case 32:
            if (player.onGround) {
                player.velocity.y = -15;
                player.jumpsMade = 1;
                jumpSound();
            } else if (player.hasDoubleJump && player.jumpsMade < 2) {
                player.velocity.y = -15;
                player.jumpsMade++;
                jumpSound();
            }
            break;
    }
});

window.addEventListener('keyup', ({ keyCode }) => {
    if (!isGameActive) return;
    switch (keyCode) {
        case 37: keys.left.pressed = false; break;
        case 39: keys.right.pressed = false; break;
    }
});
