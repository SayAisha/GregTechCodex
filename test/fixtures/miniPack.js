// A small pack in the engine's input format, covering each rule the engine applies.
const item = (id, name, material = null, prefix = null) => ({ id, kind: "item", name, material, prefix });
const fluid = (id, name, material = null) => ({ id, kind: "fluid", name, material, prefix: null });

const recipe = (id, machine, inputs, outputs, extra = {}) => ({
    id,
    category: extra.category ?? machine.toLowerCase().replaceAll(" ", "_"),
    machine,
    eut: extra.eut ?? 30,
    duration: extra.duration ?? 100,
    heat: extra.heat ?? 0,
    cleanroom: extra.cleanroom ?? false,
    circuit: extra.circuit ?? null,
    scripted: extra.scripted ?? false,
    inputs,
    outputs
});

const use = (ref, amount = 1) => ({ ref, amount, consumed: true });
const tool = ref => ({ ref, amount: 1, consumed: false });
const make = (ref, amount = 1, chance = 1) => ({ ref, amount, chance });

const items = [
    item("i:iron_ore", "Iron Ore"),
    item("i:gold_ore", "Gold Ore", "Gold", "ore"),
    item("i:gold_ingot", "Gold Ingot", "Gold", "ingot"),
    item("i:iron_ingot", "Iron Ingot", "Iron", "ingot"),
    item("i:coal", "Coal", "Coal", "gem"),
    item("i:steel_ingot", "Steel Ingot", "Steel", "ingot"),
    item("i:steel_dust", "Steel Dust", "Steel", "dust"),
    item("i:steel_nugget", "Steel Nugget", "Steel", "nugget"),
    item("i:other_steel_nugget", "Steel Nugget", "Steel", "nugget"),
    item("i:steel_gear", "Steel Gear", "Steel", "gear"),
    item("i:steel_block", "Block of Steel", "Steel", "block"),
    item("i:nickel_dust", "Nickel Dust", "Nickel", "dust"),
    item("i:black_steel_dust", "Black Steel Dust", "BlackSteel", "dust"),
    item("i:other_steel_ingot", "Steel Ingot"),
    item("i:other_titanium_ingot", "Titanium Bar", "Titanium", "ingot"),
    item("i:electrode", "Graphite Electrode"),
    item("i:catalyst", "Catalyst"),
    item("i:widget", "Widget"),
    item("i:loop_a", "Loop A"),
    item("i:loop_b", "Loop B"),
    item("i:orphan_product", "Orphan Product"),
    item("i:sugar", "Sugar"),
    item("i:small_sugar", "Small Pile of Sugar"),
    item("i:candy", "Candy"),
    item("i:mystery_dust", "Mystery Dust", "Mystery", "dust"),
    item("i:mystery_small", "Small Pile of Mystery Dust", "Mystery", "dustSmall"),
    item("i:junk", "Junk Block"),
    item("i:machine_hull", "Machine Hull"),
    item("i:mortar", "Iron Mortar", "Iron", null),
    item("i:titanium_dust", "Titanium Dust", "Titanium", "dust"),
    item("i:hot_titanium_ingot", "Hot Titanium Ingot", "Titanium", "ingotHot"),
    item("i:titanium_ingot", "Titanium Ingot", "Titanium", "ingot"),
    item("i:miner", "Micro Miner [Tier One]"),
    item("i:naquadah_ore", "Naquadah Ore", "Naquadah", "ore"),
    item("i:cobblestone", "Cobblestone"),
    item("i:plastic_dust", "Polyethylene (PE) Pulp", "Plastic", "dust"),
    item("i:plastic_foil", "Thin Polyethylene (PE) Sheet", "Plastic", "foil"),
    fluid("f:water", "Water"),
    fluid("f:oxygen", "Oxygen Gas", "Oxygen"),
    fluid("f:hydrogen", "Hydrogen Gas", "Hydrogen"),
    fluid("f:steel", "Liquid Steel", "Steel"),
    fluid("f:orphan", "Orphan Fluid"),
    fluid("f:exhaust", "Exhaust"),
    fluid("f:fuel", "Fuel"),
    fluid("f:slag", "Slag"),
    fluid("f:plastic", "Liquid Polyethylene (PE)", "Plastic"),
    fluid("f:air", "Air")
];

