<script lang="ts">
	import { wizardState } from '$lib/state.svelte';
	import { Card } from '$lib/components/ui/card';
	import { Label } from '$lib/components/ui/label';
	import { Slider } from '$lib/components/ui/slider';
</script>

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

		<div class="flex items-center gap-2 border-r pr-4">
			<select
				class="h-8 rounded-md border bg-transparent px-2 text-sm"
				value={wizardState.config.algorithm}
				onchange={(e) => (wizardState.config.algorithm = e.currentTarget.value as any)}
			>
				<option value="rmse">Photographic Match (RMSE)</option>
				<option value="tone">Tone/Gradient Mapper</option>
			</select>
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
