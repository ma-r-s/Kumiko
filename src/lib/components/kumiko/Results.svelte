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
	import { Slider } from '$lib/components/ui/slider';
	import Loader2 from '@lucide/svelte/icons/loader-2';
	import Download from '@lucide/svelte/icons/download';
	import Upload from '@lucide/svelte/icons/upload';
	import Image from '@lucide/svelte/icons/image';

	import { jsPDF } from 'jspdf';
	import { toPng } from 'html-to-image';

	import type { GenerateTask } from '$lib/generation';
	import { KumikoGenerator } from '$lib/generation';
	import { KUMIKO_PATTERNS } from '$lib/patterns';

	let isDragging = $state(false);
	let isExporting = $state(false);

	let generator: KumikoGenerator | null = null;
	let extractedTasks: GenerateTask[] = []; // Store tasks for live re-generation

	// --- Image Upload Handlers ---
	function handleDrop(e: DragEvent) {
		e.preventDefault();
		isDragging = false;
		if (e.dataTransfer?.files && e.dataTransfer.files[0]) {
			processFile(e.dataTransfer.files[0]);
		}
	}

	function handleFileSelect(e: Event) {
		const input = e.target as HTMLInputElement;
		if (input.files && input.files[0]) {
			processFile(input.files[0]);
		}
	}

	function processFile(file: File) {
		if (!file.type.startsWith('image/')) return;

		const reader = new FileReader();
		reader.onload = (e) => {
			if (e.target?.result) {
				const result = e.target.result as string;
				wizardState.config.image = result;
				// Auto-generate could happen here, or wait for user click
			}
		};
		reader.readAsDataURL(file);
	}

	function clearImage() {
		wizardState.config.image = null;
		wizardState.config.hasGenerated = false;
		extractedTasks = [];
	}

	// Real generation function
	async function generatePattern() {
		if (!wizardState.config.image) return;

		wizardState.config.isGenerating = true;
		extractedTasks = [];

		try {
			generator = new KumikoGenerator();

			// 1. Precompute Atlas
			await generator.precomputeAtlas(
				wizardState.config.availablePatterns,
				wizardState.config.colors
			);

			// 2. Extract Data (image is now required)
			extractedTasks = await generator.extractTargets(
				{ src: wizardState.config.image, width: 0, height: 0 },
				wizardState.config
			);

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
			// Use a separator that is unlikely to be in the name
			// Format: "PatternName|Color"
			const key = `${patName}|${r.color}`;
			pieces[key] = (pieces[key] || 0) + 1;
		});

		wizardState.config.generatedPieces = pieces;
		wizardState.config.layout = results;
	}

	let triangles = $derived.by(() => {
		const { cols, rows, startOrientation, layout } = wizardState.config;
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

	// Transform BOM data for Matrix View
	let bomData = $derived.by(() => {
		const pieces = wizardState.config.generatedPieces;
		const rawPatterns: string[] = [];
		const rawColors: string[] = [];

		Object.keys(pieces).forEach((key) => {
			const parts = key.split('|');
			if (parts.length < 2) return;
			const [patName, color] = parts;
			rawPatterns.push(patName);
			rawColors.push(color);
		});

		const patterns = rawPatterns.filter((v, i, a) => a.indexOf(v) === i).sort();
		const colors = rawColors.filter((v, i, a) => a.indexOf(v) === i).sort();

		return { patterns, colors };
	});

	async function handleExportPlans() {
		isExporting = true;
		try {
			const pdf = new jsPDF({
				orientation: 'landscape',
				unit: 'mm',
				format: 'a4'
			});

			const pageWidth = pdf.internal.pageSize.getWidth();
			const pageHeight = pdf.internal.pageSize.getHeight();
			const margin = 10;

			// --- Page 1: Panel Preview ---
			const previewEl = document.getElementById('kumiko-preview-container');
			if (previewEl) {
				pdf.setFontSize(18);
				pdf.text('Kumiko Panel Preview', margin, margin + 5);

				// Capture high res
				const imgData = await toPng(previewEl, {
					pixelRatio: 2,
					backgroundColor: '#ffffff'
				});

				const imgProps = pdf.getImageProperties(imgData);
				const contentWidth = pageWidth - margin * 2;
				const contentHeight = pageHeight - margin * 3; // Leave space for title

				const ratio = Math.min(contentWidth / imgProps.width, contentHeight / imgProps.height);
				const width = imgProps.width * ratio;
				const height = imgProps.height * ratio;

				const x = margin + (contentWidth - width) / 2;
				const y = margin + 15;

				pdf.addImage(imgData, 'PNG', x, y, width, height);

				pdf.setFontSize(10);
				pdf.text(
					`Grid: ${wizardState.config.cols}x${wizardState.config.rows} • Density: ${wizardState.config.density}`,
					margin,
					y + height + 10
				);
			}

			// --- Page 2: BOM ---
			const bomEl = document.getElementById('kumiko-bom-container');
			if (bomEl) {
				pdf.addPage();
				pdf.setFontSize(18);
				pdf.text('Piece List & Assembly BOM', margin, margin + 5);

				const imgData = await toPng(bomEl, {
					pixelRatio: 2,
					backgroundColor: '#ffffff'
				});
				const imgProps = pdf.getImageProperties(imgData);

				// Fit to width, let height flow
				const contentWidth = pageWidth - margin * 2;
				const ratio = contentWidth / imgProps.width;
				const width = contentWidth;
				const height = imgProps.height * ratio;

				// If height > page, we might cut off. For now assume it fits or scale down.
				if (height > pageHeight - 30) {
					const fitRatio = Math.min(
						contentWidth / imgProps.width,
						(pageHeight - 30) / imgProps.height
					);
					pdf.addImage(
						imgData,
						'PNG',
						margin,
						20,
						imgProps.width * fitRatio,
						imgProps.height * fitRatio
					);
				} else {
					pdf.addImage(imgData, 'PNG', margin, 20, width, height);
				}
			}

			pdf.save('kumiko-plans.pdf');
		} catch (e) {
			console.error('Export failed', e);
		} finally {
			isExporting = false;
		}
	}
</script>

<div class="space-y-6">
	<div class="flex items-center justify-between">
		<div>
			<h2 class="text-2xl font-semibold tracking-tight">Generate Kumiko Panel</h2>
			<p class="text-muted-foreground">
				Adjust settings, upload image, and visualize your custom panel.
			</p>
		</div>
		{#if wizardState.config.image}
			<div class="flex gap-2">
				<Button variant="outline" onclick={clearImage}>
					<Image class="mr-2 h-4 w-4" /> Change Image
				</Button>
				<Button size="lg" onclick={generatePattern} disabled={wizardState.config.isGenerating}>
					{#if wizardState.config.isGenerating}
						<Loader2 class="mr-2 h-4 w-4 animate-spin" /> Generating...
					{:else}
						{wizardState.config.hasGenerated ? 'Update Panel' : 'Generate Panel'}
					{/if}
				</Button>
			</div>
		{/if}
	</div>

	{#if !wizardState.config.image}
		<!-- Image Upload Zone (Visible if no image) -->
		<Card class="p-10">
			<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
			<label
				class="flex h-64 w-full cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed bg-background transition-colors hover:bg-secondary/50 {isDragging
					? 'border-primary bg-primary/5'
					: 'border-muted-foreground/25'}"
				ondragenter={() => (isDragging = true)}
				ondragleave={() => (isDragging = false)}
				ondragover={(e) => e.preventDefault()}
				ondrop={handleDrop}
				onkeydown={(e) => {
					if (e.key === 'Enter') (e.target as HTMLElement).click();
				}}
			>
				<div class="flex flex-col items-center justify-center pt-5 pb-6">
					<Upload class="mb-3 h-10 w-10 text-muted-foreground" />
					<p class="mb-2 text-sm text-muted-foreground">
						<span class="font-semibold">Click to upload reference image</span> or drag and drop
					</p>
					<p class="text-xs text-muted-foreground">
						This image will dictate the pattern distribution.
					</p>
				</div>
				<input type="file" class="hidden" accept="image/*" onchange={handleFileSelect} />
			</label>
		</Card>
	{:else}
		<!-- Controls Toolbar -->
		<Card class="p-4">
			<div class="flex flex-wrap items-center gap-6">
				<div class="flex items-center gap-2">
					<label for="tb-grid-color" class="text-sm font-medium">Grid Color:</label>
					<input
						id="tb-grid-color"
						type="color"
						class="h-8 w-8 cursor-pointer rounded-md border p-0.5"
						bind:value={wizardState.config.gridColor}
					/>
				</div>

				<div class="flex items-center gap-2">
					<label for="tb-opacity" class="text-sm font-medium">Image Opacity:</label>
					<Slider
						type="single"
						class="w-24"
						min={0}
						max={1}
						step={0.1}
						value={wizardState.config.backImageOpacity}
						onValueChange={(v) => {
							wizardState.config.backImageOpacity = v;
						}}
					/>
				</div>

				<div class="flex items-center gap-2">
					<label for="tb-density" class="text-sm font-medium">Pattern Density:</label>
					<Slider
						type="single"
						class="w-32"
						min={0}
						max={2}
						step={0.1}
						value={wizardState.config.density}
						onValueChange={(v) => {
							wizardState.config.density = v;
						}}
					/>
					<span class="w-8 text-right font-mono text-sm">{wizardState.config.density}</span>
				</div>

				<div class="ml-auto text-sm text-muted-foreground">
					<span class="font-medium text-foreground"
						>{wizardState.config.cols}x{wizardState.config.rows}</span
					>
					Grid •
					<span class="font-medium text-foreground"
						>{wizardState.config.availablePatterns.length}</span
					> Patterns
				</div>
			</div>
		</Card>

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

		<!-- Detailed Bill of Materials -->
		{#if wizardState.config.hasGenerated}
			<Card>
				<CardHeader class="flex flex-row items-center justify-between">
					<CardTitle>Piece List & Assembly BOM</CardTitle>
					<Button variant="secondary" size="sm" onclick={handleExportPlans} disabled={isExporting}>
						{#if isExporting}
							<Loader2 class="mr-2 h-4 w-4 animate-spin" /> Generating...
						{:else}
							<Download class="mr-2 h-4 w-4" /> Export Plans
						{/if}
					</Button>
				</CardHeader>
				<CardContent id="kumiko-bom-container">
					<Table>
						<TableHeader>
							<TableRow>
								<TableHead class="w-37.5">Color</TableHead>
								{#each bomData.patterns as patName (patName)}
									{@const patObj = KUMIKO_PATTERNS.find((p) => p.name === patName)}
									<TableHead class="text-center align-bottom">
										<div class="flex flex-col items-center gap-4 pb-2">
											{#if patObj}
												<!-- Visual Preview of Pattern -->
												<div class="h-8 w-8 text-foreground/70">
													<svg viewBox="144 0 288 332" class="h-full w-full overflow-visible">
														<g
															stroke="currentColor"
															stroke-width="20"
															fill="none"
															transform="translate(144,166)"
														>
															<!-- eslint-disable-next-line svelte/no-at-html-tags -->
															{@html patObj.path}
														</g>
													</svg>
												</div>
											{/if}
											<span class="text-xs leading-none font-semibold">{patName}</span>
										</div>
										<a
											href="/stls/{patObj?.id}.stl"
											download="Pattern_{patName}.stl"
											class="mx-auto block w-fit rounded p-1 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
											title="Download STL"
										>
											<Download class="h-3 w-3" />
										</a>
									</TableHead>
								{/each}
								<TableHead class="text-right font-bold">Total</TableHead>
							</TableRow>
						</TableHeader>
						<TableBody>
							{#if bomData.colors.length === 0}
								<TableRow>
									<TableCell
										colspan={bomData.patterns.length + 2}
										class="h-24 text-center text-muted-foreground"
									>
										No generated patterns yet.
									</TableCell>
								</TableRow>
							{:else}
								{#each bomData.colors as color (color)}
									<TableRow>
										<TableCell class="font-medium">
											<div class="flex items-center gap-2">
												<div
													class="h-6 w-6 rounded-md border shadow-sm"
													style="background-color: {color}"
												></div>
												<div class="flex flex-col">
													<span class="font-mono text-xs text-muted-foreground lowercase"
														>{color}</span
													>
												</div>
											</div>
										</TableCell>

										{#each bomData.patterns as patName (patName)}
											{@const key = `${patName}|${color}`}
											{@const count = wizardState.config.generatedPieces[key] || 0}
											<TableCell class="text-center">
												{#if count > 0}
													<span class="font-mono text-lg font-medium">{count}</span>
												{:else}
													<span class="text-muted-foreground/20">-</span>
												{/if}
											</TableCell>
										{/each}

										<!-- Row Total -->
										<TableCell class="text-right font-mono font-bold text-muted-foreground">
											{bomData.patterns.reduce(
												(acc, p) =>
													acc + (wizardState.config.generatedPieces[`${p}|${color}`] || 0),
												0
											)}
										</TableCell>
									</TableRow>
								{/each}
							{/if}
						</TableBody>
					</Table>
				</CardContent>
			</Card>
		{/if}
	{/if}
</div>
