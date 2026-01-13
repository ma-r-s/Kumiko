import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import * as THREE from 'three';
import { KUMIKO_PATTERNS } from './patterns';

const geometryCache = new Map<string, THREE.BufferGeometry>();

// Helper to parse viewBox
function parseViewBox(viewBox: string): {
	minX: number;
	minY: number;
	width: number;
	height: number;
} {
	const parts = viewBox.split(/\s+/).map(Number);
	return { minX: parts[0], minY: parts[1], width: parts[2], height: parts[3] };
}

export function getPatternGeometry(patternId: string): THREE.BufferGeometry | null {
	if (geometryCache.has(patternId)) {
		return geometryCache.get(patternId)!;
	}

	const pattern = KUMIKO_PATTERNS.find((p) => p.id === patternId);
	if (!pattern) return null;

	const svgContent = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${pattern.viewBox}">${pattern.path}</svg>`;
	const loader = new SVGLoader();
	const data = loader.parse(svgContent);

	const geometries: THREE.BufferGeometry[] = [];
	const STROKE_WIDTH = 4;
	const EXTRUSION_DEPTH = 50;

	data.paths.forEach((path) => {
		path.subPaths.forEach((sub) => {
			const points = sub.getPoints();
			for (let i = 0; i < points.length - 1; i++) {
				const p1 = points[i];
				const p2 = points[i + 1];

				const dx = p2.x - p1.x;
				const dy = p2.y - p1.y;
				const len = Math.sqrt(dx * dx + dy * dy);
				if (len < 0.1) continue;

				const angle = Math.atan2(dy, dx);
				const cx = (p1.x + p2.x) / 2;
				const cy = (p1.y + p2.y) / 2;

				const box = new THREE.BoxGeometry(len, STROKE_WIDTH, EXTRUSION_DEPTH);

				box.rotateZ(angle);
				box.translate(cx, cy, 0);

				geometries.push(box);
			}
		});
	});

	if (geometries.length === 0) return null;

	const merged = mergeGeometries(geometries);

	// Center to match 2D view: translate(-144, -166)
	merged.translate(-144, -166, 0);

	geometryCache.set(patternId, merged);
	return merged;
}
