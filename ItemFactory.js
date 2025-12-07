
import { ItemDatabase } from './ItemDatabase.js';

export class ItemFactory {
    constructor() {
        this.definitions = ItemDatabase;
    }

    createItem(id, rarityOverride = null) {
        const def = this.definitions[id];
        if (!def) {
            console.error(`Unknown item ID: ${id}`);
            return null;
        }

        const rarityColors = {
            'Poor': '#9d9d9d',
            'Common': '#ffffff',
            'Uncommon': '#1eff00',
            'Rare': '#0070dd',
            'Epic': '#a335ee',
            'Legendary': '#ff8000',
            'Unique': '#e6cc80',
            'Artifact': '#ff0000',
            'Mythical': '#00ffff'
        };
        
        const rarityMultipliers = {
            'Poor': 0.5,
            'Common': 1.0,
            'Uncommon': 2.0,
            'Rare': 5.0,
            'Epic': 10.0,
            'Legendary': 25.0,
            'Unique': 50.0,
            'Artifact': 100.0,
            'Mythical': 200.0
        };

        // Determine Rarity
        let rarity = 'Common';
        let color = def.color;

        const isGear = ['mainhand', 'offhand', 'head', 'chest', 'legs', 'feet', 'hands', 'neck', 'back', 'ring'].includes(def.slot);
        const isConsumable = def.type === 'consumable';
        const isCollectible = def.type === 'collectible';
        
        if (rarityOverride) {
            rarity = rarityOverride;
        } else if (isGear || isConsumable || isCollectible) {
            const rand = Math.random();
            if (rand < 0.1) rarity = 'Poor';
            else if (rand < 0.6) rarity = 'Common';
            else if (rand < 0.85) rarity = 'Uncommon';
            else if (rand < 0.95) rarity = 'Rare';
            else if (rand < 0.99) rarity = 'Epic';
            else rarity = 'Legendary';
        }

        // Cap Consumables at Epic
        if (isConsumable) {
            const tiers = ['Poor', 'Common', 'Uncommon', 'Rare', 'Epic'];
            if (!tiers.includes(rarity)) rarity = 'Epic';
        }

        if ((isGear || isConsumable || isCollectible) && rarityColors[rarity]) {
            color = rarityColors[rarity];
        }

        const primaryColor = def.primaryColor || '#ffffff';
        const secondaryColor = def.secondaryColor || primaryColor;
        
        const baseVal = def.value || 0;
        const mult = rarityMultipliers[rarity] || 1.0;
        const finalValue = Math.floor(baseVal * mult);

        const initialStats = { ...def.stats };
        delete initialStats['Speed']; // Hidden stat

        const item = {
            id: id,
            name: def.name,
            description: def.description,
            functionalDescription: def.functionalDescription || null,
            width: def.width,
            height: def.height,
            imageUrl: def.imageUrl,
            stats: initialStats, 
            value: finalValue + 'g',
            color: color,
            primaryColor: primaryColor,
            secondaryColor: secondaryColor,
            rarity: rarity,
            slot: def.slot,
            element: null, 
            x: 0, 
            y: 0,
            container: null,
            type: def.type, 
            effect: def.effect,
            amount: def.amount,
            quantity: 1,
            maxStack: 1,
            size: def.size || 'small'
        };

        // Stack Logic
        if (isConsumable) {
            item.maxStack = 3;
        }

        // Adjust Stats based on Rarity & Format for Tooltip
        if (isConsumable) {
            if (item.effect === 'heal_direct' || item.effect === 'heal_hot') {
                let duration = 20;
                let healAmount = 20;

                if (rarity === 'Uncommon') { duration = 18; }
                else if (rarity === 'Rare') { duration = 15; healAmount = 25; }
                else if (rarity === 'Epic') { duration = 12; healAmount = 30; }
                else if (rarity === 'Poor') { duration = 25; healAmount = 15; }

                item.healDuration = duration;
                item.healAmount = healAmount;
                item.stats = { 'Recover': `${healAmount} HP` };
            } else if (item.effect === 'bandage') {
                let amount = 20; 
                if (rarity === 'Uncommon') amount = 22;
                else if (rarity === 'Rare') amount = 24;
                else if (rarity === 'Epic') amount = 26;
                else if (rarity === 'Poor') amount = 18;

                item.amount = amount;
                item.stats = { 'Recover': `${amount} Grey HP` };
            } else if (item.effect === 'restore_mana') {
                let amount = 30;
                if (rarity === 'Uncommon') amount = 40;
                else if (rarity === 'Rare') amount = 50;
                else if (rarity === 'Epic') amount = 75;
                else if (rarity === 'Poor') amount = 20;
                
                item.amount = amount;
                item.stats = { 'Recover': `${amount} Mana` };
            }
        }
        
        // Armor Scaling
        if (item.stats['Armor']) {
            const baseArmorStr = def.stats['Armor'].replace('+', '');
            const baseArmor = parseInt(baseArmorStr) || 0;
            const rarityIndex = ['Poor', 'Common', 'Uncommon', 'Rare', 'Epic', 'Legendary'].indexOf(rarity);
            
            let bonus = 0;
            if (rarityIndex === 0) bonus = -5; 
            else if (rarityIndex > 1) {
                bonus = (rarityIndex - 1) * 5; 
            }
            
            const finalArmor = Math.max(1, baseArmor + bonus);
            item.stats['Armor'] = '+' + finalArmor;
        }

        // Damage Scaling
        if (item.stats['Damage']) {
            const parts = def.stats['Damage'].split('-');
            if (parts.length === 2) {
                let min = parseInt(parts[0]);
                let max = parseInt(parts[1]);
                const rarityIndex = ['Poor', 'Common', 'Uncommon', 'Rare', 'Epic', 'Legendary'].indexOf(rarity);

                let bonus = 0;
                if (rarityIndex === 0) bonus = -2;
                else if (rarityIndex > 1) {
                    bonus = (rarityIndex - 1) * 3; 
                }

                item.stats['Damage'] = `${Math.max(1, min + bonus)}-${Math.max(2, max + bonus)}`;
            }
        }

        return item;
    }
}
