<script lang="ts">
	import { Canvas } from '@threlte/core';
	import Scene from './Scene.svelte';
	import { onMount } from 'svelte';

	interface Props {
		onready?: () => void;
	}

	let { onready }: Props = $props();

	onMount(() => {
		// Give the scene a moment to render
		setTimeout(() => {
			onready?.();
		}, 100);
	});
</script>

<div class="relative h-full min-h-125 w-full overflow-hidden rounded-lg bg-slate-900 shadow-inner">
	<Canvas>
		<Scene />
	</Canvas>
	<div class="pointer-events-none absolute right-4 bottom-4 text-xs text-white/50">
		Left Click: Rotate • Right Click: Pan • Scroll: Zoom
	</div>
</div>
