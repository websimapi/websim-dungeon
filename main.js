
import { InventorySystem } from './InventorySystem.js';
import { ItemFactory } from './ItemFactory.js';
import { Game } from './Game.js';
import { UIManager } from './UIManager.js';

document.addEventListener('DOMContentLoaded', () => {
    // 1. Initialize UIManager first to build the HTML structure
    const uiManager = new UIManager(null);

    // 2. Initialize System
    const system = new InventorySystem();

    // 3. Create Containers
    const slotHead = system.createContainer('slot-head', 2, 2, 'head');
    const slotNeck = system.createContainer('slot-neck', 1, 1, 'neck');
    const slotHands = system.createContainer('slot-hands', 2, 2, 'hands');
    const slotChest = system.createContainer('slot-chest', 2, 3, 'chest');
    const slotBack = system.createContainer('slot-back', 2, 3, 'back');
    const slotLegs = system.createContainer('slot-legs', 2, 3, 'legs');
    const slotFeet = system.createContainer('slot-feet', 2, 2, 'feet');
    
    // Primary/Secondary Slots: Accept weapons and offhands
    const slotPrimary = system.createContainer('slot-mainhand', 2, 4, ['mainhand', 'offhand']);
    const slotSecondary = system.createContainer('slot-offhand', 2, 4, ['mainhand', 'offhand']);
    
    // Constraint: Only 2 items allowed per weapon slot for dual wield logic
    slotPrimary.maxItemCount = 2;
    slotSecondary.maxItemCount = 2;

    const backpack = system.createContainer('backpack-grid', 8, 5);   // 8x5 grid
    const belt = system.createContainer('belt-grid', 9, 1);           // 9x1 strip
    const stash = system.createContainer('stash-grid', 8, 3);         // 8x3 grid

    // Generate Items
    const factory = new ItemFactory();

    // 4. Initialize Game
    window.game = new Game(system, factory);
    
    // Patch Update Loop to enforce Physics Constraints (Fixes phasing through walls)
    const originalUpdate = window.game.update;
    window.game.update = function(dt) {
        if (originalUpdate) originalUpdate.call(this, dt);
        
        if (this.mapManager && this.player) {
            // Fix Player Collision
            this.mapManager.resolveWallCollision(this.player.position, 0.4);
            
            // Fix Enemy Collisions
            if (this.entityManager && this.entityManager.enemies) {
                for (const enemy of this.entityManager.enemies) {
                    if (!enemy.dead && enemy.mesh) {
                        this.mapManager.resolveWallCollision(enemy.mesh.position, 0.4);
                    }
                }
            }
        }
    };
    
    // 5. Connect Game back to UI Manager (since we created UI first)
    uiManager.game = window.game;
    window.game.ui = uiManager; // Ensure game uses this instance
    
    // Spawn initial loadout using the unified method in Game
    window.game.grantStartingLoadout();

    // Ensure player starts with a torch in their inventory
    const startingTorch = factory.createItem('torch', 'Common');
    if (startingTorch && backpack) {
        backpack.addItemAuto(startingTorch);
    }

    // Hotbar Sync
    const hotbarContainer = document.getElementById('hotbar-container');

    function updateHotbar() {
        hotbarContainer.innerHTML = '';
        
        // Create 9 slots
        for(let i = 0; i < 9; i++) {
            const slot = document.createElement('div');
            slot.className = 'hotbar-slot';
            
            const num = document.createElement('span');
            num.className = 'hotbar-number';
            num.textContent = i + 1;
            slot.appendChild(num);
            
            // Find item at this x index (Belt is 9x1, so x matches index)
            const item = belt.items.find(it => it.x === i);
            if (item) {
                const img = document.createElement('img');
                img.src = item.imageUrl;
                
                // Apply rarity color to border
                if (item.color) {
                    slot.style.borderColor = item.color;
                    slot.style.boxShadow = `inset 0 0 5px ${item.color}`;
                }
                
                // Tooltip events
                slot.addEventListener('mouseenter', () => system.tooltip.show(item));
                slot.addEventListener('mouseleave', () => system.tooltip.hide());

                // Click to use
                slot.addEventListener('click', (e) => {
                    // Prevent interacting if drag is happening (unlikely here but safe)
                    if(!system.dragItem) {
                        window.game.handleConsumable(item);
                    }
                });
                
                // Stack Count for Hotbar
                if (item.quantity > 1) {
                    const stack = document.createElement('div');
                    stack.className = 'item-stack-count';
                    stack.textContent = `x${item.quantity}`;
                    slot.appendChild(stack);
                }

                slot.appendChild(img);
            }
            
            hotbarContainer.appendChild(slot);
        }
    }

    // Attach listener to belt
    belt.onUpdate = updateHotbar;
    updateHotbar(); // Initial render

    // Handle UI Toggle & Scaling
    const app = document.getElementById('app');
    
    // MENU LOGIC
    uiManager.showMainMenu();

    document.getElementById('btn-new-game').addEventListener('click', () => {
        uiManager.showMapSelect();
    });

    document.getElementById('btn-back-menu').addEventListener('click', () => {
        uiManager.showMainMenu();
    });

    document.querySelectorAll('.map-card').forEach(card => {
        card.addEventListener('click', () => {
            const mapType = card.dataset.map;
            const isPublic = document.getElementById('chk-public-game').checked;
            
            if (isPublic) {
                window.game.multiplayer.startHosting(mapType);
            } else {
                window.game.multiplayer.goOffline();
            }

            uiManager.hideMenus();
            if (mapType === 'dungeon') window.game.loadDungeonMap();
            else if (mapType === 'arena') window.game.loadArenaMap();
            else window.game.loadTestMap();
        });
    });

    function scaleInventory() {
        const width = window.innerWidth;
        const contentWidth = 1100; // Target width for full UI
        
        // Scale down if width is too small, but cap the minimum scale
        if (width < contentWidth) {
            let scale = width / contentWidth;
            const minScale = 0.4; // Reduced minimum scale to fit more on screen before scrolling
            
            if (scale < minScale) {
                // Scroll Mode
                scale = minScale;
                app.style.width = 'fit-content'; 
                app.style.height = 'fit-content';
                app.style.transformOrigin = 'top left'; 
            } else {
                // Fit Mode
                app.style.width = `${100 / scale}%`;
                app.style.height = `${100 / scale}%`;
                app.style.transformOrigin = 'top center';
            }
            
            app.style.transform = `scale(${scale})`;
        } else {
            // Full Size Mode
            app.style.transform = 'scale(1)';
            app.style.width = '100%';
            app.style.height = '100%';
            app.style.transformOrigin = 'top center';
        }
    }

    window.addEventListener('resize', scaleInventory);
    // Call after a slight delay to ensure window content is rendered
    setTimeout(scaleInventory, 100);

    window.addEventListener('keydown', (e) => {
        if (e.code === 'Tab') {
            e.preventDefault();
            uiManager.toggleMenu();
        }
        
        // Escape to toggle in-game menu if in game
        if (e.code === 'Escape') {
            if (window.game && window.game.gameState === 'PLAYING') {
                if (uiManager.isMenuOpen()) uiManager.toggleMenu();
            }
        }
    });

    // Ensure the browser window shows the correct short title
    document.title = 'Dungeon';

    console.log("Grimdark Inventory System & Game Initialized.");
});
