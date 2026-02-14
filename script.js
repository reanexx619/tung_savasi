// =============================================
// 🔥 FIREBASE YAPILANDIRMASI
// =============================================
// ⚠️ BURAYI KENDİ FIREBASE PROJENİZİN BİLGİLERİYLE DEĞİŞTİRİN!
const firebaseConfig = {
    apiKey: "AIzaSyCh-zmXNIMGKOCOLrEsFoORrjS-zZ818nE",
    authDomain: "tung-kapak-savasi.firebaseapp.com",
    projectId: "tung-kapak-savasi",
    storageBucket: "tung-kapak-savasi.firebasestorage.app",
    messagingSenderId: "52326563209",
    appId: "1:52326563209:web:63703a96ab94a0453b7558"
};

// Firebase kullanılabilir mi kontrol
let firebaseReady = false;
let db = null;
try {
    if (typeof firebase !== 'undefined') {
        firebase.initializeApp(firebaseConfig);
        db = firebase.firestore();
        firebaseReady = true;
        console.log('[FIREBASE] ✅ Firebase bağlantısı kuruldu!');
    }
} catch (e) {
    console.warn('[FIREBASE] ⚠️ Firebase bağlanamadı, yerel mod çalışacak:', e.message);
}

// =============================================
// 🏠 ODA SİSTEMİ
// =============================================
let currentRoom = null;
let isRoomHost = false;

