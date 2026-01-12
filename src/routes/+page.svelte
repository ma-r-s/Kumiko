<script lang="ts">
	import { wizardState } from '$lib/state.svelte';
	import PanelSize from '$lib/components/kumiko/PanelSize.svelte';
	import PatternSelect from '$lib/components/kumiko/PatternSelect.svelte';
	import ColorPalette from '$lib/components/kumiko/ColorPalette.svelte';
	import Results from '$lib/components/kumiko/Results.svelte';
	import { Button, buttonVariants } from '$lib/components/ui/button';
	import { Separator } from '$lib/components/ui/separator';
	import * as Dialog from '$lib/components/ui/dialog';
	import ChevronLeft from '@lucide/svelte/icons/chevron-left';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import Info from '@lucide/svelte/icons/info';
	import Sun from '@lucide/svelte/icons/sun';
	import Moon from '@lucide/svelte/icons/moon';
	import { toggleMode } from 'mode-watcher';

	const steps = [
		{ title: 'Dimensions', component: PanelSize },
		{ title: 'Patterns', component: PatternSelect },
		{ title: 'Palette', component: ColorPalette },
		{ title: 'Generate', component: Results }
	];

	let currentStepIndex = $derived(wizardState.currentStep);
	let progress = $derived(((currentStepIndex + 1) / steps.length) * 100);
</script>

<div class="flex min-h-screen flex-col items-center bg-background px-4 py-10 md:px-0">
	<div class="w-full max-w-4xl space-y-8">
		<!-- Header / Stepper -->
		<div class="space-y-4">
			<div class="flex items-center justify-between">
				<h1 class="text-3xl font-bold tracking-tight text-primary">Kumiko Generator</h1>
				<div class="flex items-center gap-2">
					<Button variant="ghost" size="icon" onclick={toggleMode}>
						<Sun
							class="h-[1.2rem] w-[1.2rem] scale-100 rotate-0 transition-all dark:scale-0 dark:-rotate-90"
						/>
						<Moon
							class="absolute h-[1.2rem] w-[1.2rem] scale-0 rotate-90 transition-all dark:scale-100 dark:rotate-0"
						/>
						<span class="sr-only">Toggle theme</span>
					</Button>
					<Dialog.Root>
						<Dialog.Trigger class={buttonVariants({ variant: 'ghost', size: 'icon' })}>
							<Info class="h-[1.2rem] w-[1.2rem]" />
							<span class="sr-only">Info</span>
						</Dialog.Trigger>
						<Dialog.Content>
							<Dialog.Header>
								<Dialog.Title>About</Dialog.Title>
								<Dialog.Description class="pt-4">
									Kumiko Generator &copy; ma-r-s 2026
									<br /><br />
									Based on the
									<a
										href="https://makerworld.com/en/models/1614814-large-kumiko-frame-generator"
										target="_blank"
										rel="noreferrer"
										class="underline hover:text-primary">Kumiko Frame Generator</a
									> by @paper_view.
								</Dialog.Description>
							</Dialog.Header>
						</Dialog.Content>
					</Dialog.Root>
				</div>
			</div>
			<div class="relative h-2 w-full overflow-hidden rounded-full bg-secondary">
				<div
					class="absolute top-0 left-0 h-full bg-primary transition-all duration-300 ease-out"
					style="width: {progress}%"
				></div>
			</div>
			<div class="flex w-full justify-between px-1 text-sm text-muted-foreground">
				{#each steps as step, i (step)}
					<button
						class="{i <= currentStepIndex ? 'font-medium text-foreground' : ''} {i ===
						currentStepIndex
							? 'text-primary'
							: ''}"
						onclick={() => wizardState.setStep(i)}
						disabled={i > currentStepIndex + 1}
					>
						{i + 1}. {step.title}
					</button>
				{/each}
			</div>
		</div>

		<Separator />

		<!-- Step Content -->
		<main class="min-h-100 py-4">
			{#key currentStepIndex}
				{@const StepComponent = steps[currentStepIndex].component}
				<div class="animate-in duration-300 fade-in slide-in-from-bottom-4">
					<StepComponent />
				</div>
			{/key}
		</main>

		<Separator />

		<!-- Navigation Footer -->
		<div class="flex items-center justify-between pt-4 pb-12">
			<Button variant="ghost" onclick={wizardState.prevStep} disabled={currentStepIndex === 0}>
				<ChevronLeft class="mr-2 h-4 w-4" /> Back
			</Button>

			<!-- Hide Next button on the last step (Results handles its own flow) -->
			{#if currentStepIndex < steps.length - 1}
				<Button onclick={wizardState.nextStep}>
					Next Step <ChevronRight class="ml-2 h-4 w-4" />
				</Button>
			{/if}
		</div>

		<div class="py-4 text-center text-xs text-muted-foreground opacity-30">MARS - 2026</div>
	</div>
</div>
