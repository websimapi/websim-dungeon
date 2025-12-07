import * as THREE from 'https://esm.sh/three@0.160.0';
import { MeshFactory } from './MeshFactory.js';
import { VFXSystem } from './VFXSystem.js';
import { InputManager } from './InputManager.js';
import { COMBAT_CONFIG } from './Constants.js';
import { BuffSystem, BUFF_TYPES } from './BuffSystem.js';
import { SpellDatabase } from './SpellDatabase.js';

import { SceneManager } from './SceneManager.js';
import { MapManager } from './MapManager.js';
import { EntityManager } from './EntityManager.js';
import { MultiplayerManager } from './MultiplayerManager.js';

export class Game {
    constructor(inventorySystem, itemFactory) {
        this.inventory = inventorySystem;
        this.factory = itemFactory;
        
        this.gameState = 'MENU'; // MENU, PLAYING
        this.multiplayer = new MultiplayerManager(this);

        // Time management
        this.clock = new THREE.Clock();
        
        // Pre-cache torch model to avoid hitching when equipping
        this.cachedTorchModel = null;
        // Don't initialize immediately - wait until scene is ready
        requestAnimationFrame(() => this.initializeTorchCache());
        
        // Connect Events
        this.inventory.onDropItem = (item) => this.dropItemIntoWorld(item);
        this.inventory.onItemRightClick = (item) => this.handleConsumable(item);

        // Initialize vectors
        this.attackDirection = new THREE.Vector3(0, 0, 1);
        this.dashVelocity = new THREE.Vector3(0, 0, 0);
        this.playerVelocity = new THREE.Vector3(0, 0, 0); 

        // Combo System State
        this.comboStep = 0;
        this.lastComboTime = 0;
        this.isAttacking = false;
        this.attackProgress = 0; 
        this.attackDuration = 0;
        this.queuedAttackDir = null;
        this.currentAttackConfig = COMBAT_CONFIG.SIZES.small; 
        this.currentAttackType = COMBAT_CONFIG.ATTACK_TYPE.SLASH;
        this.currentHand = 'right'; 
        this.activeWeaponItem = null; 

        // Weapon System
        this.activeWeaponSet = 0; 
        this.lastWeaponStateHash = '';
        this.isWeaponHolstered = false;

        // Spell System State
        this.spellDB = SpellDatabase;
        this.knownSpells = ['firemote'];
        this.memorizedSpells = [null, null, null, null, null, null]; // 6 Slots
        this.activeSpellIndex = null; // null or 0-5
        this.isChannelingSpell = false;
        this.spellChannelTimer = 0;
        this.spellReadyToFire = false;
        this.projectiles = []; // Active projectiles

        // Screen Shake State
        this.shake = { intensity: 0, decay: COMBAT_CONFIG.SHAKE_DECAY };
        this.cameraBasePos = new THREE.Vector3(20, 20, 20);

        // Dash & I-Frames & Roll
        this.lastDashTime = 0;
        this.invincibleTimer = 0; 
        this.isRolling = false;
        this.rollTimer = 0;
        this.rollDuration = 0;
        this.rollVector = new THREE.Vector3();
        
        // Falling
        this.isFalling = false;
        
        // Zoom Control
        this.targetZoom = 1.0;
        window.addEventListener('wheel', (e) => {
            if(this.ui && this.ui.isMenuOpen()) return;
            e.preventDefault();
            const delta = Math.sign(e.deltaY) * -0.2;
            this.targetZoom = Math.max(1.0, Math.min(4.0, this.targetZoom + delta));
        }, { passive: false });

        // Initialize Systems
        this.sceneManager = new SceneManager();
        this.vfx = new VFXSystem(this.sceneManager.scene);
        this.input = new InputManager();
        
        this.mapManager = new MapManager(this);
        this.entityManager = new EntityManager(this);
        
        // Multiplayer Init
        this.multiplayer.initialize();

        // Shortcuts for convenience
        this.scene = this.sceneManager.scene;
        this.camera = this.sceneManager.camera;
        this.renderer = this.sceneManager.renderer;
        this.raycaster = new THREE.Raycaster();
        this.input.callbacks.onMouseDown = this.onMouseDown.bind(this);

        // Player & Target UI
        this.targetIndicator = new THREE.Mesh(
            new THREE.RingGeometry(0.5, 0.7, 32),
            new THREE.MeshBasicMaterial({ color: 0x00ff00, transparent: true, opacity: 0.8, side: THREE.DoubleSide })
        );
        this.targetIndicator.rotation.x = -Math.PI / 2;
        this.targetIndicator.visible = false;
        this.scene.add(this.targetIndicator);

        // Player Setup
        this.player = MeshFactory.createKobold();
        this.player.buffs = []; 
        this.scene.add(this.player);

        // Player Light
        this.playerLight = new THREE.PointLight(0xffaa00, 2.0, 25);
        this.playerLight.castShadow = false;
        this.playerLight.position.y = 1.0;
        this.player.add(this.playerLight);
        
        // Spell Hand Lights (for casting visual)
        this.leftHandLight = new THREE.PointLight(0x00ffff, 0, 5);
        this.rightHandLight = new THREE.PointLight(0x00ffff, 0, 5);
        this.player.userData.leftArm.add(this.leftHandLight);
        this.player.userData.rightArm.add(this.rightHandLight);

        this.weaponHolder = this.player.userData.weaponHolder;
        this.shieldHolder = this.player.userData.shieldHolder;
        this.rightArm = this.player.userData.rightArm;
        this.leftArm = this.player.userData.leftArm;
        
        // --- VISUALS ---
        
        const createSlashMaterial = (color) => {
             return new THREE.ShaderMaterial({
                uniforms: {
                    uProgress: { value: 0.0 },
                    uDir: { value: 1.0 }, 
                    uColor: { value: new THREE.Color(color) }
                },
                transparent: true,
                side: THREE.DoubleSide,
                depthWrite: false,
                vertexShader: `
                    varying vec2 vUv;
                    void main() {
                        vUv = uv;
                        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                    }
                `,
                fragmentShader: `
                    uniform float uProgress;
                    uniform float uDir;
                    uniform vec3 uColor;
                    varying vec2 vUv;

                    void main() {
                        float radialAlpha = smoothstep(0.0, 0.2, vUv.y) * (1.0 - smoothstep(0.8, 1.0, vUv.y));

                        if (uDir < 0.0) {
                            if (vUv.x > uProgress) discard;
                        } else {
                            float currentThreshold = 1.0 - uProgress;
                            if (vUv.x < currentThreshold) discard;
                        }
                        
                        float fade = 1.0;
                        if(uProgress > 0.8) fade = 1.0 - smoothstep(0.8, 1.0, uProgress);

                        gl_FragColor = vec4(uColor, radialAlpha * fade); 
                    }
                `
             });
        };
        
        this.slashMaterial = createSlashMaterial(0xffffff);
        
        // 1. Arc Slash (Swords/Clubs)
        const slashGeo = new THREE.RingGeometry(
            COMBAT_CONFIG.SIZES.small.inner, 
            COMBAT_CONFIG.SIZES.small.outer, 
            32, 
            1, 
            (-Math.PI/2) - (COMBAT_CONFIG.SIZES.small.angle/2), 
            COMBAT_CONFIG.SIZES.small.angle
        );
        this.setupRingUVs(slashGeo, COMBAT_CONFIG.SIZES.small);
        
        this.slashMeshHorizontal = new THREE.Mesh(slashGeo, this.slashMaterial);
        this.slashMeshHorizontal.rotation.x = -Math.PI / 2;
        this.slashMeshHorizontal.position.y = 0.5;
        this.slashMeshHorizontal.visible = false;
        this.player.add(this.slashMeshHorizontal);
        
        // 2. Thrust Slash (Spears)
        const thrustGeo = new THREE.PlaneGeometry(5.0, 1.0);
        thrustGeo.translate(2.5, 0, 0); 
        
        this.slashMeshThrust = new THREE.Mesh(thrustGeo, this.slashMaterial);
        this.slashMeshThrust.rotation.x = -Math.PI / 2; 
        this.slashMeshThrust.rotation.z = -Math.PI / 2; 
        this.slashMeshThrust.position.y = 0.5;
        this.slashMeshThrust.visible = false;
        this.player.add(this.slashMeshThrust);

        this.activeSlashMesh = this.slashMeshHorizontal;
        
        // Player Data
        this.playerStats = {
            hp: 80, 
            maxHp: 100,
            stamina: 100,
            maxStamina: 100,
            mana: 0,
            maxMana: 100, 
            recoverableHp: 0,
            armor: 0,
            magicResist: 0,
            fireResist: 0,
            gold: 0,
            knockbackPower: 0.8,
            intellect: 0,
            memory: 20,
            maxMemory: 20
        };
        this.player.playerStats = this.playerStats; 
        this.uiStats = {
            hpBar: document.getElementById('player-hp-bar'),
            recoverableBar: document.getElementById('player-recoverable-bar'),
            staminaBar: document.getElementById('player-stamina-bar'),
            manaBar: document.getElementById('player-mana-bar'),
            manaContainer: document.getElementById('mana-bar-container'),
            goldDisplay: document.getElementById('gold-display'),
            statHp: document.getElementById('stat-hp'),
            statStamina: document.getElementById('stat-stamina'),
            statArmor: document.getElementById('stat-armor'),
            statMana: document.getElementById('stat-mana')
        };
        
        // Blocking
        this.isBlocking = false;
        
        // Death Logic
        this.isDead = false;
        document.getElementById('respawn-btn').addEventListener('click', () => this.respawn());
        document.getElementById('return-menu-btn').addEventListener('click', () => this.returnToMainMenu());

        // Inventory Event Observer for Joysticks
        const winContainer = document.getElementById('windows-container');
        if (winContainer) {
            const invObserver = new MutationObserver((mutations) => {
                const isOpen = this.ui && this.ui.isMenuOpen();
                this.input.setJoysticksVisible(!isOpen);
            });
            invObserver.observe(winContainer, { attributes: true, subtree: true });
        }

        // Map State Proxies (for compatibility with old code logic or getters)
        this.currentMapMode = 'test';
        this.arenaState = {
            active: false,
            wave: 0,
            complete: false,
            pedestal: null
        };

        // Loop
        this.animate = this.animate.bind(this);
        requestAnimationFrame(this.animate);
    }
    
    // Proxy methods for compatibility and convenience
    get enemies() { return this.entityManager.enemies; }
    get chests() { return this.entityManager.chests; }
    get items() { return this.entityManager.items; }
    get torches() { return this.entityManager.torches; }
    set enemies(v) { this.entityManager.enemies = v; }
    set chests(v) { this.entityManager.chests = v; }
    set items(v) { this.entityManager.items = v; }
    
    loadTestMap() { this.mapManager.loadTestMap(); }
    loadArenaMap() { this.mapManager.loadArenaMap(); }
    loadDungeonMap() { this.mapManager.loadDungeonMap(); }

    initializeTorchCache() {
        // Pre-generate and immediately hide to pre-warm shaders
        this.cachedTorchModel = MeshFactory.createTorch(false);
        this.cachedTorchModel.visible = false;
        this.cachedTorchModel.position.set(0, -1000, 0); // Move far away
        this.scene.add(this.cachedTorchModel); // Keep in scene to warm shaders
        
        // Force a render to compile shaders now
        this.sceneManager.render();
    }

    setupRingUVs(geometry, config) {
        const posAttribute = geometry.attributes.position;
        const uvAttribute = geometry.attributes.uv;
        const count = posAttribute.count;

        for (let i = 0; i < count; i++) {
            const x = posAttribute.getX(i);
            const y = posAttribute.getY(i);
            
            const len = Math.sqrt(x*x + y*y);
            const t = (len - config.inner) / (config.outer - config.inner);
            
            let angle = Math.atan2(y, x);
            const startAngle = (-Math.PI/2) - (config.angle/2);
            let relAngle = angle - startAngle;
            while(relAngle < 0) relAngle += Math.PI * 2;
            const u = relAngle / config.angle;

            uvAttribute.setXY(i, u, t);
        }
        uvAttribute.needsUpdate = true;
    }

