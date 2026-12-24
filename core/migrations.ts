/**
 * Each entry moves the database one version forward. Never edit one that has
 * shipped: add another. The app backs up the file before running new ones.
 */
const V1 = `
CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);

CREATE TABLE categories (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT NOT NULL DEFAULT '',
  color TEXT NOT NULL, motif TEXT NOT NULL, position INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE collections (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', position INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE covers (id TEXT PRIMARY KEY, mime TEXT NOT NULL, data BLOB NOT NULL);

CREATE TABLE books (
  id TEXT PRIMARY KEY, title TEXT NOT NULL, subtitle TEXT NOT NULL DEFAULT '', author TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '', genre TEXT NOT NULL DEFAULT '', isbn TEXT NOT NULL DEFAULT '',
  publisher TEXT NOT NULL DEFAULT '', year INTEGER, total_pages INTEGER, current_page INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'want' CHECK (status IN ('want', 'reading', 'paused', 'finished', 'set_aside')),
  rating REAL, cover_id TEXT REFERENCES covers (id) ON DELETE SET NULL, cover_color TEXT, cover_motif TEXT,
  link TEXT NOT NULL DEFAULT '', position INTEGER NOT NULL DEFAULT 0, added_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE book_categories (
  book_id TEXT NOT NULL REFERENCES books (id) ON DELETE CASCADE,
  category_id TEXT NOT NULL REFERENCES categories (id) ON DELETE CASCADE,
  PRIMARY KEY (book_id, category_id)
) WITHOUT ROWID;
CREATE TABLE book_collections (
  book_id TEXT NOT NULL REFERENCES books (id) ON DELETE CASCADE,
  collection_id TEXT NOT NULL REFERENCES collections (id) ON DELETE CASCADE,
  position INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (book_id, collection_id)
) WITHOUT ROWID;
CREATE TABLE readings (
  id TEXT PRIMARY KEY, book_id TEXT NOT NULL REFERENCES books (id) ON DELETE CASCADE,
  started_on TEXT, finished_on TEXT, created_at TEXT NOT NULL
);
CREATE INDEX readings_book ON readings (book_id, created_at);

CREATE TABLE sessions (
  id TEXT PRIMARY KEY, book_id TEXT REFERENCES books (id) ON DELETE SET NULL, date TEXT NOT NULL,
  start_minute INTEGER, minutes INTEGER NOT NULL, from_page INTEGER, to_page INTEGER,
  remark TEXT NOT NULL DEFAULT '', planned_key TEXT, created_at TEXT NOT NULL
);
CREATE INDEX sessions_date ON sessions (date);
CREATE TABLE progress_log (
  id TEXT PRIMARY KEY, book_id TEXT REFERENCES books (id) ON DELETE SET NULL,
  session_id TEXT REFERENCES sessions (id) ON DELETE CASCADE,
  date TEXT NOT NULL, from_page INTEGER NOT NULL, to_page INTEGER NOT NULL, created_at TEXT NOT NULL
);
CREATE INDEX progress_date ON progress_log (date);

CREATE TABLE schedules (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, starts_on TEXT NOT NULL, ends_on TEXT, created_at TEXT NOT NULL
);
CREATE TABLE slots (
  id TEXT PRIMARY KEY, schedule_id TEXT NOT NULL REFERENCES schedules (id) ON DELETE CASCADE,
  weekday INTEGER NOT NULL CHECK (weekday BETWEEN 0 AND 6), start_minute INTEGER NOT NULL, minutes INTEGER NOT NULL,
  label TEXT NOT NULL DEFAULT '', valid_from TEXT, valid_to TEXT
);
CREATE TABLE slot_changes (
  id TEXT PRIMARY KEY, slot_id TEXT NOT NULL REFERENCES slots (id) ON DELETE CASCADE, date TEXT NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('skip', 'move')), new_date TEXT, new_start INTEGER, new_minutes INTEGER,
  UNIQUE (slot_id, date)
);
CREATE TABLE extra_slots (
  id TEXT PRIMARY KEY, date TEXT NOT NULL, start_minute INTEGER NOT NULL, minutes INTEGER NOT NULL, label TEXT NOT NULL DEFAULT ''
);
CREATE TABLE pauses (id TEXT PRIMARY KEY, from_date TEXT NOT NULL, to_date TEXT, reason TEXT NOT NULL DEFAULT '');
CREATE TABLE goals (
  id TEXT PRIMARY KEY, metric TEXT NOT NULL CHECK (metric IN ('sessions', 'minutes', 'pages', 'books')),
  period TEXT NOT NULL CHECK (period IN ('week', 'month', 'year')), target INTEGER NOT NULL, position INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE templates (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, purpose TEXT NOT NULL CHECK (purpose IN ('reading', 'review', 'other')),
  prompts TEXT NOT NULL, position INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE notes (
  id TEXT PRIMARY KEY, kind TEXT NOT NULL CHECK (kind IN ('reading', 'free', 'review')),
  book_id TEXT REFERENCES books (id) ON DELETE SET NULL, template_id TEXT, title TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL DEFAULT '', answers TEXT NOT NULL DEFAULT '[]', ratings TEXT NOT NULL DEFAULT '{}',
  from_page INTEGER, to_page INTEGER, pinned INTEGER NOT NULL DEFAULT 0, date TEXT NOT NULL,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE INDEX notes_book ON notes (book_id);
CREATE TABLE ideas (
  id TEXT PRIMARY KEY, kind TEXT NOT NULL CHECK (kind IN ('idea', 'question', 'quote')), text TEXT NOT NULL,
  detail TEXT NOT NULL DEFAULT '', book_id TEXT REFERENCES books (id) ON DELETE SET NULL,
  note_id TEXT REFERENCES notes (id) ON DELETE SET NULL, slot TEXT, page INTEGER,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'exploring', 'settled')),
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL, UNIQUE (note_id, slot)
);
CREATE INDEX ideas_book ON ideas (book_id);
CREATE TABLE links (
  id TEXT PRIMARY KEY, from_type TEXT NOT NULL CHECK (from_type IN ('book', 'note', 'idea')), from_id TEXT NOT NULL,
  to_type TEXT NOT NULL CHECK (to_type IN ('book', 'note', 'idea')), to_id TEXT NOT NULL,
  relation TEXT NOT NULL DEFAULT 'relates', why TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL
);
CREATE INDEX links_from ON links (from_type, from_id);
CREATE INDEX links_to ON links (to_type, to_id);
CREATE TABLE topics (id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE COLLATE NOCASE);
CREATE TABLE topic_items (
  topic_id TEXT NOT NULL REFERENCES topics (id) ON DELETE CASCADE, item_type TEXT NOT NULL, item_id TEXT NOT NULL,
  PRIMARY KEY (topic_id, item_type, item_id)
) WITHOUT ROWID;
CREATE INDEX topic_items_item ON topic_items (item_type, item_id);
CREATE TABLE trash (id TEXT PRIMARY KEY, type TEXT NOT NULL, label TEXT NOT NULL, payload TEXT NOT NULL, deleted_at TEXT NOT NULL);

CREATE VIRTUAL TABLE search USING fts5 (type UNINDEXED, id UNINDEXED, title, body, tokenize = 'unicode61 remove_diacritics 2');

CREATE TRIGGER books_ai AFTER INSERT ON books BEGIN
  INSERT INTO search (type, id, title, body)
  VALUES ('book', new.id, new.title || ' ' || new.subtitle, new.author || ' ' || new.genre || ' ' || new.description);
END;
CREATE TRIGGER books_au AFTER UPDATE OF title, subtitle, author, genre, description ON books BEGIN
  DELETE FROM search WHERE type = 'book' AND id = old.id;
  INSERT INTO search (type, id, title, body)
  VALUES ('book', new.id, new.title || ' ' || new.subtitle, new.author || ' ' || new.genre || ' ' || new.description);
END;
CREATE TRIGGER books_ad AFTER DELETE ON books BEGIN
  DELETE FROM search WHERE type = 'book' AND id = old.id;
END;
CREATE TRIGGER notes_ai AFTER INSERT ON notes BEGIN
  INSERT INTO search (type, id, title, body) VALUES ('note', new.id, new.title, new.body || ' ' ||
    coalesce((SELECT group_concat(v.value, ' ') FROM json_each(new.answers) a, json_each(a.value, '$.values') v), ''));
END;
CREATE TRIGGER notes_au AFTER UPDATE OF title, body, answers ON notes BEGIN
  DELETE FROM search WHERE type = 'note' AND id = old.id;
  INSERT INTO search (type, id, title, body) VALUES ('note', new.id, new.title, new.body || ' ' ||
    coalesce((SELECT group_concat(v.value, ' ') FROM json_each(new.answers) a, json_each(a.value, '$.values') v), ''));
END;
CREATE TRIGGER notes_ad AFTER DELETE ON notes BEGIN
  DELETE FROM search WHERE type = 'note' AND id = old.id;
END;
CREATE TRIGGER ideas_ai AFTER INSERT ON ideas BEGIN
  INSERT INTO search (type, id, title, body) VALUES ('idea', new.id, new.text, new.detail);
END;
CREATE TRIGGER ideas_au AFTER UPDATE OF text, detail ON ideas BEGIN
  DELETE FROM search WHERE type = 'idea' AND id = old.id;
  INSERT INTO search (type, id, title, body) VALUES ('idea', new.id, new.text, new.detail);
END;
CREATE TRIGGER ideas_ad AFTER DELETE ON ideas BEGIN
  DELETE FROM search WHERE type = 'idea' AND id = old.id;
END;
`;

/** The journey: questions on the categories, and answers that keep their dates. */
const V2 = `
ALTER TABLE categories ADD COLUMN question TEXT NOT NULL DEFAULT '';
ALTER TABLE categories ADD COLUMN connection TEXT NOT NULL DEFAULT '';
ALTER TABLE categories ADD COLUMN figure TEXT NOT NULL DEFAULT '';
CREATE TABLE field_answers (
  id TEXT PRIMARY KEY, field TEXT NOT NULL, question TEXT NOT NULL, text TEXT NOT NULL, date TEXT NOT NULL,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL, UNIQUE (field, date)
);
`;

/** A notebook for each field: a page or a thought can be put in one, also without a book. */
const V3 = `
ALTER TABLE notes ADD COLUMN category_id TEXT REFERENCES categories (id) ON DELETE SET NULL;
ALTER TABLE ideas ADD COLUMN category_id TEXT REFERENCES categories (id) ON DELETE SET NULL;
`;

export const MIGRATIONS = [V1, V2, V3];