function generateRoomCode() {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let code = '';
    for (let i = 0; i < 6; i++) {
        code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return code;
}

async function createRoom() {
    if (!firebaseReady) {
        alert('⚠️ Firebase bağlantısı yok! Oda sistemi için Firebase gerekli.');
        return;
    }
    if (!currentUser) {
        alert('⚠️ Önce giriş yapmalısınız!');
        return;
    }

    const roomCode = generateRoomCode();
    try {
        await db.collection('rooms').doc(roomCode).set({
            host: currentUser,
            players: [currentUser],
            status: 'waiting', // waiting, playing, finished
            createdAt: firebase.firestore.FieldValue.serverTimestamp(),
            settings: {
                difficulty: difficulty || 'medium',
                maxPlayers: 4
            }
        });

        currentRoom = roomCode;
        isRoomHost = true;
        document.getElementById('roomCodeDisplay').textContent = roomCode;
        document.getElementById('roomScreen').classList.add('active');
        document.getElementById('platformScreen').classList.remove('active');

        // Odayı dinle (oyuncu katılımı için)
        listenToRoom(roomCode);
        console.log('[ROOM] ✅ Oda oluşturuldu:', roomCode);
    } catch (e) {
        console.error('[ROOM] Oda oluşturma hatası:', e);
        alert('❌ Oda oluşturulurken hata oldu!');
    }
}

async function joinRoom(code) {
    if (!firebaseReady) {
        alert('⚠️ Firebase bağlantısı yok! Oda sistemi için Firebase gerekli.');
        return;
    }
    if (!currentUser) {
        alert('⚠️ Önce giriş yapmalısınız!');
        return;
    }

    const roomCode = code.toUpperCase().trim();
    try {
        const roomDoc = await db.collection('rooms').doc(roomCode).get();
        if (!roomDoc.exists) {
            alert('❌ Oda bulunamadı! Kodu kontrol et.');
            return;
        }

        const roomData = roomDoc.data();
        if (roomData.status !== 'waiting') {
            alert('❌ Bu oda zaten oyunda!');
            return;
        }
        if (roomData.players.length >= roomData.settings.maxPlayers) {
            alert('❌ Oda dolu!');
            return;
        }

        // Odaya katıl
        await db.collection('rooms').doc(roomCode).update({
            players: firebase.firestore.FieldValue.arrayUnion(currentUser)
        });

        currentRoom = roomCode;
        isRoomHost = false;
        document.getElementById('roomCodeDisplay').textContent = roomCode;
        document.getElementById('roomScreen').classList.add('active');
        document.getElementById('platformScreen').classList.remove('active');

        listenToRoom(roomCode);
        console.log('[ROOM] ✅ Odaya katıldı:', roomCode);
    } catch (e) {
        console.error('[ROOM] Odaya katılma hatası:', e);
        alert('❌ Odaya katılırken hata oldu!');
    }
}

function listenToRoom(roomCode) {
    if (!firebaseReady) return;
    db.collection('rooms').doc(roomCode).onSnapshot((doc) => {
        if (!doc.exists) return;
        const data = doc.data();
        updateRoomUI(data);
    });
}

function updateRoomUI(roomData) {
    const playerList = document.getElementById('roomPlayerList');
    if (!playerList) return;

    let html = '';
    roomData.players.forEach(player => {
        const isHost = player === roomData.host;
        html += `<div style="padding: 10px; margin: 5px 0; background: rgba(255,255,255,0.05); 
                             border-radius: 8px; display: flex; align-items: center; gap: 10px;">
            <span style="color: ${isHost ? '#fbbf24' : '#10b981'}; font-weight: bold;">
                ${isHost ? '👑' : '🎮'} ${player}
            </span>
            ${isHost ? '<span style="color: #fbbf24; font-size: 0.8rem;">(Host)</span>' : ''}
        </div>`;
    });
    playerList.innerHTML = html;
}

async function leaveRoom() {
    if (!firebaseReady || !currentRoom) return;

    try {
        if (isRoomHost) {
            // Host ayrılırsa odayı sil
            await db.collection('rooms').doc(currentRoom).delete();
        } else {
            // Normal oyuncu ayrılırsa listeden çıkar
            await db.collection('rooms').doc(currentRoom).update({
                players: firebase.firestore.FieldValue.arrayRemove(currentUser)
            });
        }
    } catch (e) {
        console.error('[ROOM] Ayrılma hatası:', e);
    }

    currentRoom = null;
    isRoomHost = false;
    document.getElementById('roomScreen').classList.remove('active');
    document.getElementById('platformScreen').classList.add('active');
}

// =============================================
// 🔐 BULUT AUTH (Firebase + localStorage fallback)
// =============================================
async function cloudSaveUser(username, password) {
    if (firebaseReady) {
        try {
            const hashedPw = await hashPassword(password);
            await db.collection('users').doc(username).set({
                password: hashedPw,
                createdAt: firebase.firestore.FieldValue.serverTimestamp()
            });
            console.log('[AUTH] ✅ Kullanıcı buluta kaydedildi');
            return true;
        } catch (e) {
            console.error('[AUTH] Bulut kayıt hatası:', e);
        }
    }
    // Fallback: localStorage
    await saveUser(username, password);
    return true;
}

async function cloudCheckUser(username, password) {
    if (firebaseReady) {
        try {
            const doc = await db.collection('users').doc(username).get();
            if (!doc.exists) return false;
            const hashedPw = await hashPassword(password);
            return doc.data().password === hashedPw;
        } catch (e) {
            console.error('[AUTH] Bulut kontrol hatası:', e);
        }
    }
    // Fallback: localStorage
    return await checkUser(username, password);
}

async function cloudUserExists(username) {
    if (firebaseReady) {
        try {
            const doc = await db.collection('users').doc(username).get();
            return doc.exists;
        } catch (e) {
            console.error('[AUTH] Kontrol hatası:', e);
        }
    }
    // Fallback: localStorage
    const users = JSON.parse(localStorage.getItem('tungkapak_users') || '{}');
    return !!users[username];
}

async function cloudSaveScore(username, score, level) {
    if (firebaseReady) {
        try {
            await db.collection('scores').add({
                username: username,
                score: score,
                level: level,
                timestamp: firebase.firestore.FieldValue.serverTimestamp()
            });
        } catch (e) {
            console.error('[AUTH] Skor kaydetme hatası:', e);
        }
    }
    // Also save locally
    saveScore(username, score, level);
}

const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

// --- Asset Loading ---
const images = {
    player: new Image(),
    playerThrow: new Image(),
    enemy: new Image(),
    projectile: new Image(),
    boss: new Image(),
    bossAttack: new Image(),
    bossProjectile: new Image(),
    // Costumes
    kopekbaligican: new Image(),
    f_kopekbaligican: new Image(),
    shuriken: new Image()
};

let imagesLoaded = 0;
const totalImages = 10; // Updated for costumes

function onImageLoad() {
    imagesLoaded++;
    if (imagesLoaded === totalImages) {
        console.log("All assets loaded");
    }
}

images.player.src = 'resimler/normal_tung.png';
images.player.onload = onImageLoad;
images.player.onerror = () => console.error("Failed to load normal_tung.png");

images.playerThrow.src = 'resimler/f_tung.png';
images.playerThrow.onload = onImageLoad;
images.playerThrow.onerror = () => console.error("Failed to load f_tung.png");

images.enemy.src = 'resimler/dusman.png';
images.enemy.onload = onImageLoad;
images.enemy.onerror = () => console.error("Failed to load dusman.png");

images.projectile.src = 'resimler/kapak.png';
images.projectile.onload = onImageLoad;
images.projectile.onerror = () => console.error("Failed to load kapak.png");

images.boss.src = 'resimler/boss.png';
images.boss.onload = onImageLoad;

images.bossAttack.src = 'resimler/f_boss.png';
images.bossAttack.onload = onImageLoad;

images.bossProjectile.src = 'resimler/ates_topu.png';
images.bossProjectile.onload = onImageLoad;

images.kopekbaligican.src = 'resimler/kopekbaligican.png';
images.kopekbaligican.onload = onImageLoad;

images.f_kopekbaligican.src = 'resimler/f_kopekbaligican.png';
images.f_kopekbaligican.onload = onImageLoad;

images.shuriken.src = 'resimler/shuriken.png';
images.shuriken.onload = onImageLoad;

// --- Sound Effects (Web Audio API) ---
const audioCtx = new (window.AudioContext || window.webkitAudioContext)();

function playSound(type) {
    if (audioCtx.state === 'suspended') {
        audioCtx.resume();
    }
    const oscillator = audioCtx.createOscillator();
    const gainNode = audioCtx.createGain();

    oscillator.connect(gainNode);
    gainNode.connect(audioCtx.destination);

    const now = audioCtx.currentTime;

    if (type === 'shoot') {
        oscillator.type = 'square';
        oscillator.frequency.setValueAtTime(800, now);
        oscillator.frequency.exponentialRampToValueAtTime(300, now + 0.1);
        gainNode.gain.setValueAtTime(0.3, now);
        gainNode.gain.exponentialRampToValueAtTime(0.01, now + 0.1);
        oscillator.start(now);
        oscillator.stop(now + 0.1);
    } else if (type === 'hit') {
        oscillator.type = 'sawtooth';
        oscillator.frequency.setValueAtTime(150, now);
        oscillator.frequency.exponentialRampToValueAtTime(50, now + 0.1);
        gainNode.gain.setValueAtTime(0.5, now);
        gainNode.gain.exponentialRampToValueAtTime(0.01, now + 0.1);
        oscillator.start(now);
        oscillator.stop(now + 0.1);
    } else if (type === 'upgrade') {
        oscillator.type = 'sine';
        oscillator.frequency.setValueAtTime(600, now);
        oscillator.frequency.linearRampToValueAtTime(1200, now + 0.2);
        gainNode.gain.setValueAtTime(0.3, now);
        gainNode.gain.linearRampToValueAtTime(0.01, now + 0.2);
        oscillator.start(now);
        oscillator.stop(now + 0.2);
    }
}

// --- Game Configuration & State ---
let gameState = 'LOGIN';
let score = 0;
let money = 0;
let level = 1;
let platform = null; // 'pc' or 'mobile'
let difficulty = 'medium'; // easy, medium, hard

// Login System
let currentUser = null;

// Costume System
let currentCostume = 'default';

const costumes = {
    default: {
        name: 'Tung',
        playerImage: 'player',
        playerThrowImage: 'playerThrow',
        projectileImage: 'projectile',
        unlockLevel: 0,
        description: 'Klasik Tung kostümü'
    },
    kopekbaligican: {
        name: 'Köpekbalığı Can',
        playerImage: 'kopekbaligican',
        playerThrowImage: 'f_kopekbaligican',
        projectileImage: 'shuriken',
        unlockLevel: 5,
        description: 'Shuriken atan Köpekbalığı!'
    }
};

function isCostumeUnlocked(costumeId) {
    const costume = costumes[costumeId];
    if (!costume) return false;

    // Check highest level reached
    const highestLevel = parseInt(localStorage.getItem('tungkapak_highest_level') || '1');
    return highestLevel >= costume.unlockLevel;
}

function getCostumeSprite(type) {
    const costume = costumes[currentCostume] || costumes.default;
    const imageKey = costume[type];
    console.log(`[COSTUME] Getting ${type} for costume ${currentCostume}: ${imageKey}`);
    return images[imageKey];
}

function saveCostumeSelection() {
    localStorage.setItem('tungkapak_selected_costume', currentCostume);
    console.log('[COSTUME] Saved costume:', currentCostume);
}

function loadCostumeSelection() {
    const saved = localStorage.getItem('tungkapak_selected_costume');
    if (saved && costumes[saved] && isCostumeUnlocked(saved)) {
        currentCostume = saved;
    } else {
        currentCostume = 'default';
    }
    console.log('[COSTUME] Loaded costume:', currentCostume);
}

function saveHighestLevel(lvl) {
    const current = parseInt(localStorage.getItem('tungkapak_highest_level') || '1');
    if (lvl > current) {
        localStorage.setItem('tungkapak_highest_level', lvl.toString());
    }
}

function displayCostumes() {
    const listElement = document.getElementById('costumeList');
    const highestLevel = parseInt(localStorage.getItem('tungkapak_highest_level') || '1');

    let html = '';
    Object.keys(costumes).forEach(costumeId => {
        const costume = costumes[costumeId];
        const unlocked = isCostumeUnlocked(costumeId);
        const selected = currentCostume === costumeId;

        // Get preview image
        const previewImage = images[costume.playerImage];

        html += `
            <div style="display: flex; align-items: center; gap: 15px; padding: 15px; 
                        background: ${selected ? 'rgba(16, 185, 129, 0.2)' : 'rgba(255,255,255,0.05)'}; 
                        border-radius: 12px; border: 2px solid ${selected ? '#10b981' : 'rgba(255,255,255,0.1)'};
                        ${!unlocked ? 'filter: grayscale(100%) brightness(0.5);' : ''}">
                
                <!-- Costume Preview Image -->
                <div style="width: 80px; height: 80px; background: rgba(0,0,0,0.3); border-radius: 8px; 
                            display: flex; align-items: center; justify-content: center; overflow: hidden;
                            border: 2px solid ${selected ? '#10b981' : 'rgba(255,255,255,0.2)'};">
                    <img src="${previewImage.src}" alt="${costume.name}" 
                         style="width: 70px; height: 70px; object-fit: contain;">
                </div>
                
                <div style="flex: 1;">
                    <div style="font-size: 1.2rem; font-weight: bold; color: ${unlocked ? '#10b981' : '#888'};">
                        ${costume.name} ${selected ? '✓' : ''}
                    </div>
                    <div style="font-size: 0.9rem; color: #cbd5e1; margin-top: 5px;">
                        ${costume.description}
                    </div>
                    <div style="font-size: 0.85rem; color: ${unlocked ? '#10b981' : '#f59e0b'}; margin-top: 5px;">
                        ${unlocked ? '🔓 Açık' : `🔒 Seviye ${costume.unlockLevel} gerekli (Maksimum: ${highestLevel})`}
                    </div>
                </div>
                <button onclick="selectCostume('${costumeId}')" 
                        class="btn-primary" 
                        style="min-width: 120px; ${!unlocked ? 'opacity: 0.5; cursor: not-allowed;' : ''}"
                        ${!unlocked ? 'disabled' : ''}>
                    ${selected ? 'Seçili' : 'Seç'}
                </button>
            </div>
        `;
    });

    listElement.innerHTML = html;
}

window.selectCostume = function (costumeId) {
    if (isCostumeUnlocked(costumeId)) {
        currentCostume = costumeId;
        saveCostumeSelection();
        displayCostumes(); // Refresh
    }
};

// Check session on load
function initializeAuth() {
    // Check if user has active session
    const session = localStorage.getItem('tungkapak_session');
    if (session) {
        currentUser = session;
        return true;
    }
    return false;
}

function setSession(username) {
    localStorage.setItem('tungkapak_session', username);
    currentUser = username;
}

function clearSession() {
    localStorage.removeItem('tungkapak_session');
    currentUser = null;
}

// Helper Functions for Auth
async function hashPassword(password) {
    const encoder = new TextEncoder();
    const data = encoder.encode(password);
    const hash = await crypto.subtle.digest('SHA-256', data);
    const hashArray = Array.from(new Uint8Array(hash));
    const hashHex = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
    return hashHex;
}

function isValidUsername(username) {
    // Check if username contains "kemik" in any form
    const lowerUsername = username.toLowerCase();
    const bannedWords = ['kemik', 'kemık', 'kemİk', 'kemİK', 'kemIk', 'kemIK', 'kemlk', 'kemlK'];

    for (let word of bannedWords) {
        if (lowerUsername.includes(word.toLowerCase())) {
            return false;
        }
    }

    // Basic validation
    if (username.length < 3 || username.length > 20) {
        return false;
    }

    return true;
}

async function saveUser(username, password) {
    const users = JSON.parse(localStorage.getItem('tungkapak_users') || '{}');
    const hashedPassword = await hashPassword(password);
    users[username] = {
        password: hashedPassword,
        createdAt: new Date().toISOString()
    };
    localStorage.setItem('tungkapak_users', JSON.stringify(users));
}

async function checkUser(username, password) {
    const users = JSON.parse(localStorage.getItem('tungkapak_users') || '{}');
    if (!users[username]) return false;

    const hashedPassword = await hashPassword(password);
    return users[username].password === hashedPassword;
}

function saveScore(username, score, level) {
    const scores = JSON.parse(localStorage.getItem('tungkapak_scores') || '[]');
    scores.push({
        username: username,
        score: score,
        level: level,
        date: new Date().toISOString()
    });
    // Sort by score descending
    scores.sort((a, b) => b.score - a.score);
    // Keep only top 100
    localStorage.setItem('tungkapak_scores', JSON.stringify(scores.slice(0, 100)));
}

function getLeaderboard() {
    const scores = JSON.parse(localStorage.getItem('tungkapak_scores') || '[]');
    return scores.slice(0, 10); // Top 10
}

function displayLeaderboard() {
    const leaderboard = getLeaderboard();
    const listElement = document.getElementById('leaderboardList');

    if (leaderboard.length === 0) {
        listElement.innerHTML = '<p style="text-align: center; color: #888;">Henüz skor yok!</p>';
        return;
    }

    let html = '<div style="background: rgba(255,255,255,0.05); border-radius: 12px; padding: 10px;">';
    leaderboard.forEach((entry, index) => {
        const medal = index === 0 ? '🥇' : index === 1 ? '🥈' : index === 2 ? '🥉' : `${index + 1}.`;
        html += `
            <div style="display: flex; justify-content: space-between; padding: 12px; 
                        border-bottom: 1px solid rgba(255,255,255,0.1); align-items: center;">
                <div style="display: flex; align-items: center; gap: 15px;">
                    <span style="font-size: 1.5rem; width: 40px;">${medal}</span>
                    <div>
                        <div style="font-weight: bold; color: #10b981;">${entry.username}</div>
                        <div style="font-size: 0.85rem; color: #888;">Seviye ${entry.level}</div>
                    </div>
                </div>
                <div style="font-size: 1.2rem; font-weight: bold; color: #fbbf24;">${entry.score} 🧢</div>
            </div>
        `;
    });
    html += '</div>';
    listElement.innerHTML = html;
}

// Difficulty Multipliers
const difficultySettings = {
    easy: { enemyHealth: 0.7, enemySpeed: 0.7, moneyMultiplier: 1.5 },
    medium: { enemyHealth: 1, enemySpeed: 1, moneyMultiplier: 1 },
    hard: { enemyHealth: 1.5, enemySpeed: 1.3, moneyMultiplier: 0.8 }
};

// Wave Logic
let wave = 1;
let enemiesSpawnedInWave = 0;
let enemiesKilledInWave = 0;
function getEnemiesForWave(wv) {
    if (wv % 5 === 0) return 1;
    return 3 + (2 * wv);
}
let totalWaveEnemies = 5;

let enemies = [];
let projectiles = [];
let bossProjectiles = [];
let particles = [];
let animationId;
let spawnInterval;
let lastTime = 0;

let upgrades = {
    damage: 1,
    speed: 1,
    health: 1
};

// Player Settings
const player = {
    x: 100,
    y: 0,
    width: 60,
    height: 60,
    color: '#3b82f6',
    speed: 8,
    maxHealth: 100,
    health: 100,
    damage: 20,
    fireRate: 350,
    lastShot: 0,
    projectileSpeed: 12,
    isThrowing: false,
    throwTimer: 0
};

const enemyBaseStats = {
    width: 150,
    height: 100,
    color: '#ef4444',
    speed: 1,
    health: 40,
    spawnRate: 2000
};

const bossStats = {
    width: 250,
    height: 250,
    health: 2000, // Increased from 500
    speed: 1.5
};

// Detect if user is on mobile device
function isMobileDevice() {
    return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
}

// Detect portrait orientation
function isPortrait() {
    return window.innerHeight > window.innerWidth;
}

function resizeCanvas() {
    const isMobile = isMobileDevice();
    const portrait = isPortrait();

    if (isMobile && portrait) {
        // Portrait mobile: make canvas taller to show full game path
        canvas.width = window.innerWidth;
        canvas.height = window.innerHeight;
    } else {
        // Desktop or landscape: normal sizing
        canvas.width = window.innerWidth;
        canvas.height = window.innerHeight;
    }

    player.y = canvas.height / 2;
}

window.addEventListener('resize', resizeCanvas);
window.addEventListener('orientationchange', () => {
    setTimeout(resizeCanvas, 100);
});
resizeCanvas();

// --- Input Handling ---
const mouse = { x: 0, y: 0 };
window.addEventListener('mousemove', (e) => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;

    if (gameState === 'PLAYING' && platform === 'pc') {
        player.y = mouse.y - player.height / 2;
        if (player.y < 0) player.y = 0;
        if (player.y > canvas.height - player.height) player.y = canvas.height - player.height;
    }
});

