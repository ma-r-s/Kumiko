import { KUMIKO_PATTERNS } from '$lib/patterns';
import type { KumikoState } from '$lib/state.svelte';

// --- Types ---

interface RenderedCandidate {
	patternId: string;
	rotation: 0 | 120 | 240;
	color: string; // Hex
	buffer: Uint8ClampedArray; // RGBA pixel data
}

interface GridCellTarget {
	row: number;
	col: number;
	buffer: Uint8ClampedArray; // RGBA pixel data from source image
}

export interface GenerationResult {
	row: number;
	col: number;
	patternId: string;
	rotation: 0 | 120 | 240;
	color: string;
	error: number;
}

// --- Constants ---

// Resolution for the internal comparison logic.
// Higher = Better shape matching, Slower.
// 64px is a good balance for capturing "Asanoha" details.
const SAMPLE_SIZE = 64;
const TRIANGLE_HEIGHT = Math.floor((SAMPLE_SIZE * Math.sqrt(3)) / 2);

// --- The Solver Class ---

export class KumikoGenerator {
	private canvas: OffscreenCanvas | HTMLCanvasElement;
	private ctx: OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D;

	private candidates: RenderedCandidate[] = [];
	public lastTasks: GenerateTask[] = []; // Debug storage

	constructor() {
		// Initialize a detached canvas for processing
		if (typeof OffscreenCanvas !== 'undefined') {
			this.canvas = new OffscreenCanvas(SAMPLE_SIZE, TRIANGLE_HEIGHT);
		} else {
			this.canvas = document.createElement('canvas');
			this.canvas.width = SAMPLE_SIZE;
			this.canvas.height = TRIANGLE_HEIGHT;
		}
		this.ctx = this.canvas.getContext('2d', { willReadFrequently: true })!;
	}

	// --- Debug Helpers ---
	public getAtlasDebugURL(): string {
		const cols = 8;
		const rows = Math.ceil(this.candidates.length / cols);
		// Create standard canvas for output
		const cvs = document.createElement('canvas');
		cvs.width = cols * SAMPLE_SIZE;
		cvs.height = rows * TRIANGLE_HEIGHT;
		const ctx = cvs.getContext('2d')!;

		// Fill background gray to see white triangles
		ctx.fillStyle = '#ccc';
		ctx.fillRect(0, 0, cvs.width, cvs.height);

		this.candidates.forEach((c, i) => {
			const row = Math.floor(i / cols);
			const col = i % cols;
			const x = col * SAMPLE_SIZE;
			const y = row * TRIANGLE_HEIGHT;

			const idata = new ImageData(
				c.buffer as unknown as Uint8ClampedArray,
				SAMPLE_SIZE,
				TRIANGLE_HEIGHT
			);
			// Put image data direct
			createImageBitmap(idata).then((bmp) => {
				ctx.drawImage(bmp, x, y);
			});
			// We can't await here easily in sync method, so use putImageData (sync)
			ctx.putImageData(idata, x, y);

			ctx.fillStyle = 'red';
			ctx.font = '10px monospace';
			ctx.fillText(`${c.patternId}`, x + 2, y + 10);
		});
		return cvs.toDataURL();
	}

	public getSamplesDebugURL(): string {
		// Show first 50 samples
		const tasks = this.lastTasks.slice(0, 50);
		const cols = 10;
		const rows = Math.ceil(tasks.length / cols);
		const cvs = document.createElement('canvas');
		cvs.width = cols * SAMPLE_SIZE;
		cvs.height = rows * TRIANGLE_HEIGHT;
		const ctx = cvs.getContext('2d')!;

		tasks.forEach((t, i) => {
			const r = Math.floor(i / cols);
			const c = i % cols;
			const x = c * SAMPLE_SIZE;
			const y = r * TRIANGLE_HEIGHT;
			const idata = new ImageData(
				t.targetBuffer as unknown as Uint8ClampedArray,
				SAMPLE_SIZE,
				TRIANGLE_HEIGHT
			);
			ctx.putImageData(idata, x, y);
		});
		return cvs.toDataURL();
	}

