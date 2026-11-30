class Tarjan {
    static components(successors) {
        const count = successors.length;

        const index = new Int32Array(count).fill(-1),
            low = new Int32Array(count),
            onStack = new Uint8Array(count);

        const stack = [],
            components = [];

        let counter = 0;

        for (let start = 0; start < count; start++) {
            if (index[start] !== -1) {
                continue;
            }

            const work = [[start, 0]];

            index[start] = low[start] = counter++;
            stack.push(start);
            onStack[start] = 1;

            while (work.length > 0) {
                const frame = work[work.length - 1],
                    [node, i] = frame;

                if (i < successors[node].length) {
                    frame[1]++;

                    const next = successors[node][i];

                    if (index[next] === -1) {
                        index[next] = low[next] = counter++;
                        stack.push(next);
                        onStack[next] = 1;
                        work.push([next, 0]);
                    } else if (onStack[next] === 1) {
                        low[node] = Math.min(low[node], index[next]);
                    }

                    continue;
                }

                work.pop();

                if (work.length > 0) {
                    const parent = work[work.length - 1][0];
                    low[parent] = Math.min(low[parent], low[node]);
                }

                if (low[node] === index[node]) {
                    const component = [];

                    let member;

                    do {
                        member = stack.pop();
                        onStack[member] = 0;
                        component.push(member);
                    } while (member !== node);

                    components.push(component);
                }
            }
        }

        return components;
    }
}

export default Tarjan;
