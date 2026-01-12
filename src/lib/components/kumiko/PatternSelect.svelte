<script lang="ts">
	import { wizardState } from '$lib/state.svelte';
	import { KUMIKO_PATTERNS } from '$lib/patterns';
	import Check from '@lucide/svelte/icons/check';

	import { Switch } from '$lib/components/ui/switch';
	import { Label } from '$lib/components/ui/label';
	import { Button } from '$lib/components/ui/button';
	import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
	import CheckSquare from '@lucide/svelte/icons/check-square';
	import Square from '@lucide/svelte/icons/square';
	import ShieldCheck from '@lucide/svelte/icons/shield-check';

	let showBorders = $state(true);

	function selectAll() {
		// Select all patterns
		wizardState.config.availablePatterns = KUMIKO_PATTERNS.map((p) => p.id);
	}

	function selectStable() {
		// Select only patterns that don't need glue
		wizardState.config.availablePatterns = KUMIKO_PATTERNS.filter((p) => !p.needsGlue).map(
			(p) => p.id
		);
	}

	function selectNone() {
		wizardState.config.availablePatterns = [];
	}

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
	<div class="flex items-center justify-between">
		<div class="space-y-1">
			<h2 class="text-2xl font-semibold tracking-tight">Select Patterns</h2>
			<p class="text-muted-foreground">
				Click directly on the inserts you want to include in your panel generation.
			</p>
			<p class="mt-2 flex items-center gap-1.5 text-xs text-amber-600">
				<TriangleAlert class="h-3.5 w-3.5" />
				Might require glue to stay in place.
			</p>
		</div>
		<div class="flex items-center space-x-6">
			<!-- Bulk Actions -->
			<div class="flex items-center space-x-2">
				<Button variant="outline" size="sm" class="gap-2" onclick={selectAll}>
					<CheckSquare class="h-4 w-4" />
					All
				</Button>
				<Button variant="outline" size="sm" class="gap-2" onclick={selectStable}>
					<ShieldCheck class="h-4 w-4" />
					Stable Only
				</Button>
				<Button variant="outline" size="sm" class="gap-2" onclick={selectNone}>
					<Square class="h-4 w-4" />
					None
				</Button>
			</div>

			<div class="h-6 w-px bg-border"></div>

			<!-- View Toggle -->
			<div class="flex items-center space-x-2">
				<Switch id="show-borders" bind:checked={showBorders} />
				<Label for="show-borders">Show Frame</Label>
			</div>
		</div>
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

					<!-- Glue Warning Indicator -->
					{#if pattern.needsGlue}
						<div
							class="absolute top-2 left-2 z-10 flex h-6 w-6 animate-in items-center justify-center rounded-full bg-amber-100 text-amber-600 shadow-sm zoom-in-50"
							title="This pattern requires glue to assemble"
						>
							<TriangleAlert class="h-3.5 w-3.5" />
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
							class="h-full w-full overflow-visible text-foreground"
							class:text-primary={isSelected}
						>
							<!-- Triangle Clip Path for "Frame Hiding" -->
							<defs>
								<clipPath id="frame-clip-{pattern.id}">
									<!-- 
                                        Triangle Vertices: 144,0 | 288,250 | 0,250 
                                        Calculated Geometric Inset for 2mm thickness (stroke-width=13):
                                        Top Y: 14 (Exact intersection for 60deg inset)
                                        Bottom Y: 242.5 (High precision clip)
                                        Side X: 12 (Symmetrical slope)
                                     -->
									<path d="M144.037 14 L276 242.5 L12 242.5 Z" />
									<!-- Note: Using manual coordinates for safety instead of transform which can be flaky in some browsers inside clipPath -->
								</clipPath>
							</defs>

							<g clip-path={!showBorders ? `url(#frame-clip-${pattern.id})` : undefined}>
								<!-- eslint-disable-next-line svelte/no-at-html-tags -->
								{@html pattern.path}
							</g>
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
