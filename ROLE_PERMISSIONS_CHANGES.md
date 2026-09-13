# Roles and permissions fixes

## Behavior

- New custom roles sign in to `/workspace`. Staff can open shared administrative pages permitted by the authenticated permissions endpoint. Student and parent accounts remain confined to their own portals.
- Navigation and settings tabs filter against current permissions. The backend remains the authority for each API action. Student/staff directory create/edit/delete controls also respect the relevant permission.
- Staff profile editing does not implicitly authorize role assignment. Role changes require settings and role-management edit access; non-super-admin users cannot assign Super Admin or grant a role with permissions beyond their own.
- Role creation and permission updates cannot grant access beyond the editor's permissions. Reporting hierarchy cycles are rejected.
- The permission matrix disables unused actions and explains dependencies on other module permissions. Dependencies are not automatically enabled: granting a child capability requires its displayed prerequisite as well.
- Unsaved permission drafts survive query refreshes. Existing version numbers detect concurrent edits. Save All uses one database transaction, including audit records, so a failure rolls back the entire batch. Only changed permission rows are submitted.
- Role details can be edited. Unassigned custom roles can be deleted with confirmation. Assigned users are paginated and use the existing campus-scoped user-list permissions. Staff role assignment remains in Staff → Edit profile.
- Reporting hierarchy is labeled as a reference, not an automated approval/escalation workflow. My Fees and My Attendance descriptions now match the existing API permission requirements.

## API and deployment

- New authenticated `GET /api/auth/permissions` returns the caller's current role and permission rows.
- New `PATCH /api/roles/permissions/batch` requires settings and role-management edit permission and an expected version per role.
- Role responses include permission version, supported actions, and dependency metadata.
- No schema migration or new environment variables are required. Deploy backend and frontend together (backend first) because the frontend uses the new endpoints.
- No production permissions or school records were modified during implementation.

## Verification

- Backend regression tests: `node --test tests/roles.test.js` from `backend`.
- Frontend access-policy tests: `node --test tests/access.test.cjs` from `frontend`.
- TypeScript: `node node_modules/typescript/bin/tsc --noEmit` from `frontend`.
- These isolated tests do not use the live database. Authenticated production walkthrough still requires an authorized session and deployment of these changes.
- Verification completed: 9 backend tests, 5 frontend access tests, TypeScript, focused lint, and the production build (59 pages). The build needed network access to download the existing Google Fonts.
