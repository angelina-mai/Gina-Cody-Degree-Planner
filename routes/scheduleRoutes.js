
'use strict';

const express = require('express');

const { readUsers, saveUsers } =
    require('../services/userStore');

const router = express.Router();

// Every schedule request must belong to a logged-in user.
function requireScheduleLogin(req, res, next) {
    if (!req.session?.userId) {
        return res.status(401).json({
            error: 'Please log in to access your saved schedule.'
        });
    }

    next();
}

router.use(requireScheduleLogin);

// GET /api/schedule
// Load the current user's saved schedule.
router.get('/', (req, res) => {
    try {
        const users = readUsers();

        const user = users.find(
            item => item.id === req.session.userId
        );

        if (!user) {
            return res.status(401).json({
                error: 'Account not found.'
            });
        }

        const saved = user.savedSchedule || {};

        return res.json({
            selectedCodes: saved.selectedCodes || [],
            semesterAssignments: saved.semesterAssignments || {},
            hasSavedSchedule: Boolean(user.savedSchedule)
        });

    } catch (error) {
        console.error('Schedule loading error:', error);

        return res.status(500).json({
            error: 'Unable to load saved schedule.'
        });
    }
});

// PUT /api/schedule
// Save the current user's selected courses and semesters.
router.put('/', (req, res) => {
    try {
        const { selectedCodes, semesterAssignments } =
            req.body || {};

        if (
            !Array.isArray(selectedCodes) ||
            selectedCodes.length > 100 ||
            !semesterAssignments ||
            typeof semesterAssignments !== 'object' ||
            Array.isArray(semesterAssignments)
        ) {
            return res.status(400).json({
                error: 'Invalid schedule format.'
            });
        }

        const codePattern = /^[A-Z]{2,5} \d{3}[A-Z]?$/;
        const termPattern = /^(19|20|21)\d{2}-(fall|winter|summer)$/;

        // Only accept valid and unique course codes.
        if (
            selectedCodes.some(
                code =>
                    typeof code !== 'string' ||
                    !codePattern.test(code)
            ) ||
            new Set(selectedCodes).size !== selectedCodes.length
        ) {
            return res.status(400).json({
                error: 'Invalid or duplicate course codes.'
            });
        }

        const allowedCodes = new Set(selectedCodes);
        const entries = Object.entries(semesterAssignments);

        // Every semester assignment must belong to a selected course.
        if (
            entries.length > selectedCodes.length ||
            entries.some(
                ([code, term]) =>
                    !allowedCodes.has(code) ||
                    typeof term !== 'string' ||
                    !termPattern.test(term)
            )
        ) {
            return res.status(400).json({
                error: 'Invalid semester assignments.'
            });
        }

        const users = readUsers();

        const user = users.find(
            item => item.id === req.session.userId
        );

        if (!user) {
            return res.status(401).json({
                error: 'Account not found.'
            });
        }

        // Preserve registration and academic profile information.
        // Update only the saved schedule.
        user.savedSchedule = {
            selectedCodes,
            semesterAssignments,
            updatedAt: new Date().toISOString()
        };

        saveUsers(users);

        return res.json({
            message: 'Schedule saved successfully.',
            savedSchedule: user.savedSchedule
        });

    } catch (error) {
        console.error('Schedule saving error:', error);

        return res.status(500).json({
            error: 'Unable to save schedule.'
        });
    }
});

module.exports = router;
