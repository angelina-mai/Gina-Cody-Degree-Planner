
'use strict';

// Get the login and registration forms.
const registerForm = document.getElementById('registerForm');
const loginForm = document.getElementById('loginForm');
const message = document.getElementById('authMessage');

// Send registration or login information to the server.
async function submitAuth(endpoint, form) {
  const button = form.querySelector('button[type="submit"]');

  // Prevent duplicate submissions.
  button.disabled = true;
  message.textContent = 'Processing...';

  // Collect the form data.
  const data = Object.fromEntries(new FormData(form));

  try {
    const response = await fetch(`/api/auth/${endpoint}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      credentials: 'same-origin',
      body: JSON.stringify(data)
    });

    const result = await response.json();

    // Display errors returned by the server.
    if (!response.ok) {
      throw new Error(result.error || 'Request failed.');
    }

    // Redirect after successful registration or login.
    if (endpoint === 'register') {
      message.textContent =
        'Account created! Redirecting to login...';

      window.location.assign('/login');
    } else {
      window.location.assign('/dashboard');
    }

  } catch (error) {
    message.textContent = error.message;

  } finally {
    button.disabled = false;
  }
}

// Handle account registration.
if (registerForm) {
  registerForm.addEventListener('submit', event => {
    event.preventDefault();
    submitAuth('register', registerForm);
  });
}

// Handle student login.
if (loginForm) {
  loginForm.addEventListener('submit', event => {
    event.preventDefault();
    submitAuth('login', loginForm);
  });
}
