# Comprehensive Sync & Performance Fixes

This plan addresses the six problems you identified across the VERDE OS platform, ensuring data consistency, proper permissions loading, and smoother performance.

## Proposed Changes

### 1. Fix Project Data Sync (Problem 1)
**Issue:** The Projects page shows 0 active projects, and the KPI labels (On Hold, Cancelled) don't match the actual data statuses (Active, At Risk, Completed).
**Fix:** 
- Update pp/projects/script.js to correctly count projects by their actual statuses (Active, At Risk, Completed).
- Update the KPI labels dynamically to match these actual statuses.

### 2. Fix Leave Requests Rendering & Permissions (Problem 2 & 4)
**Issue:** The Leave section is blank, even though the dashboard shows pending leaves. The issue is a mix of a malformed HTML table and a race condition where your SuperAdmin permissions aren't loaded in time for the table render.
**Fix:**
- Fix the duplicate <td> tags in pp/team/script.js that break the table structure.
- Wrap the initial data rendering in 	eam/script.js in a listener or retry mechanism so it waits for VERDE_PERMISSIONS to be fully loaded by Firebase before deciding if you are an admin.

### 3. Restore Attendance Action Buttons (Problem 3)
**Issue:** The "Edit" and "Delete" buttons in the Attendance tab are missing.
**Fix:**
- Similar to the leave requests, this is caused by the isAdmin check running before permissions are fully loaded. The same fix applied above will solve this.

### 4. Improve Page Load Speed (Problem 5)
**Issue:** Pages feel sluggish and take time to load.
**Fix:**
- Review pp/assets/js/navigation.js and remove or drastically reduce any artificial setTimeout delays used for animations or mock latency during page transitions.
- Ensure data is fetched aggressively from localStorage without unnecessary asynchronous delays.

### 5. Synchronize Mission Control (Problem 6)
**Issue:** The dashboard is out of sync with the underlying modules.
**Fix:**
- Update pp/dashboard/script.js to ensure it dynamically recalculates totals (like Active Projects, Overdue Tasks, Pending Leaves) directly from the centralized VERDE_SERVICES or localStorage on load, rather than relying on stale cached data.

## Verification Plan
1. **Projects:** Navigate to Projects and confirm the KPI cards reflect the actual 8 projects.
2. **Team / Leave:** Navigate to Team -> Leave and verify the table renders and shows the 2 pending/approved requests.
3. **Team / Attendance:** Verify the "Edit/Delete" action buttons are visible for your admin account.
4. **Performance:** Click between Dashboard, My Work, and Projects to ensure near-instant page loads.
5. **Dashboard:** Verify the Mission Control numbers perfectly match the individual modules.

