<script lang="ts">
	import { wizardState } from '$lib/state.svelte';
	import { KUMIKO_PATTERNS } from '$lib/patterns';
	import Check from '@lucide/svelte/icons/check';

	function togglePattern(id: string) {
		if (wizardState.config.availablePatterns.includes(id)) {
			wizardState.config.availablePatterns = wizardState.config.availablePatterns.filter(
				(p) => p !== id
			);
		} else {
			wizardState.config.availablePatterns = [...wizardState.config.availablePatterns, id];
		}
	}
</script>

<div class="space-y-6">
	<div class="space-y-2">
		<h2 class="text-2xl font-semibold tracking-tight">Select Patterns</h2>
		<p class="text-muted-foreground">
			Click directly on the inserts you want to include in your panel generation.
		</p>
	</div>

	<div class="grid grid-cols-2 gap-6 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
		{#each KUMIKO_PATTERNS as pattern (pattern.id)}
			{@const isSelected = wizardState.config.availablePatterns.includes(pattern.id)}
			<button
				class="group relative flex flex-col gap-2 rounded-lg text-left focus:outline-none"
				onclick={() => togglePattern(pattern.id)}
			>
				<!-- Aspect Square Card for Visual -->
				<div
					class="relative aspect-square w-full overflow-hidden rounded-xl border-2 transition-all duration-200 {isSelected
						? 'border-primary bg-primary/5'
						: 'border-muted hover:border-primary/50'}"
				>
					<!-- Selection Indicator -->
					{#if isSelected}
						<div
							class="absolute top-2 right-2 z-10 flex h-6 w-6 animate-in items-center justify-center rounded-full bg-primary text-primary-foreground shadow-sm zoom-in-50"
						>
							<Check class="h-3.5 w-3.5" strokeWidth={3} />
						</div>
					{/if}

					<!-- SVG Representation -->
					<div
						class="flex h-full w-full items-center justify-center p-4"
						class:opacity-100={isSelected}
						class:opacity-70={!isSelected}
						class:group-hover:opacity-100={!isSelected}
					>
						<svg
							viewBox={pattern.viewBox}
							class="h-full w-full text-foreground"
							class:text-primary={isSelected}
						>
							{@html pattern.path}
						</svg>
					</div>
				</div>

				<!-- Label -->
				<div class="space-y-0.5 px-1">
					<span class="block text-sm font-medium transition-colors" class:text-primary={isSelected}>
						{pattern.name}
					</span>
					<span class="line-clamp-1 block text-xs text-muted-foreground">{pattern.description}</span
					>
				</div>
			</button>
		{/each}
	</div>
</div>
