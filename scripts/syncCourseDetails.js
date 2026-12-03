
'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const { convert } = require('html-to-text');

const ROOT = path.resolve(__dirname, '..');
const CURRICULUM = path.join(ROOT, 'data', 'curriculum');
const OUTPUT = path.join(ROOT, 'data', 'courseEnrichment.json');

const COMP_URL =
    'https://www.concordia.ca/academics/undergraduate/calendar/current/section-71-gina-cody-school-of-engineering-and-computer-science/section-71-70-department-of-computer-science-and-software-engineering/section-71-70-10-computer-science-and-software-engineering-courses.html';

    // Clean spaces and invisible characters from university text.
    function clean(value) {
    return String(value || '')
        .replace(/[\u200b\u200c\u200d\u00ad]/g, '')
        .replace(/\s+/g, ' ')
        .trim();
    }

    // Extract descriptions and prerequisite/corequisite text for COMP courses.
    function extractCompDetails(text) {
    const lines = text.split(/\r?\n/).map(clean);
    const results = new Map();

    let currentCode = null;
    let section = null;
    let fields = null;

    function saveCurrent() {
        if (!currentCode || !fields) return;

        const description = clean(fields.description.join(' '));
        const prerequisiteText = clean(fields.prerequisites.join(' '));

        if (description) {
        results.set(currentCode, {
            description,
            prerequisiteText,
            detailsSource: COMP_URL
        });
        }
    }

    for (const line of lines) {
        const heading = line.match(
        /^COMP\s+(\d{3}[A-Z]?)\s+.+\(\d+(?:\.\d+)?\s+credits?\)$/i
        );

        if (heading) {
        saveCurrent();

        currentCode = `COMP ${heading[1]}`;
        fields = {
            description: [],
            prerequisites: []
        };
        section = null;
        continue;
        }

        if (!currentCode) continue;

        // Stop when the calendar reaches SOEN courses.
        if (
        /^Software Engineering Courses$/i.test(line) ||
        /^SOEN\s+\d{3}/i.test(line)
        ) {
        saveCurrent();
        currentCode = null;
        fields = null;
        section = null;
        continue;
        }

        if (/^Prerequisite\/Corequisite:?$/i.test(line)) {
        section = 'prerequisites';
        continue;
        }

        if (/^Description:?$/i.test(line)) {
        section = 'description';
        continue;
        }

        if (/^(Component\(s\)|Notes):?$/i.test(line)) {
        section = null;
        continue;
        }

        if (!line || line === '###' || line === '####') {
        continue;
        }

        if (section && fields) {
        fields[section].push(line);
        }
    }

    saveCurrent();

    // Avoid replacing saved data when the webpage structure changes.
    if (results.size < 20) {
        throw new Error(
        `Only found ${results.size} COMP descriptions. ` +
        'Calendar structure may have changed.'
        );
    }

    return Object.fromEntries(results);
    }

    // Extract descriptions from the existing General Electives snapshot.
    function extractElectives(text, candidates) {
    const lines = text.split(/\r?\n/).map(clean);
    const descriptions = new Map();

    const courseHeading =
        /^([A-Z]{2,5})\s+(\d{3}[A-Z]?)\s+(.+)$/;

    let currentCode = null;

    for (const line of lines) {
        const match = line.match(courseHeading);

        if (match) {
        currentCode = `${match[1]} ${match[2]}`;
        descriptions.set(currentCode, []);
        continue;
        }

        if (
        currentCode &&
        line &&
        !/^[-–]+$/.test(line)
        ) {
        descriptions.get(currentCode).push(line);
        }
    }

    return candidates.map(course => ({
        code: course.code,
        title: course.title,
        description:
        clean((descriptions.get(course.code) || []).join(' ')) ||
        null,

        // Do not invent credit values.
        credits: null,

        requirementTags: ['General Elective Candidate'],
        eligibilityVerified: false
    }));
    }

    async function syncCourseDetails() {
    // Read the manifest produced by syncCurriculum.js.
    const manifest = JSON.parse(
        await fs.readFile(
        path.join(CURRICULUM, 'latest.json'),
        'utf8'
        )
    );

    const electiveSource = manifest.sources?.generalElectives;

    if (!electiveSource?.hash) {
        throw new Error(
        'Run node scripts/syncCurriculum.js first.'
        );
    }

    // Load the existing General Electives snapshot.
    const snapshotPath = path.join(
        CURRICULUM,
        'snapshots',
        'generalElectives',
        `${electiveSource.hash}.json`
    );

    const snapshot = JSON.parse(
        await fs.readFile(snapshotPath, 'utf8')
    );

    if (
        !Array.isArray(snapshot.candidates) ||
        snapshot.candidates.length < 100
    ) {
        throw new Error('Elective snapshot is incomplete.');
    }

    // Download the official COMP course details.
    console.log('Downloading COMP descriptions and prerequisites...');

    const response = await fetch(COMP_URL, {
        signal: AbortSignal.timeout(30000)
    });

    if (!response.ok) {
        throw new Error(`Calendar returned HTTP ${response.status}`);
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

    const compDetails = extractCompDetails(text);

    const electiveCandidates = extractElectives(
        snapshot.content,
        snapshot.candidates
    );

    const output = {
        syncedAt: new Date().toISOString(),
        sources: {
        computerScience: COMP_URL,
        generalElectives: snapshot.url
        },
        compDetails,
        electiveCandidates
    };

    // Write to a temporary file first.
    await fs.mkdir(path.dirname(OUTPUT), {
        recursive: true
    });

    const temporaryFile = `${OUTPUT}.tmp`;

    await fs.writeFile(
        temporaryFile,
        JSON.stringify(output, null, 2),
        'utf8'
    );

    // Replace the previous data only after successful parsing.
    await fs.rename(temporaryFile, OUTPUT);

    console.log(
        `Saved ${Object.keys(compDetails).length} COMP descriptions.`
    );

    console.log(
        `Saved ${electiveCandidates.length} General Elective candidates.`
    );

    console.log(`Output: ${OUTPUT}`);
    }

    syncCourseDetails().catch(error => {
    console.error('Sync failed:', error.message);
    process.exitCode = 1;
    });
