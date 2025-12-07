
import * as THREE from 'https://esm.sh/three@0.160.0';
import { MeshFactory } from './MeshFactory.js';
import { COMBAT_CONFIG } from './Constants.js';

export class EntityManager {
    constructor(game) {
        this.game = game;
        this.enemies = [];
        this.chests = [];
        this.items = [];
        this.torches = [];
        this.enemyIdCounter = 0;
    }

    clear() {
        const scene = this.game.sceneManager.scene;
        
        // Batch remove all entities in one pass
        const toRemove = [];
        this.enemies.forEach(e => {
            if(e.mesh) toRemove.push(e.mesh);
        });
        this.chests.forEach(c => {
            if(c.mesh) toRemove.push(c.mesh);
        });
        this.items.forEach(i => {
            if(i.mesh) toRemove.push(i.mesh);
            else if(i.isObject3D) toRemove.push(i);
        });
        this.torches.forEach(t => {
            if(t.isObject3D) toRemove.push(t);
        });
        
        // Remove in one batch
        toRemove.forEach(obj => scene.remove(obj));

        this.enemies = [];
        this.chests = [];
        this.items = [];
        this.torches = [];
        
        // Clear selection outline
        this.game.sceneManager.outlinePass.selectedObjects = [];
        
        // Clear VFX
        this.game.vfx.clear();
        
        // Force cleanup of external UI containers
        if (this.game.inventory) {
             const worldList = document.getElementById('world-containers-list');
             if(worldList) worldList.innerHTML = '';
             
             const lootCol = document.getElementById('inventory-loot-col');
             if(lootCol) {
                 const header = lootCol.querySelector('.loot-header');
                 lootCol.innerHTML = '';
                 if(header) lootCol.appendChild(header);
             }

             this.game.inventory.containers = this.game.inventory.containers.filter(c => 
                 !c.element.id.startsWith('chest-') && 
                 !c.element.id.startsWith('corpse-') && 
                 !c.element.id.includes('-loot') && 
                 !c.element.id.includes('-equip')
             );
        }
    }

    spawnChest(position, rotationY, size = 'medium', type = 'wooden') {
        const chestGroup = MeshFactory.createDetailedChest(size, type);
        chestGroup.position.copy(position);
        chestGroup.rotation.y = rotationY;
        
        this.game.sceneManager.scene.add(chestGroup);
        const id = `chest-${Date.now()}-${Math.random()}`;
        
        let numItems = 2;
        if (size === 'small') numItems = Math.floor(Math.random() * 2) + 1;
        if (size === 'medium') numItems = Math.floor(Math.random() * 3) + 2;
        if (size === 'large') numItems = Math.floor(Math.random() * 4) + 3;

        const items = [];
        for(let j=0; j<numItems; j++) {
            let rarityOverride = null;

            const gear = ['sword', 'dagger', 'greatsword', 'shield', 'armor', 'ring', 'cultist_robes', 'spear', 'club', 'leather_armor', 'scrap_shield'];
            const consumables = ['potion', 'bandage', 'mana_potion'];
            const collectibles = ['waterpot', 'bangle', 'deco_ring', 'ceremonial_dagger', 'crown', 'skull'];

            let possibleTypes = [...gear, ...consumables, ...collectibles];

            if (type === 'reinforced') {
                possibleTypes = [...gear, ...gear, ...consumables]; 
            } else if (type === 'ornate') {
                possibleTypes = [...collectibles, ...collectibles, ...gear]; 
            } else if (type === 'golden') {
                possibleTypes = [...gear, ...collectibles];
                if(Math.random() < 0.5) rarityOverride = 'Rare'; 
                else if(Math.random() < 0.2) rarityOverride = 'Epic';
            }

            const chosen = possibleTypes[Math.floor(Math.random() * possibleTypes.length)];
            
            if (!rarityOverride) {
                if (type === 'bronze' && Math.random() < 0.3) rarityOverride = 'Uncommon';
                if (type === 'ornate' && Math.random() < 0.4) rarityOverride = 'Rare';
                if (type === 'golden' && Math.random() < 0.5) rarityOverride = 'Rare';
                if (size === 'large' && Math.random() < 0.5) rarityOverride = 'Rare';
            }

            items.push(this.game.factory.createItem(chosen, rarityOverride));
        }

        this.chests.push({ 
            mesh: chestGroup, 
            id, 
            items, 
            isOpen: false, 
            lid: chestGroup.userData.lid,
            size: size,
            type: type
        });
    }

