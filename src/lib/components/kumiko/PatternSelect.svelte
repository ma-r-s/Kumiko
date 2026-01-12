<script lang="ts">
	import { wizardState, type KumikoPattern } from '$lib/state.svelte';
	import {
		Card,
		CardContent,
		CardHeader,
		CardTitle,
		CardDescription
	} from '$lib/components/ui/card';
	import { Checkbox } from '$lib/components/ui/checkbox';

	const patterns: { id: KumikoPattern; name: string; description: string }[] = [
		{ id: 'asanoha', name: 'Asanoha', description: 'Hemp leaf pattern. Geometric triangles.' },
		{ id: 'goma', name: 'Goma', description: 'Sesame seed pattern. Diamond shapes.' },
		{ id: 'sakura', name: 'Sakura', description: 'Cherry blossom inspired.' },
		{ id: 'hishi', name: 'Hishi', description: 'Simple diamond lattice.' }
	];

	function togglePattern(id: KumikoPattern) {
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
		<p class="text-muted-foreground">Choose which Kumiko styles can be used for the generation.</p>
	</div>

	<div class="grid grid-cols-1 gap-4 md:grid-cols-2">
		{#each patterns as pattern (pattern.id)}
			{@const isSelected = wizardState.config.availablePatterns.includes(pattern.id)}
			<button class="group text-left" onclick={() => togglePattern(pattern.id)}>
				<Card
					class="h-full transition-all {isSelected
						? 'border-primary ring-2 ring-primary'
						: 'hover:border-primary/50'}"
				>
					<CardHeader>
						<div class="flex items-center justify-between">
							<CardTitle>{pattern.name}</CardTitle>
							<Checkbox checked={isSelected} />
						</div>
						<CardDescription>{pattern.description}</CardDescription>
					</CardHeader>
					<CardContent>
						<!-- Placeholder for visual pattern representation -->
						<div
							class="relative flex h-32 w-full items-center justify-center overflow-hidden rounded-md bg-secondary/30"
						>
							{#if pattern.id === 'asanoha'}
								<svg
									viewBox="0 0 100 100"
									class="h-full w-full stroke-primary/40 opacity-50"
									stroke-width="2"
								>
									<path d="M50 0 L100 25 L100 75 L50 100 L0 75 L0 25 Z" fill="none" />
									<path
										d="M50 50 L50 0 M50 50 L100 25 M50 50 L100 75 M50 50 L50 100 M50 50 L0 75 M50 50 L0 25"
									/>
								</svg>
							{:else if pattern.id === 'goma'}
								<svg
									viewBox="0 0 100 100"
									class="h-full w-full stroke-primary/40 opacity-50"
									stroke-width="2"
								>
									<rect
										x="25"
										y="25"
										width="50"
										height="50"
										transform="rotate(45 50 50)"
										fill="none"
									/>
									<line x1="0" y1="50" x2="100" y2="50" />
									<line x1="50" y1="0" x2="50" y2="100" />
								</svg>
							{:else}
								<span class="text-xs text-muted-foreground">Preview</span>
							{/if}
						</div>
					</CardContent>
				</Card>
			</button>
		{/each}
	</div>
</div>
