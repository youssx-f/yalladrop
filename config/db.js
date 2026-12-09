const dotenv = require('dotenv');
dotenv.config();

const useWindowsAuth = String(process.env.DB_USE_WINDOWS_AUTH || 'false').toLowerCase() === 'true';
const sql = useWindowsAuth ? require('mssql/msnodesqlv8') : require('mssql');

const DEFAULT_DB = 'LocalDeliveryMarketplace_Team_78';

function buildConfig(overrideDb) {
    const database = overrideDb || process.env.DB_DATABASE || DEFAULT_DB;
    if (useWindowsAuth) {
        const baseServer = process.env.DB_SERVER || 'localhost';
        const server = process.env.DB_INSTANCE
            ? `${baseServer}\\${process.env.DB_INSTANCE}`
            : baseServer;
        const driver = process.env.DB_DRIVER || 'ODBC Driver 18 for SQL Server';
        // Using lpc: (Shared Memory) for local named instances avoids 60s UDP 1434 timeouts when SQLBrowser is stopped
        const isLocal = /^(localhost|\.|127\.0\.0\.1|\(local\))$/i.test(baseServer);
        const serverSpec = isLocal && process.env.DB_INSTANCE && !baseServer.startsWith('lpc:')
            ? `lpc:${server}`
            : server;
        return {
            connectionString: `Driver={${driver}};Server=${serverSpec};Database=${database};Trusted_Connection=yes;TrustServerCertificate=yes;`
        };
    }
    return {
        server: process.env.DB_SERVER || 'localhost',
        port: parseInt(process.env.DB_PORT || '1433', 10),
        database,
        user: process.env.DB_USER || 'sa',
        password: process.env.DB_PASSWORD || '',
        options: {
            encrypt: String(process.env.DB_ENCRYPT || 'false').toLowerCase() === 'true',
            trustServerCertificate: String(process.env.DB_TRUST_SERVER_CERT || 'true').toLowerCase() === 'true',
            enableArithAbort: true
        },
        pool: {
            max: 15,
            min: 0,
            idleTimeoutMillis: 30000
        }
    };
}

let poolPromise = null;

async function connectWithFallback() {
    const primaryDb = process.env.DB_DATABASE || DEFAULT_DB;
    const candidates = [...new Set([primaryDb, 'LocalDeliveryMarketplace_Team_00', 'LocalDeliveryMarketplace_Team_78'])];
    let firstErr = null;

    for (const candidateDb of candidates) {
        try {
            const pool = await new sql.ConnectionPool(buildConfig(candidateDb)).connect();
            console.log(`[DB] Connected to SQL Server database: ${candidateDb}`);
            return pool;
        } catch (err) {
            if (!firstErr) firstErr = err;
        }
    }

    // Fallback: if lpc: (Shared Memory) is disabled on this machine, retry via standard server\\instance
    if (useWindowsAuth) {
        const rawServer = process.env.DB_INSTANCE
            ? `${process.env.DB_SERVER || 'localhost'}\\${process.env.DB_INSTANCE}`
            : (process.env.DB_SERVER || 'localhost');
        const driver = process.env.DB_DRIVER || 'ODBC Driver 18 for SQL Server';
        for (const candidateDb of candidates) {
            try {
                const pool = await new sql.ConnectionPool({
                    connectionString: `Driver={${driver}};Server=${rawServer};Database=${candidateDb};Trusted_Connection=yes;TrustServerCertificate=yes;`
                }).connect();
                console.log(`[DB] Connected to SQL Server database: ${candidateDb}`);
                return pool;
            } catch (_) {}
        }
    }
    throw firstErr;
}

async function getPool() {
    if (!poolPromise) {
        poolPromise = connectWithFallback().catch(err => {
            poolPromise = null;
            throw err;
        });
    }
    return poolPromise;
}

function formatSqlTime(val) {
    if (!val) return '';
    if (typeof val === 'string') return val.slice(0, 5);
    if (val instanceof Date) {
        const hh = String(val.getUTCHours()).padStart(2, '0');
        const mm = String(val.getUTCMinutes()).padStart(2, '0');
        return `${hh}:${mm}`;
    }
    return String(val).slice(0, 5);
}

function localDateISO(d = new Date()) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
}

function optStr(val) {
    if (val === undefined || val === null) return null;
    const s = String(val).trim();
    return s === '' ? null : s;
}

function normTime(val) {
    const s = optStr(val);
    if (!s) return null;
    if (/^\d{2}:\d{2}$/.test(s)) return `${s}:00`;
    if (/^\d{2}:\d{2}:\d{2}$/.test(s)) return s;
    return s;
}

function parseId(val) {
    if (val === undefined || val === null || val === '') return null;
    const s = String(val).trim();
    if (!/^\d+$/.test(s)) return null;
    const n = parseInt(s, 10);
    return Number.isSafeInteger(n) && n > 0 ? n : null;
}

function parseNum(val) {
    if (val === undefined || val === null || String(val).trim() === '') return null;
    const n = Number(String(val).trim());
    return Number.isFinite(n) ? n : null;
}

function isValidDateISO(val) {
    if (!val || typeof val !== 'string') return false;
    const s = val.trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
    const [y, m, d] = s.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    return dt.getUTCFullYear() === y && (dt.getUTCMonth() + 1) === m && dt.getUTCDate() === d;
}

function isValidTime(val) {
    if (!val || typeof val !== 'string') return false;
    return /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(val.trim());
}

function isValidPhone(val) {
    if (!val) return false;
    return /^\d{11}$/.test(String(val).trim());
}

function isValidCard(val) {
    if (!val) return false;
    return /^\d{16}$/.test(String(val).trim());
}

function isValidPassword(val) {
    if (typeof val !== 'string') return false;
    return val.length >= 6 && val.length <= 30;
}

module.exports = {
    sql,
    getPool,
    formatSqlTime,
    localDateISO,
    optStr,
    normTime,
    parseId,
    parseNum,
    isValidDateISO,
    isValidTime,
    isValidPhone,
    isValidCard,
    isValidPassword
};
