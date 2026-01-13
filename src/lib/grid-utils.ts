import { type KumikoState } from './state.svelte';
import type { GenerationResult } from './generation';

export interface TriangleData {
	r: number;
	c: number;
	xBase: number;
	yMin: number;
	p1: { x: number; y: number };
	p2: { x: number; y: number };
	p3: { x: number; y: number };
	centroid: { x: number; y: number };
	isDown: boolean;
	pointsStr: string;
	rotation: number; // 0 or 180 for Up/Down base rotation

	// Matched data
	match: GenerationResult | undefined;
	fill: string;
	patternId: string | null;
	patternRotation: number;
}

export function calculateGridTriangles(config: KumikoState): TriangleData[] {
	const { cols, rows, startOrientation, layout } = config;
	const s = 10;
	const h = (s * Math.sqrt(3)) / 2; // ~8.66
	const res: TriangleData[] = [];

	const isVertical = startOrientation === 'left' || startOrientation === 'right';

	if (!isVertical) {
		const xOffset = startOrientation === 'up' ? s / 2 : 0;
		const gridW = cols * s;

		for (let r = 0; r < rows; r++) {
			const yMin = r * h;
			const yMax = (r + 1) * h;

			for (let c = -1; c < 2 * cols + 1; c++) {
				const xBase = c * (s / 2) + xOffset;

				// Boundary Check
				if (xBase < -0.01 || xBase + s > gridW + 0.01) continue;

				const isDown = (r + c) % 2 === 0;

				let p1, p2, p3;
				let centroid;
				let baseRotation;

				if (isDown) {
					// Down (V)
					p1 = { x: xBase, y: yMin };
					p2 = { x: xBase + s, y: yMin };
					p3 = { x: xBase + s / 2, y: yMax };

					centroid = { x: xBase + s / 2, y: yMin + h / 3 };
					baseRotation = 180;
				} else {
					// Up (A)
					p1 = { x: xBase, y: yMax };
					p2 = { x: xBase + s, y: yMax };
					p3 = { x: xBase + s / 2, y: yMin };

					centroid = { x: xBase + s / 2, y: yMax - h / 3 };
					baseRotation = 0;
				}

				const match = layout.find((l) => l.row === r && l.col === c);
				const fill = match ? match.color : 'transparent';
				const patternId = match ? match.patternId : null;
				const patternRotation = match ? match.rotation : 0;

				// Points string for SVG polygon
				const pointsStr = `${p1.x},${p1.y} ${p2.x},${p2.y} ${p3.x},${p3.y}`;

				res.push({
					r,
					c,
					xBase,
					yMin,
					p1,
					p2,
					p3,
					centroid,
					isDown,
					pointsStr,
					rotation: baseRotation,
					match,
					fill,
					patternId,
					patternRotation
				});
			}
		}
	} else {
		// Vertical Logic (Left/Right)
		const yOffset = startOrientation === 'left' ? 0 : s / 2;
		const gridH = rows * s;
		// const gridW = cols * h;

		for (let c = 0; c < cols; c++) {
			const xMin = c * h;
			const xMax = (c + 1) * h;

			for (let r = -1; r < 2 * rows + 1; r++) {
				const yBase = r * (s / 2) + yOffset;

				if (yBase < -0.01 || yBase + s > gridH + 0.01) continue;

				const isRight = (r + c) % 2 !== 0;

				let p1, p2, p3;
				let centroid;
				let baseRotation;

				if (!isRight) {
					// Left (<)
					// Vertices (xMax, yBase), (xMax, yBase+s), (xMin, yBase+s/2)
					p1 = { x: xMax, y: yBase };
					p2 = { x: xMax, y: yBase + s };
					p3 = { x: xMin, y: yBase + s / 2 };

					centroid = { x: xMin + (2 * h) / 3, y: yBase + s / 2 };
					baseRotation = -90;
				} else {
					// Right (>)
					// Vertices (xMin, yBase), (xMin, yBase+s), (xMax, yBase+s/2)
					p1 = { x: xMin, y: yBase };
					p2 = { x: xMin, y: yBase + s };
					p3 = { x: xMax, y: yBase + s / 2 };

					centroid = { x: xMin + h / 3, y: yBase + s / 2 };
					baseRotation = 90;
				}

				const match = layout.find((l) => l.row === r && l.col === c);
				const fill = match ? match.color : 'transparent';
				const patternId = match ? match.patternId : null;
				const patternRotation = match ? match.rotation : 0;

				const pointsStr = `${p1.x},${p1.y} ${p2.x},${p2.y} ${p3.x},${p3.y}`;

				res.push({
					r,
					c,
					xBase: isRight ? xMin : xMin,
					yMin: yBase,
					p1,
					p2,
					p3,
					centroid,
					isDown: false,
					pointsStr,
					rotation: isRight ? -90 : 90,
					match,
					fill,
					patternId,
					patternRotation
				});
			}
		}
	}
	return res;
}
