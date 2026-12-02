const Math3D = (() => {
    function identity() {
        return [
            [1, 0, 0, 0],
            [0, 1, 0, 0],
            [0, 0, 1, 0],
            [0, 0, 0, 1]
        ];
    }

    function multiply(a, b) {
        const result = [
            [0, 0, 0, 0],
            [0, 0, 0, 0],
            [0, 0, 0, 0],
            [0, 0, 0, 0]
        ];

        for (let r = 0; r < 4; r++) {
            for (let c = 0; c < 4; c++) {
                let sum = 0;
                for (let k = 0; k < 4; k++) {
                    sum += a[r][k] * b[k][c];
                }
                result[r][c] = sum;
            }
        }
        return result;
    }

    function translation(tx, ty, tz) {
        return [
            [1, 0, 0, tx],
            [0, 1, 0, ty],
            [0, 0, 1, tz],
            [0, 0, 0, 1]
        ];
    }

    function scaling(sx, sy, sz) {
        return [
            [sx, 0, 0, 0],
            [0, sy, 0, 0],
            [0, 0, sz, 0],
            [0, 0, 0, 1]
        ];
    }

    function rotationAroundAxis(point, axis, angleDeg) {
        const len = Math.hypot(axis[0], axis[1], axis[2]);
        if (len < 1e-9 || Math.abs(angleDeg) < 1e-9) {
            return identity();
        }

        const a = axis[0] / len;
        const b = axis[1] / len;
        const c = axis[2] / len;

        const rad = (angleDeg * Math.PI) / 180;
        const cos = Math.cos(rad);
        const sin = Math.sin(rad);
        const t = 1 - cos;

        const rotOrigin = [
            [t * a * a + cos, t * a * b - sin * c, t * a * c + sin * b, 0],
            [t * a * b + sin * c, t * b * b + cos, t * b * c - sin * a, 0],
            [t * a * c - sin * b, t * b * c + sin * a, t * c * c + cos, 0],
            [0, 0, 0, 1]
        ];

        const [x0, y0, z0] = point;
        if (x0 === 0 && y0 === 0 && z0 === 0) {
            return rotOrigin;
        }

        const toOrigin = translation(-x0, -y0, -z0);
        const fromOrigin = translation(x0, y0, z0);
        return multiply(fromOrigin, multiply(rotOrigin, toOrigin));
    }

    function composeTransform(params) {
        const s = scaling(params.scale[0], params.scale[1], params.scale[2]);
        const r = rotationAroundAxis(params.axisPoint, params.axisDir, params.angle);
        const t = translation(params.translate[0], params.translate[1], params.translate[2]);
        return multiply(t, multiply(r, s));
    }

    function transformPoint(matrix, vertex) {
        const [x, y, z] = vertex;
        const nx = matrix[0][0] * x + matrix[0][1] * y + matrix[0][2] * z + matrix[0][3];
        const ny = matrix[1][0] * x + matrix[1][1] * y + matrix[1][2] * z + matrix[1][3];
        const nz = matrix[2][0] * x + matrix[2][1] * y + matrix[2][2] * z + matrix[2][3];
        const nw = matrix[3][0] * x + matrix[3][1] * y + matrix[3][2] * z + matrix[3][3];
        const w = Math.abs(nw) > 1e-9 ? nw : 1;
        return [nx / w, ny / w, nz / w];
    }

    function transformVertices(matrix, vertices) {
        return vertices.map((v) => transformPoint(matrix, v));
    }

    return {
        identity,
        multiply,
        translation,
        scaling,
        rotationAroundAxis,
        composeTransform,
        transformPoint,
        transformVertices
    };
})();