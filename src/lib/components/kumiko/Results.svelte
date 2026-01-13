<script lang="ts">
	import { wizardState } from '$lib/state.svelte';
	import { Button } from '$lib/components/ui/button';
	import { Card } from '$lib/components/ui/card';
	import Upload from '@lucide/svelte/icons/upload';
	import Loader2 from '@lucide/svelte/icons/loader-2';
	import Image from '@lucide/svelte/icons/image';

	import type { GenerateTask } from '$lib/generation';
	import { KumikoGenerator } from '$lib/generation';
	import { KUMIKO_PATTERNS } from '$lib/patterns';

	import ResultsToolbar from './results/ResultsToolbar.svelte';
	import ResultsPreview from './results/ResultsPreview.svelte';
	import Results3D from './results/Results3D.svelte';
	import ResultsBom from './results/ResultsBOM.svelte';

	let isDragging = $state(false);
	let viewMode = $state('2d');
	let is3DLoading = $state(false);

	// Track when switching to 3D to show loading indicator
	$effect(() => {
		if (viewMode === '3d') {
			is3DLoading = true;
		}
	});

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
</script>

<div class="space-y-6">
	<!-- Toolbar & Actions -->
	<div class="mb-4 flex flex-col gap-4">
		<ResultsToolbar bind:viewMode />
	</div>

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
		{#if viewMode === '3d'}
			{#if is3DLoading}
				<Card class="flex items-center justify-center p-12">
					<div class="flex flex-col items-center gap-4">
						<Loader2 class="h-8 w-8 animate-spin text-primary" />
						<p class="text-sm text-muted-foreground">Building 3D scene...</p>
					</div>
				</Card>
			{:else}
				<Results3D onready={() => (is3DLoading = false)} />
			{/if}
		{:else}
			<ResultsPreview />
		{/if}

		{#if wizardState.config.hasGenerated}
			<ResultsBom />
		{/if}
	{/if}
</div>
