import NodeKinds from "../graph/NodeKinds.js";

class FamilySignature {
    constructor(graph) {
        this.graph = graph;
    }

    forRecipe(recipe, target = null) {
        const inputs = recipe.inputs.map(line => (line.consumed ? "" : "tool:") + this.token(line.node, target)),
            outputs = recipe.outputs.filter(line => line.node !== target).map(line => this.token(line.node, target));

        return `${recipe.machine}|${inputs.sort().join(",")}|${outputs.sort().join(",")}`;
    }

    token(node, target) {
        const shape = this._shape(node),
            material = this.graph.nodes[node].material;

        if (target !== null && material !== null && material === this.graph.nodes[target].material) {
            return `${shape}=target`;
        }

        return shape;
    }

    _shape(idx) {
        const node = this.graph.nodes[idx];

        switch (node.kind) {
            case NodeKinds.fluid:
                return NodeKinds.fluid;
            case NodeKinds.group:
                return `${NodeKinds.group}/${node.prefix ?? node.id}`;
            default:
                return node.prefix === null ? node.id : `${NodeKinds.item}/${node.prefix}`;
        }
    }
}

export default FamilySignature;
