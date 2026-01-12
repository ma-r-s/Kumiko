<script lang="ts">
	import { wizardState } from '$lib/state.svelte';
	import { Button } from '$lib/components/ui/button';
	import { Card, CardHeader, CardTitle, CardContent } from '$lib/components/ui/card';
	import {
		Table,
		TableBody,
		TableCell,
		TableHead,
		TableHeader,
		TableRow
	} from '$lib/components/ui/table';
	import { Separator } from '$lib/components/ui/separator';
	import Loader2 from '@lucide/svelte/icons/loader-2';
	import Download from '@lucide/svelte/icons/download';

	import { KumikoGenerator } from '$lib/generation';
	import { KUMIKO_PATTERNS } from '$lib/patterns';

	let debugAtlasInfo = $state<string | null>(null);
	let debugSampleInfo = $state<string | null>(null);

	let generator: KumikoGenerator | null = null;
	let extractedTasks: any[] = []; // Store tasks for live re-generation

	// Real generation function
	async function generatePattern() {
		wizardState.config.isGenerating = true;
		debugAtlasInfo = null;
		debugSampleInfo = null;
		extractedTasks = [];

		try {
			generator = new KumikoGenerator();

			// 1. Precompute Atlas
			await generator.precomputeAtlas(
				wizardState.config.availablePatterns,
				wizardState.config.colors
			);
			debugAtlasInfo = generator.getAtlasDebugURL();

			// 2. Extract Data (if image exists)
			if (wizardState.config.image) {
				extractedTasks = await generator.extractTargets(
					{ src: wizardState.config.image, width: 0, height: 0 },
					wizardState.config
				);
				debugSampleInfo = generator.getSamplesDebugURL();
			} else {
				console.warn('No image provided. Skipping generation logic.');
				wizardState.config.hasGenerated = true; // Still allow showing empty grid
			}

			// 3. Solve (Initial)
			reSolve();

			wizardState.config.hasGenerated = true;
		} catch (e) {
			console.error('Generation failed', e);
		} finally {
			wizardState.config.isGenerating = false;
		}
	}

	function reSolve() {
		if (!generator) return;

		const results = generator.solve(extractedTasks, wizardState.config.density);

		// 4. Summarize BOM
		const pieces: Record<string, number> = {};
		results.forEach((r) => {
			if (!r.patternId) return; // Skip empty
			const patName = KUMIKO_PATTERNS.find((p) => p.id === r.patternId)?.name || r.patternId;
			const key = `${patName}`;
			pieces[key] = (pieces[key] || 0) + 1;
		});

		wizardState.config.generatedPieces = pieces;
		wizardState.config.layout = results;
	}

	// Watch density for live updates (only if we have generated and have tasks)
	$effect(() => {
		if (wizardState.config.hasGenerated && extractedTasks.length > 0) {
			// Trigger re-solve on density change
			// We access density here to subscribe
			const _d = wizardState.config.density;
			reSolve();
		}
	});

	let triangles = $derived.by(() => {
		const { cols, rows, colors, startOrientation, layout } = wizardState.config;
		const s = 10;
		const h = (s * Math.sqrt(3)) / 2; // ~8.66
		const res = [];

		if (startOrientation === 'up' || startOrientation === 'down') {
			const xOffset = startOrientation === 'up' ? s / 2 : 0;

			for (let r = 0; r < rows; r++) {
				const yMin = r * h;
				const yMax = (r + 1) * h;

				for (let c = -1; c < 2 * cols + 1; c++) {
					const xBase = c * (s / 2) + xOffset;
					const isDown = (r + c) % 2 === 0;

					let points = '';
					let centroid = { x: 0, y: 0 };

					if (isDown) {
						// Down (V)
						points = `${xBase},${yMin} ${xBase + s},${yMin} ${xBase + s / 2},${yMax}`;
						centroid = { x: xBase + s / 2, y: yMin + h / 3 }; // Wait, centroid of equilateral is 1/3 from base (top)
					} else {
						// Up (A)
						points = `${xBase},${yMax} ${xBase + s},${yMax} ${xBase + s / 2},${yMin}`;
						centroid = { x: xBase + s / 2, y: yMax - h / 3 };
					}

					// Look up generated result
					// Note: Solver uses simplified (0..rows, 0..cols*2) loop.
					// We need to map our 'c' here to the solver's coordinate space if possible.
					// Solver index: r=r. c=c?
					// Solver Loop: c from 0 to cols*2.
					// Here c starts -1.
					// Let's just try direct lookup by r,c.
					const match = layout.find((l) => l.row === r && l.col === c);

					const fill = match ? match.color : 'transparent';
					const patternId = match ? match.patternId : null;
					const rotation = match ? match.rotation : 0;

					if (xBase + s > 0 && xBase < cols * s) {
						res.push({ points, fill, centroid, patternId, rotation, isDown });
					}
				}
			}
		}
		// ... (Vertical mode omitted for brevity in this step, focused on horizontal default)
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
</script>

<div class="space-y-6">
	{#if !wizardState.config.hasGenerated && !wizardState.config.isGenerating}
		<div class="space-y-2">
			<h2 class="text-2xl font-semibold tracking-tight">Ready to Generate</h2>
			<p class="text-muted-foreground">Review your settings and create your Kumiko panel.</p>
		</div>

		<Card class="p-6">
			<div class="grid grid-cols-2 gap-4 text-sm">
				<div>
					<span class="text-muted-foreground">Dimensions:</span>
					<span class="ml-2 font-medium">{wizardState.config.cols} x {wizardState.config.rows}</span
					>
				</div>
				<div>
					<span class="text-muted-foreground">Patterns:</span>
					<span class="ml-2 font-medium"
						>{wizardState.config.availablePatterns.length} selected</span
					>
				</div>
				<div>
					<span class="text-muted-foreground">Colors:</span>
					<span class="ml-2 font-medium">{wizardState.config.colors.length} colors</span>
				</div>
				<div>
					<span class="text-muted-foreground">Image:</span>
					<span class="ml-2 font-medium">{wizardState.config.image ? 'Uploaded' : 'None'}</span>
				</div>
			</div>

			<Separator class="my-4" />

			<div class="mb-4 grid gap-6 rounded-lg border p-4 sm:grid-cols-2">
				<div class="space-y-2">
					<label for="start-density" class="text-sm font-medium">Pattern Density</label>
					<div class="flex items-center gap-4">
						<input
							id="start-density"
							type="range"
							min="0"
							max="2"
							step="0.1"
							class="flex-1"
							bind:value={wizardState.config.density}
						/>
						<span class="w-8 text-right font-mono text-sm">{wizardState.config.density}</span>
					</div>
					<p class="text-xs text-muted-foreground">Higher values force more patterns.</p>
				</div>

				<div class="space-y-2">
					<label for="start-grid-color" class="text-sm font-medium">Grid Color</label>
					<div class="flex items-center gap-2">
						<input
							id="start-grid-color"
							type="color"
							class="h-9 w-full cursor-pointer rounded-md border p-1"
							bind:value={wizardState.config.gridColor}
						/>
					</div>
				</div>
			</div>

			<Button size="lg" class="w-full" onclick={generatePattern}>Generate Panel</Button>
		</Card>
	{:else if wizardState.config.isGenerating}
		<div class="flex h-64 flex-col items-center justify-center space-y-4">
			<Loader2 class="h-12 w-12 animate-spin text-primary" />
			<p class="animate-pulse text-muted-foreground">Calculating optimal pattern layout...</p>
		</div>
	{:else}
		<div class="space-y-2">
			<div class="flex items-center justify-between">
				<div>
					<h2 class="text-2xl font-semibold tracking-tight">Generation Complete</h2>
					<p class="text-muted-foreground">Here is your Kumiko design and piece list.</p>
				</div>
				<div class="flex items-center gap-2">
					<div class="flex items-center gap-2 rounded border p-2 text-sm">
						<label for="gridC" class="px-1 font-medium">Grid:</label>
						<input
							id="gridC"
							type="color"
							bind:value={wizardState.config.gridColor}
							class="h-6 w-6 cursor-pointer border-none p-0"
						/>

						{#if wizardState.config.image}
							<label for="bgOp" class="border-l pl-2 font-medium">Image:</label>
							<input
								id="bgOp"
								type="range"
								min="0"
								max="1"
								step="0.1"
								title="Background opacity"
								class="w-20"
								bind:value={wizardState.config.backImageOpacity}
							/>
							<label for="dens" class="border-l pl-2 font-medium">Density:</label>
							<input
								id="dens"
								type="range"
								min="0"
								max="2"
								step="0.1"
								title="Algorithm Density"
								class="w-20"
								bind:value={wizardState.config.density}
							/>
						{/if}
					</div>

					<Button variant="outline" onclick={() => (wizardState.config.hasGenerated = false)}>
						New Settings
					</Button>
				</div>
			</div>
		</div>

		<div class="grid grid-cols-1 gap-8 lg:grid-cols-3">
			<!-- Left: Preview -->
			<div class="space-y-4 lg:col-span-2">
				<Card class="overflow-hidden">
					<div
						class="relative flex aspect-square w-full items-center justify-center bg-secondary/20 p-8"
					>
						<div
							style="width: 100%; aspect-ratio: {wizardState.config.startOrientation === 'up' ||
							wizardState.config.startOrientation === 'down'
								? wizardState.config.cols * 10 + ' / ' + wizardState.config.rows * 8.66
								: wizardState.config.cols * 8.66 +
									' / ' +
									wizardState.config.rows * 10}; position: relative; z-index: 10;"
						>
							<!-- Image aligned to the grid container -->
							{#if wizardState.config.image}
								<div
									class="pointer-events-none absolute inset-0 transition-opacity duration-300"
									style="
                                        background-image: url({wizardState.config.image}); 
                                        background-size: 100% 100%; 
                                        background-position: center;
                                        opacity: {wizardState.config.backImageOpacity};
                                    "
								></div>
							{/if}

							<svg
								viewBox={viewboxParams}
								class="absolute inset-0 h-full w-full"
								preserveAspectRatio="none"
							>
								{#each triangles as tri (tri)}
									<!-- Background grid structure -->
									{#if tri.patternId}
										{@const pat = KUMIKO_PATTERNS.find((p) => p.id === tri.patternId)}
										{#if pat}
											<g
												transform="
                                                translate({tri.centroid.x}, {tri.centroid.y}) 
                                                rotate({tri.isDown ? 180 : 0}) 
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
													{@html pat.path}
												</g>
											</g>
										{/if}
									{/if}

									<!-- Grid Frame (Drawn on top) -->
									<polygon
										points={tri.points}
										fill="transparent"
										stroke={wizardState.config.gridColor}
										stroke-width="0.8"
										stroke-linejoin="round"
									/>
								{/each}
							</svg>
						</div>
					</div>
				</Card>
			</div>

			<!-- Right: Bill of Materials -->
			<div class="space-y-4">
				<Card>
					<CardHeader>
						<CardTitle>Piece List</CardTitle>
					</CardHeader>
					<CardContent class="p-0">
						<Table>
							<TableHeader>
								<TableRow>
									<TableHead>Type</TableHead>
									<TableHead class="text-right">Count</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{#each Object.entries(wizardState.config.generatedPieces) as [name, count] (name)}
									<TableRow>
										<TableCell>{name}</TableCell>
										<TableCell class="text-right font-mono">{count}</TableCell>
									</TableRow>
								{/each}
							</TableBody>
						</Table>
					</CardContent>
				</Card>

				<Button variant="secondary" class="w-full">
					<Download class="mr-2 h-4 w-4" /> Export Plans
				</Button>

				{#if debugAtlasInfo}
					<div class="mt-4 border p-2">
						<p class="mb-1 text-xs font-bold">Debug: Atlas (What Solver Knows)</p>
						<img src={debugAtlasInfo} class="w-full border bg-gray-100" alt="debug atlas" />
					</div>
				{/if}
				{#if debugSampleInfo}
					<div class="mt-4 border p-2">
						<p class="mb-1 text-xs font-bold">Debug: Samples (What Solver Sees)</p>
						<img src={debugSampleInfo} class="w-full border bg-gray-100" alt="debug samples" />
					</div>
				{/if}
			</div>
		</div>
	{/if}
</div>
