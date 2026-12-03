
'use strict';

// Dashboard elements for completed courses.
const courseSearch = document.getElementById('completedCourseSearch');
const courseSelect = document.getElementById('completedCourseSelect');
const addCourseButton = document.getElementById('addCompletedCourseBtn');
const courseList = document.getElementById('completedCourseList');
const courseMessage = document.getElementById('completedCourseMessage');

// Dashboard elements for the saved degree plan.
const savedPlanStatus = document.getElementById('savedPlanStatus');
const savedPlanSummary = document.getElementById('savedPlanSummary');
const savedPlanTerms = document.getElementById('savedPlanTerms');

let availableCourses = [];
let completedCourses = [];
let saving = false;

// Display a message below the completed-course tracker.
function showCourseMessage(message) {
  courseMessage.textContent = message;
}

// Load the dashboard after checking the login session.
async function loadDashboard() {
  try {
    const response = await fetch('/api/auth/me', {
      credentials: 'same-origin'
    });

    if (!response.ok) {
      window.location.replace('/login');
      return;
    }

    const data = await response.json();

    document.getElementById('welcomeHeading').textContent =
      `Welcome, ${data.user.name}!`;

    // Load completed courses and the saved plan.
    await Promise.all([
      loadCompletedCourses(),
      loadSavedDegreePlan()
    ]);

  } catch (error) {
    console.error('Dashboard loading error:', error);
    window.location.replace('/login');
  }
}

// Load the course catalogue and completed-course records.
async function loadCompletedCourses() {
  try {
    const [catalogueResponse, profileResponse] =
      await Promise.all([
        fetch('/api/courses'),
        fetch('/api/profile/completed-courses', {
          credentials: 'same-origin'
        })
      ]);

    if (!catalogueResponse.ok || !profileResponse.ok) {
      throw new Error('Unable to retrieve course information.');
    }

    const catalogue = await catalogueResponse.json();
    const profile = await profileResponse.json();

    if (
      !Array.isArray(catalogue.courses) ||
      !Array.isArray(profile.completedCourses)
    ) {
      throw new Error('Invalid course information.');
    }

    availableCourses = catalogue.courses;
    completedCourses = profile.completedCourses;

    updateCourseOptions();
    renderCompletedCourses();

    showCourseMessage('Completed courses loaded.');

  } catch (error) {
    showCourseMessage(error.message);
    addCourseButton.disabled = true;
  }
}

// Update the dropdown using the student's search.
function updateCourseOptions() {
  const search = courseSearch.value.trim().toLowerCase();

  const matching = availableCourses.filter(course => {
    const searchableText =
      `${course.code} ${course.title}`.toLowerCase();

    return (
      searchableText.includes(search) &&
      !completedCourses.includes(course.code)
    );
  });

  courseSelect.replaceChildren();

  if (matching.length === 0) {
    const option = document.createElement('option');
    option.value = '';
    option.textContent = 'No matching courses';

    courseSelect.appendChild(option);
    addCourseButton.disabled = true;
    return;
  }

  // Add matching courses to the dropdown.
  matching.forEach(course => {
    const option = document.createElement('option');

    option.value = course.code;
    option.textContent = `${course.code} — ${course.title}`;

    courseSelect.appendChild(option);
  });

  addCourseButton.disabled = saving;
}

// Display courses the student has completed.
function renderCompletedCourses() {
  courseList.replaceChildren();

  if (completedCourses.length === 0) {
    const empty = document.createElement('p');
    empty.textContent = 'No completed courses added yet.';

    courseList.appendChild(empty);
    return;
  }

  completedCourses.forEach(code => {
    const course = availableCourses.find(
      item => item.code === code
    );

    const row = document.createElement('div');
    row.className = 'completed-course-row';

    const label = document.createElement('span');
    label.textContent = course
      ? `${code} — ${course.title}`
      : code;

    const removeButton = document.createElement('button');
    removeButton.type = 'button';
    removeButton.textContent = 'Remove';
    removeButton.disabled = saving;

    // Remove the course and save the updated list.
    removeButton.addEventListener('click', () => {
      saveCompletedCourses(
        completedCourses.filter(item => item !== code)
      );
    });

    row.append(label, removeButton);
    courseList.appendChild(row);
  });
}

// Save completed courses to the student's account.
async function saveCompletedCourses(updatedCourses) {
  if (saving) return;

  saving = true;
  addCourseButton.disabled = true;

  renderCompletedCourses();
  showCourseMessage('Saving...');

  try {
    const response = await fetch(
      '/api/profile/completed-courses',
      {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json'
        },
        credentials: 'same-origin',
        body: JSON.stringify({
          completedCourses: updatedCourses
        })
      }
    );

    const result = await response.json();

    if (!response.ok) {
      throw new Error(
        result.error || 'Unable to save courses.'
      );
    }

    // Update the page only after the server confirms saving.
    completedCourses = result.completedCourses;

    showCourseMessage('Completed courses saved.');

  } catch (error) {
    showCourseMessage(error.message);

  } finally {
    saving = false;
    updateCourseOptions();
    renderCompletedCourses();
  }
}

