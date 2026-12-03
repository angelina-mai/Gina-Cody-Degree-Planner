
'use strict';

// Course API and browser storage.
const API_URL = '/api/courses';
const STORAGE_KEY = 'ginaCodySelectedCourses';
const SEMESTER_KEY = 'ginaCodySemesterAssignments';
const ACCOUNT_SCHEDULE_URL = '/api/schedule';

// Schedule Builder elements.
const searchInput = document.getElementById('courseSearch');
const courseSelect = document.getElementById('courseSelect');
const addButton = document.getElementById('addCourseBtn');
const selectedCoursesEl = document.getElementById('selectedCourses');
const courseCountEl = document.getElementById('courseCount');
const totalCreditsEl = document.getElementById('totalCredits');
const messageEl = document.getElementById('scheduleMessage');
const remainingCreditsEl = document.getElementById('remainingCredits');

// Course and academic progress data.
let allCourses = [];
let selectedCodes = [];
let completedCodes = [];
let completedCourseCodes = null;
let baseRemainingCredits = null;

// Semester Planner data.
let semesterAssignments = {};
let semesterYear = new Date().getMonth() >= 8
  ? new Date().getFullYear()
  : new Date().getFullYear() - 1;

// Account synchronization.
let scheduleStorageMode = 'loading';
let scheduleSaveTimer = null;
let scheduleSaveVersion = 0;
let scheduleSaveQueue = Promise.resolve();

function showMessage(message) {
  messageEl.textContent = message;
}

// Load the existing browser plan.
function loadSavedCourses() {
  try {
    const saved = JSON.parse(
      localStorage.getItem(STORAGE_KEY) || '[]'
    );

    if (Array.isArray(saved)) {
      selectedCodes = saved.filter(
        code => typeof code === 'string'
      );
    }
  } catch (error) {
    selectedCodes = [];
  }

  try {
    const saved = JSON.parse(
      localStorage.getItem(SEMESTER_KEY) || '{}'
    );

    if (
      saved &&
      typeof saved === 'object' &&
      !Array.isArray(saved)
    ) {
      semesterAssignments = saved;
    }
  } catch (error) {
    semesterAssignments = {};
  }
}

// Save selected courses locally or to the account.
function saveCourses() {
  if (scheduleStorageMode === 'account') {
    queueAccountScheduleSave();
    return;
  }

  if (scheduleStorageMode !== 'guest') {
    return;
  }

  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(selectedCodes)
    );
  } catch (error) {
    showMessage('Unable to save courses in this browser.');
  }
}

// Save semester assignments.
function saveSemesterPlan() {
  if (scheduleStorageMode === 'account') {
    queueAccountScheduleSave();
    return;
  }

  if (scheduleStorageMode !== 'guest') {
    return;
  }

  try {
    localStorage.setItem(
      SEMESTER_KEY,
      JSON.stringify(semesterAssignments)
    );
  } catch (error) {
    console.error('Unable to save semester assignments:', error);
  }
}

// Calculate estimated credits remaining.
function updateRemainingCredits() {
  if (baseRemainingCredits === null) {
    return;
  }

  const completedSet = new Set(completedCodes);

  const plannedCredits = selectedCodes.reduce((total, code) => {
    if (completedSet.has(code)) {
      return total;
    }

    const course = allCourses.find(item => item.code === code);

    return total + (course ? Number(course.credits) : 0);
  }, 0);

  const remainingAfterPlan = Math.max(
    0,
    baseRemainingCredits - plannedCredits
  );

  remainingCreditsEl.textContent =
    `Est. credits left after plan: ${remainingAfterPlan.toFixed(1)}`;
}