const groups = [
    { id: "o:ingotSteel", name: null, members: ["i:steel_ingot"] },
    { id: "o:nuggetSteel", name: null, members: ["i:steel_nugget", "i:other_steel_nugget"] },
    { id: "o:dustSteel", name: null, members: ["i:steel_dust"] },
    { id: "o:ingotHotTitanium", name: null, members: ["i:hot_titanium_ingot"] },
    { id: "o:unused", name: null, members: ["i:coal"] }
];

const recipes = [
    recipe("furnace_iron", "Furnace", [use("i:iron_ore")], [make("i:iron_ingot")], { eut: 0, duration: 0 }),
    recipe("furnace_gold", "Furnace", [use("i:gold_ore")], [make("i:gold_ingot")], { eut: 0, duration: 0 }),
    recipe("pbf_coal", "Primitive Blast Furnace", [use("i:iron_ingot"), use("i:coal")], [make("i:steel_ingot")], {
        eut: 1,
        duration: 240,
        scripted: true
    }),
    recipe(
        "pbf_coal_slow",
        "Primitive Blast Furnace",
        [use("i:iron_ingot"), use("i:coal", 2)],
        [make("i:steel_ingot")],
        {
            eut: 1,
            duration: 480,
            scripted: true
        }
    ),
    recipe("ebf_dust", "Blast Furnace", [use("o:dustSteel")], [make("i:steel_ingot")], { heat: 1000 }),
    recipe("compress", "Compressor", [use("o:nuggetSteel", 9)], [make("i:steel_ingot")]),
    recipe("nugget", "Alloy Smelter", [use("o:ingotSteel")], [make("i:steel_nugget", 9)]),
    recipe("mortar_steel", "Crafting", [use("o:ingotSteel"), tool("i:mortar")], [make("i:steel_dust")], {
        eut: 0,
        duration: 0
    }),
    recipe("gear", "Assembler", [use("i:steel_ingot", 2), use("i:steel_ingot", 2)], [make("i:steel_gear")], {
        circuit: 4
    }),
    recipe("block", "Compressor", [use("i:steel_ingot", 9)], [make("i:steel_block")]),
    recipe("block_arc", "Arc Furnace", [use("i:steel_block"), use("f:oxygen", 100)], [make("i:steel_ingot", 9)], {
        category: "arc_furnace"
    }),
    recipe("gear_recycle", "Arc Furnace", [use("i:steel_gear"), use("f:oxygen", 100)], [make("i:steel_ingot", 4)], {
        category: "arc_furnace"
    }),
    recipe("gear_macerate", "Pulverization", [use("i:steel_gear")], [make("i:steel_dust", 4)], {
        category: "macerator"
    }),
    recipe(
        "hull_macerate",
        "Pulverization",
        [use("i:machine_hull")],
        [make("i:steel_dust", 8), make("i:nickel_dust")],
        {
            category: "macerator"
        }
    ),
    recipe("junk_macerate", "Pulverization", [use("i:junk")], [make("i:black_steel_dust", 16)], {
        category: "macerator_recycling"
    }),
    recipe("ingot_dust", "Pulverization", [use("i:steel_ingot")], [make("i:steel_dust")], {
        category: "macerator",
        eut: 8,
        duration: 56
    }),
    recipe("ore_macerate", "Pulverization", [use("i:iron_ore")], [make("i:nickel_dust", 1, 0.1)], {
        category: "macerator"
    }),
    recipe("melt", "Extractor", [use("i:steel_ingot")], [make("f:steel", 144)], { category: "extractor" }),
    recipe("melt_plastic", "Extractor", [use("i:plastic_foil")], [make("f:plastic", 144)], { category: "extractor" }),
    recipe("polymerize", "Polymerization Tank", [use("f:water", 1000)], [make("i:plastic_dust")]),
    recipe("black_steel", "Mixer", [use("o:dustSteel", 3), use("i:nickel_dust")], [make("i:black_steel_dust", 4)]),
    recipe(
        "black_steel_split",
        "Centrifuge",
        [use("i:black_steel_dust", 4)],
        [make("i:steel_dust", 3), make("i:nickel_dust")]
    ),
    recipe(
        "electrolysis",
        "Electrolyzer",
        [tool("i:electrode"), use("f:water", 1000)],
        [make("f:hydrogen", 2000), make("f:oxygen", 1000)]
    ),
    recipe("catalysed", "Chemical Reactor", [tool("i:catalyst"), use("f:hydrogen")], [make("i:widget")]),
    recipe(
        "regenerate",
        "Chemical Reactor",
        [use("i:catalyst"), use("f:oxygen")],
        [make("i:catalyst"), make("f:water")]
    ),
    recipe(
        "byproduct",
        "Centrifuge",
        [use("f:water", 10000)],
        [make("f:hydrogen", 100), make("i:nickel_dust", 1, 0.05)]
    ),
    recipe("burn", "Combustion Generator", [use("f:fuel")], [make("f:exhaust")], { category: "combustion" }),
    recipe("standin_nuggets", "Crafting", [use("i:other_steel_ingot")], [make("i:steel_nugget", 9)], {
        eut: 0,
        duration: 0
    }),
    recipe("standin_rod", "Lathe", [use("i:other_titanium_ingot")], [make("i:widget")]),
    recipe("loop_ab", "Mixer", [use("i:loop_a")], [make("i:loop_b")]),
    recipe("loop_ba", "Mixer", [use("i:loop_b")], [make("i:loop_a")]),
    recipe("loop_seed", "Assembler", [use("i:iron_ingot", 8)], [make("i:loop_a")]),
    recipe("orphan_use", "Mixer", [use("f:orphan")], [make("i:orphan_product")]),
    recipe("sugar_pack", "Packager", [use("i:small_sugar", 4), tool("i:iron_ingot")], [make("i:sugar")]),
    recipe("sugar_unpack", "Packager", [use("i:sugar")], [make("i:small_sugar", 4)]),
    recipe("mystery_pack", "Packager", [use("i:mystery_small", 4)], [make("i:mystery_dust")]),
    recipe("mystery_unpack", "Packager", [use("i:mystery_dust")], [make("i:mystery_small", 4)]),
    recipe("candy", "Mixer", [use("i:sugar"), use("f:water", 100)], [make("i:candy")]),
    recipe("gear_slag", "Arc Furnace", [use("i:steel_gear")], [make("f:slag", 10)], {
        category: "arc_furnace_recycling"
    }),
    recipe("titanium_ebf", "Blast Furnace", [use("i:titanium_dust")], [make("i:hot_titanium_ingot")], {
        eut: 480,
        heat: 1941
    }),
    recipe("titanium_cool", "Vacuum Freezer", [use("o:ingotHotTitanium")], [make("i:titanium_ingot")], { eut: 480 }),
    recipe("miner", "Assembler", [use("i:titanium_ingot", 4), use("i:steel_gear")], [make("i:miner")]),
    recipe(
        "mission",
        "Mission (MK I)",
        [use("i:miner"), use("f:fuel", 8000)],
        [make("i:naquadah_ore", 64), make("i:steel_dust", 64)],
        { category: "mission", eut: 500 }
    ),
    recipe("rock_breaker", "Rock Breaker", [tool("i:cobblestone")], [make("i:cobblestone")], {
        category: "rock_breaker",
        eut: 7
    }),
    recipe("gas_collector", "Gas Collector", [], [make("f:air", 10000)], { category: "gas_collector", circuit: 1 })
];

