-- One row for each framed print. Times are milliseconds since 1970, and amounts are in paise.
CREATE TABLE IF NOT EXISTS orders (
  number TEXT PRIMARY KEY,
  size TEXT NOT NULL,
  amount INTEGER NOT NULL,
  currency TEXT NOT NULL DEFAULT 'INR',
  state TEXT NOT NULL DEFAULT 'unpaid' CHECK (state IN ('unpaid', 'paid', 'printing', 'sent', 'delivered', 'refunded')),
  razorpay_order TEXT UNIQUE,
  payment TEXT,

  -- Everything about the person. The daily clean-up empties these.
  name TEXT, phone TEXT, email TEXT, line1 TEXT, line2 TEXT, city TEXT, region TEXT, pin TEXT, poster TEXT,

  created INTEGER NOT NULL,
  paid INTEGER, printing INTEGER, sent INTEGER, delivered INTEGER, refunded INTEGER, erased INTEGER,

  -- Something a person should look at, and the last one they said they had dealt with.
  problem TEXT, settled TEXT
);
CREATE INDEX IF NOT EXISTS orders_by_state ON orders (state, created);
CREATE INDEX IF NOT EXISTS orders_by_payment ON orders (payment);
CREATE INDEX IF NOT EXISTS orders_to_erase ON orders (state) WHERE erased IS NULL;

-- When the daily clean-up last finished.
CREATE TABLE IF NOT EXISTS cleanup (id INTEGER PRIMARY KEY CHECK (id = 1), at INTEGER NOT NULL);
