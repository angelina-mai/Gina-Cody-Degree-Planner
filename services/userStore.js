
'use strict';

// Import Node.js modules for file management and file paths.
const fs = require('node:fs');
const path = require('node:path');

// Define the location of the JSON file storing registered users.
const FILE = path.join(
  __dirname, '..', 'data', 'users.json'
);

// Read all registered users from users.json.
function readUsers() {

  // Return an empty array if the file doesn't exist yet.
  if (!fs.existsSync(FILE)) {
    return [];
  }

  // Read the file and convert JSON text into a JavaScript array.
  const content = fs.readFileSync(FILE, 'utf8');
  const users = JSON.parse(content);

  // Ensure that the stored data has the expected array format.
  if (!Array.isArray(users)) {
    throw new Error('Invalid users.json format');
  }

  // Return the stored user accounts.
  return users;
}

// Save the updated list of registered users to users.json.
function saveUsers(users) {

  // Find the folder containing the user data file.
  const directory = path.dirname(FILE);

  // Create the data folder if it doesn't already exist.
  fs.mkdirSync(directory, { recursive: true });

  // Prepare a temporary file before replacing the original.
  const tempFile = FILE + '.tmp';

  // Convert the user array into formatted JSON and write it.
  // mode 0o600 restricts file permissions where supported.
  fs.writeFileSync(
    tempFile,
    JSON.stringify(users, null, 2),
    { encoding: 'utf8', mode: 0o600 }
  );

  // Replace the original file with the completed temporary file.
  // This helps avoid leaving a partially written users.json.
  fs.renameSync(tempFile, FILE);
}

// Export these functions for use by authRoutes.js.
module.exports = {
  readUsers,
  saveUsers
};
