
import * as THREE from 'https://esm.sh/three@0.160.0';
import { BUFF_TYPES } from './BuffSystem.js';
import { WindowWidget } from './WindowWidget.js';

export class UIManager {
    constructor(game) {
        this.game = game;
        this.damageNumbers = [];
        this.labelContainer = document.getElementById('item-label-container');
        this.buffContainer = document.getElementById('buff-container');
        this.targetUI = {
            el: document.getElementById('target-ui'),
            name: document.getElementById('target-name'),
            fill: document.getElementById('target-health-fill'),
            text: document.getElementById('target-hp-text')
        };
        this.castBar = {
            container: document.getElementById('cast-bar-container'),
            fill: document.getElementById('cast-bar-fill'),
            text: document.getElementById('cast-bar-text')
        };
        this.spellHotbarContainer = document.getElementById('spell-hotbar-container');
        this.gameUIButtons = document.getElementById('game-ui-buttons');
        this.mainMenu = document.getElementById('main-menu');
        this.mapSelection = document.getElementById('map-selection-screen');
        this.lobbyScreen = document.getElementById('multiplayer-lobby');
        this.partyListEl = document.getElementById('party-list');
        this.publicToggle = document.getElementById('chk-public-game');
        this.modeText = document.getElementById('mode-text');

        // Label Pooling
        this.labelPool = [];
        this.activeLabels = [];
        
        this.initCharacterMenu();
        this.initSpellHotbarInteraction();
    }
    
    showMainMenu() {
        if(this.mainMenu) this.mainMenu.classList.remove('hidden');
        if(this.mapSelection) this.mapSelection.classList.add('hidden');
        if(this.lobbyScreen) this.lobbyScreen.classList.add('hidden');
        this.hideGameUI();
        
        // Ensure death screen is hidden when returning to menu
        const deathScreen = document.getElementById('death-screen');
        if (deathScreen) deathScreen.classList.add('hidden');

        // Fully reset player/game state when going back to main menu
        if (this.game) {
            // Reset game state
            this.game.gameState = 'MENU';
            this.game.currentMapMode = null;

            // Clear current map (entities, projectiles, corpses, loot UIs, etc.)
            if (this.game.mapManager) {
                this.game.mapManager.clearMap();
            }

            // Reset player flags and stats
            if (this.game.player) {
                this.game.playerDead = false;
                this.game.player.buffs = [];
                if (this.game.player.position && this.game.player.position.set) {
                    this.game.player.position.set(0, 0, 0);
                }
                this.game.player.visible = true;
            }

            if (this.game.playerStats) {
                if (typeof this.game.playerStats.maxHp === 'number') {
                    this.game.playerStats.hp = this.game.playerStats.maxHp;
                }
                if (typeof this.game.playerStats.maxStamina === 'number') {
                    this.game.playerStats.stamina = this.game.playerStats.maxStamina;
                }
                if (typeof this.game.playerStats.maxMana === 'number') {
                    this.game.playerStats.mana = this.game.playerStats.maxMana;
                }
                if (typeof this.game.playerStats.recoverableHp === 'number') {
                    this.game.playerStats.recoverableHp = 0;
                }
            }

            // Clear any casting/channeling state
            this.game.currentCast = null;
            this.game.isChannelingSpell = false;
            this.game.spellChannelTimer = 0;
            this.game.spellReadyToFire = false;
            this.game.activeSpellIndex = null;

            // Clear targets so UI doesn't show stale data
            this.game.targetEnemy = null;
            this.game.targetItem = null;
            this.game.targetChest = null;
            this.game.interactionTarget = null;
            this.game.autoAttackTarget = null;

            // Hide cast bar immediately
            if (this.castBar && this.castBar.container) {
                this.castBar.container.classList.add('hidden');
            }
        }
    }

    showMapSelect() {
        if(this.mainMenu) this.mainMenu.classList.add('hidden');
        if(this.mapSelection) this.mapSelection.classList.remove('hidden');
    }

    hideMenus() {
        if(this.mainMenu) this.mainMenu.classList.add('hidden');
        if(this.mapSelection) this.mapSelection.classList.add('hidden');
        this.showGameUI();
    }

