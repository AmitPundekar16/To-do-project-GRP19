
# Manual Test Cases

Run the backend and frontend using the root [README](../README.md). Execute each test case and record the actual result.
## 1. Authentication and User Management

| Area | Steps | Expected result |
|---|---|---|
| Registration | Create an account with a valid name, email, and password of 6–72 characters | Account is created successfully and the user is signed in |
| Empty registration | Submit the registration form without entering any details | Registration is rejected with appropriate validation messages |
| Invalid email | Register using an incorrectly formatted email address | Registration fails with a visible validation error |
| Short password | Register using a password shorter than 6 characters | Registration is rejected with a password validation message |
| Long password | Register using a password longer than 72 characters | Registration is rejected with an appropriate validation message |
| Duplicate registration | Register using an email address that already exists | Registration fails with a visible error |
| Login | Sign in using valid credentials | User is successfully authenticated and redirected to the dashboard |
| Invalid login | Attempt to sign in using an incorrect password | Login fails and an appropriate error is displayed |
| Empty login | Submit the login form without entering credentials | Login is prevented and validation messages are displayed |
| Session persistence | Refresh the browser while signed in | The user remains authenticated |
| Logout | Log out and attempt to access the dashboard | The user is redirected to the sign-in page |
| Session after logout | Log out and refresh the browser | The logged-out session is not restored |

## 2. Task Management

| Area | Steps | Expected result |
|---|---|---|
| Create task | Create a task with a title, description, priority, and optional due date | Task is created and displayed in the task list |
| Empty task title | Attempt to create a task without entering a title | Task is not saved and a validation error is displayed |
| Whitespace title | Create a task with a title containing only spaces | Invalid task title is rejected |
| Task description | Create a task with a description containing special characters | Description is saved and displayed correctly |
| Task priority | Create tasks with low, medium, and high priorities | Each task displays the correct priority |
| Task due date | Create a task with a valid due date | Due date is saved and displayed correctly |
| Update task | Edit an existing task's title and description | Updated information is displayed and saved |
| Update priority | Change a task's priority | New priority is displayed correctly |
| Update due date | Modify the due date of an existing task | Updated due date persists after refresh |
| Complete task | Change a task status from pending to completed | Task status and dashboard counts update correctly |
| Reopen task | Change a completed task back to pending | Task status changes successfully |
| Delete task | Delete an existing task | Task disappears from the list and remains deleted after refresh |
| Duplicate task titles | Create two tasks with the same title | Both tasks are handled independently |
| Task persistence | Create or update a task and refresh the browser | Latest task information remains available |

## 3. Search, Filtering and Sorting

| Area | Steps | Expected result |
|---|---|---|
| Search existing task | Search using the title of an existing task | Matching task is displayed |
| Search nonexistent task | Search using a title that does not exist | No matching tasks are displayed |
| Search partial title | Enter only part of an existing task title | Matching results are displayed if partial search is supported |
| Filter by priority | Select low, medium, or high priority | Only tasks matching the selected priority are displayed |
| Filter by status | Select pending or completed status | Only tasks matching the selected status are displayed |
| Combined filters | Apply priority and status filters together | Only tasks matching both conditions are displayed |
| Clear filters | Remove all applied filters | The complete task list is displayed again |
| Empty search | Clear the search field | All tasks matching the remaining filters are displayed |

## 4. Dashboard and Progress Tracking

| Area | Steps | Expected result |
|---|---|---|
| Dashboard loading | Sign in and open the dashboard | Dashboard loads without errors |
| Total task count | Create multiple tasks | Total task count reflects the actual number of tasks |
| Pending count | Create pending tasks | Pending count increases correctly |
| Completed count | Complete an existing task | Completed count updates correctly |
| Delete task count | Delete an existing task | Total task count decreases correctly |
| Empty dashboard | Open the dashboard without creating tasks | Zero counts and appropriate empty-state information are displayed |
| Progress tracking | Complete multiple tasks and check the progress indicator | Progress reflects the actual completion status |

## 5. Calendar, Due Dates and Notifications

| Area | Steps | Expected result |
|---|---|---|
| Calendar loading | Open the calendar section | Calendar loads successfully |
| Task calendar entry | Create a task with a due date and open the calendar | Task appears on the corresponding date |
| Multiple calendar tasks | Create multiple tasks with the same due date | All applicable tasks are displayed on that date |
| Past due date | Create or view a task with a past due date | Task is handled according to the application's overdue rules |
| Notification display | Open the notifications section | Available notifications are displayed correctly |
| Empty notifications | Open notifications when no notifications exist | An appropriate empty state is displayed |

## 6. Reports and Analytics

| Area | Steps | Expected result |
|---|---|---|
| Reports loading | Open the reports section | Reports load without errors |
| Task distribution | Create tasks with different priorities and inspect the chart | Priority distribution matches the actual task data |
| Status distribution | Create pending and completed tasks and inspect the chart | Status distribution is accurate |
| Empty reports | Open reports without creating tasks | Appropriate empty-state information is displayed |
| Report consistency | Complete or delete tasks and reopen reports | Charts and statistics reflect the latest task information |

