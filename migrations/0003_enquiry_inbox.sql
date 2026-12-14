-- Enquiry inbox (template 1.3): each contact-button tap can be marked handled and given a note.
ALTER TABLE enquiries ADD COLUMN status TEXT NOT NULL DEFAULT 'new'; -- new | done
ALTER TABLE enquiries ADD COLUMN note TEXT NOT NULL DEFAULT '';
ALTER TABLE enquiries ADD COLUMN lang TEXT NOT NULL DEFAULT '';     -- page language: en | ms
CREATE INDEX idx_enquiries_status ON enquiries(status, created_at);
-- Taps from before the inbox existed are history, not new work, except the last week's.
UPDATE enquiries SET status = 'done' WHERE created_at < datetime('now', '-7 days');
