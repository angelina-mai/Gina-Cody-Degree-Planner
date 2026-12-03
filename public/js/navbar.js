
'use strict';

// Check login status and update the navigation bar.
async function updateNavbar() {
  const accountLink = document.getElementById('accountLink');

  // Stop if the page has no account link.
  if (!accountLink) {
    return;
  }

  // Display the default login link.
  function showLoginLink() {
    accountLink.textContent = 'Log in';
    accountLink.href = '/login';
    accountLink.classList.remove('account-logged-in');
  }

  try {
    // Check whether the student has an active login session.
    const response = await fetch('/api/auth/me', {
      credentials: 'same-origin',
      cache: 'no-store'
    });

    if (!response.ok) {
      showLoginLink();
      return;
    }

    const data = await response.json();

    if (!data.user || !data.user.name) {
      showLoginLink();
      return;
    }

    // Capitalize the student's name for display.
    const formattedName = data.user.name
      .trim()
      .toLocaleLowerCase()
      .replace(/\b[a-z]/g, letter => letter.toUpperCase());

    // Link the student's name to their dashboard.
    accountLink.textContent = formattedName;
    accountLink.href = '/dashboard';
    accountLink.classList.add('account-logged-in');

  } catch (error) {
    console.error('Unable to check login status:', error);
    showLoginLink();
  }
}

// Update navigation after the page loads.
document.addEventListener('DOMContentLoaded', updateNavbar);
