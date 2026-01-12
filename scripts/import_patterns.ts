import { writeFileSync } from 'fs';

const OUT_FILE = 'src/lib/patterns.ts';

interface Pattern {
	id: string;
	name: string;
	description: string;
	viewBox: string;
	path: string;
	needsGlue?: boolean;
	isSymmetric?: boolean;
}

interface GitHubFile {
	name: string;
	download_url: string;
}

async function main() {
	console.log('Fetching pattern list...');

	// Using a Map to ensure unique IDs if names overlap
	const patterns: Pattern[] = [];

	const processDir = async (dirPath: string, type: string) => {
		const url = `https://api.github.com/repos/Wattenberger/kumiko/contents/${dirPath}`;
		console.log(`Querying ${url}...`);
		const res = await fetch(url, { headers: { 'User-Agent': 'Bun-Script' } });

		if (!res.ok) {
			console.error(`Failed to fetch ${dirPath}: ${res.status} ${res.statusText}`);
			return;
		}

		const files: GitHubFile[] = await res.json();

		// Sort files to keep order (a, b, c or asa-no-ha1, 2...)
		files.sort((a, b) =>
			a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' })
		);

		for (const file of files) {
			if (file.name.endsWith('.svg')) {
				console.log(`Processing ${file.name}...`);
				const rawRes = await fetch(file.download_url);
				const svgText = await rawRes.text();

				// Parse SVG - Very basic regex parsing
				const viewBoxMatch = svgText.match(/viewBox="([^"]+)"/);
				const viewBox = viewBoxMatch ? viewBoxMatch[1] : '0 0 100 100';

				let content = svgText
					.replace(/<\?xml[^>]*\?>/g, '')
					.replace(/<!DOCTYPE[^>]*>/g, '')
					.replace(/<!--[\s\S]*?-->/g, '')
					.replace(/<svg[^>]*>/, '')
					.replace(/<\/svg>/, '')
					.trim();

				// Clean up existing attributes from inner elements so they inherit from our wrapper
				// This handles cases where attributes were on the <svg> tag (and lost) or on inner elements
				content = content
					.replace(/fill="[^"]*"/g, '')
					.replace(/stroke="[^"]*"/g, '')
					.replace(/stroke-width="[^"]*"/g, '')
					.replace(/vector-effect="[^"]*"/g, '');

				// Wrap in a group with our standard attributes
				// This fixes issues where styles were defined on the root <svg> element
				// Updated to stroke-width="13" (approx 2mm) per user request
				content = `<g fill="none" stroke="currentColor" stroke-width="13" stroke-linecap="round" stroke-linejoin="round">${content}</g>`;

				const id = file.name.replace('.svg', '');
				let name = id;
				let description = 'Traditional pattern';

				if (type === 'named') {
					// asa-no-ha1 -> Asanoha 1
					name = id
						.split('-')
						.map((s) => s.charAt(0).toUpperCase() + s.slice(1)) // Capitalize words
						.join(' ')
						.replace(/(\d+)$/, ' $1'); // Space before number

					description = `Standard ${name.split(' ')[0]} pattern`;
				} else if (type === 'lettered') {
					// a, b, c -> Pattern A, Pattern B
					name = id.toUpperCase();
					description = 'Geometric variation';
				}

				patterns.push({
					id,
					name,
					description,
					viewBox,
					path: content
				});
			}
		}
	};

	await processDir('src/components/patterns/named', 'named');
	await processDir('src/components/patterns', 'lettered');

	// --- RENAME LOGIC ---
	// User requested "numbers as their names".
	// We will sort them alphabetically (so the order is stable) and assign sequential numbers.
	// Order: Named patterns first (Asa.. Kur.. Misc..) then lettered?
	// Or just one big list of 1..N
	// Let's iterate and re-assign 'name' to the index.

	// Sort logic:
	// We already sorted by filename inside processDir, but we have two batches.
	// Let's sort the combined list.
	patterns.sort((a, b) => {
		// We want 'asanoha' etc first, then 'a','b','c' (or alphabetical by ID is fine)
		return a.id.localeCompare(b.id);
	});

	// Remove 'k' (user request)
	const validPatterns = patterns.filter((p) => p.id !== 'k');

	// Remove pattern index 5 (Pattern 6) as it is a duplicate of Pattern 1
	if (validPatterns.length > 5) {
		validPatterns.splice(5, 1);
	}

	// Remove pattern index 8 (Pattern 9) as it is redundant
	if (validPatterns.length > 8) {
		validPatterns.splice(8, 1);
	}

	// Remove pattern index 6 (Pattern 7) as it is a duplicate of Pattern 5
	if (validPatterns.length > 6) {
		validPatterns.splice(6, 1);
	}

	// Assign numbers 1..N
	// NEW IDs were adjusted after removing 7. 
	// Previous: 15, 19, 32, 41, 43, 44
	// New: 14, 18, 31, 40, 42, 43
	const GLUE_PATTERNS = ['14', '18', '31', '40', '42', '43'];
	const NON_SYMMETRIC_PATTERNS = ['23', '28', '29', '30', '31', '32', '39', '44'];

	validPatterns.forEach((p, index) => {
		const newId = `${index + 1}`;
		p.id = newId;
		p.name = newId;
		p.needsGlue = GLUE_PATTERNS.includes(newId);
		p.isSymmetric = !NON_SYMMETRIC_PATTERNS.includes(newId);
	});

	console.log(`Found ${validPatterns.length} patterns.`);

	// Create the TS file content
	const fileContent = `export interface KumikoPatternDef {
	id: string;
	name: string;
	description: string;
    path: string; // Full SVG content including border
    viewBox: string;
    needsGlue: boolean;
    isSymmetric: boolean;
}

export const KUMIKO_PATTERNS: KumikoPatternDef[] = ${JSON.stringify(validPatterns, null, 4)};
`;

	writeFileSync(OUT_FILE, fileContent);
	// Also save as JSON for the python generator
	writeFileSync('src/lib/patterns.json', JSON.stringify(validPatterns, null, 4));
	console.log(`Successfully wrote to ${OUT_FILE} and src/lib/patterns.json`);
}

main().catch(console.error);
