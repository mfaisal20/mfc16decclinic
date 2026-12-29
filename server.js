const fs = require('node:fs');
const path = require('node:path');

if (fs.existsSync(path.join(__dirname, '.env'))) {
  process.loadEnvFile(path.join(__dirname, '.env'));
}

const express = require('express');
const session = require('express-session');
const PgSession = require('connect-pg-simple')(session);
const bcrypt = require('bcryptjs');
const bookingRouter = require('./routes/booking');
const authRouter = require('./routes/auth');
const adminRouter = require('./routes/admin');
const appointmentService = require('./services/appointmentService');
const { pool, initializeDatabase } = require('./data/db');

const app = express();
const port = process.env.PORT || 3000;

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.use(express.urlencoded({ extended: false }));

const databaseReady = initializeDatabase();

const adminEmail = process.env.ADMIN_EMAIL || 'admin@lakeside.local';
const adminPassword = process.env.ADMIN_PASSWORD || 'Admin@123456';
const adminReady = databaseReady.then(async () => {
  if (!(await appointmentService.findUserByEmail(adminEmail))) {
    await appointmentService.createUser({
      name: 'Lakeside Admin',
      email: adminEmail,
      passwordHash: bcrypt.hashSync(adminPassword, 12),
      role: 'admin',
    });
  }
});

app.use(async (req, res, next) => {
  try {
    await adminReady;
    next();
  } catch (error) {
    console.error('Database initialization failed:', error.message);
    res.status(500).send('DATABASE_URL is missing or the database could not be initialized.');
  }
});

app.use(session({
  secret: process.env.SESSION_SECRET || 'lakeside-local-session-secret-change-in-production',
  store: new PgSession({
    pool,
    tableName: 'session',
    createTableIfMissing: false,
  }),
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: 'lax',
  },
}));
app.use((req, res, next) => {
  res.locals.currentUser = req.session.user || null;
  next();
});
app.use(express.static(path.join(__dirname, 'public')));
app.use(bookingRouter);
app.use(authRouter);
app.use(adminRouter);

app.get('/', (req, res) => {
  res.render('index', {
    pageTitle: 'Lakeside Medical Clinic | Al Ain',
    clinicName: 'Lakeside Medical Clinic',
  });
});

if (require.main === module) {
  adminReady.then(() => {
    app.listen(port, () => {
      console.log(`Lakeside Medical Clinic is listening on http://localhost:${port}`);
    });
  }).catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}

module.exports = app;