const options = {
    raw: { seeds: ["f:water", "f:fuel", "i:cobblestone"], excludedPrefixStarts: ["ore"] },
    recycling: {
        categories: ["macerator_recycling", "arc_furnace_recycling"],
        formConversionPrefixes: ["ingot", "nugget", "block", "gem", "dust"],
        structural: {
            categories: ["macerator", "arc_furnace", "extractor"],
            outputPrefixes: ["ingot", "nugget", "block", "dust"],
            fluids: true
        }
    },
    energyCategories: ["combustion"],
    sourceCategories: ["mission", "rock_breaker", "gas_collector"],
    ranking: {
        weights: {
            witness: 4,
            bestWitness: 2,
            tierDelta: 3,
            scripted: 1.5,
            uniqueness: 1,
            machineBackwardness: 2,
            cost: 0.5
        },
        ancestryDepth: 3,
        precursorPrefixes: ["ingotHot"],
        mainCount: 2,
        duplicatePenalty: 1.5,
        materialForms: {
            excludedPrefixes: ["crushed"],
            excludedPrefixStarts: ["ore"],
            preferredPrefixes: ["ingot", "dust"]
        }
    },
    overrides: {},
    search: {
        machineAliases: { ebf: "Blast Furnace" },
        queryAliases: { pulp: "dust" },
        nameAliases: { "Micro Miner [Tier One]": ["Steel Miner"] }
    }
};

const materials = [
    { id: "Steel", name: "Steel" },
    { id: "Plastic", name: "Polyethylene (PE)" },
    { id: "Titanium", name: "Titanium" }
];

export default {
    pack: { tag: "mini-1", mode: "normal", items, groups, recipes, unobtainable: [], materials },
    options
};
