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

	// Mock generation function
	function generatePattern() {
		wizardState.config.isGenerating = true;

		// Simulate async work
		setTimeout(() => {
			wizardState.config.generatedPieces = {
				'Asanoha (Full)': 12,
				'Asanoha (Half)': 8,
				'Goma (Full)': 15,
				'Locking Piece A': 45,
				'Locking Piece B': 45
			};
			wizardState.config.hasGenerated = true;
			wizardState.config.isGenerating = false;
		}, 1500);
	}

	let triangles = $derived.by(() => {
		const { cols, rows, colors, startOrientation } = wizardState.config;
		const s = 10;
		const h = (s * Math.sqrt(3)) / 2; // ~8.66
		const res = [];

		let colorIdx = 0;

		if (startOrientation === 'up' || startOrientation === 'down') {
			// Horizontal Mode
			const xOffset = startOrientation === 'up' ? s / 2 : 0;

			// Loop through "visible" triangles.
			// Width available: cols * s.
			// In 'down' mode: Tri 0 at x=0 is Down. Tri 1 at x=s/2 is Up.
			// In 'up' mode: Tri 0 at x=0 is Up? No, grid shifts.
			// If xOffset=s/2:
			// The grid lines shift. The first triangle "slot" at 0..s/2 might be clipped or empty?
			// Let's generate enough and clip.

			for (let r = 0; r < rows; r++) {
				const yMin = r * h;
				const yMax = (r + 1) * h;

				const isEvenRow = r % 2 === 0;

				// We generate 2*cols triangles roughly.
				// If offset, we might need one more or shift index.
				for (let c = -1; c < 2 * cols + 1; c++) {
					const xBase = c * (s / 2) + xOffset;

					// Logic for Up/Down
					// Down Mode (xOffset=0):
					// c=0 (x=0): Down. c=1 (x=s/2): Up.
					// Even C is Down? No.
					// r=0. c=0. Down.
					// r=1. staggered.

					// General ZigZag logic:
					// If we grid by s/2 steps.
					// Triangle type flips every step.
					// (r + c + [offset_factor]) % 2 ??

					// Let's deduce from 'Down' at (0,0).
					// r=0. c=0. Down. -> Even/Even -> Down.
					// r=0. c=1. Up.   -> Even/Odd -> Up.
					// r=1. c=0. Up? (Staggered).
					// Row 0: D U D U
					// Row 1: U D U D (Checkerboard)
					// So (r+c)%2 == 0 -> Down.

					// Now apply to 'Up' mode (xOffset = s/2).
					// We just shift xBase.
					// The "type" of triangle relative to grid lines is same, but position moves.
					// BUT: 'Up' mode means top-left triangle (first visible) is UP.
					// Our Viewer Box starts at x=0.
					// If xOffset = s/2:
					// c=0 -> xBase = s/2.
					// c=-1 -> xBase = 0.
					// If c=-1, (r=0 + c=-1) is Odd -> Up.
					// So at x=0, we have an UP triangle.
					// Perfect.

					const isDown = (r + c) % 2 === 0;

					// Actually, let's allow negative c to fill left gap if shifted.
					// Also check bounds to not draw too much outside.
					// xBase is left corner?
					// Down Tri: (x,0)-(x+s,0)-(x+s/2,h).
					// Up Tri: (x,h)-(x+s,h)-(x+s/2,0).
					// Wait, xBase in my previous code was `c * s/2`.

					// Let's refine geometry definition based on xBase.
					// We want triangles of width s.
					// But they overlap in x by s/2.
					// In a strip of height h:
					// Slot 0: x=0..s.
					// Slot 1: x=s/2..3s/2.

					// If isDown:
					// Top Left Vertex is xBase?
					// Down Triangle (V): Top-Left (xBase, yMin), Top-Right (xBase+s, yMin), Bottom (xBase+s/2, yMax).
					// Up Triangle (A): Bottom-Left (xBase, yMax), Bottom-Right (xBase+s, yMax), Top (xBase+s/2, yMin).

					let points = '';
					if (isDown) {
						points = `${xBase},${yMin} ${xBase + s},${yMin} ${xBase + s / 2},${yMax}`;
					} else {
						points = `${xBase},${yMax} ${xBase + s},${yMax} ${xBase + s / 2},${yMin}`;
					}

					const fill = colors.length > 0 ? colors[colorIdx % colors.length] : 'transparent';
					colorIdx++;

					// Simple bounds check to filter invisible ones?
					// Not strictly necessary for SVG but good for DOM count.
					// Box is 0..cols*s.
					if (xBase + s > 0 && xBase < cols * s) {
						res.push({ points, fill });
					}
				}
			}
		} else {
			// Vertical Mode (Left/Right)
			const yOffset = startOrientation === 'left' ? s / 2 : 0;

			for (let c = 0; c < cols; c++) {
				const xMin = c * h;
				const xMax = (c + 1) * h;

				// Vertical strips.
				for (let r = -1; r < 2 * rows + 1; r++) {
					const yBase = r * (s / 2) + yOffset;

					// Logic from before:
					// Right Start (Offset 0):
					// c=0, r=0 -> Right.
					// c=0, r=1 -> Left.
					// c=1, r=0 -> Left.
					// (c+r)%2 == 0 -> Right.

					// Left Start (Offset s/2):
					// We need at y=0 (r=-1 potentially?) to be Left.
					// If yOffset=s/2:
					// r=-1 -> yBase = 0.
					// (c=0 + r=-1) is Odd -> Left.
					// So at y=0, we have Left.
					// Perfect.

					const isRight = (c + r) % 2 === 0;

					let points = '';
					if (isRight) {
						// Base Left (xMin). Point Right (xMax).
						// Base yBase to yBase+s.
						points = `${xMin},${yBase} ${xMin},${yBase + s} ${xMax},${yBase + s / 2}`;
					} else {
						// Base Right (xMax). Point Left (xMin).
						points = `${xMax},${yBase} ${xMax},${yBase + s} ${xMin},${yBase + s / 2}`;
					}

					const fill = colors.length > 0 ? colors[colorIdx % colors.length] : 'transparent';
					colorIdx++;

					if (yBase + s > 0 && yBase < rows * s) {
						res.push({ points, fill });
					}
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
				<Button variant="outline" onclick={() => (wizardState.config.hasGenerated = false)}>
					Regenerate
				</Button>
			</div>
		</div>

		<div class="grid grid-cols-1 gap-8 lg:grid-cols-3">
			<!-- Left: Preview -->
			<div class="space-y-4 lg:col-span-2">
				<Card class="overflow-hidden">
					<div
						class="relative flex aspect-square w-full items-center justify-center bg-secondary/20 p-8"
					>
						<!-- Mock Preview Visualization -->
						{#if wizardState.config.image}
							<div
								class="pointer-events-none absolute inset-0 opacity-20"
								style="background-image: url({wizardState.config
									.image}); background-size: cover; background-position: center;"
							></div>
						{/if}

						<div
							style="width: 100%; aspect-ratio: {wizardState.config.startOrientation === 'up' ||
							wizardState.config.startOrientation === 'down'
								? wizardState.config.cols * 10 + ' / ' + wizardState.config.rows * 8.66
								: wizardState.config.cols * 8.66 +
									' / ' +
									wizardState.config.rows * 10}; position: relative; z-index: 10;"
						>
							<svg
								viewBox={viewboxParams}
								class="absolute inset-0 h-full w-full"
								preserveAspectRatio="none"
							>
								{#each triangles as tri, i}
									<polygon
										points={tri.points}
										fill={tri.fill}
										stroke="currentColor"
										stroke-width="0.1"
										class="text-primary/20"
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
			</div>
		</div>
	{/if}
</div>