// Load courses from the Express backend.
async function loadCourses() {
  try {
    const response = await fetch(API_URL);

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const data = await response.json();

    if (!Array.isArray(data.courses)) {
      throw new Error('Invalid course data format.');
    }

    allCourses = data.courses
      .filter(course =>
        typeof course.code === 'string' &&
        typeof course.title === 'string' &&
        course.credits !== null &&
        course.credits !== undefined &&
        course.credits !== '' &&
        Number.isFinite(Number(course.credits)) &&
        Number(course.credits) >= 0
      )
      .sort((a, b) => a.code.localeCompare(b.code));

    selectedCodes = [...new Set(selectedCodes)].filter(code =>
      allCourses.some(course => course.code === code)
    );

    updateCourseOptions();
    renderSelectedCourses();

    showMessage(`${allCourses.length} courses loaded.`);

  } catch (error) {
    courseSelect.replaceChildren();

    const option = document.createElement('option');
    option.value = '';
    option.textContent = 'Unable to load courses';

    courseSelect.appendChild(option);
    addButton.disabled = true;

    showMessage(
      `Could not retrieve course data: ${error.message}`
    );
  }
}

// Update the course selection dropdown.
function updateCourseOptions() {
  const search = searchInput.value.trim().toLowerCase();
  const previousValue = courseSelect.value;

  const matching = allCourses.filter(course => {
    const text = `${course.code} ${course.title}`.toLowerCase();

    return (
      text.includes(search) &&
      !selectedCodes.includes(course.code)
    );
  });

  courseSelect.replaceChildren();

  if (matching.length === 0) {
    const option = document.createElement('option');
    option.value = '';
    option.textContent = 'No matching courses';

    courseSelect.appendChild(option);
    addButton.disabled = true;
    return;
  }

  matching.forEach(course => {
    const option = document.createElement('option');

    option.value = course.code;
    option.textContent = `${course.code} — ${course.title}`;

    courseSelect.appendChild(option);
  });

  if (matching.some(course => course.code === previousValue)) {
    courseSelect.value = previousValue;
  }

  addButton.disabled = false;
}

// Add a course to the plan.
function addCourse() {
  const code = courseSelect.value;

  if (!code) {
    return;
  }

  const course = allCourses.find(item => item.code === code);

  if (!course || selectedCodes.includes(code)) {
    return;
  }

  selectedCodes.push(code);

  saveCourses();
  updateCourseOptions();
  renderSelectedCourses();

  showMessage(`${code} added to your plan.`);
}

// Remove a course and its semester assignment.
function removeCourse(code) {
  selectedCodes = selectedCodes.filter(
    selected => selected !== code
  );

  delete semesterAssignments[code];

  saveCourses();
  saveSemesterPlan();

  updateCourseOptions();
  renderSelectedCourses();

  showMessage(`${code} removed from your plan.`);
}

// Check the plan using currently available information.
function updateRequirementCheck() {
  const statusEl = document.getElementById('requirementStatus');
  const summaryEl = document.getElementById('requirementSummary');
  const detailsEl = document.getElementById('requirementDetails');

  if (!statusEl || !summaryEl || !detailsEl) {
    return;
  }

  const issues = [];
  const warnings = [];
  const completedSet = new Set(completedCourseCodes || []);
  const seen = new Set();

  for (const code of selectedCodes) {
    const course = allCourses.find(item => item.code === code);

    if (seen.has(code)) {
      issues.push(`${code} appears more than once in your plan.`);
      continue;
    }

    seen.add(code);

    if (completedSet.has(code)) {
      issues.push(`${code} is already marked as completed.`);
    }

    if (!course) {
      warnings.push(`${code} was not found in the course catalogue.`);
      continue;
    }

    if (
      course.credits === null ||
      course.credits === undefined ||
      course.credits === '' ||
      !Number.isFinite(Number(course.credits)) ||
      Number(course.credits) < 0
    ) {
      warnings.push(`${code} has unverified credit information.`);
    }
  }

  detailsEl.replaceChildren();

  if (completedCourseCodes === null) {
    warnings.push(
      'Completed-course checks are unavailable. Log in and check your academic profile.'
    );
  }

  if (selectedCodes.length === 0) {
    statusEl.textContent = 'No courses selected';
    statusEl.className = 'requirement-neutral';
    summaryEl.textContent =
      'Add courses to begin checking your plan.';
    return;
  }

  if (issues.length > 0) {
    statusEl.textContent = 'Issue detected';
    statusEl.className = 'requirement-error';

    summaryEl.textContent =
      `${issues.length} issue(s) found in your plan.`;

  } else if (warnings.length > 0) {
    statusEl.textContent = 'Needs review';
    statusEl.className = 'requirement-warning';

    summaryEl.textContent =
      'Some information needs verification.';

  } else {
    statusEl.textContent = 'No issues detected';
    statusEl.className = 'requirement-success';

    summaryEl.textContent =
      'Your plan passed the currently available checks.';
  }

  // Display up to three issues or warnings.
  [...issues, ...warnings].slice(0, 3).forEach(message => {
    const item = document.createElement('p');
    item.textContent = message;
    detailsEl.appendChild(item);
  });
}

