# School Management System — Project Rules

## 1. Project Purpose

This document defines the permanent development rules, architecture conventions, business rules, security requirements, and coding standards for the School Management System.

All developers and AI coding assistants working on this project must follow these rules unless a newer project-level decision explicitly overrides them.

---

## 2. Core Principles

- Keep the system secure, maintainable, scalable, and easy to understand.
- Do not introduce unnecessary dependencies or architecture changes.
- Reuse existing components, utilities, services, and database patterns before creating new ones.
- Do not duplicate business logic between frontend and backend.
- Business rules must be enforced on the backend. Frontend validation is only for user experience.
- Never trust client-provided permissions, roles, prices, IDs, or sensitive values.
- Avoid breaking existing functionality when adding new features.
- Prefer small, focused changes over unnecessary rewrites.
- Keep naming and folder conventions consistent with the existing project.

---

## 3. Main User Roles

The system may contain the following roles:

- Super Admin
- School Admin
- Principal
- Teacher
- Accountant
- Librarian
- Receptionist
- Student
- Parent/Guardian
- Staff

Every protected feature must define which roles can access it.

Role checks must be enforced server-side.

---

## 4. Authentication & Authorization

- Authentication must be handled centrally.
- Passwords must never be stored in plain text.
- Sessions/tokens must be securely managed.
- Authorization must be checked for every protected API/action.
- Users must only access data belonging to their permitted school, branch, class, section, or account.
- Never rely only on hidden buttons or frontend route protection.
- Sensitive operations should require additional authorization where appropriate.
- Logout must invalidate the appropriate session/token.
- Never expose passwords, secrets, private tokens, or internal credentials in API responses or logs.

---

## 5. Multi-School / Tenant Isolation

If the system supports multiple schools:

- Every school-owned record must be associated with the correct school/tenant.
- Queries must always enforce tenant isolation.
- A user from School A must never be able to read or modify School B data.
- Never accept a school ID from the client without validating that the authenticated user has access to it.
- Admin-level cross-school access must be explicit and controlled.

---

## 6. Student Management

Student records should support, where applicable:

- Student profile
- Admission number
- Date of birth
- Gender
- Contact information
- Address
- Parent/guardian information
- Class
- Section
- Academic session
- Admission status
- Enrollment history
- Documents
- Emergency contact
- Medical/emergency information where legally appropriate

Student deletion should be avoided when historical records are required. Prefer archival/deactivation where appropriate.

---

## 7. Teacher & Staff Management

Staff records should support:

- Personal information
- Employee ID
- Role/designation
- Department
- Contact information
- Joining date
- Employment status
- Assigned classes/subjects
- Documents
- Attendance
- Leave records

Access to staff-sensitive information must be restricted by role.

---

## 8. Classes, Sections & Subjects

The academic structure should maintain clear relationships between:

School → Academic Session → Class → Section → Subject → Teacher

Do not create duplicate class, section, or subject records when an existing record can be reused.

Assignments should validate that:

- The class exists.
- The section belongs to the class.
- The subject is valid for the class.
- The teacher is active and eligible for the assignment.

---

## 9. Attendance

Attendance functionality should:

- Record attendance against the correct student, class, section, and date.
- Prevent accidental duplicate attendance records.
- Track attendance status consistently.
- Restrict editing based on permissions.
- Maintain an audit trail for important attendance changes.
- Prevent unauthorized modification of historical attendance.

---

## 10. Exams & Results

Exam/result functionality should maintain:

- Exam
- Academic session
- Class/section
- Subject
- Student
- Marks
- Maximum marks
- Grade
- Result status

Validation must ensure:

- Marks cannot exceed the configured maximum.
- Marks cannot be negative.
- Students cannot receive results for unrelated classes/subjects.
- Result changes are authorized.
- Published results should not be silently overwritten.

---

## 11. Fees & Payments

Financial data requires strict validation and authorization.

Rules:

