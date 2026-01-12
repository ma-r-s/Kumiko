<script lang="ts">
	import { wizardState } from '$lib/state.svelte';
	import { Card } from '$lib/components/ui/card';
	import { KUMIKO_PATTERNS } from '$lib/patterns';

	let triangles = $derived.by(() => {
		const { cols, rows, startOrientation, layout } = wizardState.config;
		const s = 10;
		const h = (s * Math.sqrt(3)) / 2; // ~8.66
		const res = [];

		const isVertical = startOrientation === 'left' || startOrientation === 'right';

		if (!isVertical) {
			const xOffset = startOrientation === 'up' ? s / 2 : 0;
            const gridW = cols * s;

			for (let r = 0; r < rows; r++) {
				const yMin = r * h;
				const yMax = (r + 1) * h;

				for (let c = -1; c < 2 * cols + 1; c++) {
					const xBase = c * (s / 2) + xOffset;
					
                    // Boundary Check: prevent partial triangles
                    if (xBase < -0.01 || xBase + s > gridW + 0.01) continue;
                    
					const isDown = (r + c) % 2 === 0;

					let points = '';
					let centroid = { x: 0, y: 0 };
                    let baseRotation = 0;

					if (isDown) {
						// Down (V)
						points = `${xBase},${yMin} ${xBase + s},${yMin} ${xBase + s / 2},${yMax}`;
						centroid = { x: xBase + s / 2, y: yMin + h / 3 };
                        baseRotation = 180;
					} else {
						// Up (A)
						points = `${xBase},${yMax} ${xBase + s},${yMax} ${xBase + s / 2},${yMin}`;
						centroid = { x: xBase + s / 2, y: yMax - h / 3 };
                        baseRotation = 0;
					}

					const match = layout.find((l) => l.row === r && l.col === c);

					const fill = match ? match.color : 'transparent';
					const patternId = match ? match.patternId : null;
					const rotation = match ? match.rotation : 0;

					res.push({ points, fill, centroid, patternId, rotation, baseRotation });
				}
			}
		} else {
            // Vertical Mode (Left/Right)
            const yOffset = startOrientation === 'left' ? 0 : s / 2;
            const gridH = rows * s;

            for (let c = 0; c < cols; c++) {
                const xMin = c * h;
                const xMax = (c + 1) * h;

                for (let r = -1; r < 2 * rows + 1; r ++) {
                    const yBase = r * (s / 2) + yOffset;
                    
                    if (yBase < -0.01 || yBase + s > gridH + 0.01) continue;

                    // Parity Logic (Must match generation.ts)
                    const isRight = (r + c) % 2 !== 0; 
                    
                    let points = '';
                    let centroid = { x : 0, y: 0};
                    let baseRotation = 0;

                    if (!isRight) {
                        // Left (<)
                        // Points: TopRight, BotRight, PointLeft
                        points = `${xMax},${yBase} ${xMax},${yBase + s} ${xMin},${yBase + s / 2}`;
                        // Centroid for < triangle. 
                        // x = (xMax + xMax + xMin)/3 = (2xMax + xMin)/3 = (2(c+1)h + ch)/3 = (2ch + 2h + ch)/3 = ch + 2h/3
                        centroid = { x: xMin + (2 * h) / 3, y: yBase + s / 2 };
                        baseRotation = -90; // Point Left
                    } else {
                        // Right (>)
                        // Points: TopLeft, BotLeft, PointRight
                        points = `${xMin},${yBase} ${xMin},${yBase + s} ${xMax},${yBase + s / 2}`;
                        // Centroid for > triangle.
                        // x = (xMin + xMin + xMax)/3 = (2xMin + xMax)/3 = (2ch + ch + h)/3 = ch + h/3
                        centroid = { x: xMin + h / 3, y: yBase + s / 2 };
                        baseRotation = 90; // Point Right
                    }

                    const match = layout.find((l) => l.row === r && l.col === c);

					const fill = match ? match.color : 'transparent';
					const patternId = match ? match.patternId : null;
					const rotation = match ? match.rotation : 0;

					res.push({ points, fill, centroid, patternId, rotation, baseRotation });
                }
            }
        }
		return res;
	});

	let viewboxParams = $derived.by(() => {
		const { cols, rows, startOrientation } = wizardState.config;
		const s = 10;
		const h = (s * Math.sqrt(3)) / 2;
		if (startOrientation === 'up' || startOrientation === 'down') {
			return `0 0 ${cols * s} ${rows * h}`;
		} else {
			return `0 0 ${cols * h} ${rows * s}`;
		}
	});

	let frameRect = $derived.by(() => {
		const { cols, rows, startOrientation } = wizardState.config;
		const s = 10;
		const h = (s * Math.sqrt(3)) / 2;
		if (startOrientation === 'up' || startOrientation === 'down') {
			return { width: cols * s, height: rows * h };
		} else {
			return { width: cols * h, height: rows * s };
		}
	});
</script>

<!-- Main Visualization Area (Full Width) -->
<Card class="overflow-hidden bg-secondary/10">
	<div class="relative flex w-full items-center justify-center p-4">
		<!-- 
            We constrain the width so that the height never exceeds ~80% of the viewport height (80dvh).
            width = min(
                100% of container, 
                1000px max limit, 
                (aspect_ratio * 80dvh)
            )
        -->
		<div
			id="kumiko-preview-container"
			style="
                width: min(100%, 1000px, calc(80dvh * {frameRect.width} / {frameRect.height})); 
                aspect-ratio: {frameRect.width} / {frameRect.height}; 
                position: relative; 
                z-index: 10;
            "
		>
			<!-- Image aligned to the grid container -->
			<div
				class="pointer-events-none absolute inset-0 transition-opacity duration-300"
				style="
                    background-image: url({wizardState.config.image}); 
                    background-size: 100% 100%; 
                    background-position: center;
                    opacity: {wizardState.config.backImageOpacity};
                "
			></div>

			<svg
				viewBox={viewboxParams}
				class="absolute inset-0 h-full w-full"
				preserveAspectRatio="none"
			>
				<!-- Generation Logic -->
				{#each triangles as tri (tri)}
					<!-- Background grid structure -->
					{#if tri.patternId}
						{@const pat = KUMIKO_PATTERNS.find((p) => p.id === tri.patternId)}
						{#if pat}
							<g
								transform="
                                translate({tri.centroid.x}, {tri.centroid.y}) 
                                rotate({tri.baseRotation}) 
                                rotate({tri.rotation})
                                scale({10 / 288}) 
                                translate(-144, -166)
                            "
								style="color: {tri.fill}"
							>
								<g
									stroke="currentColor"
									stroke-width="15"
									fill="none"
									stroke-linecap="round"
									stroke-linejoin="round"
								>
									<!-- eslint-disable-next-line svelte/no-at-html-tags -->
									{@html pat.path}
								</g>
							</g>
						{/if}
					{/if}

					<!-- Internal Grid Lines -->
					<polygon
						points={tri.points}
						fill="transparent"
						stroke={wizardState.config.gridColor}
						stroke-width="0.8"
						stroke-linejoin="round"
					/>
				{/each}

				<!-- Outer Frame (Thick Border) -->
				<rect
					x="0"
					y="0"
					width={frameRect.width}
					height={frameRect.height}
					fill="none"
					stroke={wizardState.config.gridColor}
					stroke-width="1.5"
				/>
			</svg>
		</div>
	</div>
</Card>