	/**
	 * Step 1: Pre-compute all possible combinations of Pattern + Rotation + Color
	 * Renders them as they would appear physically (on white backing).
	 */
	public async precomputeAtlas(patternIds: string[], colors: string[]): Promise<void> {
		this.candidates = [];
		const activePatterns = KUMIKO_PATTERNS.filter((p) => patternIds.includes(p.id));

		console.log(
			`Precomputing Atlas: ${activePatterns.length} patterns x 3 rotations x ${colors.length} colors`
		);

		// Calculate Scale Factor based on Height (more reliable than Width for Eq Tri)
		// Pattern logic: Height 250 units.
		const scaleFactor = TRIANGLE_HEIGHT / 250;

		for (const pattern of activePatterns) {
			// Helper: Create an Image from the SVG pattern with specific color
			// We use a thicker stroke for analysis to ensure overlap detection
			const svgHeader = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${pattern.viewBox}" width="288" height="250">`;
			// Inject color and thicker stroke
			let modPath = pattern.path.replace(/currentColor/g, 'black'); // Use black for contrast in atlas, or actual color?
			// We are generating candidates FOR specific colors. So use that color.

			// Note: pattern.path has stroke-width="13".
			// We might want to override this to be even thicker for fuzzy matching?
			// Regex replace stroke-width if present, or let it be.
			// Let's rely on the predefined 2mm (13 unit) stroke for now.

			for (const color of colors) {
				// Create a specific SVG blob for this color
				const coloredPath = modPath
					.replace(/stroke="[^"]*"/g, `stroke="${color}"`)
					.replace(/stroke-width="[^"]*"/g, `stroke-width="20"`); // Boost width slightly for better matching

				const svgString = `${svgHeader}<g stroke="${color}" stroke-width="20">${coloredPath}</g></svg>`;
				const img = await this.loadSVGImage(svgString);

				const distinctBuffers: Uint8ClampedArray[] = [];

				for (const rotation of [0, 120, 240] as const) {
					this.ctx.save();
					// 1. Clear & Background
					this.ctx.globalCompositeOperation = 'source-over';
					this.ctx.fillStyle = 'white';
					this.ctx.fillRect(0, 0, SAMPLE_SIZE, TRIANGLE_HEIGHT);

					// 2. Setup Triangle Clip
					this.ctx.beginPath();
					this.ctx.moveTo(0, TRIANGLE_HEIGHT);
					this.ctx.lineTo(SAMPLE_SIZE, TRIANGLE_HEIGHT);
					this.ctx.lineTo(SAMPLE_SIZE / 2, 0);
					this.ctx.closePath();
					this.ctx.clip();

					// 3. Transform
					const centerX = SAMPLE_SIZE / 2;
					const centerY = (TRIANGLE_HEIGHT / 3) * 2;

					this.ctx.translate(centerX, centerY);
					this.ctx.rotate((rotation * Math.PI) / 180);
					this.ctx.scale(scaleFactor, scaleFactor);
					this.ctx.translate(-144, -166.5);

					// 4. Draw Image
					// The image is 288x250 (defined in SVG header)
					// We draw it at 0,0 relative to the untranslated origin?
					// No, we are in transformed space.
					// The generic "DrawImage" draws at x,y.
					// If our pattern coordinates are based on 0,0 being top-left of the 288x250 box.
					this.ctx.drawImage(img, 0, 0, 288, 250);

					this.ctx.restore();

					// 5. Save Buffer
					const imageData = this.ctx.getImageData(0, 0, SAMPLE_SIZE, TRIANGLE_HEIGHT);

					// Deduplicate symmetric rotations
					let isVariation = true;
					for (const existing of distinctBuffers) {
						// If RMSE is tiny, it's a visual duplicate (symmetry)
						// This filters out 120/240 rotations for symmetric patterns like Asanoha
						if (this.calculateRMSE(imageData.data, existing) < 2.0) {
							isVariation = false;
							break;
						}
					}

					if (isVariation) {
						distinctBuffers.push(imageData.data);
						this.candidates.push({
							patternId: pattern.id,
							rotation,
							color,
							buffer: imageData.data
						});
					}
				}
			}
		}
		console.log(`Atlas ready. ${this.candidates.length} candidates.`);
	}

