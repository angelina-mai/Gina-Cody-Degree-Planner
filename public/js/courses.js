
'use strict';

// Course Explorer elements.
const courseList = document.getElementById('course-list');
const resultCount = document.getElementById('result-count');
const searchInput = document.getElementById('search');
const categorySelect = document.getElementById('category');

const PAGE_SIZE = 24;

const CATEGORY_LABELS = [
  'Computer Science Core',
  'Complementary Core',
  'Artificial Intelligence Electives',
  'Computer Science Electives',
  'Mathematics Electives',
  'General Electives',
  'Other COMP Courses'
];

let courses = [];
let visibleCount = PAGE_SIZE;
let searchTimer = null;

// Create an HTML element with safe text.
function createElement(tag, text = '', className = '') {
  const element = document.createElement(tag);

  element.textContent = String(text ?? '');

  if (className) {
    element.className = className;
  }

  return element;
}

// Shorten descriptions displayed on course cards.
function shorten(text, limit = 135) {
  const value = String(text || '').trim();

  if (!value) {
    return 'Description not yet available.';
  }

  return value.length > limit
    ? value.slice(0, limit).trimEnd() + '…'
    : value;
}

// Create a course card with expandable details.
function createCourseCard(course) {
  const card = document.createElement('article');
  card.className = 'course-card';

  const header = createElement('div', '', 'card-head');

  header.append(
    createElement('span', course.code, 'course-code'),
    createElement('span', course.category, 'tag')
  );

  const title = createElement('h2', course.title);

  // Display credits when available.
  const credits =
    course.credits === null ||
    course.credits === undefined
      ? 'Credits not yet verified'
      : `${Number(course.credits).toFixed(1)} credits`;

  const creditLine = createElement('div', '', 'meta');

  creditLine.append(
    createElement('span', credits)
  );

  const description = createElement(
    'p',
    shorten(course.description)
  );

  card.append(
    header,
    title,
    creditLine,
    description
  );

  // Add expandable course information.
  const details = document.createElement('details');
  details.className = 'course-more';

  const summary = createElement(
    'summary',
    'View course details'
  );

  details.appendChild(summary);

  if (course.description) {
    details.appendChild(
      createElement('p', course.description)
    );
  }

  details.appendChild(
    createElement('strong', 'Prerequisites / Corequisites')
  );

  details.appendChild(
    createElement(
      'p',
      course.prerequisiteText ||
        'Not yet imported. Check the official Concordia calendar.'
    )
  );

  // Display degree requirement groups when available.
  if (Array.isArray(course.requirementTags)) {
    details.appendChild(
      createElement(
        'p',
        'Requirement groups: ' +
          course.requirementTags.join(', ')
      )
    );
  }

  card.appendChild(details);

  return card;
}

// Filter courses by search term and category.
function getFilteredCourses() {
  const search = searchInput.value.trim().toLowerCase();
  const category = categorySelect.value;

  return courses.filter(course => {
    const tags = course.requirementTags || [];

    const matchesCategory =
      category === 'all' ||
      tags.includes(category) ||
      course.category === category;

    const matchesSearch =
      !search ||
      `${course.code} ${course.title}`
        .toLowerCase()
        .includes(search);

    return matchesCategory && matchesSearch;
  });
}

// Display matching courses.
function renderCourses() {
  const filtered = getFilteredCourses();

  resultCount.textContent =
    `${filtered.length} matching courses`;

  courseList.replaceChildren();

  // Show a message when no courses match.
  if (filtered.length === 0) {
    const empty = createElement('div', '', 'empty');

    empty.append(
      createElement('h2', 'No matching courses'),
      createElement(
        'p',
        'Try another keyword or category.'
      )
    );

    courseList.appendChild(empty);
    return;
  }

  // Show 24 courses initially.
  const visible = filtered.slice(0, visibleCount);
  const fragment = document.createDocumentFragment();

  visible.forEach(course => {
    fragment.appendChild(createCourseCard(course));
  });

  courseList.appendChild(fragment);

  // Allow students to load additional courses.
  if (filtered.length > visibleCount) {
    const wrapper = createElement('div', '', 'empty');

    wrapper.style.gridColumn = '1 / -1';
    wrapper.style.padding = '18px';

    const button = createElement(
      'button',
      `Show more courses (${filtered.length - visibleCount} remaining)`
    );

    button.type = 'button';
    button.className = 'btn btn-primary';

    button.addEventListener('click', () => {
      visibleCount += PAGE_SIZE;
      renderCourses();
    });

    wrapper.appendChild(button);
    courseList.appendChild(wrapper);
  }
}

// Populate categories using the imported course data.
function updateCategories() {
  const available = new Set(
    courses.flatMap(course =>
      course.requirementTags || [course.category]
    )
  );

  categorySelect.replaceChildren();

  categorySelect.appendChild(
    new Option('All categories', 'all')
  );

  CATEGORY_LABELS.forEach(label => {
    if (available.has(label)) {
      categorySelect.appendChild(
        new Option(label, label)
      );
    }
  });
}

// Retrieve the course catalogue from Express.
async function loadCourses() {
  try {
    const response = await fetch('/api/courses');

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const data = await response.json();

    if (!Array.isArray(data.courses)) {
      throw new Error('Invalid course data.');
    }

    courses = data.courses;

    updateCategories();

    visibleCount = PAGE_SIZE;
    renderCourses();

  } catch (error) {
    console.error('Course loading error:', error);

    resultCount.textContent = 'Unable to load courses';

    courseList.replaceChildren(
      createElement(
        'p',
        'Unable to retrieve courses. Check the server.'
      )
    );
  }
}

// Update results after the student stops typing.
searchInput.addEventListener('input', () => {
  clearTimeout(searchTimer);

  searchTimer = setTimeout(() => {
    visibleCount = PAGE_SIZE;
    renderCourses();
  }, 180);
});

// Update courses when the category changes.
categorySelect.addEventListener('change', () => {
  visibleCount = PAGE_SIZE;
  renderCourses();
});

// Load the Course Explorer.
loadCourses();
