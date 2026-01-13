<script lang="ts">
	import { wizardState } from '$lib/state.svelte';
	import { Card } from '$lib/components/ui/card';
	import { Label } from '$lib/components/ui/label';
	import { Slider } from '$lib/components/ui/slider';

	let { viewMode = $bindable('2d') } = $props();
</script>

<!-- Controls Toolbar -->
<Card class="p-4">
	<div class="flex flex-wrap items-center gap-6">
		<!-- View Mode Toggle -->
		<div class="flex items-center rounded-lg border bg-muted p-1 text-muted-foreground">
			<button
				class:bg-background={viewMode === '2d'}
				class:text-foreground={viewMode === '2d'}
				class:shadow-sm={viewMode === '2d'}
				class="rounded-md px-3 py-1 text-xs font-medium transition-all hover:text-foreground"
				onclick={() => (viewMode = '2d')}
			>
				2D View
			</button>
			<button
				class:bg-background={viewMode === '3d'}
				class:text-foreground={viewMode === '3d'}
				class:shadow-sm={viewMode === '3d'}
				class="rounded-md px-3 py-1 text-xs font-medium transition-all hover:text-foreground"
				onclick={() => (viewMode = '3d')}
			>
				3D View
			</button>
		</div>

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
			<Label class="text-xs font-medium">BG Opacity</Label>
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
			<span class="font-medium text-foreground">{wizardState.config.availablePatterns.length}</span> Patterns
		</div>
	</div>
</Card>
