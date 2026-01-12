import type { GenerationResult } from './generation';

export type KumikoPattern = string;

export type Orientation = 'up' | 'down' | 'left' | 'right';

export interface KumikoState {
	rows: number;
	cols: number;
	startOrientation: Orientation;
	availablePatterns: KumikoPattern[];
	colors: string[];
	gridColor: string; // New: Color of the main framework
	backImageOpacity: number; // New: Visibility of background    density: number; // 0 to 1, threshold for adding inserts	image: string | null;
	isGenerating: boolean;
	hasGenerated: boolean;
	generatedPieces: Record<string, number>;
	layout: GenerationResult[];
}

const STORAGE_KEY = 'kumiko-generator-state';

function createWizardState() {
	// Initialize with defaults
	let currentStep = $state(0);

	let config: KumikoState = $state({
		rows: 10,
		cols: 10,
		startOrientation: 'down',
		availablePatterns: ['1', '5'],
		colors: ['#FFFFFF', '#000000', '#D2B48C'], // Default wood color
		gridColor: '#E6D7C3', // Light wood
		backImageOpacity: 0.3,
		density: 1.0, // Default to neutral density (1.0 = no bias)
		image: null,
		isGenerating: false,
		hasGenerated: false,
		generatedPieces: {},
		layout: []
	});

	// Load from localStorage on client side
	if (typeof window !== 'undefined') {
		const saved = localStorage.getItem(STORAGE_KEY);
		if (saved) {
			try {
				const parsed = JSON.parse(saved);
				// Restore scalar values, be careful with the image if it's large
				// Ensure they are valid numbers
				const rows = Number(parsed.rows);
				const cols = Number(parsed.cols);

				config.rows = !isNaN(rows) && rows > 0 ? rows : 3;
				config.cols = !isNaN(cols) && cols > 0 ? cols : 2;

				config.availablePatterns = Array.isArray(parsed.availablePatterns)
					? parsed.availablePatterns
					: ['asanoha'];
				config.colors = Array.isArray(parsed.colors) ? parsed.colors : ['#D2B48C'];
				// We intentionally don't restore the image to avoid quota limits,
				// but we could if we wanted to.
			} catch (e) {
				console.error('Failed to load state', e);
			}
		}
	}

	// Permission to save effect
	$effect.root(() => {
		$effect(() => {
			if (typeof window !== 'undefined') {
				const toSave = {
					rows: config.rows,
					cols: config.cols,
					availablePatterns: config.availablePatterns,
					colors: config.colors
				};
				localStorage.setItem(STORAGE_KEY, JSON.stringify(toSave));
			}
		});
	});

	return {
		get currentStep() {
			return currentStep;
		},
		set currentStep(v) {
			currentStep = v;
		},

		get config() {
			return config;
		},

		nextStep: () => currentStep++,
		prevStep: () => currentStep--,
		setStep: (s: number) => (currentStep = s),

		reset: () => {
			config.image = null;
			config.hasGenerated = false;
			currentStep = 0;
		}
	};
}

export const wizardState = createWizardState();