    hideGameUI() {
        if(this.gameUIButtons) this.gameUIButtons.classList.add('hidden');
        document.getElementById('player-status-ui').classList.add('hidden');
        document.getElementById('hotbar-container').classList.add('hidden');
        document.getElementById('instruction-hint').classList.add('hidden');
        if (this.spellHotbarContainer) this.spellHotbarContainer.classList.add('hidden');
    }

    showGameUI() {
        if(this.gameUIButtons) this.gameUIButtons.classList.remove('hidden');
        document.getElementById('player-status-ui').classList.remove('hidden');
        document.getElementById('hotbar-container').classList.remove('hidden');
        document.getElementById('instruction-hint').classList.remove('hidden');
        this.updateSpellHotbar();
    }

    initCharacterMenu() {
        // Create the Unified Window
        this.characterMenu = new WindowWidget('character-menu', 'CHARACTER MENU', ['INVENTORY', 'SPELLS', 'CONTROLS']);
        document.getElementById('windows-container').appendChild(this.characterMenu.element);

        // --- INVENTORY TAB SETUP ---
        const invContent = document.getElementById(this.characterMenu.getContentId('INVENTORY'));
        invContent.innerHTML = `
            <div id="app">
                <div class="inventory-layout">
                    <div class="inventory-col-left">
                        <div class="container-wrapper equipment-wrapper">
                            <div class="label">EQUIPMENT</div>
                            <div id="equipment-layout" class="equipment-layout">
                                <!-- Slots injected by JS -->
                                <div id="slot-head" class="equip-slot" data-label="HEAD"></div>
                                <div id="slot-neck" class="equip-slot" data-label="NECKLACE"></div>
                                <div id="slot-hands" class="equip-slot" data-label="GLOVES"></div>
                                <div id="slot-chest" class="equip-slot" data-label="CHEST"></div>
                                <div id="slot-back" class="equip-slot" data-label="BACK"></div>
                                <div id="slot-legs" class="equip-slot" data-label="LEGS"></div>
                                <div id="slot-feet" class="equip-slot" data-label="FEET"></div>
                                <div id="slot-mainhand" class="equip-slot" data-label="SET I"></div>
                                <div id="slot-offhand" class="equip-slot" data-label="SET II"></div>
                                
                                <div id="stats-panel" class="stats-panel">
                                    <div class="stat-row-compact">
                                        <span class="stat-label">HP</span>
                                        <span id="stat-hp" class="stat-val">100/100</span>
                                    </div>
                                    <div class="stat-row-compact">
                                        <span class="stat-label">MANA</span>
                                        <span id="stat-mana" class="stat-val">0</span>
                                    </div>
                                    <div class="stat-row-compact">
                                        <span class="stat-label">STM</span>
                                        <span id="stat-stamina" class="stat-val">100</span>
                                    </div>
                                    <div class="stat-row-compact">
                                        <span class="stat-label">ARMOR</span>
                                        <span id="stat-armor" class="stat-val">0</span>
                                    </div>
                                    <div class="stat-row-compact gold-row">
                                        <span id="gold-display">0g</span>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div class="inventory-col-right">
                        <div class="container-wrapper">
                            <div class="label">WANDERER'S PACK</div>
                            <div id="backpack-grid" class="inventory-grid"></div>
                        </div>

                        <div class="container-wrapper">
                            <div class="label">BELT</div>
                            <div id="belt-grid" class="inventory-grid"></div>
                        </div>
                        
                        <div class="container-wrapper">
                            <div class="label">STASH</div>
                            <div id="stash-grid" class="inventory-grid"></div>
                        </div>
                    </div>

                    <div id="inventory-loot-col" class="inventory-col-loot">
                        <div class="loot-header">LOOT</div>
                        <!-- Loot containers appear here -->
                    </div>
                </div>
            </div>
        `;

        // --- SPELLS TAB SETUP ---
        const spellContent = document.getElementById(this.characterMenu.getContentId('SPELLS'));
        spellContent.innerHTML = `
             <div class="spellbook-stats">
                MEMORY: <span id="memory-val">20/20</span>
            </div>
            <div class="spell-list-container">
                <h3>KNOWN SPELLS</h3>
                <div id="known-spells-list" class="spell-grid"></div>
            </div>
            <div class="spell-slots-container">
                <h3>MEMORIZED (Hotbar)</h3>
                <div id="memorized-spells-list" class="spell-grid-slots">
                    <!-- 6 Slots -->
                    <div class="spell-slot-mem" data-index="0">1</div>
                    <div class="spell-slot-mem" data-index="1">2</div>
                    <div class="spell-slot-mem" data-index="2">3</div>
                    <div class="spell-slot-mem" data-index="3">4</div>
                    <div class="spell-slot-mem" data-index="4">5</div>
                    <div class="spell-slot-mem" data-index="5">6</div>
                </div>
            </div>
        `;

        // --- CONTROLS TAB SETUP ---
        const controlsContent = document.getElementById(this.characterMenu.getContentId('CONTROLS'));
        controlsContent.innerHTML = `
            <div class="controls-container" style="color: #ccc; font-family: 'Cinzel', serif; padding: 10px;">
                <div class="control-category" style="margin-bottom: 20px;">
                    <h3 style="color: #ffd700; border-bottom: 1px solid #444; padding-bottom: 5px;">MOVEMENT</h3>
                    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px; font-size: 14px;">
                        <div>W, A, S, D</div><div style="text-align: right; color: #888;">Move Character</div>
                        <div>SPACE</div><div style="text-align: right; color: #888;">Dash / Roll</div>
                    </div>
                </div>
                
                <div class="control-category" style="margin-bottom: 20px;">
                    <h3 style="color: #ffd700; border-bottom: 1px solid #444; padding-bottom: 5px;">COMBAT</h3>
                    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px; font-size: 14px;">
                        <div>Left Click</div><div style="text-align: right; color: #888;">Attack / Interact</div>
                        <div>Right Click (Hold)</div><div style="text-align: right; color: #888;">Cast Spell / Heavy</div>
                        <div>F (Hold)</div><div style="text-align: right; color: #888;">Block</div>
                        <div>R</div><div style="text-align: right; color: #888;">Sheathe / Unsheathe</div>
                        <div>T</div><div style="text-align: right; color: #888;">Swap Weapon Set</div>
                    </div>
                </div>
                
                <div class="control-category">
                    <h3 style="color: #ffd700; border-bottom: 1px solid #444; padding-bottom: 5px;">INTERFACE</h3>
                    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px; font-size: 14px;">
                        <div>TAB</div><div style="text-align: right; color: #888;">Character Menu</div>
                        <div>ESC</div><div style="text-align: right; color: #888;">Close Menu</div>
                        <div>V (Hold)</div><div style="text-align: right; color: #888;">Show Labels</div>
                        <div>1 - 9</div><div style="text-align: right; color: #888;">Use Belt Item</div>
                        <div>E + 1-6</div><div style="text-align: right; color: #888;">Select Spell</div>
                    </div>
                </div>
            </div>
        `;

        // Bind Spellbook DOM elements
        this.memoryVal = spellContent.querySelector('#memory-val');
        this.knownSpellsList = spellContent.querySelector('#known-spells-list');
        this.memSlots = spellContent.querySelectorAll('.spell-slot-mem');

        // Init Spellbook Logic
        this.memSlots.forEach(slot => {
            slot.addEventListener('click', () => {
                const idx = parseInt(slot.dataset.index);
                if (this.game.memorizedSpells[idx]) {
                    this.game.memorizedSpells[idx] = null;
                    this.refreshSpellbook();
                    this.updateSpellHotbar();
                }
            });
        });

        // MENU BUTTON
        const menuBtn = document.getElementById('menu-btn');
        menuBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            this.toggleMenu();
        });
        
        // Lobby Buttons
        const multiBtn = document.getElementById('btn-multiplayer');
        if(multiBtn) multiBtn.addEventListener('click', () => this.showLobby());
        
        const backLobby = document.getElementById('btn-back-lobby');
        if(backLobby) backLobby.addEventListener('click', () => {
             this.lobbyScreen.classList.add('hidden');
             this.mainMenu.classList.remove('hidden');
        });

        // Toggle Text Update
        if(this.publicToggle) {
            this.publicToggle.addEventListener('change', (e) => {
                this.modeText.textContent = e.target.checked ? "PUBLIC GAME (HOST)" : "OFFLINE GAME";
                this.modeText.style.color = e.target.checked ? "#22ff22" : "#ccc";
            });
        }
    }
    
    showLobby() {
        this.mainMenu.classList.add('hidden');
        this.lobbyScreen.classList.remove('hidden');
    }
    
    updatePartyList(parties) {
        if (!this.partyListEl) return;
        this.partyListEl.innerHTML = '';
        
        const partyIds = Object.keys(parties);
        if (partyIds.length === 0) {
             this.partyListEl.innerHTML = '<div class="party-entry-empty">No active parties found.</div>';
             return;
        }
        
        partyIds.forEach(id => {
            if (id === this.game.multiplayer.room.clientId) return; // Don't list self if accidentally lingering

            const p = parties[id];
            const div = document.createElement('div');
            div.className = 'party-entry';
            
            let mapName = "Unknown";
            if (p.map === 'dungeon') mapName = "Deep Dungeon";
            else if (p.map === 'arena') mapName = "The Arena";
            else mapName = "Training Grounds";
            
            div.innerHTML = `
                <div class="party-info">
                    <div class="party-name">${p.hostName || 'Unknown'}'s Party</div>
                    <div class="party-details">${mapName}</div>
                </div>
                <button class="party-join-btn">JOIN</button>
            `;
            
            div.querySelector('.party-join-btn').onclick = () => {
                this.game.multiplayer.joinParty(id, p.map);
                this.lobbyScreen.classList.add('hidden');
            };
            
            this.partyListEl.appendChild(div);
        });
    }

    initSpellHotbarInteraction() {
        this.spellHotbarContainer.addEventListener('click', (e) => {
            const slot = e.target.closest('.spell-slot-active');
            if (slot) {
                const index = parseInt(slot.dataset.index);
                if (!isNaN(index)) {
                     this.game.selectSpell(index); 
                }
            }
        });
    }
    
    toggleMenu(tabIndex = 0) {
        if (this.characterMenu.isOpen()) {
            this.characterMenu.close();
            this.game.inventory.tooltip.hide();
        } else {
            this.characterMenu.selectTab(tabIndex);
            this.characterMenu.open();
            this.refreshSpellbook();
        }
    }
    
    isMenuOpen() {
        return this.characterMenu.isOpen();
    }
    
    refreshSpellbook() {
        if (!this.game) return;
        
        // Memory
        if(this.memoryVal) this.memoryVal.textContent = `${this.game.playerStats.memory}/${this.game.playerStats.maxMemory}`;
        
        // Known Spells
        if(this.knownSpellsList) {
            this.knownSpellsList.innerHTML = '';
            this.game.knownSpells.forEach(spellId => {
                const spell = this.game.spellDB[spellId];
                if (!spell) return;
                
                const div = document.createElement('div');
                div.className = 'spell-entry';
                div.innerHTML = `<div>${spell.name}<br><span style="color:#aaa; font-size:9px">${spell.memoryCost} Mem</span></div>`;
                div.style.borderColor = spell.color;
                
                // Check if memorized
                const isMem = this.game.memorizedSpells.includes(spellId);
                if (isMem) div.classList.add('memorized');
                
                div.onclick = () => {
                    if (isMem) return;
                    // Check memory
                    const currentMem = this.game.memorizedSpells.reduce((acc, sid) => acc + (sid ? this.game.spellDB[sid].memoryCost : 0), 0);
                    if (currentMem + spell.memoryCost > this.game.playerStats.maxMemory) {
                        this.spawnDamageNumber("Not Enough Memory", this.game.player.position.clone().add(new THREE.Vector3(0,2,0)), '#ff0000');
                        return;
                    }
                    
                    // Find empty slot
                    const emptyIdx = this.game.memorizedSpells.findIndex(s => s === null);
                    if (emptyIdx !== -1) {
                        this.game.memorizedSpells[emptyIdx] = spellId;
                        this.refreshSpellbook();
                        this.updateSpellHotbar();
                    } else {
                        this.spawnDamageNumber("No Slots", this.game.player.position.clone().add(new THREE.Vector3(0,2,0)), '#ff0000');
                    }
                };
                
                this.knownSpellsList.appendChild(div);
            });
        }
        
        // Memorized Slots
        if(this.memSlots) {
            this.memSlots.forEach((slot, i) => {
                const sid = this.game.memorizedSpells[i];
                slot.innerHTML = i + 1;
                slot.classList.remove('filled');
                slot.style.borderColor = '#444';
                slot.style.color = '#666';
                
                if (sid) {
                    const spell = this.game.spellDB[sid];
                    slot.innerHTML = `<div>${spell.name}</div>`;
                    slot.classList.add('filled');
                    slot.style.borderColor = spell.color;
                    slot.style.color = spell.color;
                }
            });
        }
    }

    updateSpellHotbar() {
        if (!this.game) return;
        if(this.mainMenu && !this.mainMenu.classList.contains('hidden')) return;

        // Only show if we have memorized spells
        const hasSpells = this.game.memorizedSpells.some(s => s !== null);
        if (!hasSpells) {
            this.spellHotbarContainer.classList.add('hidden');
            return;
        }
        this.spellHotbarContainer.classList.remove('hidden');
        this.spellHotbarContainer.innerHTML = '';
        
        this.game.memorizedSpells.forEach((sid, index) => {
            if (sid) {
                const spell = this.game.spellDB[sid];
                const div = document.createElement('div');
                div.className = 'spell-slot-active';
                div.dataset.index = index; // Store index for click handler
                div.textContent = spell.name.substring(0, 4); // Abbreviate
                div.style.borderColor = spell.color;
                
                // Selection highlight
                if (this.game.activeSpellIndex === index) {
                    div.classList.add('selected');
                    div.style.backgroundColor = '#222';
                }
                
                const key = document.createElement('div');
                key.className = 'spell-hotkey';
                key.textContent = `E+${index+1}`;
                div.appendChild(key);
                
                this.spellHotbarContainer.appendChild(div);
            }
        });
    }

    getLabel() {
        if (this.labelPool.length > 0) {
            const l = this.labelPool.pop();
            l.style.display = 'block';
            return l;
        }
        const div = document.createElement('div');
        div.className = 'item-label';
        div.addEventListener('mouseenter', () => div.style.zIndex = 100);
        div.addEventListener('mouseleave', () => div.style.zIndex = 91);
        this.labelContainer.appendChild(div);
        return div;
    }

    recycleLabel(l) {
        l.style.display = 'none';
        l.onclick = null; 
        this.labelPool.push(l);
    }

    spawnDamageNumber(amount, worldPos, color = null) {
        const div = document.createElement('div');
        div.className = 'damage-number';
        
        let text = amount;
        if (typeof amount === 'number') {
             text = Number.isInteger(amount) ? amount.toString() : amount.toFixed(1); 
        }
        
        div.textContent = text;
        if (color) div.style.color = color;

        div.style.left = '0px';
        div.style.top = '0px';
        div.style.willChange = 'transform, opacity';

        document.body.appendChild(div);

        this.damageNumbers.push({
            el: div,
            pos: worldPos.clone(),
            life: 1.0, 
            offsetY: 0
        });
        
        this.updateDamageNumberPosition(this.damageNumbers[this.damageNumbers.length-1]);
    }

    update(dt) {
        this.updateDamageNumbers(dt);
        this.updateLabels();
        this.updateTargetUI();
        this.updateCastBar();
        this.updateBuffs();
    }

    updateBuffs() {
        if (!this.game || !this.game.player.buffs) return;
        
        this.buffContainer.innerHTML = '';
        
        this.game.player.buffs.forEach(buff => {
            const div = document.createElement('div');
            div.className = 'buff-icon';
            
            if (buff.type === BUFF_TYPES.REGEN) {
                div.textContent = "R";
                div.style.color = "#00ff00";
                div.style.borderColor = "#00ff00";
            }
            
            const elapsed = buff.maxDuration - buff.duration;
            const pct = (elapsed / buff.maxDuration) * 100;
            const overlay = document.createElement('div');
            overlay.className = 'buff-overlay';
            overlay.style.height = `${pct}%`;
            div.appendChild(overlay);
            
            const showTooltip = () => {
                const fakeItem = {
                    name: buff.type.toUpperCase(),
                    description: "Active Effect",
                    stats: { 'Duration': buff.duration.toFixed(1) + 's' },
                    color: div.style.color
                };
                this.game.inventory.tooltip.show(fakeItem);
            };

            div.addEventListener('mouseenter', showTooltip);
            div.addEventListener('mouseleave', () => {
                this.game.inventory.tooltip.hide();
            });
            div.addEventListener('click', (e) => {
                e.stopPropagation();
                showTooltip();
            });
            
            this.buffContainer.appendChild(div);
        });
    }

    updateCastBar() {
        if (!this.game) return;
        const cast = this.game.currentCast;
        const isChanneling = this.game.isChannelingSpell;
        
        if (cast) {
            this.castBar.container.classList.remove('hidden');
            const pct = (cast.timer / cast.duration) * 100;
            this.castBar.fill.style.width = pct + '%';
            this.castBar.text.textContent = cast.name;
        } else if (isChanneling && this.game.activeSpellIndex !== null) {
            // Render channeling state from Game state, do not hide
            const sid = this.game.memorizedSpells[this.game.activeSpellIndex];
            if (sid) {
                 const spell = this.game.spellDB[sid];
                 this.castBar.container.classList.remove('hidden');
                 this.castBar.text.textContent = "Channeling " + spell.name;
                 
                 const progress = Math.min(1.0, this.game.spellChannelTimer / spell.castTime);
                 this.castBar.fill.style.width = (progress * 100) + '%';
                 
                 if (this.game.spellReadyToFire) {
                     this.castBar.text.textContent = "RELEASE TO CAST";
                     this.castBar.fill.style.backgroundColor = '#fff';
                 } else {
                     this.castBar.fill.style.backgroundColor = '#ffcc00';
                 }
            }
        } else {
            this.castBar.container.classList.add('hidden');
            this.castBar.fill.style.width = '0%';
            this.castBar.fill.style.backgroundColor = '#ffcc00';
        }
    }

    updateDamageNumberPosition(d) {
        if (!this.game) return;
        const width = window.innerWidth, height = window.innerHeight;
        const widthHalf = width / 2, heightHalf = height / 2;
        
        const vec = d.pos.clone();
        vec.y += d.offsetY;
        vec.project(this.game.camera);

        const x = (vec.x * widthHalf) + widthHalf;
        const y = -(vec.y * heightHalf) + heightHalf;

        d.el.style.transform = `translate3d(${x}px, ${y}px, 0)`;
        d.el.style.opacity = d.life;
    }

    updateDamageNumbers(dt) {
        for (let i = this.damageNumbers.length - 1; i >= 0; i--) {
            const d = this.damageNumbers[i];
            d.life -= dt;
            d.offsetY += dt * 1.5;

            if (d.life <= 0) {
                d.el.remove();
                this.damageNumbers.splice(i, 1);
                continue;
            }

            this.updateDamageNumberPosition(d);
        }
    }

    updateLabels() {
        if (!this.game) return;
        const visibleEntries = [];
        const addEntry = (pos, name, color, type, ref) => {
            visibleEntries.push({ pos, name, color, type, ref });
        };

        if (this.game.input.keys.labels) {
            this.game.items.forEach(item => {
                const def = this.game.factory.definitions[item.type];
                if (def) addEntry(item.mesh.position.clone().add(new THREE.Vector3(0, 0.5, 0)), def.name, item.color || def.color, 'item', item);
            });
            this.game.chests.forEach(chest => {
                 let chestName = "Chest";
                 if (chest.type === 'reinforced') chestName = "Reinforced Chest";
                 if (chest.type === 'ornate') chestName = "Ornate Chest";
                 if (chest.type === 'bronze') chestName = "Bronze Chest";
                 if (chest.type === 'golden') chestName = "Golden Chest";
                 if (chest.isOpen) chestName = "Open " + chestName;
                 
                 addEntry(chest.mesh.position.clone().add(new THREE.Vector3(0, 1.0, 0)), chestName, '#ffd700', 'chest', chest);
            });
        } else if (this.game.hoverItem) {
            const h = this.game.hoverItem;
            if (this.game.items.includes(h)) {
                 const def = this.game.factory.definitions[h.type];
                 if(def) addEntry(h.mesh.position.clone().add(new THREE.Vector3(0, 0.5, 0)), def.name, h.color || def.color, 'item', h);
            } else if (this.game.chests.includes(h)) {
                 let chestName = "Chest";
                 if (h.type === 'reinforced') chestName = "Reinforced Chest";
                 if (h.type === 'ornate') chestName = "Ornate Chest";
                 if (h.type === 'bronze') chestName = "Bronze Chest";
                 if (h.type === 'golden') chestName = "Golden Chest";
                 if (h.isOpen) chestName = "Open " + chestName;
                 
                 addEntry(h.mesh.position.clone().add(new THREE.Vector3(0, 1.0, 0)), chestName, '#ffd700', 'chest', h);
            } else if (this.game.enemies.includes(h)) {
                 addEntry(h.mesh.position.clone().add(new THREE.Vector3(0, 1.5, 0)), h.name, h.dead ? '#ffd700' : '#ff3333', 'enemy', h);
            }
        }

        const width = window.innerWidth, height = window.innerHeight;
        const widthHalf = width / 2, heightHalf = height / 2;
        
        let screenLabels = visibleEntries.map(entry => {
            const v = entry.pos.project(this.game.camera);
            if (v.z > 1 || Math.abs(v.x) > 1.1 || Math.abs(v.y) > 1.1) return null;
            
            return {
                x: (v.x * widthHalf) + widthHalf,
                y: -(v.y * heightHalf) + heightHalf,
                z: v.z,
                entry
            };
        }).filter(l => l !== null);

        screenLabels.sort((a, b) => a.y - b.y);

        const labelHeight = 30; 
        for (let i = 1; i < screenLabels.length; i++) {
            const prev = screenLabels[i-1];
            const curr = screenLabels[i];
            
            if (Math.abs(curr.x - prev.x) < 100) { 
                if (curr.y < prev.y + labelHeight) {
                    curr.y = prev.y + labelHeight;
                }
            }
        }

        this.activeLabels.forEach(l => this.recycleLabel(l));
        this.activeLabels = [];

        screenLabels.forEach(l => {
            const div = this.getLabel();
            div.textContent = l.entry.name;
            div.style.borderColor = l.entry.color;
            div.style.color = l.entry.color;
            
            div.onclick = (e) => {
                e.stopPropagation();
                if (l.entry.type === 'item') this.game.handleItemLabelClick(l.entry.ref);
                else if (l.entry.type === 'chest') this.game.handleChestLabelClick(l.entry.ref);
                else if (l.entry.type === 'enemy') {
                     if (l.entry.ref.dead) {
                         this.game.interactionTarget = l.entry.ref;
                         this.game.setChestTarget(l.entry.ref); 
                         this.game.targetEnemy = l.entry.ref;
                         this.game.updateInteractable(l.entry.ref, 'corpse', 0.1); 
                     } else {
                         this.game.selectTarget(l.entry.ref);
                         this.game.autoAttackTarget = l.entry.ref;
                     }
                }
            };

            div.style.transform = `translate3d(${l.x}px, ${l.y}px, 0) translate(-50%, -100%)`;
            this.activeLabels.push(div);
        });
    }

    updateTargetUI() {
        if (!this.game) return;
        const target = this.game.targetEnemy;
        if (target) {
            this.targetUI.el.classList.remove('hidden');
            this.targetUI.name.textContent = target.name;
            const pct = (target.health / target.maxHealth) * 100;
            this.targetUI.fill.style.width = pct + '%';
            this.targetUI.text.textContent = `${Math.ceil(target.health)} / ${target.maxHealth}`;
        } else {
            this.targetUI.el.classList.add('hidden');
        }
    }
}

// Update any on-screen title element to the new short title
(function applyShortTitle(){
  const selectors = ['#title', '.title', '.game-title', '#gameTitle'];
  for (const s of selectors) {
    const el = document.querySelector(s);
    if (el) {
      el.textContent = 'Dungeon';
      break;
    }
  }
})();