window.addEventListener('mousedown', () => {
    if (gameState === 'PLAYING' && platform === 'pc') {
        shoot();
    }
});

// ESC Key for Pause
window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
        if (gameState === 'PLAYING') {
            pauseGame();
        } else if (gameState === 'PAUSED') {
            resumeGame();
        }
    }
});

// Prevent scrolling on mobile
document.body.addEventListener('touchmove', (e) => {
    e.preventDefault();
}, { passive: false });

// Touch events for canvas (mobile tap to shoot)
canvas.addEventListener('touchstart', (e) => {
    e.preventDefault();
    if (gameState === 'PLAYING' && platform === 'pc') {
        shoot();
    }
}, { passive: false });

// Mobile Controls
let mobileControls = {
    up: false,
    down: false,
    shoot: false
};

// --- Classes ---
class Projectile {
    constructor(x, y, damage, speed) {
        this.x = x;
        this.y = y;
        this.radius = 15;
        this.velocity = { x: speed, y: 0 };
        this.damage = damage;
        this.rotation = 0;
    }

    draw() {
        ctx.save();
        ctx.translate(this.x, this.y);
        ctx.rotate(this.rotation);

        const projectileImg = getCostumeSprite('projectileImage');
        if (projectileImg.complete && projectileImg.naturalWidth > 0) {
            ctx.drawImage(projectileImg, -15, -15, 30, 30);
        } else {
            ctx.beginPath();
            ctx.fillStyle = '#fbbf24';
            ctx.arc(0, 0, 10, 0, Math.PI * 2);
            ctx.fill();
        }

        ctx.restore();
    }