// Display selected courses and their total credits.
function renderSelectedCourses() {
  selectedCoursesEl.replaceChildren();

  const courses = selectedCodes
    .map(code =>
      allCourses.find(course => course.code === code)
    )
    .filter(Boolean);

  courseCountEl.textContent = String(courses.length);

  const totalCredits = courses.reduce(
    (total, course) => total + Number(course.credits),
    0
  );

  totalCreditsEl.textContent = totalCredits.toFixed(1);

  updateRemainingCredits();
  updateRequirementCheck();
  renderSemesterPlanner();

  if (courses.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'schedule-empty';
    empty.textContent = 'No courses selected yet.';

    selectedCoursesEl.appendChild(empty);
    return;
  }

  courses.forEach(course => {
    const card = document.createElement('div');
    card.className = 'selected-course';

    const details = document.createElement('div');

    const code = document.createElement('strong');
    code.textContent = course.code;

    const title = document.createElement('p');
    title.textContent = course.title;

    const credits = document.createElement('small');
    credits.textContent = `${Number(course.credits)} credits`;

    details.append(code, title, credits);

    const removeButton = document.createElement('button');
    removeButton.type = 'button';
    removeButton.className = 'schedule-remove-btn';
    removeButton.textContent = 'Remove';

    removeButton.addEventListener('click', () => {
      removeCourse(course.code);
    });

    card.append(details, removeButton);
    selectedCoursesEl.appendChild(card);
  });
}

// Load completed courses and calculate remaining credits.
async function loadRemainingCredits() {
  baseRemainingCredits = null;
  completedCodes = [];
  completedCourseCodes = null;

  updateRequirementCheck();

  remainingCreditsEl.textContent =
    'Est. credits left after plan: --';

  try {
    const response = await fetch('/api/auth/me', {
      credentials: 'same-origin',
      cache: 'no-store'
    });

    if (response.status === 401) {
      remainingCreditsEl.textContent =
        'Log in to see credits left';
      return;
    }

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const data = await response.json();
    const profile = data.user?.academicProfile;

    // Credit estimate currently supports regular-entry BCompSc.
    if (
      !profile ||
      profile.programId !== 'computer-science-general' ||
      profile.admissionPathway !== 'regular'
    ) {
      remainingCreditsEl.textContent =
        'Credit estimate unavailable';
      return;
    }

    if (!Array.isArray(profile.completedCourses)) {
      remainingCreditsEl.textContent =
        'Credit estimate unavailable';
      return;
    }

    const savedCompletedCodes = [
      ...new Set(profile.completedCourses)
    ];

    const completedCourses = savedCompletedCodes.map(code =>
      allCourses.find(course => course.code === code)
    );

    if (
      completedCourses.some(course =>
        !course ||
        !Number.isFinite(Number(course.credits)) ||
        Number(course.credits) < 0
      )
    ) {
      remainingCreditsEl.textContent =
        'Credit estimate unavailable';
      return;
    }

    const completedCredits = completedCourses.reduce(
      (total, course) => total + Number(course.credits),
      0
    );

    const degreeCredits = 90;

    completedCodes = savedCompletedCodes;
    completedCourseCodes = savedCompletedCodes;

    updateRequirementCheck();

    baseRemainingCredits = Math.max(
      0,
      degreeCredits - completedCredits
    );

    updateRemainingCredits();

  } catch (error) {
    console.error('Credit estimate error:', error);

    baseRemainingCredits = null;
    remainingCreditsEl.textContent =
      'Credit estimate unavailable';
  }
}

