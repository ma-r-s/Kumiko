import { KUMIKO_PATTERNS } from '$lib/patterns';
import type { KumikoState } from '$lib/state.svelte';

// --- Types ---

interface RenderedCandidate {
	patternId: string;
	rotation: 0 | 120 | 240;
	color: string; // Hex
	buffer: Uint8ClampedArray; // RGBA pixel data
	weight: number; // 0..1 (How much ink vs white space)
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
	private mask: boolean[] = [];
	private maskCount: number = 0;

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

		// Pre-calculate Triangle Mask
		this.mask = new Array(SAMPLE_SIZE * TRIANGLE_HEIGHT).fill(false);
		this.maskCount = 0;
		for (let y = 0; y < TRIANGLE_HEIGHT; y++) {
			for (let x = 0; x < SAMPLE_SIZE; x++) {
				// Barycentric-like checks for Equilateral Triangle pointing UP.
				// Vertices: Top(S/2, 0), BottomLeft(0, H), BottomRight(S, H)
				// Left Edge: x >= (S/2) * (1 - y/H)
				// Right Edge: x <= (S/2) * (1 + y/H)
				// Note: y goes 0..H

				const normY = y / TRIANGLE_HEIGHT;
				const leftBound = (SAMPLE_SIZE / 2) * (1 - normY); // 32 -> 0
				const rightBound = (SAMPLE_SIZE / 2) * (1 + normY); // 32 -> 64

				if (x >= leftBound && x <= rightBound) {
					this.mask[y * SAMPLE_SIZE + x] = true;
					this.maskCount++;
				}
			}
		}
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

			const idata = new ImageData(c.buffer as any, SAMPLE_SIZE, TRIANGLE_HEIGHT);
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
			const idata = new ImageData(t.targetBuffer as any, SAMPLE_SIZE, TRIANGLE_HEIGHT);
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
			// 0. Calculate Pattern Density (Weight)
			// We render the pattern in Black on White background (Rotation 0) to measure ink coverage.
			let weight = 0;
			try {
				const wHeader = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${pattern.viewBox}" width="288" height="250">`;
				// Force black stroke, remove existing strokes
				let wPath = pattern.path.replace(/currentColor/g, 'black');
				// Strip existing stroke attrs if regex is simple, otherwise rely on group override
				// But inner attributes override group. So we must replace.
				wPath = wPath
					.replace(/stroke="[^"]*"/g, 'stroke="black"')
					.replace(/stroke-width="[^"]*"/g, 'stroke-width="20"');

				const wSvg = `${wHeader}<g stroke="black" stroke-width="20">${wPath}</g></svg>`;
				const wImg = await this.loadSVGImage(wSvg);

				this.ctx.save();
				this.ctx.globalCompositeOperation = 'source-over';
				this.ctx.fillStyle = 'white';
				this.ctx.fillRect(0, 0, SAMPLE_SIZE, TRIANGLE_HEIGHT);

				// Clip to Triangle
				this.ctx.beginPath();
				this.ctx.moveTo(0, TRIANGLE_HEIGHT);
				this.ctx.lineTo(SAMPLE_SIZE, TRIANGLE_HEIGHT);
				this.ctx.lineTo(SAMPLE_SIZE / 2, 0);
				this.ctx.closePath();
				this.ctx.clip();

				// Draw Standard Transform
				const cx = SAMPLE_SIZE / 2;
				const cy = (TRIANGLE_HEIGHT / 3) * 2;
				this.ctx.translate(cx, cy);
				this.ctx.scale(scaleFactor, scaleFactor);
				this.ctx.translate(-144, -166.5);
				this.ctx.drawImage(wImg, 0, 0, 288, 250);
				this.ctx.restore();

				// Measure
				const wData = this.ctx.getImageData(0, 0, SAMPLE_SIZE, TRIANGLE_HEIGHT).data;
				let inkPixels = 0;
				for (let i = 0; i < wData.length; i += 4) {
					// Only count pixels strictly inside our specific triangle mask
					// This avoids boundary artifacts being counted as "ink" or "space"
					if (this.mask[i / 4]) {
						// Look for deviation from White (255).
						// Since we drew Black, ink will be dark.
						// R < 200 => Ink.
						if (wData[i] < 200) inkPixels++;
					}
				}
				// Normalize by total valid pixels in triangle
				weight = this.maskCount > 0 ? inkPixels / this.maskCount : 0;
			} catch (e) {
				console.warn(`Failed to calc weight for ${pattern.id}`, e);
			}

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

