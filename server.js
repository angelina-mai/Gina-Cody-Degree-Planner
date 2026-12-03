
'use strict';

// Load configuration values from the .env file.
require('dotenv').config();

const express = require('express');
const path = require('node:path');
const session = require('express-session');
const FileStore = require('session-file-store')(session);
const scheduleRoutes = require('./routes/scheduleRoutes');

// Import API routes and authentication middleware.
const courseRoutes = require('./routes/courseRoutes');
const authRoutes = require('./routes/authRoutes');
const curriculumRoutes = require('./routes/curriculumRoutes');
const requireAuth = require('./middleware/requireAuth');
const profileRoutes = require('./routes/profileRoutes');
const app = express();

// Hide unnecessary Express server information.
app.disable('x-powered-by');

// Authentication requires a secret to sign session cookies.
if (!process.env.SESSION_SECRET) {
  throw new Error('SESSION_SECRET is missing from .env');
}

// Read JSON and standard HTML form submissions.
app.use(express.json({ limit: '20kb' }));
app.use(express.urlencoded({ extended: false }));

// Make CSS, JavaScript and images accessible to browsers.
app.use(express.static(path.join(__dirname, 'public')));

// Store login sessions in local files.
app.use(session({
  store: new FileStore({
    path: path.join(__dirname, 'data', 'sessions'),
    retries: 0
  }),

  name: 'degreePlanner.sid',
  secret: process.env.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,

  cookie: {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 24 * 60 * 60 * 1000
  }
}));

// Helper for serving pages from the views folder.
function page(filename) {
  return (req, res) => {
    res.sendFile(path.join(__dirname, 'views', filename));
  };
}

// Public pages: no login required.
app.get('/', page('index.html'));
app.get('/courses', page('courses.html'));
app.get('/schedule', page('schedule.html'));
app.get('/register', page('register.html'));
app.get('/login', page('login.html'));

// Private dashboard: users must be logged in.
app.get('/dashboard', requireAuth, page('dashboard.html'));

// Register backend API routes.
app.use('/api', courseRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/schedule', scheduleRoutes);
app.use('/api', curriculumRoutes);
app.use('/api/profile', profileRoutes);
// Return JSON errors for unknown API endpoints.
app.use('/api', (req, res) => {
  res.status(404).json({
    error: 'API endpoint not found.'
  });
});

// Start the server when this file is run directly.
if (require.main === module) {
  const port = Number(process.env.PORT || 3000);

  app.listen(port, () => {
    console.log(
      `Degree Planner running at http://localhost:${port}`
    );
  });
}

// Export the Express app for future automated testing.
module.exports = app;
