<script lang="ts">
	import { wizardState } from '$lib/state.svelte';
	import { Label } from '$lib/components/ui/label';
	import { Slider } from '$lib/components/ui/slider';
	import { Card } from '$lib/components/ui/card';
	import { Button } from '$lib/components/ui/button';
	import ArrowUp from '@lucide/svelte/icons/arrow-up';
	import ArrowDown from '@lucide/svelte/icons/arrow-down';
	import ArrowLeft from '@lucide/svelte/icons/arrow-left';
	import ArrowRight from '@lucide/svelte/icons/arrow-right';

	// Generate SVG path for a triangular (isometric) lattice
	let diagonalPath = $derived.by(() => {
		const { cols, rows, startOrientation } = wizardState.config;
		const s = 10;
		const h = (s * Math.sqrt(3)) / 2; // ~8.66

		let d = '';

		if (startOrientation === 'up' || startOrientation === 'down') {
			const width = cols * s;
			const height = rows * h;

			// Should we offset the X start of diagonals?
			// If 'down' (Vertex Down, Base Up): Top vertices at x=0, s, 2s... -> Offset 0.
			// If 'up' (Vertex Up, Base Down): Top vertices at x=s/2, 3s/2... -> Offset s/2.
			const xOffset = startOrientation === 'up' ? s / 2 : 0;

			// 1. Horizontal lines
			for (let r = 0; r <= rows; r++) {
				const y = r * h;
				d += `M0,${y}L${width},${y} `;
			}

			// 2. Diagonals (Down-Right)
			// x_Top = k*s + xOffset
			for (let k = -Math.ceil(rows / 2) - 1; k <= cols + 1; k++) {
				const x1 = k * s + xOffset;
				const x2 = x1 + rows * (s / 2); // Slope adds s/2 per row
				d += `M${x1},0 L${x2},${height} `;
			}

			// 3. Diagonals (Down-Left)
			for (let k = 0; k <= cols + Math.ceil(rows / 2) + 1; k++) {
				const x1 = k * s + xOffset;
				const x2 = x1 - rows * (s / 2);
				d += `M${x1},0 L${x2},${height} `;
			}
		} else {
			// Left / Right
			const width = cols * h;
			const height = rows * s;

			// If 'right' (Point Right, Base Left): Left vertices at y=0, s, 2s... -> Offset 0.
			// If 'left' (Point Left, Base Right): Left vertices at y=s/2, 3s/2... -> Offset s/2.
			const yOffset = startOrientation === 'left' ? s / 2 : 0;

			// 1. Vertical lines
			for (let c = 0; c <= cols; c++) {
				const x = c * h;
				d += `M${x},0 L${x},${height} `;
			}

			// 2. Diagonals (Up-Right)
			// y_Left = k*s + yOffset
			for (let k = -Math.ceil(cols / 2) - 1; k <= rows + 1; k++) {
				const y1 = k * s + yOffset;
				const y2 = y1 + cols * (s / 2);
				d += `M0,${y1} L${width},${y2} `;
			}

			// 3. Diagonals (Down-Right)
			for (let k = -Math.ceil(cols / 2) - 1; k <= rows + Math.ceil(cols / 2) + 1; k++) {
				const y1 = k * s + yOffset;
				const y2 = y1 - cols * (s / 2);
				d += `M0,${y1} L${width},${y2} `;
			}
		}
		return d;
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

	// Calculate aspect ratio for container
	let containerAspect = $derived.by(() => {
		const { cols, rows, startOrientation } = wizardState.config;
		const s = 10;
		const h = (s * Math.sqrt(3)) / 2;
		if (startOrientation === 'up' || startOrientation === 'down') {
			return (cols * s) / (rows * h);
		} else {
			return (cols * h) / (rows * s);
		}
	});

	let gridDims = $derived.by(() => {
		const { cols, rows, startOrientation } = wizardState.config;
		const s = 10;
		const h = (s * Math.sqrt(3)) / 2;
		if (startOrientation === 'up' || startOrientation === 'down') {
			return { w: cols * s, h: rows * h };
		} else {
			return { w: cols * h, h: rows * s };
		}
	});
</script>

<div class="space-y-6">
	<div class="space-y-2">
		<h2 class="text-2xl font-semibold tracking-tight">Dimensions</h2>
		<p class="text-muted-foreground">Set the size of your Kumiko panel grid.</p>
	</div>

	<div class="flex flex-col gap-8">
		<div class="grid w-full grid-cols-1 gap-8 md:grid-cols-2">
			<div class="space-y-4">
				<div class="flex justify-between">
					<Label>Columns (Width)</Label>
					<span class="text-sm text-muted-foreground">{wizardState.config.cols}</span>
				</div>
				<Slider type="single" bind:value={wizardState.config.cols} min={1} max={50} step={1} />
			</div>

			<div class="space-y-4">
				<div class="flex justify-between">
					<Label>Rows (Height)</Label>
					<span class="text-sm text-muted-foreground">{wizardState.config.rows}</span>
				</div>
				<Slider type="single" bind:value={wizardState.config.rows} min={1} max={50} step={1} />
			</div>
		</div>

		<div class="w-full space-y-4">
			<div class="flex items-center justify-between">
				<Label>Starting Triangle Orientation</Label>
				<div class="flex space-x-2">
					<Button
						variant={wizardState.config.startOrientation === 'up' ? 'default' : 'outline'}
						size="icon"
						title="Up"
						onclick={() => (wizardState.config.startOrientation = 'up')}
						class="h-8 w-8"
					>
						<ArrowUp class="h-4 w-4" />
					</Button>
					<Button
						variant={wizardState.config.startOrientation === 'down' ? 'default' : 'outline'}
						size="icon"
						title="Down"
						onclick={() => (wizardState.config.startOrientation = 'down')}
						class="h-8 w-8"
					>
						<ArrowDown class="h-4 w-4" />
					</Button>
					<Button
						variant={wizardState.config.startOrientation === 'left' ? 'default' : 'outline'}
						size="icon"
						title="Left"
						onclick={() => (wizardState.config.startOrientation = 'left')}
						class="h-8 w-8"
					>
						<ArrowLeft class="h-4 w-4" />
					</Button>
					<Button
						variant={wizardState.config.startOrientation === 'right' ? 'default' : 'outline'}
						size="icon"
						title="Right"
						onclick={() => (wizardState.config.startOrientation = 'right')}
						class="h-8 w-8"
					>
						<ArrowRight class="h-4 w-4" />
					</Button>
				</div>
			</div>
			<p class="text-[0.8rem] text-muted-foreground">
				Determines the direction of the top-left triangle.
			</p>
		</div>

		<!-- Preview -->
		<Card class="flex w-full items-center justify-center overflow-hidden bg-secondary/20 p-6">
			<div class="flex w-full items-center justify-center">
				<svg
					viewBox={viewboxParams}
					class="max-h-[60vh] w-auto max-w-full fill-none stroke-primary/50"
					style="aspect-ratio: {containerAspect};"
					stroke-width="0.5"
					preserveAspectRatio="xMidYMid meet"
				>
					<defs>
						<clipPath id="gridClip">
							<rect x="0" y="0" width={gridDims.w} height={gridDims.h} />
						</clipPath>
					</defs>
					<g clip-path="url(#gridClip)">
						<path d={diagonalPath} vector-effect="non-scaling-stroke" />
					</g>
					<!-- Frame Border -->
					<rect
						x="0"
						y="0"
						width={gridDims.w}
						height={gridDims.h}
						class="stroke-primary"
						stroke-width="3"
						vector-effect="non-scaling-stroke"
					/>
				</svg>
			</div>
		</Card>
	</div>
</div>
