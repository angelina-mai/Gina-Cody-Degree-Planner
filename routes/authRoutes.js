
'use strict';

// Import the modules needed for authentication.
const express = require('express');
const bcrypt = require('bcryptjs');
const crypto = require('node:crypto');

// Import functions to read and save registered users.
const { readUsers, saveUsers } =
  require('../services/userStore');

// Create an Express router for authentication endpoints.
const router = express.Router();

// Return user information without exposing the password hash.

// Return user information without exposing the password hash.
function publicUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,

    // Include academic information for dashboard personalization.
    academicProfile: user.academicProfile || null
  };
}


// Check whether an email has a basic valid format.
function validEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

// REGISTER
// POST /api/auth/register
// Create a new user account.
router.post('/register', async (req, res) => {
  try {
    // Get registration information from the request body.
    
const {
  name,
  email,
  password,
  programId,
  yearOfStudy,
  admissionYear,
  admissionPathway
} = req.body || {};


    // Make sure all required fields contain strings.
    if (
      typeof name !== 'string' ||
      typeof email !== 'string' ||
      typeof password !== 'string'
    ) {
      return res.status(400).json({
        error: 'All fields are required.'
      });
    }

    // Remove unnecessary spaces and standardize the email.
    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();

    // Validate the name, email, and password.
    // bcrypt limits passwords to 72 UTF-8 bytes.
    if (
      cleanName.length < 2 ||
      cleanName.length > 80 ||
      cleanEmail.length > 254 ||
      !validEmail(cleanEmail) ||
      password.length < 12 ||
      bcrypt.truncates(password)
    ) {
      return res.status(400).json({
        error: 'Enter a valid name and email, and a password of at least 12 characters (maximum 72 UTF-8 bytes).'
      });
    }

    // Load all existing user accounts.
    
// Validate the student's academic information.
const validPathways = [
  'regular',
  'ecp',
  'mep',
  'transfer',
  'unsure'
];

// Computer Science General is the only supported program for now.
if (
  programId !== 'computer-science-general' ||
  !Number.isInteger(Number(yearOfStudy)) ||
  Number(yearOfStudy) < 1 ||
  Number(yearOfStudy) > 5 ||
  !/^\d{4}$/.test(String(admissionYear)) ||
  Number(admissionYear) < 2000 ||
  Number(admissionYear) > 2027 ||
  !validPathways.includes(admissionPathway)
) {
  return res.status(400).json({
    error: 'Please enter valid academic information.'
  });
}

    const users = readUsers();

    // Check whether an account already uses this email address.
    const exists = users.some(
      user => user.email === cleanEmail
    );

    // Prevent duplicate accounts.
    if (exists) {
      return res.status(409).json({
        error: 'An account with this email already exists.'
      });
    }

    // Hash the password before storing it.
    const passwordHash = await bcrypt.hash(password, 12);

    // Create the new user account with a unique ID.
  
// Create the user account and academic profile.
const user = {
  id: crypto.randomUUID(),
  name: cleanName,
  email: cleanEmail,
  passwordHash,

  academicProfile: {
    programId,
    yearOfStudy: Number(yearOfStudy),
    admissionYear: Number(admissionYear),
    admissionPathway,

    // Courses the student has already completed.
    completedCourses: [],

    // Courses currently being taken.
    inProgressCourses: []
  },

  createdAt: new Date().toISOString()
};


    // Add the new account and save it to users.json.
    users.push(user);
    saveUsers(users);

    // Confirm registration without returning the password hash.
    return res.status(201).json({
      message: 'Account created successfully.',
      user: publicUser(user)
    });

  } catch (error) {
    // Handle unexpected registration errors.
    console.error('Registration error:', error.message);

    return res.status(500).json({
      error: 'Unable to create account.'
    });
  }
});

// LOGIN
// POST /api/auth/login
// Authenticate an existing user and start a login session.
router.post('/login', async (req, res) => {
  try {
    // Get the login credentials from the request.
    const { email, password } = req.body || {};

    // Validate the types and lengths of the submitted credentials.
    if (
      typeof email !== 'string' ||
      typeof password !== 'string' ||
      email.length > 254 ||
      password.length > 1000
    ) {
      return res.status(400).json({
        error: 'Invalid login information.'
      });
    }

    // Load registered accounts.
    const users = readUsers();

    // Find the account associated with the submitted email.
    const user = users.find(
      item => item.email === email.trim().toLowerCase()
    );

    // Compare the entered password against the stored password hash.
    const validPassword = user
      ? await bcrypt.compare(password, user.passwordHash)
      : false;

    // Reject incorrect email or password combinations.
    if (!user || !validPassword) {
      return res.status(401).json({
        error: 'Incorrect email or password.'
      });
    }

    // Generate a fresh session after login.
    // This helps protect against session fixation attacks.
    req.session.regenerate(error => {
      if (error) {
        return res.status(500).json({
          error: 'Unable to start your session.'
        });
      }

      // Associate the authenticated user's ID with the session.
      req.session.userId = user.id;

      // Save the session before confirming login.
      req.session.save(error => {
        if (error) {
          return res.status(500).json({
            error: 'Unable to save your session.'
          });
        }

        // Return the authenticated user's public information.
        return res.json({
          message: 'Login successful.',
          user: publicUser(user)
        });
      });
    });

  } catch (error) {
    // Handle unexpected login errors.
    console.error('Login error:', error.message);

    return res.status(500).json({
      error: 'Unable to log in.'
    });
  }
});

// CHECK CURRENT USER
// GET /api/auth/me
// Return information about the currently logged-in user.
router.get('/me', (req, res) => {

  // Reject requests without an authenticated session.
  if (!req.session.userId) {
    return res.status(401).json({
      error: 'Not authenticated.'
    });
  }

  try {
    // Find the user associated with the current session.
    const user = readUsers().find(
      item => item.id === req.session.userId
    );

    // Reject sessions referencing an account that no longer exists.
    if (!user) {
      return res.status(401).json({
        error: 'User not found.'
      });
    }

    // Return user information without the password hash.
    return res.json({
      user: publicUser(user)
    });

  } catch (error) {
    // Handle errors while reading user information.
    return res.status(500).json({
      error: 'Unable to load user.'
    });
  }
});

// LOGOUT
// POST /api/auth/logout
// End the current user's session.
router.post('/logout', (req, res) => {

  // Destroy the session stored on the server.
  req.session.destroy(error => {
    if (error) {
      return res.status(500).json({
        error: 'Unable to log out.'
      });
    }

    // Remove the session cookie from the browser.
    res.clearCookie('degreePlanner.sid');

    // Confirm successful logout.
    return res.json({
      message: 'Logged out successfully.'
    });
  });
});

// Export the authentication routes for use in server.js.
module.exports = router;