    getResolvedLoadout() {
        if (this.isWeaponHolstered) return { main: null, off: null };

        const set1 = this.inventory.containers.find(c => c.element.id === 'slot-mainhand');
        const set2 = this.inventory.containers.find(c => c.element.id === 'slot-offhand');

        const activeContainer = this.activeWeaponSet === 0 ? set1 : set2;
        const inactiveContainer = this.activeWeaponSet === 0 ? set2 : set1;

        let main = null;
        let off = null;

        if (activeContainer) {
            main = activeContainer.items[0] || null;
            off = activeContainer.items[1] || null;
        }

        if (!off && inactiveContainer && inactiveContainer.items.length > 0) {
            const potentialShield = inactiveContainer.items.find(i => i.id === 'shield' || i.id === 'scrap_shield');
            if (potentialShield) {
                off = potentialShield;
            }
        }

        return { main, off };
    }

    grantStartingLoadout() {
        const belt = this.inventory.containers.find(c => c.element.id === 'belt-grid');
        const primary = this.inventory.containers.find(c => c.element.id === 'slot-mainhand');
        
        if (belt) {
            const potion = this.factory.createItem('potion');
            const bandage = this.factory.createItem('bandage');
            belt.addItemAt(potion, 0, 0);
            belt.addItemAt(bandage, 1, 0);
        }
        
        if (primary) {
            const weapons = ['sword', 'dagger', 'greatsword', 'spear', 'club'];
            const randomWepId = weapons[Math.floor(Math.random() * weapons.length)];
            const startingWeapon = this.factory.createItem(randomWepId, 'Common');
            primary.addItemAt(startingWeapon, 0, 0);
        }
    }
    
    spawnChest(pos, rot, size, type) { this.entityManager.spawnChest(pos, rot, size, type); }

    startNextWave() {
        this.arenaState.pedestal = null; 
        this.arenaState.wave++;
        this.arenaState.complete = false;
        
        this.chests.forEach(c => {
             this.scene.remove(c.mesh);
             if (c.activeContainer) {
                 const wrapper = document.getElementById('wrapper-' + c.id);
                 if(wrapper) wrapper.remove();
             }
        });
        this.entityManager.chests = [];
        this.inventory.containers = this.inventory.containers.filter(c => !c.element.id.startsWith('chest-'));

        this.ui.spawnDamageNumber(`WAVE ${this.arenaState.wave}`, this.player.position.clone().add(new THREE.Vector3(0,3,0)), '#ff0000');
        
        const count = 2 + this.arenaState.wave;
        const radius = 8;
        for(let i=0; i<count; i++) {
            const angle = (i / count) * Math.PI * 2;
            const x = Math.cos(angle) * radius;
            const z = Math.sin(angle) * radius;
            const pos = new THREE.Vector3(x, 0, z);
            this.entityManager.spawnCultists(1, [pos]);
        }
        
        this.vfx.spawnDashEffect(new THREE.Vector3(0, 10, 0), new THREE.Vector3(0,0,0));
    }
    
    startCast(name, duration, callback, options = { allowMove: false }) {
        if (this.currentCast) return false; 
        this.currentCast = { name, duration, timer: 0, callback, allowMove: options.allowMove };
        return true;
    }
    
    cancelCast() {
        if (this.currentCast) this.currentCast = null;
        this.isChannelingSpell = false;
        this.spellReadyToFire = false;
        this.spellChannelTimer = 0;
        this.resetHands();
    }

    dropItemIntoWorld(item) {
        const dropDist = 2;
        const x = this.player.position.x + (Math.random() - 0.5) * dropDist;
        const z = this.player.position.z + (Math.random() - 0.5) * dropDist;
        this.entityManager.createWorldItem(item.id, item.color, x, z);
    }
    
    attemptHotbarUse(index) {
        const belt = this.inventory.containers.find(c => c.element.id === 'belt-grid');
        if (belt) {
            const item = belt.items.find(i => i.x === index);
            if (item) this.handleConsumable(item);
        }
    }
    
    selectSpell(index) {
        if (this.memorizedSpells[index]) {
            if (this.activeSpellIndex === index) {
                this.activeSpellIndex = null;
                this.ui.spawnDamageNumber("Spells Holstered", this.player.position.clone().add(new THREE.Vector3(0,2,0)), '#fff');
            } else {
                this.activeSpellIndex = index;
                const spell = this.spellDB[this.memorizedSpells[index]];
                this.ui.spawnDamageNumber(`${spell.name} Ready`, this.player.position.clone().add(new THREE.Vector3(0,2,0)), spell.color);
            }
            this.ui.updateSpellHotbar();
            this.lastWeaponStateHash = 'FORCE_UPDATE';
            this.updatePlayerWeapon();
        }
    }

    handleConsumable(item) {
        if(this.currentCast) return; 

        if (item.container && (item.container.element.id.startsWith('chest-') || item.container.element.id.includes('-loot') || item.container.element.id.includes('-equip'))) {
             const backpack = this.inventory.containers.find(c => c.element.id === 'backpack-grid');
             const belt = this.inventory.containers.find(c => c.element.id === 'belt-grid');
             
             const originalContainer = item.container;
             
             let moved = false;
             if (backpack && backpack.addItemAuto(item)) moved = true;
             else if (belt && belt.addItemAuto(item)) moved = true;

             if (moved) {
                 originalContainer.removeItem(item);
                 this.inventory.playSound('pickup');
                 return;
             } else {
                 this.inventory.playSound('error');
                 return;
             }
        }

        const def = this.factory.definitions[item.id];
        if (!item.type || item.type !== 'consumable') return;

        let castTime = 3.0;
        let actionName = "Using Item...";
        if (item.effect === 'heal_direct' || item.effect === 'heal_hot') { actionName = "Drinking Potion..."; castTime = 3.0; } 
        else if (item.effect === 'bandage') { actionName = "Bandaging..."; castTime = 5.0; }
        else if (item.effect === 'restore_mana') { actionName = "Restoring Mana..."; castTime = 3.0; }

        this.startCast(actionName, castTime, () => {
            let used = false;
            if (item.effect === 'heal_direct' || item.effect === 'heal_hot') {
                const healAmount = item.healAmount || 20;
                const duration = item.healDuration || 20;
                const amountPerTick = healAmount / duration; 
                BuffSystem.applyBuff(this.player, BUFF_TYPES.REGEN, duration, { amountPerTick: amountPerTick });
                this.ui.spawnDamageNumber("Regen Applied", this.player.position.clone().add(new THREE.Vector3(0,2,0)), '#00ff00');
                used = true;
            } else if (item.effect === 'bandage') {
                if (this.playerStats.recoverableHp > 0) {
                    const healPower = item.amount || 20;
                    const convertAmt = Math.min(this.playerStats.recoverableHp, healPower);
                    this.playerStats.recoverableHp -= convertAmt;
                    this.playerStats.hp = Math.min(this.playerStats.maxHp, this.playerStats.hp + convertAmt);
                    this.ui.spawnDamageNumber("+" + convertAmt, this.player.position.clone().add(new THREE.Vector3(0,2,0)), '#00ff00');
                    used = true;
                } else {
                    this.ui.spawnDamageNumber("No Wounds", this.player.position.clone().add(new THREE.Vector3(0,2,0)));
                }
            } else if (item.effect === 'restore_mana') {
                const amount = item.amount || 30;
                this.playerStats.mana = Math.min(this.playerStats.maxMana, this.playerStats.mana + amount);
                this.ui.spawnDamageNumber("+" + amount + " Mana", this.player.position.clone().add(new THREE.Vector3(0,2,0)), '#00ffff');
                used = true;
            }

            if (used) {
                this.inventory.playSound('place');
                if (item.quantity > 1) {
                    item.quantity--;
                    if (item.container) item.container.renderItem(item);
                } else if (item.container) {
                    item.container.removeItem(item);
                }
            }
        }, { allowMove: true });
    }

    onMouseDown(event) {
        if (this.ui && this.ui.isMenuOpen()) return;
        if (this.gameState !== 'PLAYING') return;

        // Generic UI block check
        if (event.target.closest('.ui-window') || event.target.closest('#target-ui') || event.target.closest('#menu-btn') || event.target.closest('#hotbar-container') || event.target.closest('#spell-hotbar-container') || event.target.closest('#map-select') || event.target.closest('#death-screen')) return;
        
        if (this.isDead) return;

        this.mouseDown = true;
        this.interactionTarget = null; 
        this.autoAttackTarget = null; 
        
        if (event.button === 2) {
            // Right Click Logic handled in update loop for channeling
            // But if not spell casting, it might trigger attack
            if (this.activeSpellIndex === null) {
                this.performAttack(false); 
            }
            return;
        }

        if (event.button === 0) {
            this.raycaster.setFromCamera(this.input.pointer, this.camera);
            
            const enemyMeshes = this.enemies.map(d => d.mesh);
            const enemyHits = this.raycaster.intersectObjects(enemyMeshes, true);
            const validEnemyHit = enemyHits.find(hit => hit.object.name !== 'slashEffect' && !hit.object.userData.isDecal);

            if (validEnemyHit) {
                let hitRoot = validEnemyHit.object;
                let hitEnemy = null;
                while (hitRoot) {
                    hitEnemy = this.enemies.find(e => e.mesh === hitRoot);
                    if (hitEnemy) break;
                    hitRoot = hitRoot.parent;
                }
                if (hitEnemy) {
                    if (hitEnemy.type === 'pedestal') {
                         this.selectTarget(hitEnemy);
                         this.autoAttackTarget = hitEnemy;
                         return;
                    }

                    if (hitEnemy.dead) {
                        this.interactionTarget = hitEnemy;
                        this.targetEnemy = hitEnemy;
                        this.targetChest = null;
                        this.targetItem = null;
                        this.targetPos = null; 
                        
                        this.targetIndicator.material.color.setHex(0xffd700);
                        this.targetIndicator.visible = true;
                        this.targetIndicator.position.set(hitEnemy.mesh.position.x, 0.05, hitEnemy.mesh.position.z);
                    } else {
                        this.selectTarget(hitEnemy);
                        this.autoAttackTarget = hitEnemy;
                    }
                    return;
                }
            }

            const chestMeshes = this.chests.map(c => c.mesh);
            const chestHits = this.raycaster.intersectObjects(chestMeshes, true); 
            if (chestHits.length > 0) {
                let hitObj = chestHits[0].object;
                let chestRef = null;
                while(hitObj) {
                    const c = this.chests.find(x => x.mesh === hitObj);
                    if (c) { chestRef = c; break; }
                    hitObj = hitObj.parent;
                }
                if (chestRef) {
                    this.setChestTarget(chestRef);
                    return;
                }
            }

            let clickedItem = null;
            let minDist = 2.0; 
            for (const item of this.items) {
                const vec = new THREE.Vector3().copy(item.mesh.position);
                const dist = this.raycaster.ray.distanceSqToPoint(vec);
                if (dist < minDist) { clickedItem = item; minDist = dist; }
            }

            if (clickedItem) {
                this.targetItem = clickedItem;
                this.targetPos = null;
                this.targetEnemy = null;
                this.autoAttackTarget = null;
                this.sceneManager.outlinePass.visibleEdgeColor.setHex(0x00ffff); 
                this.sceneManager.outlinePass.selectedObjects = [clickedItem.mesh];
                this.targetIndicator.material.color.setHex(0x00ffff);
                this.ui.updateTargetUI();
                return;
            }
            
            if (this.mapManager.plane) {
                const hits = this.raycaster.intersectObject(this.mapManager.plane);
                if (hits.length > 0) {
                    const pt = hits[0].point;
                    const proxRadius = 2.0;
                    
                    let nearestChest = null;
                    let chestDist = 999;
                    for (const c of this.chests) {
                        const d = c.mesh.position.distanceTo(pt);
                        if (d < proxRadius && d < chestDist) {
                            chestDist = d;
                            nearestChest = c;
                        }
                    }

                    if (nearestChest) {
                        this.setChestTarget(nearestChest);
                        return;
                    }

                    let nearestCorpse = null;
                    let corpseDist = 999;
                    for (const e of this.enemies) {
                        if (!e.dead) continue;
                        const d = e.mesh.position.distanceTo(pt);
                        if (d < proxRadius && d < corpseDist) {
                            corpseDist = d;
                            nearestCorpse = e;
                        }
                    }

                    if (nearestCorpse) {
                        this.interactionTarget = nearestCorpse;
                        this.targetEnemy = nearestCorpse;
                        this.targetChest = null;
                        this.targetItem = null;
                        this.targetPos = null;
                        this.targetIndicator.material.color.setHex(0xffd700);
                        this.targetIndicator.visible = true;
                        this.targetIndicator.position.set(nearestCorpse.mesh.position.x, 0.05, nearestCorpse.mesh.position.z);
                        return;
                    }

                    this.targetPos = pt;
                    this.targetChest = null;
                    this.targetItem = null;
                    this.targetEnemy = null;
                    this.interactionTarget = null;
                    this.autoAttackTarget = null;
                    this.targetIndicator.visible = true;
                    this.targetIndicator.position.set(pt.x, 0.05, pt.z);
                    this.targetIndicator.material.color.setHex(0x00ff00);
                    
                    if (this.currentCast) this.cancelCast();
                }
            }
        }
    }
    
