// GregTech voltage tiers, ULV to MAX: the highest EU/t a machine of each tier accepts.
// Their colors live in app.css as --tier-<name>, matching the colors GTCEu prints them in.
export const TIERS = Object.freeze(
    ["ULV", "LV", "MV", "HV", "EV", "IV", "LuV", "ZPM", "UV", "UHV", "UEV", "UIV", "UXV", "OpV", "MAX"].map(
        (name, i) => ({ name, voltage: 8 * 4 ** i })
    )
);

// the lowest tier whose voltage covers the EU/t; the exported voltageTier field is wrong for
// part of the recipes, so the tier is always derived from the voltage itself
export function tierOf(eu) {
    const idx = TIERS.findIndex(tier => eu <= tier.voltage);
    return idx === -1 ? TIERS.length - 1 : idx;
}
