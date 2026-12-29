-- Records with history are deactivated, never deleted (architecture 3.3).
-- Locations use is_active; memberships use status = 'DISABLED'.
REVOKE DELETE ON "locations", "memberships" FROM clinic_app;
