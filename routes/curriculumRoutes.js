
'use strict';

// API endpoints for synchronized curriculum information.
const express = require('express');
const fs = require('node:fs/promises');
const path = require('node:path');

const router = express.Router();

// Folder containing curriculum snapshots.
const DATA_DIR = path.join(
    __dirname, '..', 'data', 'curriculum'
    );

    // Read the latest synchronization manifest.
    async function loadManifest() {
    const file = path.join(DATA_DIR, 'latest.json');
    const content = await fs.readFile(file, 'utf8');

    return JSON.parse(content);
    }

    // GET /api/curriculum/status
    // Return source URLs and synchronization information.
    router.get('/curriculum/status', async (_req, res) => {
    try {
        const manifest = await loadManifest();

        return res.json(manifest);
    } catch (error) {
        return res.status(503).json({
        error: 'Curriculum data has not been synchronized.'
        });
    }
    });

    // GET /api/curriculum/electives
    // Return general elective candidates from the latest snapshot.
    router.get('/curriculum/electives', async (_req, res) => {
    try {
        const manifest = await loadManifest();
        const source = manifest.sources.generalElectives;

        if (!source) {
        return res.status(503).json({
            error: 'Elective data is unavailable.'
        });
        }

        const snapshotFile = path.join(
        DATA_DIR,
        'snapshots',
        'generalElectives',
        `${source.hash}.json`
        );

        const snapshot = JSON.parse(
        await fs.readFile(snapshotFile, 'utf8')
        );

        return res.json({
        source: source.url,
        lastCheckedAt: source.lastCheckedAt,
        reviewStatus: snapshot.reviewStatus,
        count: snapshot.candidates.length,
        courses: snapshot.candidates,
        warning:
            'Preliminary catalogue only. Individual course ' +
            'eligibility, restrictions, and exclusions ' +
            'have not yet been verified.'
        });
    } catch (error) {
        return res.status(503).json({
        error: 'Unable to load the elective catalogue.'
        });
    }
});

// Export routes for server.js.
module.exports = router;
