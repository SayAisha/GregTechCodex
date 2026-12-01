// The ranking file the site reads: each item's ranked lines in the order /api/search lists them, every line as
// data.bin recipe indexes with the line's recipe first and its folded variants after it. Lines borrowed from
// another item (upstream links) aren't recipes of the item, so they stay out. `hidden` lists the recipes of machines
// the pack doesn't have, which the site leaves out everywhere.
class RankingExport {
    static fromIndex(index, hidden) {
        const items = {};

        index.nodes.forEach((node, idx) => {
            const lines = index
                .makes(idx)
                .filter(entry => entry.via === null)
                .map(entry => [entry.recipe, ...entry.variants].map(recipe => Number(index.recipes[recipe].id)));

            if (lines.length > 0) {
                items[node.id] = lines;
            }
        });

        return { release: index.tag, hidden, items };
    }
}

export default RankingExport;
