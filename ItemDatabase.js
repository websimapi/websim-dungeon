
// In-code SVGs (URL Encoded)
const svgPrefix = "data:image/svg+xml;charset=utf-8,";

const SVG_SWORD = svgPrefix + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 64" fill="none" stroke="#aaddff" stroke-width="2"><path d="M16 4 L16 48 M10 40 L22 40 M16 48 L16 60 M12 60 L20 60" /></svg>`);
const SVG_DAGGER = svgPrefix + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 64" fill="none" stroke="#888" stroke-width="2"><path d="M16 10 L16 40 M12 35 L20 35 M16 40 L16 55 M14 55 L18 55" /></svg>`);
const SVG_GREATSWORD = svgPrefix + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 96" fill="none" stroke="#ff3333" stroke-width="3"><path d="M32 4 L32 70 M20 60 L44 60 M32 70 L32 92 M26 92 L38 92" /></svg>`);
const SVG_SHIELD = svgPrefix + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="#332200" stroke="#ffaa00" stroke-width="3"><path d="M10 10 L54 10 L54 40 C54 55 32 60 32 60 C32 60 10 55 10 40 Z" /></svg>`);
const SVG_POTION = svgPrefix + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" fill="#ff5555" stroke="#fff" stroke-width="1"><path d="M12 4 L20 4 L22 10 L28 16 L28 28 L4 28 L4 16 L10 10 Z" opacity="0.8" /></svg>`);
const SVG_MANA_POTION = svgPrefix + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" fill="#5555ff" stroke="#fff" stroke-width="1"><path d="M12 4 L20 4 L22 10 L28 16 L28 28 L4 28 L4 16 L10 10 Z" opacity="0.8" /></svg>`);
const SVG_ARMOR = svgPrefix + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="#221133" stroke="#aa44ff" stroke-width="2"><path d="M12 10 L22 4 L42 4 L52 10 L52 50 L32 60 L12 50 Z" /></svg>`);
const SVG_RING = svgPrefix + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" fill="none" stroke="#00ffaa" stroke-width="3"><circle cx="16" cy="16" r="10" /><circle cx="16" cy="12" r="2" fill="#00ffaa" /></svg>`);
const SVG_SKULL = svgPrefix + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" fill="#ddd" stroke="#000" stroke-width="1"><path d="M6 10 C6 2 26 2 26 10 L26 20 L22 28 L10 28 L6 20 Z" /><circle cx="11" cy="14" r="2" fill="#000"/><circle cx="21" cy="14" r="2" fill="#000"/></svg>`);
const SVG_ROBES = svgPrefix + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="#440000" stroke="#880000" stroke-width="2"><path d="M20 4 L44 4 L54 60 L10 60 Z" /></svg>`);
const SVG_BANDAGE = svgPrefix + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" fill="#eee" stroke="#aaa" stroke-width="1"><rect x="6" y="8" width="20" height="16" rx="3" /><path d="M10 8 L10 24 M16 8 L16 24 M22 8 L22 24" stroke="#ccc"/></svg>`);
const SVG_TORCH = svgPrefix + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 64" fill="none" stroke="#ffdd88" stroke-width="2">
<path d="M16 40 L16 58" stroke="#8B4513" stroke-width="3"/>
<path d="M12 36 L20 36 L18 44 L14 44 Z" fill="#555"/>
<path d="M16 10 C10 14 12 22 16 24 C20 22 22 14 16 10 Z" fill="#ff8800" stroke="#ffaa00" stroke-width="1"/>
</svg>`);

// Kobold items
const SVG_SPEAR = svgPrefix + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 64" fill="none" stroke="#8B4513" stroke-width="2"><path d="M16 60 L16 10" /><path d="M16 10 L12 18 L20 18 Z" fill="#ccc" stroke="#888" /></svg>`);
const SVG_CLUB = svgPrefix + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 64" fill="#eee" stroke="#888" stroke-width="2"><path d="M12 10 L20 10 L22 25 L18 55 L14 55 L10 25 Z" /></svg>`);
const SVG_SCRAP_SHIELD = svgPrefix + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="#554433" stroke="#332211" stroke-width="2"><path d="M15 15 L50 10 L45 50 L10 45 Z" /><circle cx="30" cy="30" r="2" fill="#000" /></svg>`);
const SVG_LEATHER = svgPrefix + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="#664422" stroke="#442211" stroke-width="2"><path d="M15 10 L25 5 L40 5 L50 10 L50 45 L32 55 L15 45 Z" /></svg>`);

