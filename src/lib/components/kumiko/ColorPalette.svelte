<script lang="ts">
	import { wizardState } from '$lib/state.svelte';
	import { Button } from '$lib/components/ui/button';
	import { Input } from '$lib/components/ui/input';
	import { Label } from '$lib/components/ui/label';
	import X from '@lucide/svelte/icons/x';
	import Plus from '@lucide/svelte/icons/plus';

	let newColor = $state('#000000');

	function addColor() {
		if (!wizardState.config.colors.includes(newColor)) {
			wizardState.config.colors = [...wizardState.config.colors, newColor];
		}
	}

	function removeColor(color: string) {
		wizardState.config.colors = wizardState.config.colors.filter((c) => c !== color);
	}
</script>

<div class="space-y-6">
	<div class="space-y-2">
		<h2 class="text-2xl font-semibold tracking-tight">Available Colors</h2>
		<p class="text-muted-foreground">Define your palette based on available insert materials.</p>
	</div>

	<div class="flex max-w-sm items-end gap-4">
		<div class="flex-1 space-y-2">
			<Label>Add Color</Label>
			<div class="flex gap-2">
				<Input type="color" bind:value={newColor} class="w-12 cursor-pointer p-1" />
				<Input
					type="text"
					bind:value={newColor}
					placeholder="#000000"
					class="font-mono uppercase"
				/>
			</div>
		</div>
		<Button size="icon" onclick={addColor}>
			<Plus class="size-4" />
		</Button>
	</div>

	<div class="grid grid-cols-2 gap-3 pt-4 md:grid-cols-4 lg:grid-cols-6">
		{#each wizardState.config.colors as color (color)}
			<div class="group relative flex items-center gap-2 rounded-md border bg-card p-2">
				<div class="size-8 rounded-full border shadow-sm" style="background-color: {color}"></div>
				<div class="font-mono text-xs">{color}</div>
				<button
					class="text-destructive-foreground absolute -top-2 -right-2 rounded-full bg-destructive p-0.5 text-white opacity-0 shadow-sm transition-opacity group-hover:opacity-100"
					onclick={() => removeColor(color)}
				>
					<X class="size-3" />
				</button>
			</div>
		{/each}
	</div>
</div>