// Generate Fall, Winter, and Summer semester options.
function semesterTerms(year) {
  return [
    { id: `${year}-fall`, name: `Fall ${year}` },
    { id: `${year}-winter`, name: `Winter ${year + 1}` },
    { id: `${year}-summer`, name: `Summer ${year + 1}` }
  ];
}

function semesterName(id) {
  const year = Number(String(id).split('-')[0]);

  return semesterTerms(year).find(
    term => term.id === id
  )?.name || id;
}

function semElement(tag, className, content) {
  const element = document.createElement(tag);

  if (className) {
    element.className = className;
  }

  if (content !== undefined) {
    element.textContent = content;
  }

  return element;
}

// Build the semester selection dropdown.
function semesterPicker(code) {
  const select = semElement('select', 'semester-move-select');

  select.setAttribute(
    'aria-label',
    `Choose semester for ${code}`
  );

  select.appendChild(
    new Option('Choose semester', '')
  );

  const savedTerm = semesterAssignments[code];
  const savedYear = Number(String(savedTerm || '').split('-')[0]);

  const years = new Set();

  for (let year = semesterYear - 2; year <= semesterYear + 4; year++) {
    years.add(year);
  }

  if (Number.isInteger(savedYear) && savedYear > 1900) {
    years.add(savedYear);
  }

  [...years].sort((a, b) => a - b).forEach(year => {
    semesterTerms(year).forEach(term => {
      select.appendChild(
        new Option(term.name, term.id)
      );
    });
  });

  select.value = savedTerm || '';

  select.addEventListener('change', () => {
    if (!select.value) {
      return;
    }

    semesterAssignments[code] = select.value;

    saveSemesterPlan();
    renderSemesterPlanner();

    document.getElementById('semFeedback').textContent =
      `${code} moved to ${semesterName(select.value)}.`;
  });

  return select;
}

// Create a course row inside the Semester Planner.
function semesterCourseCard(code) {
  const course = allCourses.find(item => item.code === code);

  const row = semElement('div', 'semester-course-row');
  const info = semElement('div', 'semester-course-info');

  info.appendChild(
    semElement('strong', '', code)
  );

  if (course) {
    info.appendChild(
      semElement('small', '', course.title)
    );

    info.appendChild(
      semElement(
        'small',
        '',
        `${Number(course.credits).toFixed(1)} credits`
      )
    );
  }

  const controls = semElement(
    'div',
    'semester-course-controls'
  );

  const remove = semElement(
    'button',
    'semester-remove-btn',
    'Remove'
  );

  remove.type = 'button';

  remove.addEventListener('click', () => {
    removeCourse(code);
  });

  controls.append(
    semesterPicker(code),
    remove
  );

  row.append(info, controls);

  return row;
}