	private loadSVGImage(svgString: string): Promise<HTMLImageElement> {
		return new Promise((resolve, reject) => {
			const img = new Image();
			const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
			const url = URL.createObjectURL(blob);
			img.onload = () => {
				URL.revokeObjectURL(url);
				resolve(img);
			};
			img.onerror = reject;
			img.src = url;
		});
	}

	/**
	 * Step 2: Slice the input image into standardized triangular patches.
	 */
	public extractTargets(
		imgDetails: { src: string; width: number; height: number },
		config: KumikoState
	): Promise<GenerateTask[]> {
		return new Promise((resolve, reject) => {
			const img = new Image();
			img.crossOrigin = 'Anonymous';
			img.onload = () => {
				// Temporary canvas to draw source image scaling logic
				// We want to sample efficiently.
				const imgW = img.width;
				const imgH = img.height;

				const srcCvs = document.createElement('canvas');
				srcCvs.width = imgW;
				srcCvs.height = imgH;
				const srcCtx = srcCvs.getContext('2d', { willReadFrequently: true })!;
				srcCtx.drawImage(img, 0, 0);

				const tasks: GenerateTask[] = [];

				// Grid Logic (Match Results.svelte)
				const s = 10;
				const h = (s * Math.sqrt(3)) / 2;

				// Match the loop range from Results.svelte to ensure 1:1 mapping
				// Results.svelte: for (let c = -1; c < 2 * cols + 1; c++)

				// Map Grid to Image
				// We assume Grid covers Image fit-to-width?
				// Results viewbox is `0 0 cols*s rows*h`.
				const gridW_units = config.cols * s;
				const gridH_units = config.rows * h;

				const scaleX = imgW / gridW_units;
				const scaleY = imgH / gridH_units;

				for (let r = 0; r < config.rows; r++) {
					const yMin = r * h;

					// Use same loop range as UI
					const cMax = config.cols * 2 + 1;

					for (let c = -1; c < cMax; c++) {
						const isDown = (r + c) % 2 === 0;
						const xBase = c * (s / 2); // Logic from Results.svelte
						// Note: Results.svelte uses xOffset for orientation. Assuming 'down' (default) xOffset=0.
						// If 'up', xOffset=s/2.
						// We should ideally pass orientation to be perfect, but let's stick to default 'down'.
						// Results.svelte: const xBase = c * (s / 2) + xOffset;
						// Let's assume orientation 'down' for now (xOffset=0).

						let p1, p2, p3;

						if (isDown) {
							// Points: TopLeft, TopRight, BottomCenter
							p1 = { x: xBase * scaleX, y: yMin * scaleY };
							p2 = { x: (xBase + s) * scaleX, y: yMin * scaleY };
							p3 = { x: (xBase + s / 2) * scaleX, y: (yMin + h) * scaleY };
						} else {
							// Up: BottomLeft, BottomRight, TopCenter
							p1 = { x: xBase * scaleX, y: (yMin + h) * scaleY };
							p2 = { x: (xBase + s) * scaleX, y: (yMin + h) * scaleY };
							p3 = { x: (xBase + s / 2) * scaleX, y: yMin * scaleY };
						}

						const targetBuffer = this.resampleTriangle(srcCtx, p1, p2, p3, isDown);

						// Only add if it has content (not pure boundary)
						tasks.push({
							row: r,
							col: c,
							isDown,
							targetBuffer
						});
					}
				}
				this.lastTasks = tasks; // Store for debug
				resolve(tasks);
			};
			img.onerror = (e) => {
				console.error('Failed to load image for extraction', e);
				reject(e);
			};
			img.src = imgDetails.src;
		});
	}