// Collectibles
const SVG_WATERPOT = svgPrefix + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="#335588" stroke="#88aaff" stroke-width="2"><path d="M20 10 L44 10 L50 20 L50 45 L32 60 L14 45 L14 20 Z" /></svg>`);
const SVG_BANGLE = svgPrefix + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" fill="none" stroke="#ffd700" stroke-width="4"><circle cx="16" cy="16" r="10" /></svg>`);
const SVG_DECO_RING = svgPrefix + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" fill="none" stroke="#ff00ff" stroke-width="3"><circle cx="16" cy="16" r="10" /><rect x="14" y="2" width="4" height="4" fill="#ff00ff"/></svg>`);
const SVG_CEREMONIAL_DAGGER = svgPrefix + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 64" fill="#440022" stroke="#d4af37" stroke-width="2"><path d="M16 5 L20 10 L18 50 L14 50 L12 10 Z" /><circle cx="16" cy="55" r="3" fill="#d4af37"/></svg>`);
const SVG_CROWN = svgPrefix + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none" stroke="#ffd700" stroke-width="3"><path d="M10 40 L10 20 L20 30 L32 10 L44 30 L54 20 L54 40 Z" /></svg>`);

export const ItemDatabase = {
    "torch": {
        name: "Torch",
        description: "A simple flame to push back the dark.",
        functionalDescription: "Emits bright light and deals minor fire damage.",
        width: 1,
        height: 2,
        imageUrl: SVG_TORCH,
        stats: { "Damage": "10 (Fire)" },
        value: 1,
        color: "#ffdd88",
        primaryColor: "#ffdd88",
        secondaryColor: "#ff8800",
        slot: "mainhand",
        type: "weapon",
        size: "torch",
        attackType: "slash"
    },
    'sword': {
        name: 'Iron Longsword',
        description: 'A reliable blade for any adventurer.',
        width: 1, height: 4,
        imageUrl: SVG_SWORD,
        stats: { 'Damage': '10-22', 'Speed': 'Normal' },
        value: 12,
        color: '#aaddff',
        slot: 'mainhand',
        size: 'medium',
        attackType: 'slash'
    },
    'dagger': {
        name: 'Iron Dagger',
        description: 'Quick and sharp.',
        width: 1, height: 2,
        imageUrl: SVG_DAGGER,
        stats: { 'Damage': '4-8', 'Speed': 'Very Fast' },
        value: 7,
        color: '#888888',
        slot: 'mainhand',
        size: 'small',
        attackType: 'slash'
    },
    'greatsword': {
        name: 'Iron Greatsword',
        description: 'Heavy and powerful.',
        width: 2, height: 3,
        imageUrl: SVG_GREATSWORD,
        stats: { 'Damage': '18-35', 'Speed': 'Slow' },
        value: 20,
        color: '#ff3333',
        slot: 'mainhand',
        size: 'large',
        attackType: 'slash'
    },
    'shield': {
        name: 'Iron Shield',
        description: 'Solid protection.',
        width: 2, height: 2,
        imageUrl: SVG_SHIELD,
        stats: { 'Armor': '+45', 'Block': '20%' },
        value: 15,
        color: '#ffaa00',
        slot: 'offhand'
    },
    'spear': {
        name: 'Kobold Spear',
        description: 'Crudely made, but pointy.',
        width: 1, height: 4, 
        imageUrl: SVG_SPEAR,
        stats: { 'Damage': '8-18', 'Reach': 'Long' },
        value: 5,
        color: '#8B4513',
        slot: 'mainhand',
        size: 'large',
        attackType: 'thrust' 
    },
    'club': {
        name: 'Bone Club',
        description: 'A heavy femur used as a weapon.',
        width: 1, height: 3,
        imageUrl: SVG_CLUB,
        stats: { 'Damage': '9-20', 'Speed': 'Slow' },
        value: 3,
        color: '#eee',
        slot: 'mainhand',
        size: 'medium',
        attackType: 'slash'
    },
    'scrap_shield': {
        name: 'Scrap Shield',
        description: 'Made from dungeon debris.',
        width: 2, height: 2,
        imageUrl: SVG_SCRAP_SHIELD,
        stats: { 'Armor': '+15', 'Block': '10%' },
        value: 4,
        color: '#554433',
        slot: 'offhand'
    },
    'leather_armor': {
        name: 'Patchwork Leather',
        description: 'Stitched together from various hides.',
        width: 2, height: 3,
        imageUrl: SVG_LEATHER,
        stats: { 'Armor': '+10', 'Weight': 'Light' },
        value: 8,
        color: '#8B4513',
        primaryColor: '#8B4513',
        secondaryColor: '#553311',
        slot: 'chest'
    },
    'potion': {
        name: 'Crimson Vial',
        description: 'A concoction of vitality.',
        functionalDescription: 'Restores HP over time.',
        width: 1, height: 1,
        imageUrl: SVG_POTION,
        stats: {}, // Handled by factory for custom format
        value: 5,
        color: '#ff5555',
        slot: null,
        type: 'consumable',
        effect: 'heal_direct',
        amount: 35
    },
    'mana_potion': {
        name: 'Azure Vial',
        description: 'Liquid essence of the void.',
        functionalDescription: 'Restores Mana.',
        width: 1, height: 1,
        imageUrl: SVG_MANA_POTION,
        stats: {},
        value: 8,
        color: '#5555ff',
        slot: null,
        type: 'consumable',
        effect: 'restore_mana',
        amount: 30
    },
    'bandage': {
        name: 'Linen Bandage',
        description: 'Rough fabric strips.',
        functionalDescription: 'Converts Recoverable HP to Health.\nTakes time.',
        width: 1, height: 1,
        imageUrl: SVG_BANDAGE,
        stats: {},
        value: 2,
        color: '#dddddd',
        slot: null,
        type: 'consumable',
        effect: 'bandage',
        amount: 20
    },
    'armor': {
        name: 'Gothic Plate',
        description: 'Engraved with forgotten runes.',
        width: 2, height: 3,
        imageUrl: SVG_ARMOR,
        stats: { 'Armor': '+20', 'Weight': 'Heavy' },
        value: 20,
        color: '#aa44ff',
        primaryColor: '#aa44ff',
        secondaryColor: '#442266',
        slot: 'chest'
    },
    'ring': {
        name: 'Onyx Amulet',
        description: 'Cold to the touch.',
        width: 1, height: 1,
        imageUrl: SVG_RING,
        stats: { 'Intellect': '+5' },
        value: 15,
        color: '#00ffaa',
        slot: 'neck'
    },
    'skull': {
        name: 'Cursed Skull',
        description: 'It whispers when you sleep.',
        width: 1, height: 1,
        imageUrl: SVG_SKULL,
        stats: { 'Essence': 'Dark' },
        value: 1,
        color: '#bbbbbb',
        slot: null
    },
    'cultist_robes': {
        name: 'Cultist Robes',
        description: 'Stained with dried blood.',
        width: 2, height: 3,
        imageUrl: SVG_ROBES,
        stats: { 'Armor': '+20', 'Intellect': '+5' },
        value: 5,
        color: '#880000',
        primaryColor: '#880000',
        secondaryColor: '#ffaa00',
        slot: 'chest'
    },
    
    // Collectibles
    'waterpot': {
        name: 'Ancient Waterpot',
        description: 'A heavy ceramic pot used in ancient rituals.',
        width: 2, height: 2,
        imageUrl: SVG_WATERPOT,
        stats: { 'Origin': 'Old Empire' },
        value: 20,
        color: '#88aaff',
        slot: null,
        type: 'collectible'
    },
    'bangle': {
        name: 'Golden Bangle',
        description: 'Simple but elegant jewelry.',
        width: 1, height: 1,
        imageUrl: SVG_BANGLE,
        stats: { 'Material': 'Gold' },
        value: 15,
        color: '#ffd700',
        slot: null,
        type: 'collectible'
    },
    'deco_ring': {
        name: 'Gemmed Ring',
        description: 'A ring set with a colorful stone.',
        width: 1, height: 1,
        imageUrl: SVG_DECO_RING,
        stats: { 'Gem': 'Amethyst' },
        value: 12,
        color: '#ff00ff',
        slot: null,
        type: 'collectible'
    },
    'ceremonial_dagger': {
        name: 'Ceremonial Dagger',
        description: 'Too dull for combat, but valuable.',
        width: 1, height: 2,
        imageUrl: SVG_CEREMONIAL_DAGGER,
        stats: { 'Use': 'Ritual' },
        value: 25,
        color: '#d4af37',
        slot: null,
        type: 'collectible'
    },
    'crown': {
        name: 'Lost Crown',
        description: 'A symbol of a forgotten king.',
        width: 2, height: 2,
        imageUrl: SVG_CROWN,
        stats: { 'Era': 'First Age' },
        value: 60,
        color: '#ffd700',
        slot: null,
        type: 'collectible'
    }
};