    update() {
        this.x += this.velocity.x;
        this.rotation += 0.3;
        this.draw();
    }
}

class BossProjectile {
    constructor(x, y) {
        this.x = x;
        this.y = y;
        this.radius = 35; // Increased
        this.speed = 8;
        this.damage = 15;
        this.rotation = 0;
    }

    draw() {
        ctx.save();
        ctx.translate(this.x, this.y);
        ctx.rotate(this.rotation);
        if (images.bossProjectile.complete && images.bossProjectile.naturalWidth > 0) {
            ctx.drawImage(images.bossProjectile, -35, -35, 70, 70); // Bigger
        } else {
            ctx.fillStyle = 'orange';
            ctx.beginPath();
            ctx.arc(0, 0, 25, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.restore();
    }

    update() {
        this.x -= this.speed;
        this.rotation -= 0.2;
        this.draw();
    }
}

class Enemy {
    constructor(x, y, speed, health) {
        this.x = x;
        this.y = y;
        this.width = enemyBaseStats.width;
        this.height = enemyBaseStats.height;
        this.color = enemyBaseStats.color;
        this.velocity = { x: -speed, y: 0 };
        this.health = health;
        this.maxHealth = health;
    }

    draw() {
        if (images.enemy.complete && images.enemy.naturalWidth > 0) {
            ctx.drawImage(images.enemy, this.x, this.y, this.width, this.height);
        } else {
            ctx.fillStyle = this.color;
            ctx.fillRect(this.x, this.y, this.width, this.height);
        }

        ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
        ctx.fillRect(this.x, this.y - 15, this.width, 5);
        ctx.fillStyle = '#10b981';
        const healthPercent = Math.max(0, this.health / this.maxHealth);
        ctx.fillRect(this.x, this.y - 15, this.width * healthPercent, 5);
    }

    update() {
        this.x += this.velocity.x;
        this.draw();
    }
}

class Boss {
    constructor(health) {
        this.width = bossStats.width;
        this.height = bossStats.height;
        // Ensure boss spawns within screen on mobile
        this.x = Math.min(canvas.width - this.width - 50, canvas.width * 0.7);
        this.y = Math.max(100, Math.min((canvas.height / 2) - (this.height / 2), canvas.height - this.height - 100));
        this.health = health;
        this.maxHealth = health;
        this.velocity = { x: 0, y: bossStats.speed };
        this.state = 'idle';
        this.actionTimer = 0;
        this.isAttacking = false;
        this.attackDuration = 0;
    }

    draw() {
        let img = images.boss;
        if (this.isAttacking) img = images.bossAttack;

        if (img.complete && img.naturalWidth > 0) {
            ctx.drawImage(img, this.x, this.y, this.width, this.height);
        } else {
            ctx.fillStyle = 'purple';
            ctx.fillRect(this.x, this.y, this.width, this.height);
        }
    }

    update() {
        let dodging = false;
        for (let p of projectiles) {
            if (p.x > this.x - 200 && p.x < this.x + this.width) {
                if (Math.abs(p.y - (this.y + this.height / 2)) < 100) {
                    if (p.y < this.y + this.height / 2) {
                        this.y += 3;
                    } else {
                        this.y -= 3;
                    }
                    dodging = true;
                }
            }
        }

        if (!dodging) {
            this.y += Math.sin(Date.now() / 500) * 1;
        }

        // Keep boss within bounds (important for mobile)
        const minY = 80; // Below top UI
        const maxY = canvas.height - this.height - 100; // Above bottom controls
        if (this.y < minY) this.y = minY;
        if (this.y > maxY) this.y = maxY;

        this.actionTimer++;
        if (this.actionTimer > 100 && !this.isAttacking) {
            this.isAttacking = true;
            this.attackDuration = 20;
            bossProjectiles.push(new BossProjectile(this.x, this.y + this.height / 2));
            playSound('shoot');
            this.actionTimer = 0;
        }

        if (this.isAttacking) {
            this.attackDuration--;
            if (this.attackDuration <= 0) this.isAttacking = false;
        }

        this.draw();
    }
}

class Particle {
    constructor(x, y, color) {
        this.x = x;
        this.y = y;
        this.radius = Math.random() * 4 + 2;
        this.color = color;
        this.velocity = {
            x: (Math.random() - 0.5) * 8,
            y: (Math.random() - 0.5) * 8
        };
        this.alpha = 1;
    }

    draw() {
        ctx.save();
        ctx.globalAlpha = this.alpha;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2, false);
        ctx.fillStyle = this.color;
        ctx.fill();
        ctx.restore();
    }

    update() {
        this.x += this.velocity.x;
        this.y += this.velocity.y;
        this.alpha -= 0.05; // Faster fade = less frames alive
        this.draw();
    }
}

// --- Game Logic ---
function spawnEnemy() {
    if (gameState !== 'PLAYING') return;
    if (enemiesSpawnedInWave >= totalWaveEnemies) return;

    if (level % 5 === 0) {
        if (enemies.length === 0 && enemiesSpawnedInWave === 0) {
            const bossHealth = 500 + (level * 100);
            enemies.push(new Boss(bossHealth));
            enemiesSpawnedInWave++;
            updateUI();
        }
        return;
    }

    const padding = 120; // Increased padding
    const maxY = canvas.height - padding * 2;
    const actualMaxY = maxY > 0 ? maxY : canvas.height - 200;
    const y = Math.random() * actualMaxY + padding;

    const diffMult = difficultySettings[difficulty];
    const health = (enemyBaseStats.health + (level * 30)) * diffMult.enemyHealth;
    const speed = (enemyBaseStats.speed + ((level - 1) * 0.5)) * diffMult.enemySpeed;

    enemies.push(new Enemy(canvas.width, y, speed, health));
    enemiesSpawnedInWave++;
}

function shoot() {
    const now = Date.now();
    if (now - player.lastShot >= player.fireRate) {
        player.isThrowing = true;
        player.throwTimer = 15;
        playSound('shoot');

        setTimeout(() => {
            projectiles.push(new Projectile(
                player.x + player.width - 10,
                player.y + player.height / 2 + 10,
                player.damage,
                player.projectileSpeed
            ));
        }, 50);

        player.lastShot = now;
    }
}

function createExplosion(x, y, color) {
    // Reduced from 10 to 5 particles for performance
    for (let i = 0; i < 5; i++) {
        particles.push(new Particle(x, y, color));
    }
}

function checkCollisions() {
    for (let pIndex = projectiles.length - 1; pIndex >= 0; pIndex--) {
        const projectile = projectiles[pIndex];
        let hit = false;

        for (let eIndex = enemies.length - 1; eIndex >= 0; eIndex--) {
            const enemy = enemies[eIndex];
            if (
                projectile.x - 10 < enemy.x + enemy.width &&
                projectile.x + 10 > enemy.x &&
                projectile.y - 10 < enemy.y + enemy.height &&
                projectile.y + 10 > enemy.y
            ) {
                playSound('hit');
                createExplosion(projectile.x, projectile.y, '#fbbf24');
                projectiles.splice(pIndex, 1);
                hit = true;

                enemy.health -= projectile.damage;

                // Update UI immediately to show boss health bar change
                updateUI();

                if (enemy.health <= 0) {
                    createExplosion(enemy.x + enemy.width / 2, enemy.y + enemy.height / 2, '#ef4444');
                    enemies.splice(eIndex, 1);
                    score += (enemy instanceof Boss) ? 1000 : 50;

                    const diffMult = difficultySettings[difficulty];
                    money += (enemy instanceof Boss) ? 200 : Math.floor((15 + (level * 5)) * diffMult.moneyMultiplier);

                    enemiesKilledInWave++;
                    updateUI();

                    if (enemiesKilledInWave >= totalWaveEnemies && enemies.length === 0) {
                        setTimeout(levelUp, 1000);
                    }
                }
                break;
            }
        }
        if (hit) continue;
    }

    for (let i = bossProjectiles.length - 1; i >= 0; i--) {
        let bp = bossProjectiles[i];
        if (
            bp.x < player.x + player.width &&
            bp.x + 35 > player.x &&
            bp.y < player.y + player.height &&
            bp.y + 35 > player.y
        ) {
            bossProjectiles.splice(i, 1);
            player.health -= bp.damage;
            createExplosion(player.x, player.y, '#ef4444');
            updateUI();
            if (player.health <= 0) endGame();
        } else if (bp.x < 0) {
            bossProjectiles.splice(i, 1);
        }
    }

    for (let i = enemies.length - 1; i >= 0; i--) {
        const enemy = enemies[i];

        if (enemy.x + enemy.width < 0) {
            enemies.splice(i, 1);
            player.health -= 5;
            enemiesKilledInWave++; // Count as killed for wave progression
            updateUI();
            if (player.health <= 0) {
                endGame();
            } else if (enemiesKilledInWave >= totalWaveEnemies && enemies.length === 0) {
                setTimeout(levelUp, 1000);
            }
            continue;
        }

        if (
            player.x < enemy.x + enemy.width &&
            player.x + player.width > enemy.x &&
            player.y < enemy.y + enemy.height &&
            player.height + player.y > enemy.y
        ) {
            player.health -= 15;
            createExplosion(player.x, player.y, '#ef4444');
            enemies.splice(i, 1);
            playSound('hit');
            enemiesKilledInWave++; // Proper counting
            updateUI();

            if (player.health <= 0) {
                endGame();
            } else if (enemiesKilledInWave >= totalWaveEnemies && enemies.length === 0) {
                setTimeout(levelUp, 1000);
            }
        }
    }

    projectiles.forEach((projectile, index) => {
        if (projectile.x > canvas.width) {
            setTimeout(() => projectiles.splice(index, 1), 0);
        }
    });
}

function updateUI() {
    document.getElementById('scoreDisplay').innerText = score;
    document.getElementById('levelDisplay').innerText = level;
    document.getElementById('moneyDisplay').innerText = money;
    document.getElementById('waveInfoDisplay').innerText = `${Math.min(enemiesKilledInWave, totalWaveEnemies)} / ${totalWaveEnemies}`;

    const bossContainer = document.getElementById('bossHealthContainer');
    const boss = enemies.find(e => e instanceof Boss);
    if (boss) {
        bossContainer.style.display = 'block';
        const hpPercent = Math.max(0, (boss.health / boss.maxHealth) * 100);
        document.getElementById('bossHealthBar').style.width = `${hpPercent}%`;
    } else {
        bossContainer.style.display = 'none';
    }

    const shopMoney = document.getElementById('shopMoneyDisplay');
    if (shopMoney) shopMoney.innerText = money;

    const hpPercent = Math.max(0, (player.health / player.maxHealth) * 100);
    document.getElementById('healthBar').style.width = `${hpPercent}%`;

    const lvlDamage = document.getElementById('lvl-damage');
    if (lvlDamage) lvlDamage.innerText = `Lv.${upgrades.damage}`;

    const lvlSpeed = document.getElementById('lvl-speed');
    if (lvlSpeed) lvlSpeed.innerText = `Lv.${upgrades.speed}`;

    const lvlHealth = document.getElementById('lvl-health');
    if (lvlHealth) lvlHealth.innerText = `Lv.${upgrades.health}`;

    const btnDamage = document.getElementById('btn-damage');
    if (btnDamage) {
        const damageCost = Math.floor(50 * Math.pow(1.5, upgrades.damage));
        btnDamage.innerText = `${damageCost} 🧢`;
    }

    const btnSpeed = document.getElementById('btn-speed');
    if (btnSpeed) {
        const speedCost = Math.floor(100 * Math.pow(1.5, upgrades.speed));
        btnSpeed.innerText = `${speedCost} 🧢`;
    }

    const btnHealth = document.getElementById('btn-health');
    if (btnHealth) {
        const healthCost = Math.floor(75 * Math.pow(1.5, upgrades.health));
        btnHealth.innerText = `${healthCost} 🧢`;
    }
}

function drawPlayer() {
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(player.x + 30, player.y + 60, 20, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    let imgToDraw = getCostumeSprite('playerImage');
    if (player.isThrowing) {
        imgToDraw = getCostumeSprite('playerThrowImage');
        player.throwTimer--;
        if (player.throwTimer <= 0) player.isThrowing = false;
    }

    if (imgToDraw.complete && imgToDraw.naturalWidth > 0) {
        ctx.drawImage(imgToDraw, player.x, player.y, player.width, player.height);
    } else {
        ctx.fillStyle = player.color;
        ctx.fillRect(player.x, player.y, player.width, player.height);
    }

    ctx.fillStyle = 'white';
    ctx.font = '12px Outfit';
    ctx.textAlign = 'center';
    ctx.fillText('Tungtungcan', player.x + 30, player.y - 10);
}

function animate(timestamp) {
    if (gameState !== 'PLAYING') return;

    const deltaTime = timestamp - lastTime;
    lastTime = timestamp;

    // Mobile controls
    if (platform === 'mobile') {
        if (mobileControls.up) {
            player.y -= player.speed;
            if (player.y < 0) player.y = 0;
        }
        if (mobileControls.down) {
            player.y += player.speed;
            if (player.y > canvas.height - player.height) player.y = canvas.height - player.height;
        }
        if (mobileControls.shoot) {
            shoot();
        }
    }

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    drawPlayer();

    // Optimized: filter instead of splice in loop
    for (let i = particles.length - 1; i >= 0; i--) {
        if (particles[i].alpha <= 0) {
            particles.splice(i, 1);
        } else {
            particles[i].update();
        }
    }

    for (let i = 0; i < projectiles.length; i++) {
        projectiles[i].update();
    }

    for (let i = 0; i < bossProjectiles.length; i++) {
        bossProjectiles[i].update();
    }

    for (let i = 0; i < enemies.length; i++) {
        enemies[i].update();
    }

    checkCollisions();
    animationId = requestAnimationFrame(animate);
}

function levelUp() {
    gameState = 'SHOP';
    document.getElementById('shopScreen').classList.add('active');
    cancelAnimationFrame(animationId);
    clearInterval(spawnInterval);
    updateUI();
}

function startGame() {
    gameState = 'PLAYING';
    score = 0;
    money = 0;
    level = 1;
    wave = 1;

    // Load selected costume
    loadCostumeSelection();

    player.health = player.maxHealth;
    enemies = [];
    projectiles = [];
    bossProjectiles = [];
    particles = [];

    upgrades = { damage: 1, speed: 1, health: 1 };

    enemiesSpawnedInWave = 0;
    enemiesKilledInWave = 0;
    totalWaveEnemies = getEnemiesForWave(level);

    updateUI();

    document.getElementById('platformScreen').classList.remove('active');
    document.getElementById('difficultyScreen').classList.remove('active');
    document.getElementById('startScreen').classList.remove('active');
    document.getElementById('gameOverScreen').classList.remove('active');
    document.getElementById('shopScreen').classList.remove('active');

    // Show mobile controls if mobile
    if (platform === 'mobile') {
        document.getElementById('mobileControls').style.display = 'block';
        document.getElementById('mobileSettings').style.display = 'block';
    }

    if (spawnInterval) clearInterval(spawnInterval);
    spawnInterval = setInterval(spawnEnemy, 2000);
    animate(0);

    if (audioCtx.state === 'suspended') {
        audioCtx.resume();
    }
}

function nextLevel() {
    level++;
    gameState = 'PLAYING';
    document.getElementById('shopScreen').classList.remove('active');

    enemiesSpawnedInWave = 0;
    enemiesKilledInWave = 0;
    totalWaveEnemies = getEnemiesForWave(level);

    enemies = [];
    projectiles = [];
    bossProjectiles = [];

    let rate = 2000;
    if (level % 5 !== 0) {
        rate = Math.max(800, 2000 - (level * 100));
    }

    if (spawnInterval) clearInterval(spawnInterval);
    spawnInterval = setInterval(spawnEnemy, rate);

    animate(0);
    updateUI();
}

function pauseGame() {
    gameState = 'PAUSED';
    cancelAnimationFrame(animationId);
    clearInterval(spawnInterval);
    document.getElementById('pauseScreen').classList.add('active');
}

function resumeGame() {
    gameState = 'PLAYING';
    document.getElementById('pauseScreen').classList.remove('active');

    // Restart spawn interval
    let rate = 2000;
    if (level % 5 !== 0) {
        rate = Math.max(800, 2000 - (level * 100));
    }
    if (spawnInterval) clearInterval(spawnInterval);
    spawnInterval = setInterval(spawnEnemy, rate);

    animate(performance.now());
}

function quitGame() {
    gameState = 'PLATFORM';
    cancelAnimationFrame(animationId);
    clearInterval(spawnInterval);

    // Reset everything
    enemies = [];
    projectiles = [];
    bossProjectiles = [];
    particles = [];

    document.getElementById('pauseScreen').classList.remove('active');
    document.getElementById('platformScreen').classList.add('active');
    document.getElementById('mobileControls').style.display = 'none';
    document.getElementById('mobileSettings').style.display = 'none';
}

function endGame() {
    gameState = 'GAMEOVER';
    cancelAnimationFrame(animationId);
    clearInterval(spawnInterval);
    document.getElementById('finalScore').innerText = score;
    document.getElementById('gameOverScreen').classList.add('active');

    // Save highest level reached
    saveHighestLevel(level);

    // Save score to leaderboard
    if (currentUser) {
        saveScore(currentUser, score, level);
    }

    // Hide mobile controls
    document.getElementById('mobileControls').style.display = 'none';
    document.getElementById('mobileSettings').style.display = 'none';
}

// Shop Logic
window.game = {
    buyUpgrade: (type) => {
        let cost = 0;
        if (type === 'damage') cost = Math.floor(50 * Math.pow(1.5, upgrades.damage));
        if (type === 'speed') cost = Math.floor(100 * Math.pow(1.5, upgrades.speed));
        if (type === 'health') cost = Math.floor(75 * Math.pow(1.5, upgrades.health));

        if (money >= cost) {
            money -= cost;
            playSound('upgrade');
            if (type === 'damage') {
                player.damage += 20;
                upgrades.damage++;
                alert('Hasar Yükseltildi! 💥');
            }
            if (type === 'speed') {
                player.fireRate = Math.max(100, player.fireRate - 50);
                upgrades.speed++;
                alert('Hız Yükseltildi! ⚡');
            }
            if (type === 'health') {
                player.health = Math.min(player.maxHealth, player.health + 50);
                player.maxHealth += 20;
                upgrades.health++;
                alert('Can Geliştirildi! ❤️');
            }
            updateUI();
        } else {
            alert(`Yetersiz Kapak! Gerekli: ${cost} 🧢`);
        }
    }
};

// Event Listeners
document.addEventListener('DOMContentLoaded', () => {
    // Initialize auth and check session
    if (initializeAuth()) {
        // User has active session, skip login
        document.getElementById('loginScreen').classList.remove('active');
        if (isMobileDevice()) {
            platform = 'mobile';
            document.getElementById('difficultyScreen').classList.add('active');
        } else {
            document.getElementById('platformScreen').classList.add('active');
            document.getElementById('currentUsername').textContent = currentUser;
        }
    }

    // Go to Register from Login
    const goToRegisterBtn = document.getElementById('goToRegisterButton');
    if (goToRegisterBtn) goToRegisterBtn.addEventListener('click', () => {
        document.getElementById('loginScreen').classList.remove('active');
        document.getElementById('registerScreen').classList.add('active');
    });

    // Go to Login from Register
    const goToLoginBtn = document.getElementById('goToLoginButton');
    if (goToLoginBtn) goToLoginBtn.addEventListener('click', () => {
        document.getElementById('registerScreen').classList.remove('active');
        document.getElementById('loginScreen').classList.add('active');
    });
    // Login Button
    const loginBtn = document.getElementById('loginButton');
    if (loginBtn) loginBtn.addEventListener('click', async () => {
        const username = document.getElementById('loginUsernameInput').value.trim();
        const password = document.getElementById('loginPasswordInput').value;
        const errorDiv = document.getElementById('loginError');

        if (!username || !password) {
            errorDiv.textContent = '⚠️ Lütfen tüm alanları doldurun!';
            errorDiv.style.display = 'block';
            return;
        }

        if (await cloudCheckUser(username, password)) {
            setSession(username); // Save session
            document.getElementById('loginScreen').classList.remove('active');

            // Show platform screen or auto-detect mobile
            if (isMobileDevice()) {
                platform = 'mobile';
                document.getElementById('difficultyScreen').classList.add('active');
            } else {
                document.getElementById('platformScreen').classList.add('active');
                document.getElementById('currentUsername').textContent = username;
            }
        } else {
            errorDiv.textContent = '❌ Kullanıcı adı veya şifre hatalı!';
            errorDiv.style.display = 'block';
        }
    });

    // Register Button
    const registerBtn = document.getElementById('registerButton');
    if (registerBtn) registerBtn.addEventListener('click', async () => {
        const username = document.getElementById('registerUsernameInput').value.trim();
        const password = document.getElementById('registerPasswordInput').value;
        const confirmPassword = document.getElementById('registerPasswordConfirmInput').value;
        const errorDiv = document.getElementById('registerError');

        if (!username || !password || !confirmPassword) {
            errorDiv.textContent = '⚠️ Lütfen tüm alanları doldurun!';
            errorDiv.style.display = 'block';
            return;
        }

        if (password !== confirmPassword) {
            errorDiv.textContent = '❌ Şifreler eşleşmiyor!';
            errorDiv.style.display = 'block';
            return;
        }

        if (!isValidUsername(username)) {
            errorDiv.textContent = '❌ Geçersiz kullanıcı adı! Lütfen başka bir isim kullanın (3-20 karakter).';
            errorDiv.style.display = 'block';
            return;
        }

        if (await cloudUserExists(username)) {
            errorDiv.textContent = '❌ Bu kullanıcı adı zaten alınmış!';
            errorDiv.style.display = 'block';
            return;
        }

        await cloudSaveUser(username, password);
        errorDiv.textContent = '✅ Kayıt başarılı! Giriş yapabilirsiniz.';
        errorDiv.style.color = '#10b981';
        errorDiv.style.display = 'block';

        // Auto switch to login after 2 seconds
        setTimeout(() => {
            document.getElementById('registerScreen').classList.remove('active');
            document.getElementById('loginScreen').classList.add('active');
        }, 2000);
    });

    // View Leaderboard Button
    const viewLeaderboardBtn = document.getElementById('viewLeaderboardButton');
    if (viewLeaderboardBtn) viewLeaderboardBtn.addEventListener('click', () => {
        displayLeaderboard();
        document.getElementById('platformScreen').classList.remove('active');
        document.getElementById('leaderboardScreen').classList.add('active');
    });

    // Close Leaderboard Button
    const closeLeaderboardBtn = document.getElementById('closeLeaderboard');
    if (closeLeaderboardBtn) closeLeaderboardBtn.addEventListener('click', () => {
        document.getElementById('leaderboardScreen').classList.remove('active');
        document.getElementById('platformScreen').classList.add('active');
    });

    // View Costumes Button
    const viewCostumesBtn = document.getElementById('viewCostumesButton');
    if (viewCostumesBtn) viewCostumesBtn.addEventListener('click', () => {
        displayCostumes();
        document.getElementById('platformScreen').classList.remove('active');
        document.getElementById('costumeScreen').classList.add('active');
    });

    // Close Costume Screen
    const closeCostumeBtn = document.getElementById('closeCostumeScreen');
    if (closeCostumeBtn) closeCostumeBtn.addEventListener('click', () => {
        document.getElementById('costumeScreen').classList.remove('active');
        document.getElementById('platformScreen').classList.add('active');
    });

    // Logout Button
    const logoutBtn = document.getElementById('logoutButton');
    if (logoutBtn) logoutBtn.addEventListener('click', () => {
        clearSession();
        currentUser = null;
        document.getElementById('platformScreen').classList.remove('active');
        document.getElementById('loginScreen').classList.add('active');
    });

    // Room System Buttons
    const createRoomBtn = document.getElementById('createRoomButton');
    if (createRoomBtn) createRoomBtn.addEventListener('click', createRoom);

    const joinRoomBtn = document.getElementById('joinRoomButton');
    if (joinRoomBtn) joinRoomBtn.addEventListener('click', () => {
        const code = document.getElementById('joinRoomInput').value;
        if (code.length >= 4) {
            joinRoom(code);
        } else {
            alert('⚠️ Lütfen geçerli bir oda kodu girin!');
        }
    });

    const leaveRoomBtn = document.getElementById('leaveRoomButton');
    if (leaveRoomBtn) leaveRoomBtn.addEventListener('click', leaveRoom);

    // Platform Selection
    const pcBtn = document.getElementById('pcButton');
    if (pcBtn) pcBtn.addEventListener('click', () => {
        platform = 'pc';
        document.getElementById('platformScreen').classList.remove('active');
        document.getElementById('difficultyScreen').classList.add('active');
    });

    const mobileBtn = document.getElementById('mobileButton');
    if (mobileBtn) mobileBtn.addEventListener('click', () => {
        platform = 'mobile';
        document.getElementById('platformScreen').classList.remove('active');
        document.getElementById('difficultyScreen').classList.add('active');
    });

    // Difficulty Selection
    const easyBtn = document.getElementById('easyButton');
    if (easyBtn) easyBtn.addEventListener('click', () => {
        difficulty = 'easy';
        document.getElementById('difficultyScreen').classList.remove('active');
        document.getElementById('startScreen').classList.add('active');
    });

    const mediumBtn = document.getElementById('mediumButton');
    if (mediumBtn) mediumBtn.addEventListener('click', () => {
        difficulty = 'medium';
        document.getElementById('difficultyScreen').classList.remove('active');
        document.getElementById('startScreen').classList.add('active');
    });

    const hardBtn = document.getElementById('hardButton');
    if (hardBtn) hardBtn.addEventListener('click', () => {
        difficulty = 'hard';
        document.getElementById('difficultyScreen').classList.remove('active');
        document.getElementById('startScreen').classList.add('active');
    });

    // Start Game
    const startBtn = document.getElementById('startButton');
    if (startBtn) startBtn.addEventListener('click', startGame);

    const restartBtn = document.getElementById('restartButton');
    if (restartBtn) restartBtn.addEventListener('click', startGame);

    const nextLvlBtn = document.getElementById('nextLevelButton');
    if (nextLvlBtn) nextLvlBtn.addEventListener('click', nextLevel);

    // Pause Menu Buttons
    const resumeBtn = document.getElementById('resumeButton');
    if (resumeBtn) resumeBtn.addEventListener('click', resumeGame);

    const quitBtn = document.getElementById('quitButton');
    if (quitBtn) quitBtn.addEventListener('click', quitGame);

    // Game Over Quit Button
    const quitGameBtn = document.getElementById('quitGameButton');
    if (quitGameBtn) quitGameBtn.addEventListener('click', () => {
        document.getElementById('gameOverScreen').classList.remove('active');
        document.getElementById('platformScreen').classList.add('active');
    });

    // Mobile Settings Button
    const mobileSettingsBtn = document.querySelector('#mobileSettings button');
    if (mobileSettingsBtn) mobileSettingsBtn.addEventListener('click', pauseGame);

    // Mobile Controls
    const btnUp = document.getElementById('btnUp');
    if (btnUp) {
        btnUp.addEventListener('touchstart', (e) => {
            e.preventDefault();
            mobileControls.up = true;
        });
        btnUp.addEventListener('touchend', () => {
            mobileControls.up = false;
        });
        btnUp.addEventListener('mousedown', () => {
            mobileControls.up = true;
        });
        btnUp.addEventListener('mouseup', () => {
            mobileControls.up = false;
        });
    }

    const btnDown = document.getElementById('btnDown');
    if (btnDown) {
        btnDown.addEventListener('touchstart', (e) => {
            e.preventDefault();
            mobileControls.down = true;
        });
        btnDown.addEventListener('touchend', () => {
            mobileControls.down = false;
        });
        btnDown.addEventListener('mousedown', () => {
            mobileControls.down = true;
        });
        btnDown.addEventListener('mouseup', () => {
            mobileControls.down = false;
        });
    }

    const btnShoot = document.getElementById('btnShoot');
    if (btnShoot) {
        btnShoot.addEventListener('touchstart', (e) => {
            e.preventDefault();
            mobileControls.shoot = true;
        });
        btnShoot.addEventListener('touchend', () => {
            mobileControls.shoot = false;
        });
        btnShoot.addEventListener('mousedown', () => {
            mobileControls.shoot = true;
        });
        btnShoot.addEventListener('mouseup', () => {
            mobileControls.shoot = false;
        });
    }

    updateUI();
});