	/**
	 * Warps an arbitrary triangle from source canvas into our standard equilateral buffer
	 */
	private resampleTriangle(
		srcCtx: CanvasRenderingContext2D,
		p1: { x: number; y: number },
		p2: { x: number; y: number },
		p3: { x: number; y: number },
		isDown: boolean
	): Uint8ClampedArray {
		this.ctx.save();
		this.ctx.setTransform(1, 0, 0, 1, 0, 0);

		// 1. Fill Background White (Matches Atlas)
		// This ensures transparency in image = White Paper.
		this.ctx.fillStyle = 'white';
		this.ctx.fillRect(0, 0, SAMPLE_SIZE, TRIANGLE_HEIGHT);

		// 2. Define Clip (Standard Up-Triangle)
		this.ctx.beginPath();
		this.ctx.moveTo(0, TRIANGLE_HEIGHT);
		this.ctx.lineTo(SAMPLE_SIZE, TRIANGLE_HEIGHT);
		this.ctx.lineTo(SAMPLE_SIZE / 2, 0);
		this.ctx.closePath();
		this.ctx.clip();

		// 3. Draw Image Patch
		// Heuristic: Bounding box copy.
		// We map the bounding box of the source triangle to the bounding box of the dest triangle.

		const minX = Math.min(p1.x, p2.x, p3.x);
		const maxX = Math.max(p1.x, p2.x, p3.x);
		const minY = Math.min(p1.y, p2.y, p3.y);
		const maxY = Math.max(p1.y, p2.y, p3.y);
		const w = maxX - minX;
		const h = maxY - minY;

		if (w > 0 && h > 0) {
			// If the source triangle is "Down" (V-shape), we are drawing it into an "Up" (A-shape) clip.
			// We need to flip the image vertically so the wide part matches the wide base of the A-clip.
			// Our clip is at the bottom (TRIANGLE_HEIGHT) -> Wide Base.
			// No, Standard Up-Triangle: Base at Bottom (Y=H), Point at Top (Y=0).
			// A Down-Triangle Image: Base at Top (MinY), Point at Bottom (MaxY).

			// If we just draw (minY to MaxY) into (0 to H):
			// Image Top (Base) -> Dest Top (Point).
			// Image Bottom (Point) -> Dest Bottom (Base).
			// This is mismatched. We are putting the Base into the Point.

			// We need to Flip Vertical.
			// Image Top (Base) -> Dest Bottom (Base).
			// Image Bottom (Point) -> Dest Top (Point).

			if (isDown) {
				this.ctx.translate(SAMPLE_SIZE / 2, TRIANGLE_HEIGHT / 2);
				this.ctx.scale(1, -1);
				this.ctx.translate(-SAMPLE_SIZE / 2, -TRIANGLE_HEIGHT / 2);
			}

			this.ctx.drawImage(srcCtx.canvas, minX, minY, w, h, 0, 0, SAMPLE_SIZE, TRIANGLE_HEIGHT);
		}

		this.ctx.restore();
		return this.ctx.getImageData(0, 0, SAMPLE_SIZE, TRIANGLE_HEIGHT).data;
	}