- Never trust payment amounts received from the frontend.
- Calculate payable amounts on the backend.
- Maintain payment history.
- Use unique transaction/reference IDs where applicable.
- Do not delete financial transactions without a controlled process.
- Prefer refunds/reversals or adjustment records instead of destructive deletion.
- Protect invoices, receipts, and payment information from unauthorized access.
- Store monetary values using an appropriate precise numeric/decimal representation.

---

## 12. Timetable

Timetable entries should validate:

- Teacher availability
- Room availability, if applicable
- Class/section
- Subject
- Day/time
- Academic session

Prevent conflicting timetable assignments unless the business rules explicitly allow them.

---

## 13. Notifications

Notifications may include:

- Attendance alerts
- Fee reminders
- Exam/result notifications
- Announcements
- Homework
- School events
- Parent/student communication

Notifications should not expose private information to unintended recipients.

Before sending bulk notifications, verify the recipient list and message context.

---

## 14. Library

Library functionality should maintain:

- Book catalog
- ISBN/reference
- Copies
- Availability
- Student/staff borrower
- Issue date
- Due date
- Return date
- Fine/penalty where applicable

Inventory counts must remain consistent with issue/return operations.

---

## 15. File Uploads

For uploaded documents:

- Validate file type.
- Validate file size.
- Generate safe filenames.
- Never trust the original filename.
- Do not execute uploaded files.
- Store files outside publicly accessible paths when they contain sensitive data.
- Authorize every file download.
- Do not expose private document URLs without access control.

---

## 16. Database Rules

- Use migrations for schema changes.
- Never manually modify production schema without a controlled migration.
- Add indexes for frequently queried fields where justified.
- Add unique constraints for data that must be unique.
- Use foreign keys/relations where appropriate.
- Use transactions for multi-step operations that must succeed or fail together.
- Avoid N+1 queries.
- Do not store derived data when it can be safely calculated unless performance requirements justify it.
- Use soft deletion/archive when historical records must be preserved.
- Database credentials must come from environment variables.

---

## 17. API Rules

Every API should:

- Validate input.
- Authenticate the request when required.
- Authorize the requested action.
- Validate resource ownership/tenant access.
- Return consistent status codes.
- Return safe error messages.
- Avoid exposing internal stack traces in production.
- Avoid leaking database structure or sensitive implementation details.

Use pagination for large collections.

Use filtering, sorting, and search carefully and validate query parameters.

---

## 18. Frontend Rules

- Keep UI components reusable.
- Follow the existing design system.
- Maintain responsive layouts.
- Handle loading, empty, success, and error states.
- Validate forms on the client for usability.
- Never use frontend validation as the only security mechanism.
- Do not expose secrets in frontend environment variables.
- Avoid unnecessary API calls.
- Provide clear feedback after create/update/delete operations.
- Prevent duplicate submissions where possible.
- Keep accessibility in mind.

---

## 19. UI/UX Standards

Every page should maintain:

- Consistent spacing
- Clear typography hierarchy
- Consistent buttons and form controls
- Responsive behavior
- Clear navigation
- Useful empty states
- Useful error states
- Proper loading states
- Keyboard accessibility where practical
- Mobile usability

Do not introduce arbitrary colors, spacing, or component styles when an existing design token/component already exists.

---

## 20. Validation

Validation must exist at the appropriate layers:

1. Frontend — user experience
2. API/backend — security and business rules
3. Database — data integrity

Important business rules must always be enforced on the backend.

---

## 21. Error Handling

Errors should be:

- Predictable
- User-friendly on the frontend
- Detailed enough for developers in server logs
- Free from sensitive information

Do not expose:

- Passwords
- Tokens
- API keys
- Database credentials
- Internal stack traces
- Sensitive personal data

---

## 22. Logging & Audit

Log important system events such as:

- Authentication events
- Permission changes
- Financial operations
- Important record updates
- Administrative actions
- Security-related events

