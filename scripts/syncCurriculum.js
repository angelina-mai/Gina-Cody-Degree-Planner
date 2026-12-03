
'use strict';

// Gina Cody Degree Planner
// Synchronize official Computer Science curriculum sources.

const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { convert } = require('html-to-text');

// Official university pages to monitor.
const SOURCES = {
    requirements: {
        url: 'https://www.concordia.ca/academics/undergraduate/calendar/current/section-71-gina-cody-school-of-engineering-and-computer-science/section-71-70-department-of-computer-science-and-software-engineering/section-71-70-2-degree-requirements-bcompsc-.html',
        start: 'Section 71.70.2 Degree Requirements (BCompSc)'
    },
    generalElectives: {
        url: 'https://www.concordia.ca/offices/registrar/compsci-general-electives.html',
        start: 'Eligible courses'
    }
};

// Store source snapshots separately from approved degree rules.
const DATA_DIR = path.join(
    __dirname, '..', 'data', 'curriculum'
);

const MANIFEST_FILE = path.join(
    DATA_DIR, 'latest.json'
);

// Read an existing JSON file, or return a default value.
async function readJson(file, fallback) {
    try {
        return JSON.parse(await fs.readFile(file, 'utf8'));
    } catch (error) {
        if (error.code === 'ENOENT') {
            return fallback;
        }

        throw error;
    }
}

// Save JSON using a temporary file before replacing it.
async function writeJson(file, data) {
    await fs.mkdir(path.dirname(file), {
        recursive: true
    });

    const temporaryFile = file + '.tmp';

    await fs.writeFile(
        temporaryFile,
        JSON.stringify(data, null, 2),
        'utf8'
    );

    await fs.rename(temporaryFile, file);
}

// Download a webpage and convert it into readable text.
async function fetchSource(source) {
    const response = await fetch(source.url, {
        headers: {
            Accept: 'text/html'
        },
        signal: AbortSignal.timeout(30000)
    });

    if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
    }

    const html = await response.text();

    const text = convert(html, {
        wordwrap: false,
        selectors: [
            {
                selector: 'a',
                options: { ignoreHref: true }
            }
        ]
    });

    // Remove unrelated website navigation when possible.

    // Search for the heading without requiring exact capitalization.
    // This also handles extra spaces or line breaks.
    const headingPattern = name => {
        if (name === 'Eligible courses') {
            return /\beligible\s+courses\b/i;
        }

        return new RegExp(
            name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
            'i'
        );
    };

    const headingMatch = text.match(
        headingPattern(source.start)
    );

    if (!headingMatch) {
        throw new Error(
            `Could not find section heading: ${source.start}`
        );
    }

    const startIndex = headingMatch.index;


    const content = text.slice(startIndex);

    // Keep the relevant page content, not the footer.
    const endIndex = content.lastIndexOf('Back to top');

    const extracted = endIndex > 0
        ? content.slice(0, endIndex)
        : content;

    if (extracted.trim().length < 500) {
        throw new Error(
            'Extracted content is unexpectedly short.'
        );
    }

    return extracted.trim();
}

// Create a fingerprint so content changes can be detected.
function createHash(content) {
    const normalized = content.replace(/\s+/g, ' ').trim();

    return crypto
        .createHash('sha256')
        .update(normalized)
        .digest('hex');
}

// Identify elective course codes and titles.
// These are candidates, not approved graduation decisions.
function extractElectiveCandidates(text) {
    const pattern =
        /^([A-Z]{2,5})\s+(\d{3}[A-Z]?)\s+(.+)$/gm;

    const courses = new Map();

    for (const match of text.matchAll(pattern)) {
        const code = `${match[1]} ${match[2]}`;
        const title = match[3].trim();

        if (
            !title ||
            title.length > 150 ||
            title.startsWith('•')
        ) {
            continue;
        }

        if (!courses.has(code)) {
            courses.set(code, {
                code,
                title
            });
        }
    }

    return [...courses.values()].sort(
        (a, b) => a.code.localeCompare(b.code)
    );
}

// Synchronize one official source.
async function syncSource(name, source, previous) {
    console.log(`Checking ${name}...`);

    const content = await fetchSource(source);
    const hash = createHash(content);
    const previousHash = previous?.hash || null;
    const changed = hash !== previousHash;

    const checkedAt = new Date().toISOString();

    const relativeSnapshotPath =
        `snapshots/${name}/${hash}.json`;

    const snapshotPath = path.join(
        DATA_DIR, relativeSnapshotPath
    );

    // Prepare a permanent snapshot of this source version.
    const snapshot = {
        name,
        url: source.url,
        hash,
        capturedAt: checkedAt,
        reviewStatus: 'pending-review',
        content
    };

    if (name === 'generalElectives') {
        snapshot.candidates = extractElectiveCandidates(
            content
        );

        // Reject suspicious extraction results.
        const codes = new Set(
            snapshot.candidates.map(course => course.code)
        );

        if (
            snapshot.candidates.length < 100 ||
            !codes.has('ACCO 220') ||
            !codes.has('ACCO 230')
        ) {
            throw new Error(
                'Elective extraction needs inspection. ' +
                'Previous data was preserved.'
            );
        }
    }

    if (name === 'requirements') {
        // Verify that the expected BCompSc page was retrieved.
        if (
            !content.includes('Computer Science Core') ||
            !content.includes('Mathematics Electives') ||
            !content.includes('General Electives')
        ) {
            throw new Error(
                'Degree requirements page structure has changed.'
            );
        }
    }

    // Never overwrite an existing source snapshot.
    if (changed) {
        await fs.mkdir(path.dirname(snapshotPath), {
            recursive: true
        });

        await fs.writeFile(
            snapshotPath,
            JSON.stringify(snapshot, null, 2),
            { encoding: 'utf8', flag: 'wx' }
        ).catch(error => {
            if (error.code !== 'EEXIST') {
                throw error;
            }
        });
    }

    console.log(
        changed
            ? `${name}: new version detected.`
            : `${name}: no changes detected.`
    );

    // Store metadata for the latest fetched source.
    return {
        url: source.url,
        hash,
        previousHash,
        changed,
        lastCheckedAt: checkedAt,
        snapshotPath: relativeSnapshotPath,
        reviewStatus: 'pending-review'
    };
}

// Run synchronization for all configured sources.
async function syncCurriculum() {
    await fs.mkdir(DATA_DIR, {
        recursive: true
    });

    const previous = await readJson(
        MANIFEST_FILE,
        { sources: {} }
    );

    const next = {
        programId: 'computer-science-general',
        degree: 'BCompSc',
        lastSyncAt: new Date().toISOString(),
        sources: { ...previous.sources }
    };

    let failures = 0;

    for (const [name, source] of Object.entries(SOURCES)) {
        try {
            const result = await syncSource(
                name,
                source,
                previous.sources[name]
            );

            next.sources[name] = result;
        } catch (error) {
            failures++;

            console.error(
                `${name} synchronization failed: ${error.message}`
            );
        }
    }

    // Save the manifest without removing earlier successful data.
    await writeJson(MANIFEST_FILE, next);

    console.log('Curriculum synchronization finished.');

    if (failures > 0) {
        process.exitCode = 1;
    }
}

// Start the synchronization.
syncCurriculum().catch(error => {
    console.error('Sync failed:', error.message);
    process.exitCode = 1;
});
