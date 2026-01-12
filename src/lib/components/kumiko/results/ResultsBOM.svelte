<script lang="ts">
	import { wizardState } from '$lib/state.svelte';
	import { Button } from '$lib/components/ui/button';
	import { Card, CardHeader, CardTitle, CardContent } from '$lib/components/ui/card';
	import {
		Table,
		TableBody,
		TableCell,
		TableHead,
		TableHeader,
		TableRow
	} from '$lib/components/ui/table';
	import Loader2 from '@lucide/svelte/icons/loader-2';
	import Download from '@lucide/svelte/icons/download';
	import { KUMIKO_PATTERNS } from '$lib/patterns';
	import { jsPDF } from 'jspdf';
	import { toPng } from 'html-to-image';

	let isExporting = $state(false);

	// Transform BOM data for Matrix View
	let bomData = $derived.by(() => {
		const pieces = wizardState.config.generatedPieces;
		const rawPatterns: string[] = [];
		const rawColors: string[] = [];

		Object.keys(pieces).forEach((key) => {
			const parts = key.split('|');
			if (parts.length < 2) return;
			const [patName, color] = parts;
			rawPatterns.push(patName);
			rawColors.push(color);
		});

		const patterns = rawPatterns.filter((v, i, a) => a.indexOf(v) === i).sort();
		const colors = rawColors.filter((v, i, a) => a.indexOf(v) === i).sort();

		return { patterns, colors };
	});

	async function handleExportPlans() {
		isExporting = true;
		try {
			const pdf = new jsPDF({
				orientation: 'landscape',
				unit: 'mm',
				format: 'a4'
			});

			const pageWidth = pdf.internal.pageSize.getWidth();
			const pageHeight = pdf.internal.pageSize.getHeight();
			const margin = 10;

			// --- Page 1: Panel Preview ---
			const previewEl = document.getElementById('kumiko-preview-container');
			if (previewEl) {
				pdf.setFontSize(18);
				pdf.text('Kumiko Panel Preview', margin, margin + 5);

				// Capture high res
				const imgData = await toPng(previewEl, {
					pixelRatio: 2,
					backgroundColor: '#ffffff',
					style: {
						color: '#000000', // Force black text CSS variable
						stroke: '#000000' // Force stroke color
					}
				});

				const imgProps = pdf.getImageProperties(imgData);
				const contentWidth = pageWidth - margin * 2;
				const contentHeight = pageHeight - margin * 3; // Leave space for title

				const ratio = Math.min(contentWidth / imgProps.width, contentHeight / imgProps.height);
				const width = imgProps.width * ratio;
				const height = imgProps.height * ratio;

				const x = margin + (contentWidth - width) / 2;
				const y = margin + 15;

				pdf.addImage(imgData, 'PNG', x, y, width, height);

				pdf.setFontSize(10);
				pdf.text(
					`Grid: ${wizardState.config.cols}x${wizardState.config.rows} • Density: ${wizardState.config.density}`,
					margin,
					y + height + 10
				);
			}

			// --- Page 2: BOM ---
			const bomEl = document.getElementById('kumiko-bom-container');
			if (bomEl) {
				pdf.addPage();
				pdf.setFontSize(18);
				pdf.text('Piece List & Assembly BOM', margin, margin + 5);

				const imgData = await toPng(bomEl, {
					pixelRatio: 2,
					backgroundColor: '#ffffff'
				});
				const imgProps = pdf.getImageProperties(imgData);

				// Fit to width, let height flow
				const contentWidth = pageWidth - margin * 2;
				const ratio = contentWidth / imgProps.width;
				const width = contentWidth;
				const height = imgProps.height * ratio;

				// If height > page, we might cut off. For now assume it fits or scale down.
				if (height > pageHeight - 30) {
					const fitRatio = Math.min(
						contentWidth / imgProps.width,
						(pageHeight - 30) / imgProps.height
					);
					pdf.addImage(
						imgData,
						'PNG',
						margin,
						20,
						imgProps.width * fitRatio,
						imgProps.height * fitRatio
					);
				} else {
					pdf.addImage(imgData, 'PNG', margin, 20, width, height);
				}
			}

			pdf.save('kumiko-plans.pdf');
		} catch (e) {
			console.error('Export failed', e);
		} finally {
			isExporting = false;
		}
	}
</script>

<!-- Detailed Bill of Materials -->
<Card>
	<CardHeader class="flex flex-row items-center justify-between">
		<CardTitle>Piece List & Assembly BOM</CardTitle>
		<Button variant="secondary" size="sm" onclick={handleExportPlans} disabled={isExporting}>
			{#if isExporting}
				<Loader2 class="mr-2 h-4 w-4 animate-spin" /> Generating...
			{:else}
				<Download class="mr-2 h-4 w-4" /> Export Plans
			{/if}
		</Button>
	</CardHeader>
	<CardContent id="kumiko-bom-container">
		<Table>
			<TableHeader>
				<TableRow>
					<TableHead class="w-37.5">Color</TableHead>
					{#each bomData.patterns as patName (patName)}
						{@const patObj = KUMIKO_PATTERNS.find((p) => p.name === patName)}
						<TableHead class="text-center align-bottom">
							<div class="flex flex-col items-center gap-4 pb-2">
								{#if patObj}
									<!-- Visual Preview of Pattern -->
									<div class="h-8 w-8 text-foreground/70">
										<svg viewBox="144 0 288 332" class="h-full w-full overflow-visible">
											<g
												stroke="currentColor"
												stroke-width="20"
												fill="none"
												transform="translate(144,166)"
											>
												<!-- eslint-disable-next-line svelte/no-at-html-tags -->
												{@html patObj.path}
											</g>
										</svg>
									</div>
								{/if}
								<span class="text-xs leading-none font-semibold">{patName}</span>
							</div>
							<a
								href="/stls/{patObj?.id}.stl"
								download="Pattern_{patName}.stl"
								class="mx-auto block w-fit rounded p-1 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
								title="Download STL"
							>
								<Download class="h-3 w-3" />
							</a>
						</TableHead>
					{/each}
					<TableHead class="text-right font-bold">Total</TableHead>
				</TableRow>
			</TableHeader>
			<TableBody>
				{#if bomData.colors.length === 0}
					<TableRow>
						<TableCell
							colspan={bomData.patterns.length + 2}
							class="h-24 text-center text-muted-foreground"
						>
							No generated patterns yet.
						</TableCell>
					</TableRow>
				{:else}
					{#each bomData.colors as color (color)}
						<TableRow>
							<TableCell class="font-medium">
								<div class="flex items-center gap-2">
									<div
										class="h-6 w-6 rounded-md border shadow-sm"
										style="background-color: {color}"
									></div>
									<div class="flex flex-col">
										<span class="font-mono text-xs text-muted-foreground lowercase">{color}</span>
									</div>
								</div>
							</TableCell>

							{#each bomData.patterns as patName (patName)}
								{@const key = `${patName}|${color}`}
								{@const count = wizardState.config.generatedPieces[key] || 0}
								<TableCell class="text-center">
									{#if count > 0}
										<span class="font-mono text-lg font-medium">{count}</span>
									{:else}
										<span class="text-muted-foreground/20">-</span>
									{/if}
								</TableCell>
							{/each}

							<!-- Row Total -->
							<TableCell class="text-right font-mono font-bold text-muted-foreground">
								{bomData.patterns.reduce(
									(acc, p) => acc + (wizardState.config.generatedPieces[`${p}|${color}`] || 0),
									0
								)}
							</TableCell>
						</TableRow>
					{/each}
				{/if}
			</TableBody>
		</Table>
	</CardContent>
</Card>
