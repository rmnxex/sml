CREATE TABLE inquiries (
  id TEXT PRIMARY KEY NOT NULL,
  visitor_id TEXT NOT NULL,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  company TEXT NOT NULL,
  service TEXT NOT NULL CHECK (service IN ('migas', 'umum', 'jaminan', 'konstruksi', 'lainnya')),
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'baru' CHECK (status IN ('baru', 'diproses', 'selesai')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX inquiries_visitor_time ON inquiries (visitor_id, created_at);
--> statement-breakpoint
CREATE INDEX inquiries_admin_order ON inquiries (created_at DESC, id DESC);
