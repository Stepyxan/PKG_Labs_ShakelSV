const Geometry3D = (() => {
    function createSeededRng(seed) {
        let state = (Math.floor(Number(seed)) || 0) >>> 0;
        if (state === 0) {
            state = 0x9e3779b9;
        }
        for (let i = 0; i < 4; i++) {
            state ^= state << 13;
            state >>>= 0;
            state ^= state >>> 17;
            state >>>= 0;
            state ^= state << 5;
            state >>>= 0;
        }
        return () => {
            state ^= state << 13;
            state >>>= 0;
            state ^= state >>> 17;
            state >>>= 0;
            state ^= state << 5;
            state >>>= 0;
            return state / 4294967296;
        };
    }

    function randRange(rng, min, max) {
        return min + (max - min) * rng();
    }

    function randInt(rng, min, max) {
        return Math.floor(randRange(rng, min, max + 1));
    }

    function signedArea2D(points2D) {
        let area = 0;
        for (let i = 0; i < points2D.length; i++) {
            const [x1, y1] = points2D[i];
            const [x2, y2] = points2D[(i + 1) % points2D.length];
            area += x1 * y2 - x2 * y1;
        }
        return 0.5 * area;
    }

    function ensureCCW2D(points2D) {
        if (signedArea2D(points2D) < 0) {
            return [...points2D].reverse();
        }
        return points2D;
    }

    function rotate2D(x, y, angleRad) {
        const c = Math.cos(angleRad);
        const s = Math.sin(angleRad);
        return [x * c - y * s, x * s + y * c];
    }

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

    function buildUniqueEdges(triangles) {
        const edgeSet = new Set();
        const edges = [];

        for (const tri of triangles) {
            const [a, b, c] = tri;
            const pairs = [
                [a, b],
                [b, c],
                [c, a]
            ];
            for (const [u, v] of pairs) {
                const minV = Math.min(u, v);
                const maxV = Math.max(u, v);
                const key = `${minV}_${maxV}`;
                if (!edgeSet.has(key)) {
                    edgeSet.add(key);
                    edges.push([minV, maxV]);
                }
            }
        }
        return edges;
    }

    function orientTriangleByNormal(vertices, a, b, c, desiredDir) {
        const p0 = vertices[a];
        const p1 = vertices[b];
        const p2 = vertices[c];
        const e1 = Math3D.subVec3(p1, p0);
        const e2 = Math3D.subVec3(p2, p0);
        const n = Math3D.crossVec3(e1, e2);
        if (Math3D.dotVec3(n, desiredDir) < 0) {
            return [a, c, b];
        }
        return [a, b, c];
    }

    function raySegmentIntersection2D(p0, p1, q0, q1) {
        const r = [p1[0] - p0[0], p1[1] - p0[1]];
        const s = [q1[0] - q0[0], q1[1] - q0[1]];
        const denom = r[0] * s[1] - r[1] * s[0];
        if (Math.abs(denom) < 1e-9) return null;

        const qMinusP = [q0[0] - p0[0], q0[1] - p0[1]];
        const t = (qMinusP[0] * s[1] - qMinusP[1] * s[0]) / denom;
        const u = (qMinusP[0] * r[1] - qMinusP[1] * r[0]) / denom;

        if (t >= 0 && u >= -1e-6 && u <= 1 + 1e-6) {
            return {
                t,
                point: [p0[0] + t * r[0], p0[1] + t * r[1]]
            };
        }
        return null;
    }

    function castRayToPolygon2D(origin, dirAngle, poly2D) {
        const farPoint = [origin[0] + Math.cos(dirAngle) * 50, origin[1] + Math.sin(dirAngle) * 50];
        let best = null;

        for (let i = 0; i < poly2D.length; i++) {
            const a = poly2D[i];
            const b = poly2D[(i + 1) % poly2D.length];
            const hit = raySegmentIntersection2D(origin, farPoint, a, b);
            if (hit && hit.t > 1e-6 && (!best || hit.t < best.t)) {
                best = hit;
            }
        }

        return best ? best.point : farPoint;
    }

    function triangulateStarWithHole(vertices, outerIndices, holeIndices, zCoord, normalSign) {
        const triangles = [];
        const desiredNormal = [0, 0, normalSign];
        const holePoly = holeIndices.map((idx) => [vertices[idx][0], vertices[idx][1]]);
        const outerPoly = outerIndices.map((idx) => [vertices[idx][0], vertices[idx][1]]);

        const hcx = holePoly.reduce((acc, p) => acc + p[0], 0) / holePoly.length;
        const hcy = holePoly.reduce((acc, p) => acc + p[1], 0) / holePoly.length;
        const holeCenter = [hcx, hcy];

        const rayAngles = [];
        for (let i = 0; i < outerIndices.length; i++) {
            const op = outerPoly[i];
            rayAngles.push(Math.atan2(op[1] - hcy, op[0] - hcx));
        }
        for (let j = 0; j < holeIndices.length; j++) {
            const hp = holePoly[j];
            rayAngles.push(Math.atan2(hp[1] - hcy, hp[0] - hcx));
        }

        rayAngles.sort((a, b) => a - b);
        const uniqueAngles = [];
        for (const ang of rayAngles) {
            if (uniqueAngles.length === 0 || Math.abs(ang - uniqueAngles[uniqueAngles.length - 1]) > 1e-4) {
                uniqueAngles.push(ang);
            }
        }

        const rayPoints = [];
        for (const ang of uniqueAngles) {
            const hitOuter = castRayToPolygon2D(holeCenter, ang, outerPoly);
            const hitHole = castRayToPolygon2D(holeCenter, ang, holePoly);

            const vInnerIdx = vertices.length;
            vertices.push([hitHole[0], hitHole[1], zCoord, 1]);

            const vOuterIdx = vertices.length;
            vertices.push([hitOuter[0], hitOuter[1], zCoord, 1]);

            rayPoints.push({ inner: vInnerIdx, outer: vOuterIdx });
        }

        for (let i = 0; i < rayPoints.length; i++) {
            const curr = rayPoints[i];
            const next = rayPoints[(i + 1) % rayPoints.length];

            const t1 = orientTriangleByNormal(vertices, curr.inner, curr.outer, next.outer, desiredNormal);
            const t2 = orientTriangleByNormal(vertices, curr.inner, next.outer, next.inner, desiredNormal);
            triangles.push([...t1, "cap"]);
            triangles.push([...t2, "cap"]);
        }

        return triangles;
    }

    function extractSeedParams(seed) {
        const rng = createSeededRng(seed);
        const teeth = randInt(rng, 7, 12);
        const holeSides = randInt(rng, 7, 11);
        const outerRadius = randRange(rng, 2.7, 3.5);
        const innerRadius = outerRadius * randRange(rng, 0.66, 0.78);
        const holeRadius = innerRadius * randRange(rng, 0.30, 0.43);
        const offsetX = randRange(rng, -0.25, 0.25);
        const offsetY = randRange(rng, -0.25, 0.25);
        const height = randRange(rng, 1.2, 2.4);
        const twistRad = randRange(rng, -0.55, 0.55);
        const twistDeg = (twistRad * 180) / Math.PI;
        const taper = randRange(rng, 0.82, 1.18);

        return {
            seed: Math.floor(Number(seed)) || 0,
            teeth,
            holeSides,
            outerRadius,
            innerRadius,
            holeRadius,
            offsetX,
            offsetY,
            height,
            twistDeg,
            twistRad,
            taper
        };
    }

    function createSeedPartModel(seed = 1042) {
        const params = extractSeedParams(seed);
        const outerCount = params.teeth * 2;
        const rawOuterFront = [];

        for (let k = 0; k < outerCount; k++) {
            const angle = (k / outerCount) * Math.PI * 2;
            const r = k % 2 === 0 ? params.outerRadius : params.innerRadius;
            rawOuterFront.push([Math.cos(angle) * r, Math.sin(angle) * r]);
        }
        const outerFront2D = ensureCCW2D(rawOuterFront);

        const rawHoleFront = [];
        for (let m = 0; m < params.holeSides; m++) {
            const angle = (m / params.holeSides) * Math.PI * 2;
            rawHoleFront.push([
                params.offsetX + Math.cos(angle) * params.holeRadius,
                params.offsetY + Math.sin(angle) * params.holeRadius
            ]);
        }
        const holeFront2D = ensureCCW2D(rawHoleFront);

        const zFront = 0;
        const zBack = params.height;

        const outerBack2D = outerFront2D.map(([x, y]) =>
            rotate2D(x * params.taper, y * params.taper, params.twistRad)
        );
        const holeBack2D = holeFront2D.map(([x, y]) =>
            rotate2D(x * params.taper, y * params.taper, params.twistRad)
        );

        const vertices = [];
        const outFrontIdx = [];
        const outBackIdx = [];
        const holeFrontIdx = [];
        const holeBackIdx = [];

        for (const [x, y] of outerFront2D) {
            outFrontIdx.push(vertices.length);
            vertices.push([x, y, zFront, 1]);
        }
        for (const [x, y] of outerBack2D) {
            outBackIdx.push(vertices.length);
            vertices.push([x, y, zBack, 1]);
        }
        for (const [x, y] of holeFront2D) {
            holeFrontIdx.push(vertices.length);
            vertices.push([x, y, zFront, 1]);
        }
        for (const [x, y] of holeBack2D) {
            holeBackIdx.push(vertices.length);
            vertices.push([x, y, zBack, 1]);
        }

        const triangles = [];

        for (let i = 0; i < outerCount; i++) {
            const next = (i + 1) % outerCount;
            const f0 = outFrontIdx[i];
            const f1 = outFrontIdx[next];
            const b0 = outBackIdx[i];
            const b1 = outBackIdx[next];

            const centerOut = [
                (vertices[f0][0] + vertices[f1][0] + vertices[b0][0] + vertices[b1][0]) * 0.25,
                (vertices[f0][1] + vertices[f1][1] + vertices[b0][1] + vertices[b1][1]) * 0.25,
                0
            ];
            const outwardDir = Math3D.normalizeVec3([centerOut[0], centerOut[1], 0]);

            const t1 = orientTriangleByNormal(vertices, f0, f1, b1, outwardDir);
            const t2 = orientTriangleByNormal(vertices, f0, b1, b0, outwardDir);
            triangles.push([...t1, "outer"]);
            triangles.push([...t2, "outer"]);
        }

        const mCount = holeFrontIdx.length;
        for (let i = 0; i < mCount; i++) {
            const next = (i + 1) % mCount;
            const f0 = holeFrontIdx[i];
            const f1 = holeFrontIdx[next];
            const b0 = holeBackIdx[i];
            const b1 = holeBackIdx[next];

            const centerHole = [
                (vertices[f0][0] + vertices[f1][0] + vertices[b0][0] + vertices[b1][0]) * 0.25,
                (vertices[f0][1] + vertices[f1][1] + vertices[b0][1] + vertices[b1][1]) * 0.25,
                0
            ];
            const inwardDir = Math3D.normalizeVec3([-centerHole[0], -centerHole[1], 0]);

            const t1 = orientTriangleByNormal(vertices, f0, f1, b1, inwardDir);
            const t2 = orientTriangleByNormal(vertices, f0, b1, b0, inwardDir);
            triangles.push([...t1, "hole"]);
            triangles.push([...t2, "hole"]);
        }

        triangles.push(...triangulateStarWithHole(vertices, outFrontIdx, holeFrontIdx, zFront, -1));
        triangles.push(...triangulateStarWithHole(vertices, outBackIdx, holeBackIdx, zBack, 1));

        const edges = buildUniqueEdges(triangles);

        return {
            id: "seed-part",
            name: "Случайная деталь",
            viewportTitle: `3D-пространство (случайная деталь · Seed ${params.seed})`,
            genus: 1,
            params,
            vertices,
            triangles,
            edges
        };
    }

    function createLetterShModel() {
        const vertices = [
            [-1.8, -2.0,  0.4, 1],
            [-1.8,  2.0,  0.4, 1],
            [-1.2,  2.0,  0.4, 1],
            [-1.2, -1.4,  0.4, 1],
            [-0.3, -1.4,  0.4, 1],
            [-0.3,  2.0,  0.4, 1],
            [ 0.3,  2.0,  0.4, 1],
            [ 0.3, -1.4,  0.4, 1],
            [ 1.2, -1.4,  0.4, 1],
            [ 1.2,  2.0,  0.4, 1],
            [ 1.8,  2.0,  0.4, 1],
            [ 1.8, -2.0,  0.4, 1],

            [-1.8, -2.0, -0.4, 1],
            [-1.8,  2.0, -0.4, 1],
            [-1.2,  2.0, -0.4, 1],
            [-1.2, -1.4, -0.4, 1],
            [-0.3, -1.4, -0.4, 1],
            [-0.3,  2.0, -0.4, 1],
            [ 0.3,  2.0, -0.4, 1],
            [ 0.3, -1.4, -0.4, 1],
            [ 1.2, -1.4, -0.4, 1],
            [ 1.2,  2.0, -0.4, 1],
            [ 1.8,  2.0, -0.4, 1],
            [ 1.8, -2.0, -0.4, 1]
        ];

        return {
            id: "letter-sh",
            name: "Буква «Ш»",
            viewportTitle: "3D-пространство (каркасная модель буквы «Ш»)",
            genus: 0,
            params: null,
            vertices,
            triangles: [],
            edges: buildPrismEdges(12)
        };
    }

    function computeDiagnostics(model, transformedVertices) {
        const vCount = transformedVertices.length;
        const eCount = model.edges.length;
        const fCount = model.triangles.length;
        const euler = vCount - eCount + fCount;
        const expectedEuler = 2 - 2 * (model.genus || 0);

        let sumX = 0;
        let sumY = 0;
        let sumZ = 0;
        for (const p of transformedVertices) {
            sumX += p[0];
            sumY += p[1];
            sumZ += p[2];
        }
        const centerOfMass = vCount > 0 ? [sumX / vCount, sumY / vCount, sumZ / vCount] : [0, 0, 0];

        let surfaceArea = 0;
        let signedVol6 = 0;
        for (const tri of model.triangles) {
            const [i0, i1, i2] = tri;
            const p0 = transformedVertices[i0];
            const p1 = transformedVertices[i1];
            const p2 = transformedVertices[i2];
            const cross = Math3D.crossVec3(Math3D.subVec3(p1, p0), Math3D.subVec3(p2, p0));
            surfaceArea += 0.5 * Math3D.lengthVec3(cross);
            signedVol6 += Math3D.dotVec3(p0, Math3D.crossVec3(p1, p2));
        }

        const volume = Math.abs(signedVol6) / 6;

        return {
            vCount,
            eCount,
            fCount,
            euler,
            expectedEuler,
            centerOfMass,
            surfaceArea,
            volume
        };
    }

    return {
        extractSeedParams,
        createSeedPartModel,
        createLetterShModel,
        computeDiagnostics
    };
})();