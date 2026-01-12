<script lang="ts">
	import { wizardState } from '$lib/state.svelte';
	import { Button } from '$lib/components/ui/button';
	import { Card } from '$lib/components/ui/card';
	import Upload from '@lucide/svelte/icons/upload';
	import X from '@lucide/svelte/icons/x';

	let isDragging = $state(false);
	let previewUrl: string | null = $state(wizardState.config.image || null);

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
				previewUrl = result;
				wizardState.config.image = result;
			}
		};
		reader.readAsDataURL(file);
	}

	function clearImage() {
		previewUrl = null;
		wizardState.config.image = null;
	}
</script>

<div class="space-y-6">
	<div class="space-y-2">
		<h2 class="text-2xl font-semibold tracking-tight">Upload Image</h2>
		<p class="text-muted-foreground">Select an image to convert into a Kumiko pattern.</p>
	</div>

	{#if previewUrl}
		<Card class="group relative overflow-hidden">
			<img src={previewUrl} alt="Preview" class="h-64 w-full bg-secondary/20 object-contain" />
			<div
				class="absolute inset-0 flex items-center justify-center bg-background/50 opacity-0 transition-opacity group-hover:opacity-100"
			>
				<Button variant="destructive" onclick={clearImage}>
					<X class="mr-2 h-4 w-4" /> Remove Image
				</Button>
			</div>
		</Card>
	{:else}
		<!-- Drag and Drop Zone -->
		<label
			class="flex h-64 w-full cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed bg-background transition-colors hover:bg-secondary/50 {isDragging
				? 'border-primary bg-primary/5'
				: 'border-muted-foreground/25'}"
			ondragenter={() => (isDragging = true)}
			ondragleave={() => (isDragging = false)}
			ondragover={(e) => e.preventDefault()}
			ondrop={handleDrop}
		>
			<div class="flex flex-col items-center justify-center pt-5 pb-6">
				<Upload class="mb-3 h-10 w-10 text-muted-foreground" />
				<p class="mb-2 text-sm text-muted-foreground">
					<span class="font-semibold">Click to upload</span> or drag and drop
				</p>
				<p class="text-xs text-muted-foreground">SVG, PNG, JPG or GIF</p>
			</div>
			<input type="file" class="hidden" accept="image/*" onchange={handleFileSelect} />
		</label>
	{/if}
</div>