Audit logs should identify the actor, action, target, timestamp, and relevant context where appropriate.

Never log passwords, tokens, or sensitive secrets.

---

## 23. Environment Variables & Secrets

- Keep secrets in environment variables or a secure secret manager.
- Never commit `.env` files containing real credentials.
- Never hard-code API keys, database passwords, JWT secrets, or private credentials.
- Maintain an `.env.example` containing variable names but not real secrets.
- Use separate credentials/environments for development, staging, and production where possible.

---

## 24. Testing

Before considering a feature complete:

- Test the main happy path.
- Test invalid input.
- Test unauthorized access.
- Test role restrictions.
- Test empty states.
- Test duplicate submissions.
- Test edge cases.
- Test mobile/responsive behavior when relevant.
- Test affected existing functionality after significant changes.

For critical modules such as authentication, fees, permissions, attendance, and results, prioritize automated tests where practical.

---

## 25. Performance

- Avoid unnecessary database queries.
- Paginate large datasets.
- Optimize expensive queries.
- Avoid loading large datasets into the browser unnecessarily.
- Compress/optimize large assets.
- Lazy-load expensive frontend resources where appropriate.
- Measure before applying complex optimizations.

---

## 26. Security Checklist

Before production deployment:

- Authentication works correctly.
- Authorization is enforced server-side.
- Tenant isolation is verified.
- Input validation is enabled.
- SQL/ORM injection risks are addressed.
- XSS risks are addressed.
- CSRF protection is handled where applicable.
- Rate limiting is considered for sensitive endpoints.
- File uploads are restricted.
- Secrets are not exposed.
- Production error responses do not leak internals.
- HTTPS is enabled.
- Database backups are configured.
- Sensitive data access is audited where required.

---

## 27. Git & Code Changes

- Keep commits focused.
- Use meaningful commit messages.
- Do not commit generated secrets or sensitive files.
- Avoid unrelated changes in feature branches.
- Do not rewrite working architecture without a clear reason.
- Review affected modules before changing shared components.
- Update documentation when behavior or architecture changes.

---

## 28. Deployment

Before deployment:

1. Run migrations safely.
2. Verify environment variables.
3. Build frontend/backend successfully.
4. Run relevant tests.
5. Verify database connectivity.
6. Verify authentication.
7. Verify critical user flows.
8. Check production logs after deployment.
9. Verify the deployed frontend is connected to the correct backend.
10. Confirm no development credentials/configuration are being used.

Never run destructive production database commands without explicit approval and a recovery plan.

---

## 29. AI Coding Assistant Rules

When an AI assistant works on this project:

- First inspect the existing code before proposing changes.
- Reuse existing architecture and components.
- Do not invent APIs, database models, environment variables, or business rules without evidence.
- Do not make unrelated refactors.
- Preserve existing functionality.
- Ask for clarification only when a required business decision is genuinely ambiguous.
- State assumptions when implementation requires them.
- Update migrations when changing database schema.
- Update affected frontend/backend code together when an API contract changes.
- Check authorization whenever adding a new endpoint or action.
- Never remove existing functionality just to simplify implementation.
- Do not use placeholder production credentials or fake integrations.
- Do not claim a feature is tested if it was not actually tested.
- Clearly report what was changed and what remains unverified.

---

## 30. Definition of Done

A feature is considered complete only when:

- Frontend implementation is complete.
- Backend/API implementation is complete.
- Database changes are migrated where required.
- Authentication/authorization is verified.
- Validation is implemented.
- Error/loading/empty states are handled.
- Relevant tests have been performed.
- Existing affected functionality still works.
- Documentation is updated when necessary.
- Production configuration is ready.
- Deployment status is explicitly verified.

---

## 31. Change Management

For major changes, document:

- What changed
- Why it changed
- Affected modules
- Database changes
- API changes
- Frontend changes
- Migration/deployment requirements
- Testing performed
- Known limitations

This file should be updated whenever permanent project-level rules change.
