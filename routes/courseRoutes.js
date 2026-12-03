
'use strict';

const express = require('express');
const fs = require('node:fs');
const path = require('node:path');

const router = express.Router();

const CORE = new Set([
  'COMP 228', 'COMP 232', 'COMP 233',
  'COMP 248', 'COMP 249', 'COMP 335',
  'COMP 346', 'COMP 348', 'COMP 352',
  'COMP 354'
]);

const AI = new Set([
  'COMP 425', 'COMP 432', 'COMP 433',
  'COMP 472', 'COMP 473', 'COMP 474',
  'COMP 479'
]);

const MATH = new Set([
  'COMP 339', 'COMP 361', 'COMP 367',
  'ENGR 213', 'ENGR 233',
  'MAST 218', 'MAST 219', 'MAST 324',
  'MAST 332', 'MAST 334',
  'MATH 251', 'MATH 252',
  'MATH 339', 'MATH 392'
]);

const COMPLEMENTARY = new Set([
  'ENCS 282', 'ENCS 393'
]);

// Return a primary category and any additional applicable groups.
function classifyCourse(code) {
  const number = Number(code.split(' ')[1]);
  const subject = code.split(' ')[0];

  if (CORE.has(code)) {
    return ['Computer Science Core'];
  }

  if (COMPLEMENTARY.has(code)) {
    return ['Complementary Core'];
  }

  if (MATH.has(code)) {
    return ['Mathematics Electives'];
  }

  if (AI.has(code)) {
    return [
      'Artificial Intelligence Electives',
      'Computer Science Electives'
    ];
  }

  if (subject === 'COMP' && number >= 325) {
    return ['Computer Science Electives'];
  }

  if (subject === 'COMP') {
    return ['Other COMP Courses'];
  }

  // Selected SOEN electives from the BCompSc calendar.
  const soenElectives = new Set([
    'SOEN 287', 'SOEN 321', 'SOEN 331',
    'SOEN 357', 'SOEN 387', 'SOEN 422',
    'SOEN 423', 'SOEN 471', 'SOEN 487',
    'ENGR 490'
  ]);

  if (soenElectives.has(code)) {
    return ['Computer Science Electives'];
  }

  return ['General Electives'];
}

function readJson(filename, optional = false) {
  const filepath = path.join(
    __dirname, '..', 'data', filename
  );

  try {
    return JSON.parse(fs.readFileSync(filepath, 'utf8'));
  } catch (error) {
    if (optional && error.code === 'ENOENT') {
      return null;
    }

    throw error;
  }
}

// Shorten display text to reduce the catalogue payload.
function shortText(value, maxLength) {
  if (typeof value !== 'string') return '';

  const text = value.replace(/\s+/g, ' ').trim();

  if (text.length <= maxLength) return text;

  return text.slice(0, maxLength).trimEnd() + '…';
}

function getCatalogue() {
  const base = readJson('concordiaCourses.json');
  const enrichment = readJson('courseEnrichment.json', true);

  const courses = new Map();

  // Original COMP courses have imported credit values.
  for (const item of base.courses || []) {
    const tags = classifyCourse(item.code);
    const details =
      enrichment?.compDetails?.[item.code] || {};

    courses.set(item.code, {
      code: item.code,
      title: item.title,
      credits:
        Number.isFinite(Number(item.credits)) &&
        item.credits !== null
          ? Number(item.credits)
          : null,

      subject: item.subject,
      catalog: item.catalog,

      category: tags[0],
      requirementTags: tags,

      description: shortText(
        details.description || item.description,
        320
      ),

      prerequisiteText: shortText(
        details.prerequisiteText || item.prerequisiteText,
        700
      ),

      sections: [],
      meetingTimes: []
    });
  }

  // Add courses extracted from the CS General Electives page.
  for (const item of enrichment?.electiveCandidates || []) {
    const code = item.code;
    if (!code || !item.title) continue;

    const tags = classifyCourse(code);

    // Preserve existing verified records and credits.
    if (courses.has(code)) {
      const existing = courses.get(code);

      if (!existing.description && item.description) {
        existing.description = shortText(
          item.description,
          320
        );
      }

      continue;
    }

    courses.set(code, {
      code,
      title: item.title,

      // Unknown credit values remain unknown.
      credits:
        typeof item.credits === 'number' &&
        Number.isFinite(item.credits)
          ? item.credits
          : null,

      subject: code.split(' ')[0],
      catalog: code.split(' ')[1],

      category: tags[0],
      requirementTags: tags,

      description: shortText(item.description, 320),
      prerequisiteText: shortText(
        item.prerequisiteText,
        700
      ),

      sections: [],
      meetingTimes: []
    });
  }

  return {
    courses: [...courses.values()].sort(
      (a, b) => a.code.localeCompare(b.code)
    ),
    updatedAt:
      enrichment?.syncedAt || base.retrievedAt
  };
}

// API health check.
router.get('/health', (_req, res) => {
  try {
    const data = getCatalogue();

    res.json({
      status: 'ok',
      courseCount: data.courses.length
    });
  } catch (error) {
    res.status(503).json({
      error: 'Course catalogue unavailable.'
    });
  }
});

// All courses, optionally filtered by category or search term.
router.get('/courses', (req, res) => {
  try {
    const search =
      typeof req.query.search === 'string'
        ? req.query.search.trim().toLowerCase()
        : '';

    const category =
      typeof req.query.category === 'string'
        ? req.query.category
        : 'all';

    if (search.length > 100 || category.length > 80) {
      return res.status(400).json({
        error: 'Invalid search parameters.'
      });
    }

    const catalogue = getCatalogue();

    const filtered = catalogue.courses.filter(course => {
      const matchesCategory =
        category === 'all' ||
        course.requirementTags.includes(category);

      // Search only code and title for speed.
      const matchesSearch =
        !search ||
        `${course.code} ${course.title}`
          .toLowerCase()
          .includes(search);

      return matchesCategory && matchesSearch;
    });

    res.json({
      source: 'Concordia University',
      lastUpdated: catalogue.updatedAt,
      count: filtered.length,
      courses: filtered
    });

  } catch (error) {
    console.error('Course API error:', error);

    res.status(503).json({
      error: 'Unable to load course catalogue.'
    });
  }
});

// Get one course by code.
router.get('/courses/:code', (req, res) => {
  try {
    const course = getCatalogue().courses.find(item =>
      item.code.toLowerCase() ===
      req.params.code.toLowerCase()
    );

    if (!course) {
      return res.status(404).json({
        error: 'Course not found.'
      });
    }

    res.json({ course });
  } catch (error) {
    res.status(503).json({
      error: 'Course unavailable.'
    });
  }
});

module.exports = router;