    setChestTarget(chest) {
        this.targetChest = chest;
        this.interactionTarget = chest; 
        this.targetPos = null; 
        this.targetItem = null;
        this.targetEnemy = null;
        this.targetIndicator.material.color.setHex(0xffd700);
        this.targetIndicator.visible = true;
        this.targetIndicator.position.set(chest.mesh.position.x, 0.05, chest.mesh.position.z);
    }
    
    onMouseMove(event) {
        if (this.ui && this.ui.isMenuOpen()) {
            this.hoverItem = null;
            return;
        }
        if (this.gameState !== 'PLAYING') return;

        this.raycaster.setFromCamera(this.input.pointer, this.camera);
        
        let hovered = null;
        let minDist = 2.0; 
        const playerPos = this.player.position;
        const checkRange = 25.0; 
        
        const checkIntersect = (objects) => {
             const hits = this.raycaster.intersectObjects(objects, true);
             return hits.length > 0 ? hits[0].object : null;
        };

        for (const item of this.items) {
            if (item.mesh.position.distanceToSquared(playerPos) > checkRange * checkRange) continue;
            const vec = new THREE.Vector3().copy(item.mesh.position);
            const dist = this.raycaster.ray.distanceSqToPoint(vec);
            if (dist < minDist) { hovered = item; minDist = dist; }
        }

        if (!hovered) {
             const chestMeshes = this.chests.map(c => c.mesh);
             const hitObj = checkIntersect(chestMeshes);
             if (hitObj) {
                  let chestRef = null;
                  let curr = hitObj;
                  while(curr) {
                      chestRef = this.chests.find(c => c.mesh === curr);
                      if (chestRef) break;
                      curr = curr.parent;
                  }
                  if (chestRef) hovered = chestRef;
             } else {
                  for (const c of this.chests) {
                       const d = this.raycaster.ray.distanceSqToPoint(c.mesh.position);
                       if (d < minDist) { hovered = c; minDist = d; }
                  }
             }
        }

        if (!hovered) {
             const validEnemies = this.enemies.filter(e => !e.dead || (e.dead && this.player.position.distanceTo(e.mesh.position) < checkRange));
             for(const e of validEnemies) {
                 const d = this.raycaster.ray.distanceSqToPoint(e.mesh.position);
                 if (d < minDist) { hovered = e; minDist = d; }
             }
        }

        this.hoverItem = hovered;
        
        if (hovered) {
             if (this.sceneManager.outlinePass.selectedObjects.length === 0 || this.sceneManager.outlinePass.selectedObjects[0] !== hovered.mesh) {
                  if (!this.targetEnemy || this.targetEnemy.dead) {
                      let color = 0x00ffff; 
                      if (this.chests.includes(hovered)) {
                          color = 0xffd700;
                      } else if (this.enemies.includes(hovered)) {
                          color = hovered.dead ? 0xffd700 : 0xff3300;
                      }

                      this.sceneManager.outlinePass.visibleEdgeColor.setHex(color);
                      this.sceneManager.outlinePass.selectedObjects = [hovered.mesh];
                  }
             }
        } else {
             if (!this.targetEnemy && !this.targetItem && !this.targetChest && !this.interactionTarget) {
                 this.sceneManager.outlinePass.selectedObjects = [];
             }
        }
    }
    
    selectTarget(enemy) {
        this.targetEnemy = enemy;
        const color = enemy.dead ? 0xffd700 : 0xff3300;
        this.sceneManager.outlinePass.visibleEdgeColor.setHex(color);
        const selected = [];
        enemy.mesh.traverse(c => {
           if (c.isMesh && c.name !== 'slashEffect' && !c.userData.isDecal) { selected.push(c); } 
        });
        this.sceneManager.outlinePass.selectedObjects = selected;
        this.ui.updateTargetUI();
    }
    
    addScreenShake(intensity) {
        this.shake.intensity = Math.min(1.5, this.shake.intensity + intensity);
    }

    performDash() {
        if (this.isRolling) return; 

        const now = performance.now();
        if (now - this.lastDashTime < COMBAT_CONFIG.DASH_COOLDOWN) return;
        if (this.playerStats.stamina < COMBAT_CONFIG.DASH_STAMINA_COST) return;

        let dashDir = new THREE.Vector3(0,0,0);
        
        const forward = new THREE.Vector3(-1, 0, -1).normalize();
        const right = new THREE.Vector3(1, 0, -1).normalize();

        if (this.input.joystickLeft.active) {
            dashDir.addScaledVector(forward, this.input.joystickLeft.y);
            dashDir.addScaledVector(right, this.input.joystickLeft.x);
        } else {
            if (this.input.keys.w) dashDir.add(forward);
            if (this.input.keys.s) dashDir.sub(forward);
            if (this.input.keys.a) dashDir.sub(right);
            if (this.input.keys.d) dashDir.add(right);
        }

        if (dashDir.lengthSq() < 0.1) {
            dashDir.set(0,0,1).applyQuaternion(this.player.quaternion);
        }
        
        dashDir.normalize();

        const hasMana = this.playerStats.mana > 0;
        
        this.lastDashTime = now;
        this.playerStats.stamina -= COMBAT_CONFIG.DASH_STAMINA_COST;
        this.invincibleTimer = COMBAT_CONFIG.DASH_IFRAMES;
        this.cancelCast();

        if (hasMana) {
            const distance = COMBAT_CONFIG.DASH_DISTANCE;
            const startPos = this.player.position.clone();
            let targetPos = startPos.clone().add(dashDir.multiplyScalar(distance));
            
            if (this.mapManager.dungeonGrid) {
                const steps = 10;
                const stepVec = new THREE.Vector3().subVectors(targetPos, startPos).divideScalar(steps);
                let checkPos = startPos.clone();
                
                for(let i=0; i<steps; i++) {
                    checkPos.add(stepVec);
                    const gx = Math.round(checkPos.x / this.mapManager.mapScale);
                    const gy = Math.round(checkPos.z / this.mapManager.mapScale);
                    if (gy >= 0 && gy < this.mapManager.dungeonGrid.length && gx >= 0 && gx < this.mapManager.dungeonGrid[0].length) {
                        if (this.mapManager.dungeonGrid[gy][gx] === 0) {
                            checkPos.sub(stepVec);
                            targetPos = checkPos;
                            break;
                        }
                    }
                }
            }

            this.vfx.spawnDashEffect(startPos, targetPos);
            this.player.position.copy(targetPos);
            this.player.lookAt(targetPos.clone().add(dashDir));
        } else {
            this.isRolling = true;
            this.rollTimer = 0;
            this.rollDuration = COMBAT_CONFIG.ROLL_DURATION;
            
            const speed = COMBAT_CONFIG.ROLL_DISTANCE / COMBAT_CONFIG.ROLL_DURATION;
            this.rollVector = dashDir.multiplyScalar(speed);
            
            this.player.lookAt(this.player.position.clone().add(dashDir));
            this.vfx.spawnSparks(this.player.position.clone(), dashDir); 
        }
    }

    performAttack(isAuto = false, forcedDir = null) {
        if (this.currentCast) this.cancelCast();
        if (this.ui && this.ui.isMenuOpen()) return;
        
        if (this.isDead || this.isRolling) return;
        if (this.isBlocking) return;
        
        if (this.activeSpellIndex !== null) return;

        let aimDir = null;
        if (forcedDir) {
            aimDir = forcedDir.clone();
        } else if (this.input.joystickRight.active) {
            const jx = this.input.joystickRight.x;
            const jy = this.input.joystickRight.y;
            const forward = new THREE.Vector3(-1, 0, -1).normalize();
            const right = new THREE.Vector3(1, 0, -1).normalize();
            aimDir = new THREE.Vector3().addScaledVector(forward, jy).addScaledVector(right, jx).normalize();
        } else if (this.autoAttackTarget && !this.autoAttackTarget.dead) {
             const toTarget = new THREE.Vector3().subVectors(this.autoAttackTarget.mesh.position, this.player.position);
             toTarget.y = 0;
             aimDir = toTarget.normalize();
        } else {
            this.raycaster.setFromCamera(this.input.pointer, this.camera);
            const aimPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -this.player.position.y);
            const lookPt = new THREE.Vector3();
            const hit = this.raycaster.ray.intersectPlane(aimPlane, lookPt);
            if (hit) {
                lookPt.y = this.player.position.y;
                aimDir = new THREE.Vector3().subVectors(lookPt, this.player.position).normalize();
            }
        }

        const now = performance.now();
        const cooldown = COMBAT_CONFIG.ATTACK_COOLDOWN;

        if (this.isAttacking) {
             // Queuing logic - only allow queuing if attack is nearly finished to prevent accidental double attacks
             if (this.attackProgress > 0.5) {
                this.attackQueued = true;
                this.attackQueueTime = now;
                this.queuedAttackDir = aimDir; 
             }
            return;
        }

        const { main, off } = this.getResolvedLoadout();
        const usingShield = off && (off.id === 'shield' || off.id === 'scrap_shield');

        let weaponToUse = null;
        let weaponHand = 'right';

        if (this.isWeaponHolstered) {
            weaponToUse = null; 
            weaponHand = (this.comboStep % 2 === 0) ? 'right' : 'left';
        } else {
            if (usingShield) {
                weaponToUse = main;
                weaponHand = 'right';
            } else {
                if (main || off) {
                    const hasMain = !!main;
                    const hasOff = !!off;
                    
                    if (hasMain && hasOff) {
                        weaponHand = (this.comboStep % 2 === 0) ? 'right' : 'left';
                        weaponToUse = (weaponHand === 'right') ? main : off;
                    } else if (hasMain) {
                        weaponHand = 'right';
                        weaponToUse = main;
                    } else if (hasOff) {
                        weaponHand = 'left';
                        weaponToUse = off;
                    }
                } else {
                    weaponHand = (this.comboStep % 2 === 0) ? 'right' : 'left';
                }
            }
        }

        this.activeWeaponItem = weaponToUse;
        this.currentHand = weaponHand;

        let weaponSize = 'small';
        let attackType = COMBAT_CONFIG.ATTACK_TYPE.SLASH;

        if (weaponToUse) {
            weaponSize = weaponToUse.size || 'small';
            const def = this.factory.definitions[weaponToUse.id];
            if (def && def.attackType) attackType = def.attackType;
        }
        
        this.currentAttackConfig = COMBAT_CONFIG.SIZES[weaponSize] || COMBAT_CONFIG.SIZES.small;
        this.currentAttackType = attackType;

        if (now - this.lastComboTime < COMBAT_CONFIG.COMBO_WINDOW) {
            this.comboStep++;
        } else {
            this.comboStep = 0;
        }

        if (now - (this.lastAttackTime || 0) < cooldown) return;

        this.playerStats.stamina = Math.max(0, this.playerStats.stamina - (20 + (this.comboStep * 2))); 
        this.targetPos = null;
        this.targetItem = null;

