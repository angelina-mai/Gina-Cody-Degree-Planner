# Gina Cody Degree Planner

**SOEN 287 – Web Programming | Fall 2026**

## Project Overview

Gina Cody Degree Planner is a web application designed to help Concordia University's computer science students explore courses, organize future semesters, and keep track of their academic progress.

Students often need to consult different university resources to find course information, understand degree requirements, and plan their schedules. This application brings some of those tasks into one place through a simple and interactive interface, focusing on whether the classes chosen count towards their degree.

Gina Cody Degree Planner was built with the idea of preventing students from taking the wrong classes for their major.

The project was developed as a minimum viable product (MVP) for SOEN 287. It focuses on course exploration, semester planning, user authentication, and saving individual student plans.

## Main Features

### Course Explorer

- Browse courses imported from Concordia University course data.
- Search for courses by course code or title.
- Filter courses by available categories.
- View course descriptions, credits, and prerequisite information when available.

### Schedule Builder

- Search for and add courses to a personal degree plan.
- Remove courses from the plan.
- Assign courses to Fall, Winter, or Summer semesters.
- Navigate between academic years.
- View the number of selected courses and their total credits.
- Receive preliminary warnings about the courses chosen.

### User Accounts

- Register a personal account.
- Log in and log out.
- Access a protected dashboard.
- Save course selections and semester assignments to an account.
- Retrieve saved information after logging in again.

### Academic Dashboard

- Record completed courses.
- Add or remove completed courses.
- View a summary of the saved degree plan.
- Review planned courses organized by semester.
- View a preliminary estimate of remaining degree credits when sufficient information is available.

## Installation and Setup

### Prerequisites

- Node.js version 18 or newer
- npm
- A modern web browser
- Visual Studio Code or another code editor

### Step 1: Open the Project

- Open the `GinaCody-DegreePlanner` project folder in Visual Studio Code.
- Open the integrated terminal.

### Step 2: Install Dependencies

Run:

```bash
npm install
```

On Windows PowerShell, if script execution is restricted, use:

```powershell
npm.cmd install
```

### Step 3: Configure Environment Variables

Create a file named `.env` in the main project folder.

Add the following configuration:

```env
SESSION_SECRET=replace_with_a_long_random_secret
PORT=3000
NODE_ENV=development
```

Replace the example session secret with a strong, randomly generated value.

Do not upload the `.env` file to GitHub or share the secret.

### Step 4: Start the Server

Run:

```bash
npm start
```

For Windows PowerShell:

```powershell
npm.cmd start
```

The application should be available at:

```text
http://localhost:3000
```

### Step 5: Use the Application

1. Open the homepage.
2. Visit the Course Explorer to search for available courses.
3. Register an account and log in.
4. Open the dashboard to record completed courses.
5. Visit the Schedule Builder to add courses and assign semesters.
6. Return to the dashboard to review your saved plan.

## Academic Context

This project was developed for **SOEN 287 – Web Programming, Fall 2026**, as part of the Solo-Founder MVP assignment.

It demonstrates frontend development, client-side JavaScript, Node.js and Express backend development, authentication, JSON persistence, input validation, and the integration of AI-assisted development into a working application.

**Disclaimer:** Gina Cody Degree Planner is an independent student project and is not an official Concordia University application.