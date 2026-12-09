const path = require('path');
const fs = require('fs');
const express = require('express');
const session = require('express-session');
const dotenv = require('dotenv');
dotenv.config();

const { getPool } = require('./config/db');

async function ensureHelperProcedures() {
    try {
        const pool = await getPool();
        const sqlPath = path.join(__dirname, 'Team_78.sql');
        if (!fs.existsSync(sqlPath)) return;
        const raw = fs.readFileSync(sqlPath, 'utf8');
        const batches = raw
            .split(/^\s*GO\s*$/gim)
            .map(b => b.trim())
            .filter(b => b && !/^(?:--[^\r\n]*\r?\n\s*)*USE\s+/i.test(b));
        for (const batch of batches) {
            await pool.request().batch(batch);
        }
        console.log('   Helper procedures & views synced from Team_78.sql');
    } catch (err) {
        console.warn('   [Startup SQL Sync Notice]:', err.message);
    }
}

const authRoutes = require('./routes/auth');
const adminRoutes = require('./routes/admin');
const partnerRoutes = require('./routes/partner');
const riderRoutes = require('./routes/rider');
const customerRoutes = require('./routes/customer');

const app = express();
const PORT = parseInt(process.env.PORT || '3000', 10);

app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));

app.use(session({
    secret: process.env.SESSION_SECRET || 'guc_db1_ms3_secret_key',
    resave: false,
    saveUninitialized: false,
    cookie: {
        httpOnly: true,
        sameSite: 'lax',
        maxAge: 1000 * 60 * 60 * 8 // 8 hours
    }
}));

// Static frontend
app.use(express.static(path.join(__dirname, 'public')));

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/partner', partnerRoutes);
app.use('/api/rider', riderRoutes);
app.use('/api/customer', customerRoutes);
app.use('/api/interactive', require('./routes/interactive'));

// Health endpoint
app.get('/api/health', async (req, res) => {
    try {
        const pool = await getPool();
        await pool.request().query('SELECT 1 AS ok');
        res.json({ ok: true, db: 'connected' });
    } catch (err) {
        res.status(503).json({ ok: false, db: 'disconnected', message: 'Database connection is unavailable.' });
    }
});

// Fallback to SPA index.html
app.get('*', (req, res) => {
    if (req.path.startsWith('/api/')) {
        return res.status(404).json({ ok: false, message: 'API endpoint not found.' });
    }
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, async () => {
    console.log(`\n🚀 YallaDrop Marketplace running at http://localhost:${PORT}`);
    console.log(`   Database: ${process.env.DB_DATABASE || 'LocalDeliveryMarketplace_Team_78'}\n`);
    await ensureHelperProcedures();
});