// Render the Semester Planner.
function renderSemesterPlanner() {
  const grid = document.getElementById('semPlannerGrid');

  if (!grid) {
    return;
  }

  document.getElementById('semYearLabel').textContent =
    `${semesterYear}–${semesterYear + 1}`;

  const semesterCourseSelect =
    document.getElementById('semCourseSelect');

  const termSelect =
    document.getElementById('semTermSelect');

  const semesterAddButton =
    document.getElementById('semAddButton');

  const previousCode = semesterCourseSelect.value;
  semesterCourseSelect.replaceChildren();

  const available = allCourses.filter(
    course => !selectedCodes.includes(course.code)
  );

  available.forEach(course => {
    semesterCourseSelect.appendChild(
      new Option(
        `${course.code} — ${course.title}`,
        course.code
      )
    );
  });

  if (available.some(course => course.code === previousCode)) {
    semesterCourseSelect.value = previousCode;
  }

  if (available.length === 0) {
    semesterCourseSelect.appendChild(
      new Option('No available courses', '')
    );
  }

  semesterAddButton.disabled = available.length === 0;

  // Update the semester dropdown.
  const previousTerm = termSelect.value;
  termSelect.replaceChildren();

  semesterTerms(semesterYear).forEach(term => {
    termSelect.appendChild(
      new Option(term.name, term.id)
    );
  });

  if (
    semesterTerms(semesterYear).some(
      term => term.id === previousTerm
    )
  ) {
    termSelect.value = previousTerm;
  }

  // Display each semester.
  grid.replaceChildren();

  semesterTerms(semesterYear).forEach(term => {
    const codes = selectedCodes.filter(
      code => semesterAssignments[code] === term.id
    );

    const credits = codes.reduce((sum, code) => {
      const course = allCourses.find(
        item => item.code === code
      );

      return sum + (course ? Number(course.credits) : 0);
    }, 0);

    const card = semElement('div', 'semester-term-card');

    card.appendChild(
      semElement('h3', '', term.name)
    );

    card.appendChild(
      semElement(
        'p',
        'semester-term-credits',
        `${credits.toFixed(1)} credits · ${codes.length} courses`
      )
    );

    const list = semElement(
      'div',
      'semester-term-course-list'
    );

    if (codes.length === 0) {
      list.appendChild(
        semElement('p', 'semester-empty', 'No courses planned.')
      );
    } else {
      codes.forEach(code => {
        list.appendChild(semesterCourseCard(code));
      });
    }

    card.appendChild(list);
    grid.appendChild(card);
  });

  // Display courses without a semester.
  const unassigned = selectedCodes.filter(
    code => !semesterAssignments[code]
  );

  const panel = document.getElementById('semUnassignedPanel');
  const list = document.getElementById('semUnassignedList');

  panel.hidden = unassigned.length === 0;
  list.replaceChildren();

  unassigned.forEach(code => {
    list.appendChild(semesterCourseCard(code));
  });
}

// Display account synchronization status.
const scheduleSaveStatus = document.createElement('p');

scheduleSaveStatus.id = 'accountScheduleStatus';
scheduleSaveStatus.setAttribute('role', 'status');
scheduleSaveStatus.setAttribute('aria-live', 'polite');

document.querySelector('.semester-planner-heading')
  ?.appendChild(scheduleSaveStatus);

function setScheduleSaveStatus(message, state = '') {
  scheduleSaveStatus.textContent = message;
  scheduleSaveStatus.dataset.state = state;
}

// Save a complete schedule snapshot to the server.
async function sendAccountSchedule() {
  const selected = [...new Set(selectedCodes)];

  const assignments = Object.fromEntries(
    Object.entries(semesterAssignments).filter(
      ([code]) => selected.includes(code)
    )
  );

  const response = await fetch(ACCOUNT_SCHEDULE_URL, {
    method: 'PUT',
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      selectedCodes: selected,
      semesterAssignments: assignments
    })
  });

  if (!response.ok) {
    throw new Error(`Save failed: HTTP ${response.status}`);
  }

  return response.json();
}

// Queue saves to prevent older requests overwriting newer ones.
function queueAccountScheduleSave() {
  if (scheduleStorageMode !== 'account') {
    return;
  }

  scheduleSaveVersion++;
  const version = scheduleSaveVersion;

  clearTimeout(scheduleSaveTimer);
  setScheduleSaveStatus('Saving...', 'saving');

  scheduleSaveTimer = setTimeout(() => {
    scheduleSaveQueue = scheduleSaveQueue
      .catch(() => {})
      .then(async () => {
        try {
          await sendAccountSchedule();

          if (version === scheduleSaveVersion) {
            setScheduleSaveStatus(
              'Saved to account',
              'saved'
            );
          }

        } catch (error) {
          console.error('Schedule auto-save error:', error);

          if (version === scheduleSaveVersion) {
            setScheduleSaveStatus(
              'Save failed — make another change to retry',
              'error'
            );
          }
        }
      });
  }, 350);
}