				// Use the explicit symmetry flag provided by user configuration
				// consistently faster and more reliable than image analysis.
				const rotations = pattern.isSymmetric ? [0] : [0, 120, 240];

				for (const rotation of rotations) {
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
					this.ctx.drawImage(img, 0, 0, 288, 250);
					this.ctx.restore();

					// 5. Save Buffer
					const imageData = this.ctx.getImageData(0, 0, SAMPLE_SIZE, TRIANGLE_HEIGHT);

					// Previously used RMSE check here.
					// Now trusting the metadata to be correct.
					this.candidates.push({
						patternId: pattern.id,
						rotation: rotation as 0 | 120 | 240,
						color,
						buffer: imageData.data,
						weight
					});
				}
			}
		}
		console.log(`Atlas ready. ${this.candidates.length} candidates. Weights computed.`);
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

				const { rows, cols, startOrientation } = config;

				// Determine Grid Geometry based on Orientation
				// Horizontal (Up/Down): Width = cols * s, Height = rows * h
				// Vertical (Left/Right): Width = cols * h, Height = rows * s
				const isVertical = startOrientation === 'left' || startOrientation === 'right';

				// Viewbox/Grid units
				const gridW_units = isVertical ? cols * h : cols * s;
				const gridH_units = isVertical ? rows * s : rows * h;

				const scaleX = imgW / gridW_units;
				const scaleY = imgH / gridH_units;

				if (!isVertical) {
					// --- Horizontal Processing (Up/Down) ---
					const xOffset = startOrientation === 'up' ? s / 2 : 0; // Default down=0

					for (let r = 0; r < rows; r++) {
						const yMin = r * h;
						const cMax = cols * 2 + 1;

						for (let c = -1; c < cMax; c++) {
							const xBase = c * (s / 2) + xOffset;

							// Boundary Check: Exclude partial triangles
							// xBase is left edge. xBase+s is right edge.
							// Must be strictly within [0, gridW_units]
							// Using a small epsilon for float precision
							if (xBase < -0.01 || xBase + s > gridW_units + 0.01) continue;

							const isDown = (r + c) % 2 === 0;

							// Points mapping for debug/resampling
							// We only need the bounding box for the simple crop,
							// but we need precise orientation for the rotation.

							const p1 = { x: xBase, y: isDown ? yMin : yMin + h }; // Base L
							const p2 = { x: xBase + s, y: isDown ? yMin : yMin + h }; // Base R
							const p3 = { x: xBase + s / 2, y: isDown ? yMin + h : yMin }; // Point

							// Scale to Image Space
							const sP1 = { x: p1.x * scaleX, y: p1.y * scaleY };
							const sP2 = { x: p2.x * scaleX, y: p2.y * scaleY };
							const sP3 = { x: p3.x * scaleX, y: p3.y * scaleY };

							const targetBuffer = this.resampleTriangle(
								srcCtx,
								sP1,
								sP2,
								sP3,
								isDown ? 'down' : 'up'
							);

							tasks.push({ row: r, col: c, isDown, targetBuffer });
						}
					}
				} else {
					// --- Vertical Processing (Left/Right) ---
					// Columns stack horizontally (step h).
					// Rows stack vertically (step s/2).
					const yOffset = startOrientation === 'left' ? 0 : s / 2;

					for (let c = 0; c < cols; c++) {
						const xMin = c * h;
						// const xMax = (c + 1) * h;

						for (let r = -1; r < 2 * rows + 1; r++) {
							const yBase = r * (s / 2) + yOffset;

							// Boundary Check: Exclude partials
							// yBase is Top edge. yBase+s is Bottom edge.
							if (yBase < -0.01 || yBase + s > gridH_units + 0.01) continue;

							// Parity determines direction.
							// In vertical grid, we usually alternate Left (<) and Right (>).
							// Let's assume standard grid connectivity.
							const isRight = (r + c) % 2 !== 0; // Tweak this if needed to match visual

							// Valid Triangle?
							// Left (<): Point at xMin. Base at xMax.
							// Right (>): Point at xMax. Base at xMin.

							// However, our xBase/yBase logic assumes strict grid slots.
							// x range: [xMin, xMin + h]
							// y range: [yBase, yBase + s]

							// If Left (<): Vertices (xMin+h, yBase), (xMin+h, yBase+s), (xMin, yBase+s/2)
							// If Right (>): Vertices (xMin, yBase), (xMin, yBase+s), (xMin+h, yBase+s/2)

							let p1, p2, p3;

							if (!isRight) {
								// Left (<)
								p1 = { x: xMin + h, y: yBase }; // Top Right (Base Top)
								p2 = { x: xMin + h, y: yBase + s }; // Bottom Right (Base Bot)
								p3 = { x: xMin, y: yBase + s / 2 }; // Point Left
							} else {
								// Right (>)
								p1 = { x: xMin, y: yBase }; // Top Left (Base Top)
								p2 = { x: xMin, y: yBase + s }; // Bottom Left (Base Bot)
								p3 = { x: xMin + h, y: yBase + s / 2 }; // Point Right
							}

							const sP1 = { x: p1.x * scaleX, y: p1.y * scaleY };
							const sP2 = { x: p2.x * scaleX, y: p2.y * scaleY };
							const sP3 = { x: p3.x * scaleX, y: p3.y * scaleY };

							const targetBuffer = this.resampleTriangle(
								srcCtx,
								sP1,
								sP2,
								sP3,
								isRight ? 'right' : 'left'
							);

							tasks.push({ row: r, col: c, isDown: false, targetBuffer });
						}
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
		orientation: 'up' | 'down' | 'left' | 'right'
	): Uint8ClampedArray {
		this.ctx.save();
		this.ctx.setTransform(1, 0, 0, 1, 0, 0);

		// 1. Fill Background White (Matches Atlas)
		this.ctx.fillStyle = 'white';
		this.ctx.fillRect(0, 0, SAMPLE_SIZE, TRIANGLE_HEIGHT);

		// 2. Define Clip (Standard Up-Triangle: Point Top, Base Bottom)
		this.ctx.beginPath();
		this.ctx.moveTo(0, TRIANGLE_HEIGHT); // Bottom Left
		this.ctx.lineTo(SAMPLE_SIZE, TRIANGLE_HEIGHT); // Bottom Right
		this.ctx.lineTo(SAMPLE_SIZE / 2, 0); // Top Center
		this.ctx.closePath();
		this.ctx.clip();

		// 3. Draw Image Patch
		const minX = Math.min(p1.x, p2.x, p3.x);
		const maxX = Math.max(p1.x, p2.x, p3.x);
		const minY = Math.min(p1.y, p2.y, p3.y);
		const maxY = Math.max(p1.y, p2.y, p3.y);
		const w = maxX - minX;
		const h = maxY - minY;

		if (w > 0 && h > 0) {
			// Center of Destination
			const cx = SAMPLE_SIZE / 2;
			const cy = TRIANGLE_HEIGHT / 2;

			this.ctx.translate(cx, cy);

			// Rotate transform
			if (orientation === 'down') {
				this.ctx.rotate(Math.PI);
			} else if (orientation === 'left') {
				this.ctx.rotate(Math.PI / 2);
			} else if (orientation === 'right') {
				this.ctx.rotate(-Math.PI / 2);
			}

			// Dimensions match logic
			const isSides = orientation === 'left' || orientation === 'right';
			const dw = isSides ? TRIANGLE_HEIGHT : SAMPLE_SIZE;
			const dh = isSides ? SAMPLE_SIZE : TRIANGLE_HEIGHT;

			this.ctx.drawImage(srcCtx.canvas, minX, minY, w, h, -dw / 2, -dh / 2, dw, dh);
		}

		this.ctx.restore();
		return this.ctx.getImageData(0, 0, SAMPLE_SIZE, TRIANGLE_HEIGHT).data;
	}

	/**
	 * Step 3: Solve. Find best candidate for each task.
	 */
	public solve(
		tasks: GenerateTask[],
		density: number,
		algorithm: 'rmse' | 'tone'
	): GenerationResult[] {
		if (algorithm === 'tone') {
			return this.solveToneMapped(tasks, density);
		} else {
			return this.solveRMSE(tasks, density);
		}
	}

	// Original Algorithm (Renamed)
	private solveRMSE(tasks: GenerateTask[], density: number): GenerationResult[] {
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

	// NEW ALGORITHM: Tone Mapping
	// 1. Find dominant color of target -> Pick Material
	// 2. Find "darkness" of target -> Pick Pattern Density
	private solveToneMapped(tasks: GenerateTask[], densityMultiplier: number): GenerationResult[] {
		const results: GenerationResult[] = [];
		const availablePatternIds = [...new Set(this.candidates.map((c) => c.patternId))];
		const availableColors = [...new Set(this.candidates.map((c) => c.color))];

		// Pre-calculate pattern visual weights for faster lookup
		// We really only care about "Pattern ID + Weight". Rotation/Color doesn't change weight (much).
		// Actually color changes weight if we used Grayscale. But we used Black mask for weight calc.
		// So we can map PatternID -> Weight.
		const patternWeights = new Map<string, number>();
		availablePatternIds.forEach((pid) => {
			const cand = this.candidates.find((c) => c.patternId === pid);
			if (cand) patternWeights.set(pid, cand.weight);
		});

		// Helper: Convert Hex to RGB
		const hexToRgb = (hex: string) => {
			const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
			return result
				? {
						r: parseInt(result[1], 16),
						g: parseInt(result[2], 16),
						b: parseInt(result[3], 16)
					}
				: { r: 0, g: 0, b: 0 };
		};

		// Helper: RGB to LAB color space (perceptual)
		const rgbToLab = (r: number, g: number, b: number) => {
			// Normalize RGB to 0-1
			let rNorm = r / 255;
			let gNorm = g / 255;
			let bNorm = b / 255;

			// Convert to linear RGB
			rNorm = rNorm > 0.04045 ? Math.pow((rNorm + 0.055) / 1.055, 2.4) : rNorm / 12.92;
			gNorm = gNorm > 0.04045 ? Math.pow((gNorm + 0.055) / 1.055, 2.4) : gNorm / 12.92;
			bNorm = bNorm > 0.04045 ? Math.pow((bNorm + 0.055) / 1.055, 2.4) : bNorm / 12.92;

			// Convert to XYZ (D65 illuminant)
			const x = rNorm * 0.4124564 + gNorm * 0.3575761 + bNorm * 0.1804375;
			const y = rNorm * 0.2126729 + gNorm * 0.7151522 + bNorm * 0.072175;
			const z = rNorm * 0.0193339 + gNorm * 0.119192 + bNorm * 0.9503041;

			// Normalize by D65 white point
			const xn = x / 0.95047;
			const yn = y / 1.0;
			const zn = z / 1.08883;

			// Convert to LAB
			const f = (t: number) => (t > 0.008856 ? Math.pow(t, 1 / 3) : 7.787 * t + 16 / 116);
			const labL = 116 * f(yn) - 16;
			const labA = 500 * (f(xn) - f(yn));
			const labB = 200 * (f(yn) - f(zn));

			return { L: labL, a: labA, b: labB };
		};

		// Helper: Calculate perceptual color distance (CIEDE2000 simplified)
		const labDistance = (
			lab1: { L: number; a: number; b: number },
			lab2: { L: number; a: number; b: number }
		) => {
			const dL = lab1.L - lab2.L;
			const da = lab1.a - lab2.a;
			const db = lab1.b - lab2.b;
			// Simplified Euclidean distance in LAB space
			// For better accuracy, could use full CIEDE2000 formula
			return Math.sqrt(dL * dL + da * da + db * db);
		};

		const palette = availableColors.map((c) => {
			const rgb = hexToRgb(c);
			return {
				hex: c,
				rgb,
				lab: rgbToLab(rgb.r, rgb.g, rgb.b)
			};
		});

		// Floyd-Steinberg Error Diffusion
		// Track accumulated error for each cell (row, col) -> brightness error
		const errorMap = new Map<string, number>();
		const getErrorKey = (r: number, c: number) => `${r},${c}`;

		for (const task of tasks) {
			// 1. Average Color of Target
			let r = 0,
				g = 0,
				b = 0,
				pixels = 0;
			for (let i = 0; i < task.targetBuffer.length; i += 4) {
				// Use the shared triangle mask to exclude background pixels
				// pixel index = i / 4
				if (this.mask[i / 4]) {
					r += task.targetBuffer[i];
					g += task.targetBuffer[i + 1];
					b += task.targetBuffer[i + 2];
					pixels++;
				}
			}
			r = pixels > 0 ? r / pixels : 255;
			g = pixels > 0 ? g / pixels : 255;
			b = pixels > 0 ? b / pixels : 255;

			// Target "Darkness" (0=White, 1=Black)
			// If background is white, opacity ~ darkness
			const targetBrightness = (r + g + b) / 3;
			// Map 255 -> 0, 0 -> 1.
			const targetDarkness = 1.0 - targetBrightness / 255.0;

			// Add accumulated error from Floyd-Steinberg dithering
			const errorKey = getErrorKey(task.row, task.col);
			const accumulatedError = errorMap.get(errorKey) || 0;
			const adjustedDarkness = Math.max(0, Math.min(1, targetDarkness + accumulatedError));

			// Apply Density Multiplier to Input
			// If slider is low (0.5), we treat input as lighter -> lower density pattern
			// If slider is high (1.5), we treat input as darker -> higher density pattern
			const adjustedTargetWeight = adjustedDarkness * densityMultiplier;

			// 2. Pick Best Material using Perceptual LAB color space
			const targetLab = rgbToLab(r, g, b);
			let bestColor = palette[0].hex;
			let minColorDist = Infinity;

			for (const color of palette) {
				const dist = labDistance(targetLab, color.lab);
				if (dist < minColorDist) {
					minColorDist = dist;
					bestColor = color.hex;
				}
			}

			// 3. Pick Best Pattern (by Density)
			// If adjustedTargetWeight is very low, pick Empty.
			if (adjustedTargetWeight < 0.05) {
				// 5% ink threshold for empty
				results.push({
					row: task.row,
					col: task.col,
					patternId: '',
					rotation: 0,
					color: 'transparent',
					error: 0
				});
				continue;
			}

			// Find pattern with weight closest to adjustedTargetWeight
			let bestPid = availablePatternIds[0];
			let minWeightDist = Infinity;

			patternWeights.forEach((w, pid) => {
				const dist = Math.abs(w - adjustedTargetWeight);
				if (dist < minWeightDist) {
					minWeightDist = dist;
					bestPid = pid;
				}
			});

			// For Tone Mapping, rotation is arbitrary if pattern is symmetric.
			// If not symmetric, we ideally want to align with gradients... too complex for now.
			// Just pick 0.

			results.push({
				row: task.row,
				col: task.col,
				patternId: bestPid,
				rotation: 0,
				color: bestColor,
				error: minWeightDist
			});

			// Floyd-Steinberg Error Diffusion
			// Calculate the brightness error (what we wanted vs what we got)
			const chosenWeight = patternWeights.get(bestPid) || 0;
			const brightnessError = adjustedTargetWeight - chosenWeight;

			// Distribute error to neighbors using Floyd-Steinberg coefficients
			// Standard pattern:     X   7/16
			//               3/16 5/16 1/16
			// For triangular grid, we adapt to: right, down-left, down, down-right
			const distributeError = (r: number, c: number, weight: number) => {
				const key = getErrorKey(r, c);
				errorMap.set(key, (errorMap.get(key) || 0) + brightnessError * weight);
			};

			// Distribute to neighbors (adjust based on grid topology)
			distributeError(task.row, task.col + 1, 7 / 16); // Right
			distributeError(task.row + 1, task.col - 1, 3 / 16); // Down-Left
			distributeError(task.row + 1, task.col, 5 / 16); // Down
			distributeError(task.row + 1, task.col + 1, 1 / 16); // Down-Right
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