    spawnDummies(count, positions = null) {
        for (let i = 0; i < count; i++) {
            const dummy = new THREE.Mesh(
                new THREE.CylinderGeometry(0.4, 0.4, 1.6, 12),
                new THREE.MeshStandardMaterial({ color: 0x884444 })
            );
            if (positions && positions[i]) {
                dummy.position.copy(positions[i]);
                dummy.position.y = 0.8;
            } else {
                const range = 20;
                dummy.position.set((Math.random() - 0.5) * range, 0.8, (Math.random() - 0.5) * range);
            }
            dummy.castShadow = true;
            this.game.sceneManager.scene.add(dummy);
            this.enemies.push({ 
                mesh: dummy, id: this.enemyIdCounter++, health: 1000, maxHealth: 1000, 
                name: 'Training Dummy', type: 'dummy', attackCooldown: 0, dead: false, buffs: [],
                velocity: new THREE.Vector3(),
                magicResist: 0,
                fireResist: 0,
                attackState: 'idle'
            });
        }
    }

    spawnCultists(count, positions = null) {
        // In arena mode, clear out dead enemy corpses before starting a new wave
        if (this.game.currentMapMode === 'arena') {
            const scene = this.game.sceneManager.scene;
            this.enemies = this.enemies.filter(e => {
                if (e.dead && e.mesh) {
                    scene.remove(e.mesh);
                    return false;
                }
                return true;
            });
        }

        for (let i = 0; i < count; i++) {
            const cultistMesh = MeshFactory.createCultist();
            if (positions && positions[i]) {
                cultistMesh.position.copy(positions[i]);
            } else {
                const range = 25;
                cultistMesh.position.set((Math.random() - 0.5) * range, 0, (Math.random() - 0.5) * range);
            }
            this.game.sceneManager.scene.add(cultistMesh);
            
            const slashGeo = new THREE.RingGeometry(COMBAT_CONFIG.SLASH_INNER, COMBAT_CONFIG.SLASH_OUTER, 16, 1, (-Math.PI/2) - (COMBAT_CONFIG.SLASH_ANGLE/2), COMBAT_CONFIG.SLASH_ANGLE);
            this.game.setupRingUVs(slashGeo, { inner: COMBAT_CONFIG.SLASH_INNER, outer: COMBAT_CONFIG.SLASH_OUTER, angle: COMBAT_CONFIG.SLASH_ANGLE });
            
            const slashMaterial = this.game.slashMaterial.clone(); 
            const slashMesh = new THREE.Mesh(slashGeo, slashMaterial);
            slashMesh.name = "slashEffect"; 
            slashMesh.rotation.x = -Math.PI / 2;
            slashMesh.position.y = 0.5;
            slashMesh.visible = false;
            cultistMesh.add(slashMesh);

            const equipment = [ this.game.factory.createItem('cultist_robes') ];
            const loot = [ this.game.factory.createItem('dagger'), this.game.factory.createItem('potion'), this.game.factory.createItem('bandage') ];

            this.enemies.push({
                mesh: cultistMesh, id: this.enemyIdCounter++, health: 100, maxHealth: 100, name: 'Cultist',
                type: 'cultist', loot: loot, equipment: equipment, dead: false, attackCooldown: 0,
                slashMesh: slashMesh, slashTimer: 0, buffs: [],
                velocity: new THREE.Vector3(),
                magicResist: 5,
                fireResist: 0,
                attackState: 'idle',
                windupTimer: 0
            });
        }
    }

    spawnItems(count, positions = null) {
        const itemTypes = ['sword', 'dagger', 'greatsword', 'shield', 'potion', 'mana_potion', 'ring', 'skull', 'armor', 'bandage', 'waterpot', 'spear', 'club'];
        for (let i = 0; i < count; i++) {
            const type = itemTypes[Math.floor(Math.random() * itemTypes.length)];
            const def = this.game.factory.definitions[type];
            let pos;
            if (positions && positions[i]) {
                pos = positions[i];
            } else {
                pos = new THREE.Vector3((Math.random() - 0.5) * 40, 0, (Math.random() - 0.5) * 40);
            }
            this.createWorldItem(type, def.color, pos.x, pos.z);
        }
    }

    createWorldItem(type, colorHex, x, z) {
        const mesh = MeshFactory.createWorldItem(colorHex);
        mesh.position.set(x, 0.5, z);
        this.game.sceneManager.scene.add(mesh);
        this.items.push({ mesh, type, color: colorHex });
        return mesh;
    }

    spawnPedestal() {
        if (this.game.arenaState.pedestal) return;
        
        const mesh = MeshFactory.createPedestal();
        mesh.position.set(0, 0, 0);
        this.game.sceneManager.scene.add(mesh);
        
        const pedestal = {
            mesh: mesh,
            id: this.enemyIdCounter++,
            health: 50, 
            maxHealth: 50,
            name: 'Wave Stone',
            type: 'pedestal',
            dead: false,
            buffs: [],
            velocity: new THREE.Vector3(),
            fireResist: 0,
            attackState: 'idle'
        };
        this.enemies.push(pedestal);
        this.game.arenaState.pedestal = pedestal;
        
        this.game.ui.spawnDamageNumber("Break Stone to Start", new THREE.Vector3(0, 2, 0), '#ffd700');
    }
}