        if (aimDir) {
            const lookAtPos = this.player.position.clone().add(aimDir);
            this.player.lookAt(lookAtPos);
            this.attackDirection.copy(aimDir);
            
            this.playerVelocity.copy(this.attackDirection).multiplyScalar(15.0);
            
            this.isAttacking = true;
            this.activeHitbox = true;
            this.attackProgress = 0;
            this.attackDuration = 0.25 * this.currentAttackConfig.durationMult;
            
            this.lastAttackTime = now;
            this.lastComboTime = now + (this.attackDuration * 1000); 
            this.hitTargets.clear();
            
            this.slashMeshHorizontal.visible = false;
            this.slashMeshThrust.visible = false;

            if (this.currentAttackType === COMBAT_CONFIG.ATTACK_TYPE.SLASH) {
                this.activeSlashMesh = this.slashMeshHorizontal;
                let scale = 1.0;
                if (weaponSize === 'medium') scale = 1.3;
                if (weaponSize === 'large') scale = 1.7;
                this.activeSlashMesh.scale.set(scale, scale, scale);

                const shaderDir = (this.currentHand === 'right') ? -1.0 : 1.0;
                
                if (this.activeSlashMesh.material.uniforms) {
                    this.activeSlashMesh.material.uniforms.uDir.value = shaderDir;
                    this.activeSlashMesh.material.uniforms.uProgress.value = 0.0;
                }

                this.activeSlashMesh.material.transparent = true;
                this.activeSlashMesh.material.opacity = 1.0; 
                this.activeSlashMesh.visible = true; 
                this.activeSlashMesh.rotation.x = -Math.PI / 2 + (Math.random() * 0.2 - 0.1);
            } else {
                this.activeSlashMesh = this.slashMeshThrust;
                this.activeSlashMesh.visible = true;
                
                if (this.activeSlashMesh.material.uniforms) {
                    this.activeSlashMesh.material.uniforms.uDir.value = -1.0; 
                    this.activeSlashMesh.material.uniforms.uProgress.value = 0.0;
                }
                
                this.activeSlashMesh.material.opacity = 1.0;
            }
        }
    }

    checkHits() {
        const origin = this.player.position.clone();
        
        this.enemies.forEach(enemy => {
            if (enemy.dead) return; 
            if (this.hitTargets.has(enemy.id)) return; 

            const toEnemy = new THREE.Vector3().subVectors(enemy.mesh.position, origin);
            toEnemy.y = 0; 
            const dist = toEnemy.length();
            let hit = false;
            
            const dir = toEnemy.clone().normalize();
            this.raycaster.set(origin.clone().add(new THREE.Vector3(0, 0.5, 0)), dir);
            
            if (this.mapManager.dungeonMesher) {
                const wallIntersects = this.raycaster.intersectObject(this.mapManager.dungeonMesher, true);
                if (wallIntersects.length > 0) {
                    const wallHit = wallIntersects.find(hit => hit.face && Math.abs(hit.face.normal.y) < 0.1);
                    if (wallHit && wallHit.distance < dist) {
                        return; 
                    }
                }
            }

            if (this.currentAttackType === COMBAT_CONFIG.ATTACK_TYPE.SLASH) {
                const range = this.currentAttackConfig.range;
                const totalAngle = this.currentAttackConfig.angle;
                const dotThresh = Math.cos(totalAngle / 2);
                const forward = this.attackDirection;

                if (dist < range) {
                    if (dist < 1.0) { hit = true; } else {
                        toEnemy.normalize();
                        const dot = forward.dot(toEnemy);
                        if (dot > dotThresh) hit = true;
                    }
                }
            } else if (this.currentAttackType === COMBAT_CONFIG.ATTACK_TYPE.THRUST) {
                const range = this.currentAttackConfig.range * 1.2; 
                const width = 1.0; 
                
                const forward = this.attackDirection.clone().normalize();
                const projected = toEnemy.dot(forward); 
                
                if (projected > 0 && projected < range) {
                    const closestPointOnLine = forward.clone().multiplyScalar(projected);
                    const perpDist = toEnemy.sub(closestPointOnLine).length();
                    
                    if (perpDist < width / 2) {
                        hit = true;
                    }
                }
            }
            
            if (hit) {
                this.hitTargets.add(enemy.id); 
                this.addScreenShake(COMBAT_CONFIG.SHAKE_ON_HIT); 
                const forward = this.attackDirection;

                let totalDmg = 0;
                
                if (this.activeWeaponItem) {
                    totalDmg = this.rollWeaponDamage(this.activeWeaponItem);
                } else {
                     totalDmg = Math.floor(Math.random() * 3) + 1;
                }

                if (this.comboStep > 0) {
                     totalDmg = Math.floor(totalDmg * (1.0 + (this.comboStep * 0.1)));
                }

                // Multiplayer Hook: If Client, send request. If Host/Offline, apply.
                if (this.multiplayer.isMultiplayerActive && !this.multiplayer.isHost) {
                    this.multiplayer.sendDamage(enemy.id, Math.floor(totalDmg));
                } else {
                    enemy.health = Math.max(0, enemy.health - totalDmg);
                    this.ui.spawnDamageNumber(Math.floor(totalDmg), enemy.mesh.position.clone().add(new THREE.Vector3(0, 2, 0)));
                    if (enemy.health <= 0 && !enemy.dead) { this.killEnemy(enemy); } 
                }
                
                const dmgRatio = Math.min(1.0, totalDmg / 50.0);
                let nearWall = false;
                if (this.mapManager.dungeonGrid) {
                        const gx = Math.round(enemy.mesh.position.x / this.mapManager.mapScale);
                        const gy = Math.round(enemy.mesh.position.z / this.mapManager.mapScale);
                        if (gy>=0 && gy<this.mapManager.dungeonGrid.length && gx>=0 && gx<this.mapManager.dungeonGrid[0].length) {
                            if(this.mapManager.dungeonGrid[gy][gx] === 0) nearWall = true; 
                            else {
                                if((this.mapManager.dungeonGrid[gy+1] && this.mapManager.dungeonGrid[gy+1][gx]===0) ||
                                (this.mapManager.dungeonGrid[gy-1] && this.mapManager.dungeonGrid[gy-1][gx]===0) ||
                                (this.mapManager.dungeonGrid[gy][gx+1]===0) || 
                                (this.mapManager.dungeonGrid[gy][gx-1]===0)) nearWall = true;
                            }
                        }
                }
                if (enemy.type !== 'pedestal') {
                    this.vfx.spawnBlood(enemy.mesh.position.clone().add(new THREE.Vector3(0, 1, 0)), forward, dmgRatio, nearWall);
                } else {
                    this.vfx.spawnSparks(enemy.mesh.position.clone().add(new THREE.Vector3(0, 1, 0)), forward);
                }

                if (enemy.type !== 'pedestal') {
                    const kbPower = 15.0; 
                    const impulse = forward.clone().normalize().multiplyScalar(kbPower);
                    enemy.velocity.add(impulse);
                }

                if(enemy.mesh.material) {
                        const mat = enemy.mesh.material;
                        mat.emissive.setHex(0xff0000);
                        setTimeout(() => { if(mat) mat.emissive.setHex(0x000000); }, 100); 
                } else {
                        enemy.mesh.traverse(c => {
                            if(c.isMesh && c.material && c.material.emissive) {
                                if (c.material.emissive.getHex() === 0xffff00) return;
                                const mat = c.material;
                                mat.emissive.setHex(0xff0000);
                                setTimeout(() => { if(mat) mat.emissive.setHex(0x000000); }, 100);
                            }
                        });
                }
                // If not dead yet (or client waiting for confirm), update target
                if (!enemy.dead) { this.selectTarget(enemy); }
            }
        });
    }

    rollWeaponDamage(item) {
        let minDmg = 1, maxDmg = 3;
        if (item.stats && item.stats['Damage']) {
            const parts = item.stats['Damage'].split('-');
            if (parts.length === 2) {
                minDmg = parseInt(parts[0]);
                maxDmg = parseInt(parts[1]);
            }
        }
        return Math.floor(Math.random() * (maxDmg - minDmg + 1)) + minDmg;
    }

    killEnemy(enemy) {
        enemy.dead = true;
        enemy.health = 0;
        if (this.autoAttackTarget === enemy) { this.autoAttackTarget = null; }
        
        if (enemy.slashMesh) {
            enemy.slashMesh.visible = false;
        }

        if (enemy.type === 'pedestal') {
            this.scene.remove(enemy.mesh);
            this.entityManager.enemies = this.enemies.filter(e => e !== enemy);
            this.startNextWave();
            return;
        }

        if (!enemy.unrevealedLoot) { enemy.unrevealedLoot = enemy.loot ? [...enemy.loot] : []; }
        if (!enemy.revealedLoot) { enemy.revealedLoot = []; }
        enemy.isOpen = false;
        enemy.activeLootContainer = null;

        const darkenMesh = (mesh) => {
            if (mesh.material) {
                if (mesh.material.color) mesh.material.color.offsetHSL(0, -0.5, -0.5);
                if (mesh.material.emissive) mesh.material.emissive.setHex(0x000000);
            }
        };

        if (enemy.mesh.material) { darkenMesh(enemy.mesh); } else {
            enemy.mesh.traverse((child) => { if (child.isMesh && child.name !== 'slashEffect') darkenMesh(child); });
        }
        enemy.mesh.position.y -= 0.05;
        enemy.mesh.rotation.z += (Math.random() - 0.5) * 0.4;
        
        this.targetEnemy = null;
        this.sceneManager.outlinePass.selectedObjects = [];
        this.ui.updateTargetUI();
    }

    handleDeath() {
        if (this.isDead) return;
        this.isDead = true;
        this.playerStats.hp = 0;
        this.cancelCast();
        this.isAttacking = false;
        this.activeHitbox = false; // Reset hitbox
        this.isBlocking = false;
        this.isRolling = false; 
        this.isFalling = false; 
        this.activeSpellIndex = null;
        this.isChannelingSpell = false;
        
        // Reset Visuals
        if (this.activeSlashMesh) this.activeSlashMesh.visible = false;
        if (this.slashMeshHorizontal) this.slashMeshHorizontal.visible = false;
        if (this.slashMeshThrust) this.slashMeshThrust.visible = false;
        
        this.resetHands();
        
        this.player.rotation.x = -Math.PI / 2;
        this.player.position.y = 0.2;
        document.getElementById('death-screen').classList.remove('hidden');
    }

    respawn() {
        this.isDead = false;
        this.isFalling = false;
        document.getElementById('death-screen').classList.add('hidden');
        
        // Leave party if dead? No, just respawn.
        
        this.playerStats.hp = this.playerStats.maxHp;
        this.playerStats.stamina = this.playerStats.maxStamina;
        this.playerStats.mana = 0; 
        this.playerStats.recoverableHp = 0;
        this.shake.intensity = 0;
        this.isAttacking = false;
        this.activeHitbox = false;
        
        this.player.rotation.x = 0;
        this.player.position.y = 0;
        this.resetHands();
        
        // Reset slash visuals
        if (this.slashMeshHorizontal) this.slashMeshHorizontal.visible = false;
        if (this.slashMeshThrust) this.slashMeshThrust.visible = false;
        if (this.activeSlashMesh) this.activeSlashMesh.visible = false;
        
        this.cancelCast(); // Ensure any UI reset

        this.player.children.forEach(c => {
             if (c.material && c.material.emissive) c.material.emissive.setHex(0x000000);
        });
        
        this.inventory.containers.forEach(c => {
             c.items.forEach(item => {
                 if(item.element && item.element.parentNode) item.element.parentNode.removeChild(item.element);
             });
             c.items = [];
             if (c.onUpdate) c.onUpdate(); 
        });
        
        this.grantStartingLoadout();
        
        if(this.ui) this.ui.characterMenu.close();

        // Respawn based on current map mode
        if (this.currentMapMode === 'dungeon') {
            this.loadDungeonMap();
        } else if (this.currentMapMode === 'arena') {
            this.loadArenaMap();
        } else {
            this.loadTestMap();
        }
    }

    returnToMainMenu() {
        // Multiplayer Cleanup
        this.multiplayer.goOffline();

        // Reset state
        this.isDead = false;
        this.isFalling = false;
        document.getElementById('death-screen').classList.add('hidden');
        
        // Reset player visuals
        this.player.rotation.x = 0;
        this.player.position.y = 0;
        this.resetHands();
        this.cancelCast();

        // Clear Map and Entities
        this.mapManager.clearMap();

        // Reset Inventory
        this.inventory.containers.forEach(c => {
            c.items.forEach(item => {
                if(item.element && item.element.parentNode) item.element.parentNode.removeChild(item.element);
            });
            c.items = [];
            if (c.onUpdate) c.onUpdate(); 
       });

       this.gameState = 'MENU';
       if(this.ui) {
           this.ui.characterMenu.close();
           this.ui.showMainMenu();
       }
    }
    
    resetHands() {
        if (this.rightArm) {
            this.rightArm.rotation.set(0, 0, -0.1);
        }
        if (this.leftArm) {
             this.leftArm.rotation.set(0, 0, 0.1);
        }
        if (this.leftHandLight) this.leftHandLight.intensity = 0;
        if (this.rightHandLight) this.rightHandLight.intensity = 0;
    }

    handleItemLabelClick(worldItem) {
        const pickupRange = 1.5;
        const dist = this.player.position.distanceTo(worldItem.mesh.position);
        
        this.targetItem = worldItem;
        this.targetPos = null;
        this.targetEnemy = null;
        this.autoAttackTarget = null;
        
        this.sceneManager.outlinePass.visibleEdgeColor.setHex(0x00ffff); 
        this.sceneManager.outlinePass.selectedObjects = [worldItem.mesh];
        this.targetIndicator.material.color.setHex(0x00ffff);
        this.targetIndicator.visible = true;
        this.targetIndicator.position.set(worldItem.mesh.position.x, 0.05, worldItem.mesh.position.z);

        if (dist < pickupRange) {
            this.tryPickup(worldItem);
            this.targetItem = null;
            this.sceneManager.outlinePass.selectedObjects = [];
        }
    }

    handleChestLabelClick(chest) {
        this.targetItem = null;
        this.targetEnemy = null;
        this.autoAttackTarget = null;
        this.setChestTarget(chest);
    }

    refreshWorldContainers() {
        const worldList = document.getElementById('world-containers-list');
        const scanRange = 6.0;
        const validEntities = [];

        this.chests.forEach(chest => {
            const dist = this.player.position.distanceTo(chest.mesh.position);
            if (dist < scanRange && chest.isOpen) validEntities.push({ type: 'chest', obj: chest, id: chest.id });
        });

        this.enemies.forEach(corpse => {
            if (!corpse.dead || corpse.type === 'pedestal') return;
            const dist = this.player.position.distanceTo(corpse.mesh.position);
            if (dist < scanRange) validEntities.push({ type: 'corpse', obj: corpse, id: 'corpse-' + corpse.id });
        });

        const validIds = new Set(validEntities.map(e => e.id));
        const wrappers = document.querySelectorAll('.container-wrapper'); // Query entire document for safety
        
        wrappers.forEach(wrapper => {
            // Only target external ones (chest/corpse)
            if (wrapper.id.startsWith('wrapper-chest-') || wrapper.id.startsWith('wrapper-corpse-')) {
                 const containerId = wrapper.id.replace('wrapper-', '');
                 if (!validIds.has(containerId)) this.inventory.removeExternalContainer(containerId);
            }
        });

        validEntities.forEach(entity => {
            if (document.getElementById('wrapper-' + entity.id)) return; 
            if (entity.type === 'chest') {
                 const chest = entity.obj;
                 if (!chest.unrevealedItems) chest.unrevealedItems = [...chest.items];
                 if (!chest.revealedItems) chest.revealedItems = [];
                 
                 let w = 4, h = 3;
                 if (chest.size === 'small') { w = 4; h = 3; }
                 if (chest.size === 'medium') { w = 5; h = 4; }
                 if (chest.size === 'large') { w = 8; h = 5; }
                 
                 let chestName = "Chest";
                 if (chest.type === 'reinforced') chestName = "Reinforced Chest";
                 if (chest.type === 'ornate') chestName = "Ornate Chest";
                 if (chest.type === 'bronze') chestName = "Bronze Chest";
                 if (chest.type === 'golden') chestName = "Golden Chest";

                 const container = this.inventory.createExternalContainer(entity.id, chestName, w, h, chest.unrevealedItems);
                 if (container) {
                    chest.revealedItems.forEach(item => { if (!container.items.includes(item)) container.addItemAuto(item); });
                    chest.activeContainer = container;
                 }
            } else if (entity.type === 'corpse') {
                const corpse = entity.obj;
                 if (!corpse.unrevealedLoot) corpse.unrevealedLoot = corpse.loot ? [...corpse.loot] : [];
                 if (!corpse.revealedLoot) corpse.revealedLoot = [];
                 
                 let corpseName = corpse.name + " Corpse";

                 const mainContainer = this.inventory.createExternalTabbedContainer(entity.id, corpseName, [
                     { name: 'LOOT', width: 6, height: 4, id: entity.id + '-loot', unrevealed: true },
                     { name: 'EQUIP', width: 4, height: 3, id: entity.id + '-equip' }
                 ], corpse.unrevealedLoot);
                 
                 if (mainContainer) {
                     corpse.revealedLoot.forEach(item => { if (!mainContainer.items.includes(item)) mainContainer.addItemAuto(item); });
                     corpse.activeLootContainer = mainContainer;
                     const equipContainer = this.inventory.containers.find(c => c.element.id === entity.id + '-equip');
                     if (equipContainer && corpse.equipment && equipContainer.items.length === 0) {
                        corpse.equipment.forEach(item => equipContainer.addItemAuto(item));
                     }
                 }
            }
        });
    }

    manageLights() {
        if (this.torches.length === 0) return;
        const MAX_ACTIVE_LIGHTS = 8;
        const playerPos = this.player.position;
        for (let i = 0; i < this.torches.length; i++) {
            const torch = this.torches[i];
            torch.userData.distSq = torch.position.distanceToSquared(playerPos);
            if (torch.userData.light === undefined) {
                torch.traverse(c => {
                    if (c.isPointLight) torch.userData.light = c;
                });
                if (!torch.userData.light) torch.userData.light = null;
            }
        }
        this.torches.sort((a, b) => a.userData.distSq - b.userData.distSq);
        for (let i = 0; i < this.torches.length; i++) {
            const torch = this.torches[i];
            if (torch.userData.light) {
                torch.userData.light.visible = (i < MAX_ACTIVE_LIGHTS);
            }
        }
    }

    updateInteractable(obj, type, dt) {
         const dist = this.player.position.distanceTo(obj.mesh.position);
         const isTarget = (this.interactionTarget === obj);
         const interactRange = 2.5;
         
         if (isTarget && dist < interactRange) {
             if (type === 'chest') {
                 if (!obj.isOpen && !this.currentCast) {
                     this.startCast("Opening Chest...", 3.0, () => {
                         obj.isOpen = true;
                         this.ui.toggleMenu(0); // Open inventory
                         this.inventory.tooltip.hide();
                         this.refreshWorldContainers();
                         
                         const wrapper = document.getElementById('wrapper-' + obj.id);
                         if (wrapper && wrapper.parentNode) {
                             wrapper.parentNode.prepend(wrapper);
                         }

                     }, { allowMove: false });
                 } else if (obj.isOpen) {
                     if(!this.ui.isMenuOpen()) this.ui.toggleMenu(0);
                     this.refreshWorldContainers();
                     const wrapper = document.getElementById('wrapper-' + obj.id);
                     if (wrapper && wrapper.parentNode) {
                         wrapper.parentNode.prepend(wrapper);
                     }
                 }
             } else if (type === 'corpse') {
                 if(!this.ui.isMenuOpen()) this.ui.toggleMenu(0);
                 this.refreshWorldContainers();
                 
                 const id = 'corpse-' + obj.id;
                 const wrapper = document.getElementById('wrapper-' + id);
                 if (wrapper && wrapper.parentNode) {
                     wrapper.parentNode.prepend(wrapper);
                 }
             }
             
             if((type === 'chest' && obj.isOpen) || type === 'corpse') {
                  this.interactionTarget = null;
                  if(type === 'chest') this.targetChest = null;
             }
         }
         
         if (type === 'chest' && obj.lid) {
            const targetRot = obj.isOpen ? -Math.PI / 2 : 0;
            obj.lid.rotation.x += (targetRot - obj.lid.rotation.x) * (5 * dt);
         }
    }
    
    updateArenaLogic(dt) {
        if (!this.arenaState.active) return;
        
        const aliveEnemies = this.enemies.filter(e => !e.dead && e.type !== 'pedestal');
        if (aliveEnemies.length === 0 && !this.arenaState.complete && !this.arenaState.pedestal) {
            this.arenaState.complete = true;
            this.ui.spawnDamageNumber("WAVE CLEARED!", this.player.position.clone().add(new THREE.Vector3(0,3,0)), '#ffd700');
            
            setTimeout(() => {
                const positions = [
                    new THREE.Vector3(5, 0, 0),
                    new THREE.Vector3(-5, 0, 0),
                    new THREE.Vector3(0, 0, 5)
                ];
                positions.forEach(pos => {
                    this.entityManager.spawnChest(pos, Math.random() * Math.PI * 2, 'medium', 'reinforced');
                });
                this.vfx.spawnSparks(new THREE.Vector3(0, 2, 0), new THREE.Vector3(0,1,0));
                
                setTimeout(() => this.entityManager.spawnPedestal(), 2000);
            }, 1000);
        }
    }
    
    // Spell Casting Logic
    updateSpellLogic(dt) {
        if (this.activeSpellIndex !== null) {
            const sid = this.memorizedSpells[this.activeSpellIndex];
            const spell = this.spellDB[sid];
            if (!spell) return;

            // Holster weapons visually
            if (this.weaponHolder.visible) {
                 this.weaponHolder.visible = false;
                 this.shieldHolder.visible = false;
            }
            
            // Channeling State Machine
            if (this.input.isRightClickHeld) {
                if (!this.isChannelingSpell && !this.spellReadyToFire) {
                    // Start Channeling
                    if (this.playerStats.mana >= spell.manaCost) {
                        this.isChannelingSpell = true;
                        this.spellChannelTimer = 0;
                        // UI handled by UIManager
                        
                        // Raise Hands
                        this.rightArm.rotation.x = -2.5;
                        this.leftArm.rotation.x = -2.5;
                        this.rightArm.rotation.z = -0.5;
                        this.leftArm.rotation.z = 0.5;
                        
                        // Light
                        const c = new THREE.Color(spell.color || '#00ffff');
                        this.leftHandLight.color = c;
                        this.rightHandLight.color = c;
                        this.leftHandLight.intensity = 2;
                        this.rightHandLight.intensity = 2;
                    } else {
                        this.ui.spawnDamageNumber("Not Enough Mana", this.player.position.clone().add(new THREE.Vector3(0,2,0)), '#5555ff');
                    }
                } else if (this.isChannelingSpell) {
                    // Continue Channeling
                    this.spellChannelTimer += dt;
                    const progress = Math.min(1.0, this.spellChannelTimer / spell.castTime);
                    // UI handled by UIManager
                    
                    // Constantly aim at mouse while channeling
                    this.raycaster.setFromCamera(this.input.pointer, this.camera);
                    const aimPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -this.player.position.y);
                    const lookPt = new THREE.Vector3();
                    const hit = this.raycaster.ray.intersectPlane(aimPlane, lookPt);
                    if (hit) {
                        lookPt.y = this.player.position.y;
                        this.player.lookAt(lookPt);
                    }
                    
                    if (progress >= 1.0) {
                        this.spellReadyToFire = true;
                        
                        // Pulsate lights
                        const pulse = 2 + Math.sin(Date.now() * 0.01) * 1;
                        this.leftHandLight.intensity = pulse;
                        this.rightHandLight.intensity = pulse;
                    }
                }
            } else {
                // Right Click Released
                if (this.isChannelingSpell) {
                    if (this.spellReadyToFire) {
                        // FIRE!
                        this.castSpell(spell);
                    } else {
                        // Cancelled
                        this.ui.spawnDamageNumber("Interrupted", this.player.position.clone().add(new THREE.Vector3(0,2,0)), '#aaa');
                    }
                    // Reset
                    this.cancelCast();
                }
            }
        } else {
            // Restore weapons (only if NOT holstered)
            if (!this.weaponHolder.visible && !this.isWeaponHolstered) {
                 this.weaponHolder.visible = true;
                 this.shieldHolder.visible = true;
                 this.leftHandLight.intensity = 0;
                 this.rightHandLight.intensity = 0;
            }
        }
        
        // Projectiles Update
        for (let i = this.projectiles.length - 1; i >= 0; i--) {
            const p = this.projectiles[i];
            p.life -= dt;
            
            // Move
            const move = p.velocity.clone().multiplyScalar(dt);
            p.mesh.position.add(move);
            
            // Trail Effect
            if (p.spell.id === 'firemote') {
                this.vfx.spawnTrail(p.mesh.position.clone(), p.spell.color);
            } else {
                if (Math.random() < 0.3) {
                    this.vfx.spawnSparks(p.mesh.position.clone(), p.velocity.clone().negate());
                }
            }

            // Collisions
            let hit = false;
            // Check Walls
            if (this.mapManager.dungeonGrid) {
                const gx = Math.round(p.mesh.position.x / this.mapManager.mapScale);
                const gy = Math.round(p.mesh.position.z / this.mapManager.mapScale);
                if (gy >= 0 && gy < this.mapManager.dungeonGrid.length && gx >= 0 && gx < this.mapManager.dungeonGrid[0].length) {
                    if (this.mapManager.dungeonGrid[gy][gx] === 0) {
                        hit = true;
                        if (p.spell.id === 'firemote') {
                             this.vfx.spawnExplosion(p.mesh.position, p.spell.color);
                        } else {
                             this.vfx.spawnSparks(p.mesh.position, new THREE.Vector3(0,1,0));
                        }
                    }
                }
            }
            
            // Check Enemies
            if (!hit) {
                for (const enemy of this.enemies) {
                    if (enemy.dead) continue;
                    if (p.mesh.position.distanceTo(enemy.mesh.position) < 1.0) {
                        this.applySpellDamage(enemy, p.spell);
                        if (p.spell.id === 'firemote') {
                             this.vfx.spawnExplosion(p.mesh.position, p.spell.color);
                        }
                        hit = true;
                        break;
                    }
                }
            }

            if (hit || p.life <= 0) {
                this.scene.remove(p.mesh);
                this.projectiles.splice(i, 1);
            }
        }
    }
    
    castSpell(spell) {
        this.playerStats.mana -= spell.manaCost;
        
        if (spell.type === 'projectile') {
            const origin = this.player.position.clone().add(new THREE.Vector3(0, 1.5, 0));
            // Determine direction (towards mouse or target)
            // Since we aim while casting, forward vector is correct
            let dir = new THREE.Vector3(0, 0, 1).applyQuaternion(this.player.quaternion);
            
            const mesh = this.vfx.spawnProjectile(spell.color);
            mesh.position.copy(origin);
            this.scene.add(mesh);
            
            this.projectiles.push({
                mesh: mesh,
                velocity: dir.multiplyScalar(spell.speed || 10),
                spell: spell,
                life: spell.range / spell.speed
            });
            
            this.inventory.playSound('place'); // placeholder sound
        }
    }
    
    applySpellDamage(enemy, spell) {
        let dmg = spell.damage;
        
        // Element Resist
        if (spell.element === 'fire') {
            const resist = (enemy.fireResist || 0) / 100;
            dmg = dmg * (1 - resist);
        }
        
        // Intellect Scaling (e.g. 2% per Int)
        const scale = 1.0 + (this.playerStats.intellect * 0.02);
        dmg *= scale;
        
        dmg = Math.floor(dmg);
        
        enemy.health = Math.max(0, enemy.health - dmg);
        this.ui.spawnDamageNumber(dmg, enemy.mesh.position.clone().add(new THREE.Vector3(0, 2.5, 0)), spell.color);
        
        // Flash Color based on element
        enemy.mesh.traverse(c => {
             if (c.isMesh && c.material && c.material.emissive) {
                 const old = c.material.emissive.getHex();
                 c.material.emissive.set(spell.color);
                 setTimeout(() => { if(c.material) c.material.emissive.setHex(0); }, 200);
             }
        });

        if (enemy.health <= 0 && !enemy.dead) { this.killEnemy(enemy); } 
        else if (!enemy.dead) { this.selectTarget(enemy); }
    }

    update() {
        const dt = this.clock.getDelta();
        
        if (this.gameState === 'MENU') {
            this.sceneManager.render();
            return;
        }
        
        this.multiplayer.update(dt);

        // Spell Selection Input
        if (this.input.keys.e) {
            for(let i=1; i<=6; i++) {
                if (this.input.keys[i]) {
                    this.selectSpell(i-1);
                    this.input.keys[i] = false; // consume
                }
            }
        }
        
        // Weapon Swap Input (Only if E not held)
        if (this.input.keys.t && !this.input.keys.e) {
            this.input.keys.t = false; 
            this.activeWeaponSet = this.activeWeaponSet === 0 ? 1 : 0;
            
            const slotName = this.activeWeaponSet === 0 ? "SET I" : "SET II";
            this.ui.spawnDamageNumber(`Swapped to ${slotName}`, this.player.position.clone().add(new THREE.Vector3(0,2,0)), '#ffffff');
            
            this.lastWeaponStateHash = 'FORCE_UPDATE';
        }
        
        // Holster / Equip (R)
        if (this.input.keys.r) {
            this.input.keys.r = false;
            // If spell is active, R unequips spell and equips weapon
            if (this.activeSpellIndex !== null) {
                this.activeSpellIndex = null;
                this.isWeaponHolstered = false; // Ensure weapons come out
                this.ui.spawnDamageNumber("Weapons Ready", this.player.position.clone().add(new THREE.Vector3(0,2,0)), '#ffffff');
                this.ui.updateSpellHotbar();
            } else {
                // Toggle Holster
                this.isWeaponHolstered = !this.isWeaponHolstered;
                if (this.isWeaponHolstered) {
                    this.ui.spawnDamageNumber("Weapons Holstered", this.player.position.clone().add(new THREE.Vector3(0,2,0)), '#aaaaaa');
                } else {
                    this.ui.spawnDamageNumber("Weapons Ready", this.player.position.clone().add(new THREE.Vector3(0,2,0)), '#ffffff');
                }
            }
            this.updatePlayerWeapon();
        }
        
        // Standard Hotbar (Only if E not held)
        if (!this.input.keys.e) {
            for(let i=1; i<=9; i++) {
                if(this.input.keys[i]) {
                    this.attemptHotbarUse(i-1);
                    this.input.keys[i] = false; 
                }
            }
        }

        if (Math.abs(this.camera.zoom - this.targetZoom) > 0.01) {
             this.camera.zoom += (this.targetZoom - this.camera.zoom) * dt * 5;
             this.camera.updateProjectionMatrix();
        }
        
        this.updateArenaLogic(dt);
        this.updateSpellLogic(dt);

        if (this.playerStats.hp <= 0 && !this.isDead) {
            this.handleDeath();
        }
        
        this.manageLights();

        if (this.mapManager.dungeonMesher && this.player) {
            this.mapManager.dungeonMesher.playerPos.copy(this.player.position);
            // Update chunk visibility
            this.mapManager.updateChunks(this.player.position);
        }
        
        if (this.invincibleTimer > 0) {
            this.invincibleTimer -= dt * 1000;
        }

        if (this.currentMapMode === 'arena' && !this.isDead && !this.isFalling) {
            const distSq = this.player.position.x * this.player.position.x + this.player.position.z * this.player.position.z;
            if (distSq > 150) { 
                this.isFalling = true;
            }
        }

        if (this.isFalling) {
            this.player.position.y -= 15 * dt;
            if (this.player.position.y < -20) {
                this.handleDeath();
            }
        }

        this.ui.update(dt);
        this.vfx.update(dt);
        this.onMouseMove({}); 
        
        if (this.currentCast) {
            this.currentCast.timer += dt;
            if (this.currentCast.timer >= this.currentCast.duration) {
                this.currentCast.callback();
                this.currentCast = null;
            }
        }
        
        if (this.isRolling) {
            this.rollTimer += dt;
            if (this.rollTimer < this.rollDuration) {
                const moveVec = this.rollVector.clone().multiplyScalar(dt);
                this.moveEntity(this.player, moveVec.x, moveVec.z);
                this.player.rotateX(25 * dt); 
            } else {
                this.isRolling = false;
                this.player.rotation.x = 0; 
            }
        }

        if (this.ui && this.ui.isMenuOpen()) {
            this.containerUpdateTimer = (this.containerUpdateTimer || 0) + dt;
            if (this.containerUpdateTimer > 0.5) { 
                this.refreshWorldContainers();
                this.containerUpdateTimer = 0;
            }
        }

        const damageNumCallback = (pos, text, color) => this.ui.spawnDamageNumber(text, pos, color);
        BuffSystem.update(this.player, dt, damageNumCallback);
        this.enemies.forEach(e => { if (!e.dead) BuffSystem.update(e, dt, damageNumCallback); });
        
        const hpGap = this.playerStats.maxHp - this.playerStats.hp;
        if (this.playerStats.recoverableHp > hpGap) this.playerStats.recoverableHp = hpGap;

        const { main, off } = this.getResolvedLoadout(); 
        const holdingShield = off && (off.id === 'shield' || off.id === 'scrap_shield');

        if (this.input.keys.f && holdingShield && !this.isAttacking && !this.currentCast && !this.isDead && this.activeSpellIndex === null && !this.isWeaponHolstered) {
            this.isBlocking = true;
            if (this.shieldHolder) {
                 this.shieldHolder.rotation.x = -Math.PI / 4; 
                 this.shieldHolder.position.y = 0.2;
            }
        } else {
            this.isBlocking = false;
            if (this.shieldHolder && this.activeSpellIndex === null) {
                this.shieldHolder.rotation.x = -Math.PI / 2;
                this.shieldHolder.position.y = -0.2;
            }
        }

        const now = performance.now();
        if (this.playerFlashTimer > 0) {
            this.playerFlashTimer -= dt;
            if (this.playerFlashTimer <= 0) {
                this.player.children.forEach(c => {
                    if (c.material && c.material.emissive) c.material.emissive.setHex(0x000000);
                });
            }
        }

        this.enemies.forEach(enemy => {
            if (enemy.dead) return;
            
            // Basic Entity Culling
            const distSq = enemy.mesh.position.distanceToSquared(this.player.position);
            if (distSq > 3600) { // 60 units
                 enemy.mesh.visible = false;
                 return;
            }
            enemy.mesh.visible = true;

            if (enemy.velocity && enemy.velocity.lengthSq() > 0.001) {
                // Apply velocity with collision check
                const moveVec = enemy.velocity.clone().multiplyScalar(dt);
                this.moveEntity(enemy.mesh, moveVec.x, moveVec.z);
                enemy.velocity.multiplyScalar(0.85); 
            }
            
            if (enemy.slashTimer > 0) {
                enemy.slashTimer--;
                if (enemy.slashMesh && enemy.slashMesh.material.uniforms) {
                    const durationFrames = 10;
                    const progress = (durationFrames - enemy.slashTimer) / durationFrames;
                    
                    enemy.slashMesh.visible = true;
                    enemy.slashMesh.material.uniforms.uDir.value = -1.0; 
                    enemy.slashMesh.material.uniforms.uProgress.value = progress;
                    
                    if (enemy.slashTimer <= 0) {
                        enemy.slashMesh.visible = false;
                    } 
                }
            }
            
            if (enemy.type === 'dummy' || enemy.type === 'pedestal') return;

            const dist = this.player.position.distanceTo(enemy.mesh.position);
            const agroRange = 15.0;
            const attackRange = COMBAT_CONFIG.ATTACK_RANGE * 0.8; 

            if (dist < agroRange) {
                enemy.mesh.lookAt(this.player.position.x, enemy.mesh.position.y, this.player.position.z);
                
                if (enemy.attackState === 'idle') {
                     if (dist > attackRange) {
                        const dir = new THREE.Vector3().subVectors(this.player.position, enemy.mesh.position).normalize();
                        const enemySpeed = 0.08; 
                        const dx = dir.x * enemySpeed;
                        const dz = dir.z * enemySpeed;
                        this.moveEntity(enemy.mesh, dx, dz);
                    } else {
                        if (now - enemy.attackCooldown > COMBAT_CONFIG.ENEMY_ATTACK_COOLDOWN) {
                            enemy.attackState = 'windup';
                            enemy.windupTimer = 0;
                            enemy.mesh.traverse(c => {
                                if (c.isMesh && c.material && c.material.emissive) c.material.emissive.setHex(0x555555);
                            });
                        }
                    }
                } else if (enemy.attackState === 'windup') {
                    enemy.windupTimer += dt * 1000;
                    if (enemy.windupTimer > COMBAT_CONFIG.ENEMY_WINDUP) {
                        enemy.attackState = 'recovering';
                        enemy.attackCooldown = now;
                        enemy.mesh.traverse(c => {
                             if (c.isMesh && c.material && c.material.emissive) c.material.emissive.setHex(0x000000);
                        });
                        
                        const currentDist = this.player.position.distanceTo(enemy.mesh.position);
                        if (currentDist < attackRange * 1.5) {
                            this.performEnemyAttack(enemy);
                            const lunge = new THREE.Vector3().subVectors(this.player.position, enemy.mesh.position).normalize().multiplyScalar(0.5);
                            enemy.velocity.add(lunge);
                        }
                    }
                } else if (enemy.attackState === 'recovering') {
                    if (now - enemy.attackCooldown > COMBAT_CONFIG.ENEMY_RECOVERY) { 
                        enemy.attackState = 'idle';
                    }
                }
            }
        });

        if (!this.isAttacking && !this.input.isRightClickHeld && !this.isDead && !this.isRolling && !this.isChannelingSpell) {
            this.playerStats.stamina = Math.min(this.playerStats.maxStamina, this.playerStats.stamina + (30 * dt));
        }
        
        let effectiveMaxMana = 100;
        const intBonusPct = (this.playerStats.intellect || 0) * 0.05; 
        effectiveMaxMana = 100 * (1.0 + intBonusPct);
        this.playerStats.maxMana = effectiveMaxMana;

        if (this.uiStats.hpBar) this.uiStats.hpBar.style.width = (this.playerStats.hp /this.playerStats.maxHp * 100) + '%';
        if (this.uiStats.recoverableBar) {
            const totalWidth = ((this.playerStats.hp + this.playerStats.recoverableHp) / this.playerStats.maxHp * 100);
            this.uiStats.recoverableBar.style.width = Math.min(100, totalWidth) + '%';
        }
        if (this.uiStats.staminaBar) this.uiStats.staminaBar.style.width = (this.playerStats.stamina /this.playerStats.maxStamina * 100) + '%';
        
        if (this.uiStats.manaBar) this.uiStats.manaBar.style.width = (this.playerStats.mana /this.playerStats.maxMana * 100) + '%';
        
        if (this.uiStats.goldDisplay) this.uiStats.goldDisplay.textContent = this.playerStats.gold + "g";
        if (this.uiStats.statHp) this.uiStats.statHp.textContent = `${Math.ceil(this.playerStats.hp)}/${this.playerStats.maxHp}`;
        if (this.uiStats.statStamina) this.uiStats.statStamina.textContent = `${Math.ceil(this.playerStats.stamina)}`;
        if (this.uiStats.statArmor) this.uiStats.statArmor.textContent = this.playerStats.armor;
        if (this.uiStats.statMana) this.uiStats.statMana.textContent = Math.floor(this.playerStats.mana);

        if (this.isAttacking) {
            this.attackProgress += dt / this.attackDuration;
            
            const swingArc = Math.PI;
            
            const activeArm = (this.currentHand === 'right') ? this.rightArm : this.leftArm;
            const otherArm = (this.currentHand === 'right') ? this.leftArm : this.rightArm;

            if (otherArm) {
                otherArm.rotation.x = (otherArm === this.rightArm) ? -1.2 : -0.5;
                otherArm.rotation.y = 0;
            }

            if (activeArm) {
                if (this.currentAttackType === COMBAT_CONFIG.ATTACK_TYPE.SLASH) {
                    const dirMult = (this.currentHand === 'right') ? 1.0 : -1.0; 
                    
                    if (this.comboStep % 2 === 0) { 
                        const armRot = Math.sin(this.attackProgress * Math.PI) * swingArc;
                        activeArm.rotation.y = (-1.2 * dirMult) + (armRot * dirMult); 
                        activeArm.rotation.x = -0.5; 
                    } else { 
                        const armRot = Math.sin(this.attackProgress * Math.PI) * swingArc;
                        activeArm.rotation.y = (1.2 * dirMult) - (armRot * dirMult);
                    }
                } else if (this.currentAttackType === COMBAT_CONFIG.ATTACK_TYPE.THRUST) {
                    const t = this.attackProgress;
                    let reach = 0;
                    if (t < 0.3) reach = t / 0.3; 
                    else reach = 1.0 - (t - 0.3) / 0.7; 
                    
                    activeArm.rotation.y = 0;
                    activeArm.rotation.x = -1.0 - (reach * 1.0); 
                }
            }

            if (this.activeSlashMesh.material.uniforms) {
                 this.activeSlashMesh.material.uniforms.uProgress.value = this.attackProgress;
            }

            if (this.activeHitbox) this.checkHits();

            if (this.attackProgress > 0.8) {
                 this.activeHitbox = false;
            }
            
            if (this.attackProgress >= 1.0) {
                this.isAttacking = false;
                this.activeHitbox = false;
                this.activeSlashMesh.visible = false;
                this.resetHands();
            }
        } else {
             if (this.rightArm && !this.isAttacking && !this.isRolling && !this.isChannelingSpell) {
                  const targetX = (this.weaponHolder.children.length > 0) ? -1.2 : 0;
                  this.rightArm.rotation.x += (targetX - this.rightArm.rotation.x) * dt * 5;
                  this.rightArm.rotation.y += (0 - this.rightArm.rotation.y) * dt * 5;
             }
             if (this.leftArm && !this.isAttacking && !this.isRolling && !this.isChannelingSpell) {
                 const targetX = (this.shieldHolder.children.length > 0) ? -0.5 : 0; 
                 this.leftArm.rotation.x += (targetX - this.leftArm.rotation.x) * dt * 5;
                 this.leftArm.rotation.y += (0 - this.leftArm.rotation.y) * dt * 5;
             }
        }

        const now2 = performance.now();
        
        if (this.input.joystickRight.active) {
            this.performAttack(true);
        } else if (this.attackQueued && now2 - this.attackQueueTime < 500) {
            this.attackQueued = false;
            this.performAttack(false, this.queuedAttackDir); 
        } else if (this.input.isRightClickHeld && this.activeSpellIndex === null) {
            // Only attack if not spellcasting
            this.performAttack(true);
        }
        
        if (this.input.keys.space) {
            this.performDash();
            this.input.keys.space = false; 
        }

        if (!this.isDead && !this.isRolling && !this.isFalling) {
            const speed = 9.0 * dt;
            let moveDir = new THREE.Vector3(0, 0, 0);

            const forward = new THREE.Vector3(-1, 0, -1).normalize();
            const right = new THREE.Vector3(1, 0, -1).normalize();

            if (this.input.keys.w) moveDir.add(forward);
            if (this.input.keys.s) moveDir.sub(forward);
            if (this.input.keys.a) moveDir.sub(right);
            if (this.input.keys.d) moveDir.add(right);

            if (this.input.joystickLeft.active) {
                const jx = this.input.joystickLeft.x;
                const jy = this.input.joystickLeft.y;
                moveDir.addScaledVector(forward, jy);
                moveDir.addScaledVector(right, jx);
            }
            
            if (this.playerVelocity.lengthSq() > 0.001) {
                const impulse = this.playerVelocity.clone().multiplyScalar(dt);
                this.moveEntity(this.player, impulse.x, impulse.z);
                this.playerVelocity.multiplyScalar(0.85); 
            }

            const hasManualInput = (moveDir.lengthSq() > 0.01);
            if (!hasManualInput) {
                let dest = null;
                let stopDist = 0.1;

                if (this.autoAttackTarget && !this.autoAttackTarget.dead) {
                    dest = this.autoAttackTarget.mesh.position;
                    stopDist = (this.currentAttackType === COMBAT_CONFIG.ATTACK_TYPE.THRUST) ? 
                        this.currentAttackConfig.range * 0.8 : 
                        COMBAT_CONFIG.ATTACK_RANGE * 0.7;

                    // Only look if not channeling
                    if (!this.isChannelingSpell) {
                        this.player.lookAt(dest.x, this.player.position.y, dest.z);
                    }
                } else if (this.interactionTarget) {
                    dest = this.interactionTarget.mesh.position;
                    stopDist = 2.5; 
                    this.player.lookAt(dest.x, this.player.position.y, dest.z);
                } else if (this.targetItem) {
                    dest = this.targetItem.mesh.position;
                    stopDist = 1.5;
                    this.player.lookAt(dest.x, this.player.position.y, dest.z);
                } else if (this.targetPos) {
                    dest = new THREE.Vector3(this.targetPos.x, 0, this.targetPos.z);
                    stopDist = speed; 
                    this.player.lookAt(dest.x, this.player.position.y, dest.z);
                }

                if (dest) {
                    const dist = new THREE.Vector2(this.player.position.x, this.player.position.z)
                                    .distanceTo(new THREE.Vector2(dest.x, dest.z));
                    
                    if (dist > stopDist) {
                        const dir = new THREE.Vector3().subVectors(dest, this.player.position);
                        dir.y = 0;
                        dir.normalize();
                        moveDir.add(dir);
                    } else {
                        if (this.targetItem) {
                             this.tryPickup(this.targetItem);
                             this.targetItem = null;
                             this.sceneManager.outlinePass.selectedObjects = [];
                        } else if (this.targetPos) {
                             this.targetPos = null;
                             this.targetIndicator.visible = false;
                        }
                    }
                }
            } else {
                this.targetPos = null;
                this.targetChest = null;
                this.interactionTarget = null;
                this.targetItem = null;
                this.autoAttackTarget = null;
                this.targetIndicator.visible = false;
                
                if (!this.isAttacking && !this.input.joystickRight.active && !this.input.isRightClickHeld && !this.isChannelingSpell) {
                    this.player.lookAt(
                        this.player.position.x + moveDir.x, 
                        this.player.position.y, 
                        this.player.position.z + moveDir.z
                    );
                }
            }

            if (moveDir.lengthSq() > 0.001) {
                let currentSpeed = speed;
                if (this.isBlocking) currentSpeed *= 0.5;
                if (this.isAttacking) currentSpeed *= 0.3; 
                
                // Slow down while channeling
                if (this.isChannelingSpell) currentSpeed *= 0.5;

                if (this.currentCast && !this.currentCast.allowMove) {
                    this.cancelCast();
                } else if (this.currentCast && this.currentCast.allowMove) {
                    moveDir.normalize().multiplyScalar(currentSpeed * 0.5); 
                } else {
                    moveDir.normalize().multiplyScalar(currentSpeed);
                }

                this.moveEntity(this.player, moveDir.x, moveDir.z);
            }
        }
        
        this.chests.forEach(c => this.updateInteractable(c, 'chest', dt));
        this.enemies.forEach(e => { if (e.dead) this.updateInteractable(e, 'corpse', dt); });

        if (this.targetPos && !this.targetChest && !this.interactionTarget) {
            this.targetIndicator.visible = true;
            this.targetIndicator.position.set(this.targetPos.x, 0.05, this.targetPos.z);
        } else if (this.targetItem) {
            this.targetIndicator.visible = true;
            this.targetIndicator.position.set(this.targetItem.mesh.position.x, 0.05, this.targetItem.mesh.position.z);
        } else if (this.interactionTarget) {
            this.targetIndicator.visible = true;
            this.targetIndicator.position.set(this.interactionTarget.mesh.position.x, 0.05, this.interactionTarget.mesh.position.z);
        } else {
            this.targetIndicator.visible = false;
        }
        
        if (this.targetEnemy) {
            const dist = this.player.position.distanceTo(this.targetEnemy.mesh.position);
            const maxRange = this.targetEnemy.dead ? 30 : 25;
            if (dist > maxRange) {
                 this.targetEnemy = null;
                 this.autoAttackTarget = null;
                 this.ui.updateTargetUI();
                 if (this.sceneManager.outlinePass.selectedObjects.includes(this.targetEnemy?.mesh)) this.sceneManager.outlinePass.selectedObjects = [];
            } else {
                 if (this.sceneManager.outlinePass.selectedObjects.length === 0 || this.sceneManager.outlinePass.selectedObjects[0] !== this.targetEnemy.mesh) {
                     this.selectTarget(this.targetEnemy);
                 }
            }
        }

        const targetCamX = this.player.position.x + 20;
        const targetCamZ = this.player.position.z + 20;
        
        const camSpeed = 5.0 * dt;
        this.cameraBasePos.x += (targetCamX - this.cameraBasePos.x) * camSpeed;
        this.cameraBasePos.z += (targetCamZ - this.cameraBasePos.z) * camSpeed;
        this.cameraBasePos.y = 20; 
        
        if (this.shake.intensity > 0) {
            this.shake.intensity -= dt * this.shake.decay;
            if (this.shake.intensity < 0) this.shake.intensity = 0;
            
            const shakeX = (Math.random() - 0.5) * this.shake.intensity;
            const shakeY = (Math.random() - 0.5) * this.shake.intensity;
            const shakeZ = (Math.random() - 0.5) * this.shake.intensity;
            
            this.camera.position.set(
                this.cameraBasePos.x + shakeX,
                this.cameraBasePos.y + shakeY,
                this.cameraBasePos.z + shakeZ
            );
        } else {
            this.camera.position.copy(this.cameraBasePos);
        }

        this.updatePlayerWeapon();
        this.updatePlayerArmor();
        this.updateItems();
    }

    moveEntity(entity, dx, dz) {
        if (!this.mapManager.dungeonGrid) {
            entity.position.x += dx;
            entity.position.z += dz;
            return;
        }

        const newX = entity.position.x + dx;
        const newZ = entity.position.z + dz;
        const radius = 0.3; 
        const scale = this.mapManager.mapScale;

        const checkCollision = (cx, cz) => {
            const gx = Math.round(cx / scale);
            const gy = Math.round(cz / scale);

            if (gy >= 0 && gy < this.mapManager.dungeonGrid.length && gx >= 0 && gx < this.mapManager.dungeonGrid[0].length) {
                if (this.mapManager.dungeonGrid[gy][gx] === 0) { 
                    return true;
                }
            }
            return false;
        };

        let collideX = false;
        if (dx !== 0) {
            const leadX = dx > 0 ? newX + radius : newX - radius;
            if (checkCollision(leadX, entity.position.z + radius) || 
                checkCollision(leadX, entity.position.z - radius) ||
                checkCollision(leadX, entity.position.z)) {
                collideX = true;
            }
        }

        if (!collideX) {
            entity.position.x = newX;
        }

        let collideZ = false;
        if (dz !== 0) {
            const leadZ = dz > 0 ? newZ + radius : newZ - radius;
            if (checkCollision(entity.position.x + radius, leadZ) || 
                checkCollision(entity.position.x - radius, leadZ) ||
                checkCollision(entity.position.x, leadZ)) {
                collideZ = true;
            }
        }

        if (!collideZ) {
            entity.position.z = newZ;
        }
    }
    
    performEnemyAttack(enemy) {
        // Clients only take damage if they are locally hit, but Host controls authoritative attacks.
        // For simplicity, we let local logic dictate player damage.
        
        if (this.invincibleTimer > 0) {
            this.ui.spawnDamageNumber("DODGE", this.player.position.clone().add(new THREE.Vector3(0,2,0)), '#aaaaff');
            return;
        }

        enemy.slashTimer = 10;
        if (enemy.slashMesh) {
            enemy.slashMesh.visible = true;
        }

        const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(enemy.mesh.quaternion);
        
        if (this.isBlocking && this.activeSpellIndex === null) {
            const playerForward = new THREE.Vector3(0,0,1).applyQuaternion(this.player.quaternion);
            playerForward.y = 0;
            playerForward.normalize();
            
            const toEnemy = new THREE.Vector3().subVectors(enemy.mesh.position, this.player.position);
            toEnemy.y = 0; 
            toEnemy.normalize();
            
            const blockDot = playerForward.dot(toEnemy);
            
            if (blockDot > 0.3) { 
                this.vfx.spawnSparks(this.player.position.clone().add(new THREE.Vector3(0, 1, 0)), toEnemy);
                this.ui.spawnDamageNumber("BLOCKED", this.player.position.clone().add(new THREE.Vector3(0,2,0)), '#aaaaaa');
                
                this.player.children.forEach(c => {
                    if (c.material && c.material.emissive) {
                        c.material.emissive.setHex(0xffffff);
                    }
                });
                this.playerFlashTimer = 0.1; 

                return; 
            }
        }

        const dmg = 10;
        const hpDmg = Math.ceil(dmg * 0.35);
        const recovAmount = dmg - hpDmg;
        this.playerStats.hp = Math.max(0, this.playerStats.hp - dmg); 
        const maxRecov = this.playerStats.maxHp - this.playerStats.hp;
        this.playerStats.recoverableHp = Math.min(maxRecov, this.playerStats.recoverableHp + recovAmount);
        this.vfx.spawnBlood(this.player.position.clone().add(new THREE.Vector3(0,1,0)), forward, 0.5);
        this.addScreenShake(COMBAT_CONFIG.SHAKE_ON_DAMAGE);
        this.ui.spawnDamageNumber(dmg, this.player.position.clone().add(new THREE.Vector3(0,2,0)));
        this.player.children.forEach(c => {
            if (c.material && c.material.emissive) c.material.emissive.setHex(0xaa0000);
        });
        this.playerFlashTimer = 0.1; 
        this.cancelCast(); 
    }

    updatePlayerWeapon() {
        if (!this.weaponHolder || !this.shieldHolder) return;
        
        // If spell active, stay hidden
        if (this.activeSpellIndex !== null) return;
        
        // If holstered, empty hands
        if (this.isWeaponHolstered) {
            while(this.weaponHolder.children.length > 0) this.weaponHolder.remove(this.weaponHolder.children[0]);
            while(this.shieldHolder.children.length > 0) this.shieldHolder.remove(this.shieldHolder.children[0]);
            if (this.rightArm) this.rightArm.rotation.set(0, 0, -0.1);
            if (this.leftArm) this.leftArm.rotation.set(0, 0, 0.1);
            this.lastWeaponStateHash = 'HOLSTERED';
            return;
        }

        const { main, off } = this.getResolvedLoadout();
        
        let currentStateHash = (main ? main.id+main.color : 'empty') + '|' + (off ? off.id+off.color : 'empty');
        if (this.lastWeaponStateHash === currentStateHash) return;
        this.lastWeaponStateHash = currentStateHash;

        while(this.weaponHolder.children.length > 0) this.weaponHolder.remove(this.weaponHolder.children[0]);
        while(this.shieldHolder.children.length > 0) this.shieldHolder.remove(this.shieldHolder.children[0]);
        
        if (this.rightArm) this.rightArm.rotation.set(0, 0, -0.1);
        if (this.leftArm) this.leftArm.rotation.set(0, 0, 0.1);

        if (main) {
            const defR = this.factory.definitions[main.id];
            
            if (main.id === 'shield' || main.id === 'scrap_shield') {
                 const mesh = MeshFactory.createShieldModel(main.color || '#aaaaaa');
                 mesh.rotation.x = Math.PI / 2; 
                 this.weaponHolder.add(mesh);
                 if (this.rightArm) this.rightArm.rotation.x = -0.5;
            } else {
                 const size = (defR && defR.size) ? defR.size : (main.size || 'small');
                 let mesh;
                 if (size === 'torch' && this.cachedTorchModel) {
                     mesh = this.cachedTorchModel.clone();
                 } else {
                     mesh = MeshFactory.createWeaponModel(size);
                 }
                 this.weaponHolder.add(mesh);
                 if (this.rightArm) this.rightArm.rotation.x = -1.2;
            }
        }

        if (off) {
            const defL = this.factory.definitions[off.id];
            
            if (off.id === 'shield' || off.id === 'scrap_shield') {
                const mesh = MeshFactory.createShieldModel(off.color || '#aaaaaa');
                this.shieldHolder.add(mesh);
                if (this.leftArm) this.leftArm.rotation.x = -0.5;
            } else {
                const size = (defL && defL.size) ? defL.size : (off.size || 'small');
                let mesh;
                if (size === 'torch' && this.cachedTorchModel) {
                     mesh = this.cachedTorchModel.clone();
                } else {
                     mesh = MeshFactory.createWeaponModel(size);
                }
                mesh.rotation.z = Math.PI; 
                mesh.rotation.x = Math.PI / 2;
                mesh.position.y = -0.3;
                this.shieldHolder.add(mesh);
                if (this.leftArm) this.leftArm.rotation.x = -1.2;
            }
        }
    }

    updatePlayerArmor() {
        let totalArmor = 0;
        let totalIntellect = 0;
        
        if (this.player.userData.armor) {
            const { group, mat1, mat2 } = this.player.userData.armor;
            const chestSlot = this.inventory.containers.find(c => c.allowedSlot === 'chest');
            if (!chestSlot) return;
            const armorItem = chestSlot.items[0];
            if (armorItem) {
                group.visible = true;
                mat1.color.set(armorItem.primaryColor || '#ffffff');
                mat2.color.set(armorItem.secondaryColor || '#ffffff');
                const val = parseInt(armorItem.stats['Armor']) || 0;
                totalArmor += val;
                
                if (armorItem.stats['Intellect']) {
                     totalIntellect += parseInt(armorItem.stats['Intellect'].replace('+', '')) || 0;
                }
            } else {
                group.visible = false;
            }
        }
        
        const { main, off } = this.getResolvedLoadout();
        const items = [main, off].filter(i => i !== null);
        
        items.forEach(i => {
            if (i.stats['Armor']) totalArmor += parseInt(i.stats['Armor']) || 0;
            if (i.stats['Intellect']) totalIntellect += parseInt(i.stats['Intellect'].replace('+', '')) || 0;
        });
        
        const neck = this.inventory.containers.find(c => c.allowedSlot === 'neck');
        if (neck && neck.items[0]) {
            if (neck.items[0].stats['Intellect']) {
                 totalIntellect += parseInt(neck.items[0].stats['Intellect'].replace('+', '')) || 0;
             }
        }

        this.playerStats.armor = totalArmor;
        this.playerStats.intellect = totalIntellect;
    }

    updateItems() {
        const playerPos = this.player.position;
        const animRangeSq = 400; 
        for (let i = this.items.length - 1; i >= 0; i--) {
            const item = this.items[i];
            if (item.mesh.position.distanceToSquared(playerPos) < animRangeSq) {
                item.mesh.position.y = 0.6 + Math.sin(Date.now() * 0.003 + i) * 0.2;
                item.mesh.rotation.y += 0.02;
            }
        }
    }

    tryPickup(worldItem) {
        const containersToTry = [
            this.inventory.containers.find(c => c.element.id === 'backpack-grid'),
            this.inventory.containers.find(c => c.element.id === 'belt-grid')
        ];

        let success = false;
        
        for (const container of containersToTry) {
            if (container) {
                const newItem = this.factory.createItem(worldItem.type);
                if (container.addItemAuto(newItem)) {
                    success = true;
                    break; 
                }
            }
        }

        if (success) {
            this.scene.remove(worldItem.mesh);
            const idx = this.items.indexOf(worldItem);
            if (idx > -1) this.items.splice(idx, 1);
            if (this.hoverItem === worldItem) this.hoverItem = null;
            this.inventory.playSound('pickup');
            const body = this.player.children[0];
            if (body && body.material) {
                const oldEmissive = body.material.emissive.getHex();
                body.material.emissive.setHex(0x00ff00);
                setTimeout(() => body.material.emissive.setHex(oldEmissive), 200);
            }
        } else {
            this.inventory.playSound('error');
        }
    }

    animate() {
        requestAnimationFrame(this.animate);
        this.update();
        this.sceneManager.render();
    }
}