// Load an account plan or offer to import a browser plan.
async function loadAccountSchedule() {
  setScheduleSaveStatus(
    'Loading account plan...',
    'saving'
  );

  try {
    const response = await fetch(ACCOUNT_SCHEDULE_URL, {
      credentials: 'same-origin',
      cache: 'no-store'
    });

    if (response.status === 401) {
      scheduleStorageMode = 'guest';

      setScheduleSaveStatus(
        'Browser-only plan — log in to save to your account'
      );

      return;
    }

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const data = await response.json();

    if (data.hasSavedSchedule) {
      // The account's saved plan takes priority.
      selectedCodes = Array.isArray(data.selectedCodes)
        ? [...new Set(
            data.selectedCodes.filter(
              code => typeof code === 'string'
            )
          )]
        : [];

      const validCodes = new Set(selectedCodes);

      const savedAssignments =
        data.semesterAssignments &&
        typeof data.semesterAssignments === 'object' &&
        !Array.isArray(data.semesterAssignments)
          ? data.semesterAssignments
          : {};

      semesterAssignments = Object.fromEntries(
        Object.entries(savedAssignments).filter(
          ([code, term]) =>
            validCodes.has(code) &&
            typeof term === 'string'
        )
      );

      scheduleStorageMode = 'account';

      localStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem(SEMESTER_KEY);

      setScheduleSaveStatus(
        'Loaded from account',
        'saved'
      );

    } else {
      const hasBrowserPlan =
        selectedCodes.length > 0 ||
        Object.keys(semesterAssignments).length > 0;

      scheduleStorageMode = 'account';

      if (
        hasBrowserPlan &&
        window.confirm(
          'You have a schedule saved in this browser. ' +
          'Import it into your logged-in account?'
        )
      ) {
        try {
          await sendAccountSchedule();

          localStorage.removeItem(STORAGE_KEY);
          localStorage.removeItem(SEMESTER_KEY);

          setScheduleSaveStatus(
            'Browser plan imported and saved',
            'saved'
          );

        } catch (error) {
          console.error('Schedule import error:', error);

          setScheduleSaveStatus(
            'Import failed — browser backup preserved',
            'error'
          );
        }

      } else {
        selectedCodes = [];
        semesterAssignments = {};

        setScheduleSaveStatus(
          'Account ready — changes will save automatically',
          'saved'
        );
      }
    }

  } catch (error) {
    console.error('Account schedule loading error:', error);

    scheduleStorageMode = 'loading';

    setScheduleSaveStatus(
      'Cannot connect to account — changes are not saved',
      'error'
    );
  }

  updateCourseOptions();
  renderSelectedCourses();
}

// Course search and Add button.
searchInput.addEventListener(
  'input',
  updateCourseOptions
);

addButton.addEventListener(
  'click',
  addCourse
);

// Add a course directly to a semester.
document.getElementById('semAddButton')
  ?.addEventListener('click', () => {
    const code =
      document.getElementById('semCourseSelect').value;

    const term =
      document.getElementById('semTermSelect').value;

    if (!code || !term || selectedCodes.includes(code)) {
      return;
    }

    selectedCodes.push(code);
    semesterAssignments[code] = term;

    saveCourses();
    saveSemesterPlan();

    updateCourseOptions();
    renderSelectedCourses();

    document.getElementById('semFeedback').textContent =
      `${code} added to ${semesterName(term)}.`;
  });

// Navigate between academic years.
document.getElementById('semPrevYear')
  ?.addEventListener('click', () => {
    semesterYear--;
    renderSemesterPlanner();
  });

document.getElementById('semNextYear')
  ?.addEventListener('click', () => {
    semesterYear++;
    renderSemesterPlanner();
  });

// Initialize the Schedule Builder.
async function initializeSchedule() {
  loadSavedCourses();

  await loadCourses();
  await loadAccountSchedule();
  await loadRemainingCredits();
}

initializeSchedule();