// Format semester IDs for display.
function formatSemester(term) {
  const match = /^(\d{4})-(fall|winter|summer)$/.exec(term);

  if (!match) {
    return term;
  }

  const year = Number(match[1]);
  const season = match[2];

  if (season === 'fall') {
    return `Fall ${year}`;
  }

  if (season === 'winter') {
    return `Winter ${year + 1}`;
  }

  return `Summer ${year + 1}`;
}

// Sort academic terms chronologically.
function compareSemesters(first, second) {
  const getOrder = term => {
    const match = /^(\d{4})-(fall|winter|summer)$/.exec(term);

    if (!match) {
      return Number.MAX_SAFE_INTEGER;
    }

    const year = Number(match[1]);

    const seasonOrder = {
      fall: 0,
      winter: 1,
      summer: 2
    };

    return year * 3 + seasonOrder[match[2]];
  };

  return getOrder(first) - getOrder(second);
}

// Load and display the account's saved degree plan.
async function loadSavedDegreePlan() {
  if (!savedPlanStatus || !savedPlanSummary || !savedPlanTerms) {
    return;
  }

  savedPlanStatus.textContent = 'Loading your saved degree plan...';
  savedPlanSummary.replaceChildren();
  savedPlanTerms.replaceChildren();

  try {
    const response = await fetch('/api/schedule', {
      credentials: 'same-origin',
      cache: 'no-store'
    });

    if (!response.ok) {
      throw new Error('Unable to load your saved degree plan.');
    }

    const plan = await response.json();

    const selectedCodes = Array.isArray(plan.selectedCodes)
      ? plan.selectedCodes
      : [];

    const assignments =
      plan.semesterAssignments &&
      typeof plan.semesterAssignments === 'object' &&
      !Array.isArray(plan.semesterAssignments)
        ? plan.semesterAssignments
        : {};

    // Show a message if no degree plan has been saved.
    if (!plan.hasSavedSchedule || selectedCodes.length === 0) {
      savedPlanStatus.textContent =
        'No courses saved yet. Open the Schedule Builder to create your plan.';
      return;
    }

    savedPlanStatus.textContent = '';

    // Display the total number of planned courses.
    const summary = document.createElement('p');
    summary.textContent =
      `${selectedCodes.length} planned course${selectedCodes.length === 1 ? '' : 's'}`;

    savedPlanSummary.appendChild(summary);

    // Group saved courses by semester.
    const grouped = new Map();
    const unassigned = [];

    selectedCodes.forEach(code => {
      const term = assignments[code];

      if (!term || !/^\d{4}-(fall|winter|summer)$/.test(term)) {
        unassigned.push(code);
        return;
      }

      if (!grouped.has(term)) {
        grouped.set(term, []);
      }

      grouped.get(term).push(code);
    });

    // Display each semester in chronological order.
    const sortedTerms = [...grouped.keys()].sort(compareSemesters);

    sortedTerms.forEach(term => {
      renderSavedSemester(
        formatSemester(term),
        grouped.get(term)
      );
    });

    // Display courses that have not been assigned yet.
    if (unassigned.length > 0) {
      renderSavedSemester('Unassigned Courses', unassigned);
    }

  } catch (error) {
    savedPlanStatus.textContent = error.message;
  }
}

// Create a section listing courses in one semester.
function renderSavedSemester(title, courseCodes) {
  const section = document.createElement('div');
  section.className = 'saved-plan-term';

  const heading = document.createElement('h3');
  heading.textContent = title;

  const count = document.createElement('p');
  count.textContent =
    `${courseCodes.length} course${courseCodes.length === 1 ? '' : 's'}`;

  const list = document.createElement('ul');

  courseCodes.forEach(code => {
    const item = document.createElement('li');

    const course = availableCourses.find(
      entry => entry.code === code
    );

    item.textContent = course
      ? `${code} — ${course.title}`
      : code;

    list.appendChild(item);
  });

  section.append(heading, count, list);
  savedPlanTerms.appendChild(section);
}

// Add a course to the completed-course list.
addCourseButton.addEventListener('click', () => {
  const code = courseSelect.value;

  if (!code || completedCourses.includes(code)) {
    return;
  }

  saveCompletedCourses([...completedCourses, code]);
});

// Update course options as the student types.
courseSearch.addEventListener('input', updateCourseOptions);

// Log out the current student.
document.getElementById('logoutBtn')
  .addEventListener('click', async () => {
    try {
      const response = await fetch('/api/auth/logout', {
        method: 'POST',
        credentials: 'same-origin'
      });

      if (!response.ok) {
        throw new Error('Logout failed.');
      }

      window.location.replace('/login');

    } catch (error) {
      alert('Unable to log out. Please try again.');
    }
  });

// Start the dashboard.
loadDashboard();
