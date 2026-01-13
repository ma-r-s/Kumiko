<script lang="ts">
	import { T } from '@threlte/core';
	import { interactivity, OrbitControls } from '@threlte/extras';
	import * as THREE from 'three';
	import { wizardState } from '$lib/state.svelte';
	import { calculateGridTriangles } from '$lib/grid-utils';
	import { getPatternGeometry } from '$lib/threlte-utils';

	interactivity();

	let triangles = $derived(calculateGridTriangles(wizardState.config));

	// Deduplicate edges across all triangles to create grid strips
	let uniqueEdges = $derived.by(() => {
		const edgeMap = new Map();
		triangles.forEach((t) => {
			const edges = [
				[t.p1, t.p2],
				[t.p2, t.p3],
				[t.p3, t.p1]
			];
			edges.forEach(([p1, p2]) => {
				const key = [
					Math.min(p1.x, p2.x),
					Math.min(p1.y, p2.y),
					Math.max(p1.x, p2.x),
					Math.max(p1.y, p2.y)
				].join(',');
				edgeMap.set(key, { p1, p2 });
			});
		});
		return Array.from(edgeMap.values());
	});

	// Determine center of grid for camera target
	let gridCenter = $derived.by(() => {
		let minX = Infinity,
			maxX = -Infinity,
			minY = Infinity,
			maxY = -Infinity;
		if (triangles.length === 0) return { x: 0, y: 0 };
		triangles.forEach((t) => {
			minX = Math.min(minX, t.p1.x, t.p2.x, t.p3.x);
			maxX = Math.max(maxX, t.p1.x, t.p2.x, t.p3.x);
			minY = Math.min(minY, t.p1.y, t.p2.y, t.p3.y);
			maxY = Math.max(maxY, t.p1.y, t.p2.y, t.p3.y);
		});
		return { x: (minX + maxX) / 2, y: (minY + maxY) / 2 };
	});

	function getGeometry(patternId: string | null) {
		if (!patternId) return null;
		return getPatternGeometry(patternId);
	}

	// Scale factor calculation
	// Pattern viewBox 0 0 288 250
	// Triangle h ~ 8.66
	// Scale ~ 0.035
	const PATTERN_SCALE = 8.66 / 250;

	// Frame dimensions
	const FRAME_THICKNESS = 1;
	const FRAME_DEPTH = 2;
	const EDGE_THICKNESS = 0.3;

	// Calculate panel bounds for frame
	let panelBounds = $derived.by(() => {
		let minX = Infinity,
			maxX = -Infinity,
			minY = Infinity,
			maxY = -Infinity;
		triangles.forEach((t) => {
			minX = Math.min(minX, t.p1.x, t.p2.x, t.p3.x);
			maxX = Math.max(maxX, t.p1.x, t.p2.x, t.p3.x);
			minY = Math.min(minY, t.p1.y, t.p2.y, t.p3.y);
			maxY = Math.max(maxY, t.p1.y, t.p2.y, t.p3.y);
		});
		return { minX, maxX, minY, maxY };
	});

	// Memoize frame geometries to avoid recreation
	let frameGeometries = $derived.by(() => {
		const width = panelBounds.maxX - panelBounds.minX + FRAME_THICKNESS * 2;
		const height = panelBounds.maxY - panelBounds.minY;

		return {
			horizontal: new THREE.BoxGeometry(width, FRAME_THICKNESS, FRAME_DEPTH),
			vertical: new THREE.BoxGeometry(FRAME_THICKNESS, height, FRAME_DEPTH)
		};
	});
</script>

<T.PerspectiveCamera
	makeDefault
	position={[gridCenter.x, -gridCenter.y, 100]}
	fov={50}
	oncreate={(ref) => {
		ref.lookAt(gridCenter.x, -gridCenter.y, 0);
	}}
>
	<OrbitControls enableDamping target={[gridCenter.x, -gridCenter.y, 0]} />
</T.PerspectiveCamera>

<T.DirectionalLight position={[50, 50, 100]} intensity={1.5} castShadow />
<T.AmbientLight intensity={0.5} />

<!-- Outer rectangular frame -->
<!-- Top edge -->
<T.Mesh
	position={[gridCenter.x, -panelBounds.minY, FRAME_DEPTH / 2]}
	geometry={frameGeometries.horizontal}
>
	<T.MeshStandardMaterial color="#8B7355" roughness={0.7} />
</T.Mesh>
<!-- Bottom edge -->
<T.Mesh
	position={[gridCenter.x, -panelBounds.maxY, FRAME_DEPTH / 2]}
	geometry={frameGeometries.horizontal}
>
	<T.MeshStandardMaterial color="#8B7355" roughness={0.7} />
</T.Mesh>
<!-- Left edge -->
<T.Mesh
	position={[panelBounds.minX, -gridCenter.y, FRAME_DEPTH / 2]}
	geometry={frameGeometries.vertical}
>
	<T.MeshStandardMaterial color="#8B7355" roughness={0.7} />
</T.Mesh>
<!-- Right edge -->
<T.Mesh
	position={[panelBounds.maxX, -gridCenter.y, FRAME_DEPTH / 2]}
	geometry={frameGeometries.vertical}
>
	<T.MeshStandardMaterial color="#8B7355" roughness={0.7} />
</T.Mesh>

<!-- Grid strips that form the triangular pattern -->
{#each uniqueEdges as { p1, p2 }, i (i)}
	{@const dx = p2.x - p1.x}
	{@const dy = p2.y - p1.y}
	{@const length = Math.sqrt(dx * dx + dy * dy)}
	{@const angle = Math.atan2(-dy, dx)}
	{@const midX = (p1.x + p2.x) / 2}
	{@const midY = -((p1.y + p2.y) / 2)}
	<T.Mesh position={[midX, midY, FRAME_DEPTH / 2]} rotation.z={angle}>
		<T.BoxGeometry args={[length, EDGE_THICKNESS, FRAME_DEPTH]} />
		<T.MeshStandardMaterial color="#8B7355" roughness={0.7} />
	</T.Mesh>
{/each}

{#each triangles as t (t.r + '-' + t.c)}
	<T.Group position={[t.centroid.x, -t.centroid.y, FRAME_DEPTH / 2]}>
		{#if t.patternId}
			{@const geom = getGeometry(t.patternId)}
			{#if geom}
				<T.Group
					rotation.z={THREE.MathUtils.degToRad(t.rotation + t.patternRotation)}
					scale={[PATTERN_SCALE, -PATTERN_SCALE, PATTERN_SCALE]}
				>
					<T.Mesh castShadow receiveShadow geometry={geom}>
						<T.MeshStandardMaterial color={t.fill} roughness={0.8} />
					</T.Mesh>
				</T.Group>
			{/if}
		{/if}
	</T.Group>
{/each}
