const Geometry3D = (() => {
    function buildPrismEdges(contourLength) {
        const edges = [];
        for (let i = 0; i < contourLength; i++) {
            const next = (i + 1) % contourLength;
            edges.push([i, next]);
            edges.push([contourLength + i, contourLength + next]);
            edges.push([i, contourLength + i]);
        }
        return edges;
    }

    const MODEL = {
        vertices: [
            [-1.8, -2.0,  0.4],
            [-1.8,  2.0,  0.4],
            [-1.2,  2.0,  0.4],
            [-1.2, -1.4,  0.4],
            [-0.3, -1.4,  0.4],
            [-0.3,  2.0,  0.4],
            [ 0.3,  2.0,  0.4],
            [ 0.3, -1.4,  0.4],
            [ 1.2, -1.4,  0.4],
            [ 1.2,  2.0,  0.4],
            [ 1.8,  2.0,  0.4],
            [ 1.8, -2.0,  0.4],

            [-1.8, -2.0, -0.4],
            [-1.8,  2.0, -0.4],
            [-1.2,  2.0, -0.4],
            [-1.2, -1.4, -0.4],
            [-0.3, -1.4, -0.4],
            [-0.3,  2.0, -0.4],
            [ 0.3,  2.0, -0.4],
            [ 0.3, -1.4, -0.4],
            [ 1.2, -1.4, -0.4],
            [ 1.2,  2.0, -0.4],
            [ 1.8,  2.0, -0.4],
            [ 1.8, -2.0, -0.4]
        ],
        edges: buildPrismEdges(12)
    };

    function getModel() {
        return MODEL;
    }

    return {
        getModel
    };
})();