	/**
	 * Step 3: Solve. Find best candidate for each task.
	 */
	public solve(tasks: GenerateTask[], density = 0.8): GenerationResult[] {
		const results: GenerationResult[] = [];

		// Defines the "Empty" candidate error threshold
		// If density is 1.0 (max), penalty is 0, normal RMSE applies.
		// If density is 0.0 (min), penalty is huge, Empty (white) wins unless pattern is PERFECT match.

		// Typical RMSE for a pattern vs white:
		// A black pattern on white vs white background = RMSE ~ 20-50?
		// We want to give "Empty" a bonus.
		// Or penalize "Pattern".

		// Let's use a "Bonus to Empty" approach.
		// AdjustedEmptyError = EmptyError * density
		// If density is 0.1, EmptyError is 10% of reality -> Very easy to pick empty.
		// If density is 1.0, EmptyError is 100% of reality -> Pure comparison.

		// We need an "Empty" candidate buffer (White).
		// Since all our candidates are rendered on white, "Empty" is just a white buffer.
		const emptyBuffer = new Uint8ClampedArray(SAMPLE_SIZE * TRIANGLE_HEIGHT * 4).fill(255);
		// Alpha of canvas is technically transparent?
		// In resampleTriangle we fill white. So image data is filled with image pixels (opaque).
		// In precomputeAtlas we fill white.
		// So comparison is always opaque.

		for (const task of tasks) {
			let bestError = Infinity;
			let bestCandidate: RenderedCandidate | null = null; // null = empty

			// 1. Check Pattern Candidates
			for (const cand of this.candidates) {
				const err = this.calculateRMSE(task.targetBuffer, cand.buffer);
				if (err < bestError) {
					bestError = err;
					bestCandidate = cand;
				}
			}

			// 2. Check Empty (No Insert)
			const emptyError = this.calculateRMSE(task.targetBuffer, emptyBuffer);

			// Apply Density Logic (Ratio-based)
			// User Feedback: Linear scaling removes "light" pieces indiscriminately because their absolute error is small.
			// Solution: Use Normalized Improvement.
			// Score = How much better is the Pattern than Empty? (0.0 to 1.0)

			// Avoid divide by zero for pure white inputs
			if (emptyError < 1.0) {
				// Input is basically white. Empty is perfect.
				bestCandidate = null;
			} else {
				// Calculate Improvement Ratio: (Empty - Pattern) / Empty
				// Example: Empty=100, Pattern=20. Imp = 80/100 = 0.8 (Strong Match)
				// Example: Empty=10, Pattern=2. Imp = 8/10 = 0.8 (Strong Match, Light)
				// Example: Empty=100, Pattern=90. Imp = 10/100 = 0.1 (Weak Match, Noise)

				const improvement = (emptyError - bestError) / emptyError;

				// Map Density Slider (0..2) to Threshold
				// 1.0 = Default. Threshold = 0.05 (Require 5% improvement to justify ink)
				// 0.0 = Sparse. Threshold = 0.5 (Require 50% improvement)
				// 2.0 = Force. Threshold goes negative (Force fill)

				// Base threshold at density=1.0
				// Standard: We want density 0.8 to be "clean".

				// Let's model:
				// Density 0.0 -> Threshold 0.6 (High bar)
				// Density 1.0 -> Threshold 0.0 (Low bar, just allow any improvement)
				// Density >1.0 -> Boost the score artificially?

				let threshold = 0.0;
				if (density <= 1.0) {
					// 0.0 -> 0.6, 1.0 -> 0.0
					threshold = 0.6 * (1.0 - density);
				} else {
					// Density > 1.0: We start allowing patterns even if they are WORSE than empty (forcing).
					// Range 1.0 to 2.0
					// Threshold 0.0 down to -0.5?
					threshold = -0.5 * (density - 1.0);
				}

				if (improvement < threshold) {
					bestCandidate = null;
				}
			}

			results.push({
				row: task.row,
				col: task.col,
				patternId: bestCandidate ? bestCandidate.patternId : '', // Empty ID
				rotation: bestCandidate ? bestCandidate.rotation : 0,
				color: bestCandidate ? bestCandidate.color : 'transparent',
				error: bestCandidate ? bestError : emptyError
			});
		}
		return results;
	}

	private calculateRMSE(buf1: Uint8ClampedArray, buf2: Uint8ClampedArray): number {
		let sum = 0;
		// Iterate R, G, B. Ignore Alpha for RMSE?
		// Shape is mostly defined by contrast.
		for (let i = 0; i < buf1.length; i += 4) {
			// Check Alpha
			// If pixel is outside triangle (Alpha 0), ignore it
			// Assuming buf2 (Atlas) has clean alpha logic.
			// Actually, we clipped both.

			// Simple Euclidean distance in RGB space
			const rDiff = buf1[i] - buf2[i];
			const gDiff = buf1[i + 1] - buf2[i + 1];
			const bDiff = buf1[i + 2] - buf2[i + 2];

			sum += rDiff * rDiff + gDiff * gDiff + bDiff * bDiff;
		}
		return Math.sqrt(sum / (buf1.length / 4));
	}
}

export interface GenerateTask {
	row: number;
	col: number;
	isDown: boolean;
	targetBuffer: Uint8ClampedArray;
}