## 7. AI Assistant

| Area | Steps | Expected result |
|---|---|---|
| AI assistant loading | Open the AI assistant section | AI assistant interface loads successfully |
| Task breakdown | Submit a request to break a task into smaller subtasks | Relevant subtasks are generated |
| Daily planning | Ask the assistant to prepare a daily task plan | A relevant daily plan is generated |
| Task suggestions | Request suggestions for additional tasks | Relevant suggestions are displayed |
| Empty prompt | Submit an empty message | Empty input is handled with appropriate validation |
| Unrelated prompt | Submit an unrelated or unclear request | Assistant handles the request appropriately |
| API failure | Test the assistant when its API service is unavailable | A clear error message is displayed |
| Long prompt | Submit a lengthy but valid request | Application handles the input without crashing |

## 8. Authorization and Security

| Area | Steps | Expected result |
|---|---|---|
| User data isolation | Sign in as User A and create tasks, then sign in as User B | User B cannot access User A's tasks |
| Protected routes | Attempt to access protected pages without signing in | Access is denied or redirected to sign-in |
| Unauthorized API access | Send a request to a protected API endpoint without authentication | API returns an unauthorized response |
| Cross-user task access | Attempt to access or modify another user's task through the API | API rejects the unauthorized request |
| Invalid authentication token | Attempt an authenticated operation with an invalid or expired token | Request is rejected appropriately |
| Logout authorization | Log out and attempt to access protected API endpoints | Access is denied |
| Admin access | Sign in as a normal user and attempt to access admin-only features | Access is denied |

## 9. Interface and Error Handling

| Area | Steps | Expected result |
|---|---|---|
| Dark mode | Switch from light mode to dark mode | Interface changes to dark theme correctly |
| Light mode | Switch back to light mode | Interface returns to light theme |
| Mobile responsiveness | Open the application on a mobile-sized screen | Layout remains usable without major display issues |
| Navigation | Navigate between different application sections | Each section opens correctly |
| Backend unavailable | Stop the backend and attempt to create or update a task | UI displays an appropriate error instead of reporting false success |
| Database unavailable | Make the database unavailable and attempt an operation | Application handles the failure without crashing |
| Invalid API response | Simulate an unsuccessful API response | UI handles the error gracefully |
| Repeated submission | Click the create-task button multiple times rapidly | No unintended duplicate tasks are created |

## 10. Data Validation and Edge Cases

| Area | Steps | Expected result |
|---|---|---|
| Invalid task status | Submit a task with a status other than pending or completed through the API | API rejects the invalid status |
| Invalid priority | Submit a task with a priority other than low, medium, or high | API rejects the invalid priority |
| Long task title | Enter a very long task title | Input is handled according to the application's validation limits |
| Special characters | Enter special characters in task fields | Data is handled and displayed safely |
| Missing optional fields | Create a task without a description or due date | Task is created if these fields are optional |
| Rapid task updates | Update the same task multiple times | Latest valid update is stored correctly |
| Invalid task ID | Request a task using a nonexistent task ID | API returns an appropriate not-found response |
| Empty task list | Delete all existing tasks | Application displays the appropriate empty state |

The backend accepts task statuses `pending` and `completed`, and priorities `low`, `medium`, and `high`.

Record the actual results of each test and classify them as Pass, Fail, or Not Tested.
# Manual smoke tests

Run the backend and frontend using the root [README](../README.md). These cases cover the implemented API and UI behavior; record actual results when testing.

| Area | Steps | Expected result |
|---|---|---|
| Registration | Create an account with a name, valid email, and password of 6–72 characters | Account is created and the user is signed in |
| Duplicate registration | Register an email that already exists | Registration fails with a visible error |
| Login | Sign in with valid credentials, then try an incorrect password | Valid login opens the dashboard; invalid login shows an error |
| Session | Refresh the page while signed in; then log out and refresh | A remembered session remains signed in; a logged-out session returns to sign-in |
| Create task | Create a task with title, description, priority, and optional due date | The task appears in the list and remains after refresh |
| Validate task | Submit an empty title or invalid field | The task is not saved and a validation error is visible |
| List and filter | Search tasks, filter by priority and status | Only matching tasks are displayed |
| Update task | Edit a task's fields and save | The updated values persist after refresh |
| Complete task | Toggle a task between `pending` and `completed` | Status and dashboard counts update and persist |
| Delete task | Delete a task | It disappears from the UI and remains deleted after refresh |
| Authorization | Sign in as a second user | Each user sees only their own tasks |
| API unavailable | Stop the backend and attempt an operation | The UI displays an error instead of silently reporting success |

The backend accepts task statuses `pending` and `completed`, and priorities `low`, `medium`, and `high`.
