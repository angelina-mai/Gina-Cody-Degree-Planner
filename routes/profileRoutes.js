
'use strict';

// API routes for each student's academic profile.
const express = require('express');
const { readUsers, saveUsers } =
    require('../services/userStore');

    const concordiaData = require(
    '../data/concordiaCourses.json'
    );

    const router = express.Router();

    // Course codes currently available in our imported catalogue.
    const validCourseCodes = new Set(
    concordiaData.courses.map(course => course.code)
    );

    // Require a logged-in user for every profile request.
    router.use((req, res, next) => {
    if (!req.session || !req.session.userId) {
        return res.status(401).json({
        error: 'Please log in to manage your courses.'
        });
    }

    next();
    });

    // GET /api/profile/completed-courses
    // Retrieve the logged-in student's completed courses.
    router.get('/completed-courses', (req, res) => {
    try {
        const user = readUsers().find(
        user => user.id === req.session.userId
        );

        if (!user) {
        return res.status(404).json({
            error: 'User account not found.'
        });
        }

        return res.json({
        completedCourses:
            user.academicProfile?.completedCourses || []
        });

    } catch (error) {
        console.error('Profile loading error:', error.message);

        return res.status(500).json({
        error: 'Unable to load completed courses.'
        });
    }
    });

    // PUT /api/profile/completed-courses
    // Replace the student's completed-course list.
    router.put('/completed-courses', (req, res) => {
    try {
        const { completedCourses } = req.body || {};

        // Require a manageable list of course codes.
        if (
        !Array.isArray(completedCourses) ||
        completedCourses.length > 200 ||
        completedCourses.some(
            code =>
            typeof code !== 'string' ||
            !validCourseCodes.has(code)
        )
        ) {
        return res.status(400).json({
            error: 'Invalid completed-course list.'
        });
        }

        // Remove duplicate courses.
        const uniqueCourses = [...new Set(completedCourses)];

        // Find the user associated with the active session.
        const users = readUsers();

        const user = users.find(
        user => user.id === req.session.userId
        );

        if (!user) {
        return res.status(404).json({
            error: 'User account not found.'
        });
        }

        // Existing accounts may not yet have an academic profile.
        if (!user.academicProfile) {
        return res.status(409).json({
            error: 'Complete your academic profile first.'
        });
        }

        // Save courses to the correct student's account.
        user.academicProfile.completedCourses = uniqueCourses;

        saveUsers(users);

        return res.json({
        message: 'Completed courses saved successfully.',
        completedCourses: uniqueCourses
        });

    } catch (error) {
        console.error('Profile saving error:', error.message);

        return res.status(500).json({
        error: 'Unable to save completed courses.'
        });
    }
});

// Export the profile routes.
module.exports = router;
