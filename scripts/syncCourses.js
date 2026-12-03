
'use strict';

// Load Concordia API credentials from the .env file.
require("dotenv").config();

// Import Node.js modules for file operations and file paths.
const fs = require("node:fs/promises");
const path = require("node:path");

// Retrieve API credentials from environment variables.
const API_USER = process.env.CONCORDIA_API_USER;
const API_KEY = process.env.CONCORDIA_API_KEY;

// Concordia Open Data API endpoint for undergraduate COMP courses.
const API_URL =
  "https://opendata.concordia.ca/API/v1/course/catalog/filter/COMP/*/UGRD";

// Define where the downloaded course data will be saved.
const OUTPUT_FILE = path.join(
  __dirname,
  "..",
  "data",
  "concordiaCourses.json"
);

// Download and save Computer Science course information.
async function syncCourses() {

  // Stop if Concordia API credentials are missing.
  if (!API_USER || !API_KEY) {
    throw new Error("Missing Concordia API credentials.");
  }

  // Encode the credentials for HTTP Basic Authentication.
  const credentials = Buffer.from(
    `${API_USER}:${API_KEY}`
  ).toString("base64");

  // Display the current operation in the terminal.
  console.log("Fetching Concordia COMP courses...");

  // Send a request to Concordia's API.
  // Cancel the request if it takes longer than 30 seconds.
  const response = await fetch(API_URL, {
    headers: {
      Authorization: `Basic ${credentials}`,
      Accept: "application/json"
    },
    signal: AbortSignal.timeout(30000)
  });

  // Check whether the API request was successful.
  if (!response.ok) {
    throw new Error(`API request failed: ${response.status}`);
  }

  // Convert the API response from JSON into JavaScript data.
  const results = await response.json();

  // Ensure the API returned a nonempty array of courses.
  if (!Array.isArray(results) || results.length === 0) {
    throw new Error("No valid course records returned.");
  }

  // Convert API course records into the format used by the website.
  const courses = results.map(course => ({
    code: `${course.subject} ${course.catalog}`,
    title: course.title,
    credits: Number(course.classUnit),
    subject: course.subject,
    catalog: String(course.catalog)
  }));

  // Validate the data before saving it.
  // Reject records with missing information or invalid credits.
  for (const course of courses) {
    if (
      !course.title ||
      !course.subject ||
      !course.catalog ||
      !Number.isFinite(course.credits)
    ) {
      throw new Error(
        `Invalid course data detected: ${course.code}`
      );
    }
  }

  // Prepare the JSON object that will be saved to disk.
  // Include the source, retrieval date, and course records.
  const output = {
    source: "Concordia University Open Data",
    retrievedAt: new Date().toISOString(),
    subject: "COMP",
    courseCount: courses.length,
    courses
  };

  // Create the data directory if it does not already exist.
  await fs.mkdir(path.dirname(OUTPUT_FILE), {
    recursive: true
  });

  // Write to a temporary file first.
  // This helps prevent incomplete data from replacing the original file.
  const tempFile = OUTPUT_FILE + ".tmp";

  // Save the course information as formatted JSON.
  await fs.writeFile(
    tempFile,
    JSON.stringify(output, null, 2),
    "utf8"
  );

  // Replace the existing course data file with the new version.
  await fs.rename(tempFile, OUTPUT_FILE);

  // Confirm that the synchronization completed successfully.
  console.log(
    `Successfully saved ${courses.length} courses!`
  );

  // Display the location of the saved file.
  console.log(`File: ${OUTPUT_FILE}`);
}

// Run the synchronization script.
// Display an error and set a failure exit code if something goes wrong.
syncCourses().catch(error => {
  console.error("Sync failed:", error.message);
  process.exitCode = 1;
});
