const express = require('express');
const router = express.Router();
const { sql, getPool, optStr, parseId, isValidDateISO, isValidPhone, isValidPassword } = require('../config/db');
const { sendProcResponse, handleServerError } = require('../utils/messages');

function rawPass(val) {
    if (val === undefined || val === null) return null;
    const s = String(val);
    return s === '' ? null : s;
}

const LOGIN_QUERIES = {
    Customer: 'SELECT dbo.CustomerLoginValidation(@username, @password) AS is_valid',
    Partner: 'SELECT dbo.PartnerLoginValidation(@username, @password) AS is_valid',
    Rider: 'SELECT dbo.RiderLoginValidation(@username, @password) AS is_valid',
    Admin: 'SELECT dbo.AdminLoginValidation(@username, @password) AS is_valid'
};

// Public zones list (needed for Rider registration)
router.get('/zones', async (req, res) => {
    try {
        const pool = await getPool();
        const result = await pool.request().query('SELECT zone_id, zone_name, delivery_fee FROM h_ZoneList ORDER BY zone_name');
        res.json({ ok: true, data: result.recordset });
    } catch (err) {
        handleServerError(res, err);
    }
});

// Current session
router.get('/me', (req, res) => {
    res.json({ ok: true, user: req.session.user || null });
});

// Login for all 4 roles
router.post('/login', async (req, res) => {
    try {
        const { role, username, password } = req.body;
        const loginSql = LOGIN_QUERIES[role];
        if (!loginSql) {
            return res.status(400).json({ ok: false, message: 'Please select a valid account type.' });
        }
        if (!optStr(username) || !rawPass(password)) {
            return res.status(400).json({ ok: false, message: 'Please enter both your username and password.' });
        }

        const pool = await getPool();
        const valRes = await pool.request()
            .input('username', sql.VarChar(30), username.trim())
            .input('password', sql.VarChar(30), String(password))
            .query(loginSql);

        const isValid = valRes.recordset[0] && Boolean(valRes.recordset[0].is_valid);
        if (!isValid) {
            if (role === 'Customer') {
                const blRes = await pool.request()
                    .input('username', sql.VarChar(30), username.trim())
                    .input('password', sql.VarChar(30), String(password))
                    .query('SELECT TOP 1 * FROM dbo.h_CustomerBlacklistLoginCheck(@username, @password)');
                const blRow = blRes.recordset && blRes.recordset[0];
                if (blRow) {
                    const reasonText = blRow.reason ? ` Reason: ${blRow.reason}` : '';
                    return res.status(403).json({
                        ok: false,
                        blacklisted: true,
                        message: `Your account has been blacklisted and cannot sign in.${reasonText}`
                    });
                }
            }
            return res.status(401).json({ ok: false, message: 'Wrong username or password' });
        }

        const idRes = await pool.request()
            .input('username', sql.VarChar(30), username.trim())
            .query('SELECT dbo.h_GetUserId(@username) AS user_id');
        const userId = idRes.recordset[0].user_id;

        const sessionUser = { userId, username: username.trim(), role };

        if (role === 'Admin') {
            const profRes = await pool.request()
                .input('admin_id', sql.Int, userId)
                .query('SELECT * FROM dbo.h_AdminProfile(@admin_id)');
            const prof = profRes.recordset[0] || {};
            sessionUser.displayName = prof.admin_name || username.trim();
            sessionUser.adminRole = prof.role || 'Zone Admin';
            sessionUser.adminZoneId = prof.zone_id || null;
            sessionUser.adminZoneName = prof.zone_name || null;
        } else if (role === 'Customer') {
            const profRes = await pool.request()
                .input('customer_id', sql.Int, userId)
                .query('SELECT * FROM dbo.h_CustomerProfile(@customer_id)');
            const prof = profRes.recordset[0] || {};
            sessionUser.displayName = prof.customer_name || username.trim();
        } else if (role === 'Rider') {
            const profRes = await pool.request()
                .input('rider_id', sql.Int, userId)
                .query('SELECT * FROM dbo.h_RiderProfile(@rider_id)');
            const prof = profRes.recordset[0] || {};
            sessionUser.displayName = prof.rider_name || username.trim();
        } else if (role === 'Partner') {
            const profRes = await pool.request()
                .input('partner_id', sql.Int, userId)
                .query('SELECT * FROM dbo.h_PartnerProfile(@partner_id)');
            const prof = profRes.recordset[0] || {};
            sessionUser.displayName = prof.partner_name || username.trim();
        }

        req.session.user = sessionUser;
        res.json({ ok: true, message: `Welcome back, ${sessionUser.displayName}!`, user: sessionUser });
    } catch (err) {
        handleServerError(res, err);
    }
});

// Customer Register (4.3.a)
router.post('/register/customer', async (req, res) => {
    try {
        const { first_name, middle_name, last_name, username, password, email, phone, dob } = req.body;
        const cleanPhone = optStr(phone);
        const cleanDob = optStr(dob);
        if (cleanPhone && !isValidPhone(cleanPhone)) {
            return res.status(400).json({ ok: false, message: 'Phone number must be exactly 11 digits (e.g. 01012345678).' });
        }
        if (cleanDob && !isValidDateISO(cleanDob)) {
            return res.status(400).json({ ok: false, message: 'Please enter a valid date of birth (YYYY-MM-DD).' });
        }
        const pwStr = rawPass(password);
        if (!pwStr || !isValidPassword(pwStr)) {
            return res.status(400).json({ ok: false, message: 'Password must be between 6 and 30 characters.' });
        }
        const pool = await getPool();
        const result = await pool.request()
            .input('first_name', sql.VarChar(30), optStr(first_name))
            .input('middle_name', sql.VarChar(30), optStr(middle_name))
            .input('last_name', sql.VarChar(30), optStr(last_name))
            .input('username', sql.VarChar(30), optStr(username))
            .input('password', sql.VarChar(30), rawPass(password))
            .input('email', sql.VarChar(100), optStr(email))
            .input('phone', sql.Char(11), cleanPhone)
            .input('dob', sql.Date, cleanDob)
            .execute('Customer_Register');
        return sendProcResponse(res, 'Customer_Register', result.returnValue);
    } catch (err) {
        handleServerError(res, err);
    }
});

// Partner Register (4.3.b)
router.post('/register/partner', async (req, res) => {
    try {
        const { first_name, middle_name, last_name, username, password, email, phone, dob } = req.body;
        const cleanPhone = optStr(phone);
        const cleanDob = optStr(dob);
        if (cleanPhone && !isValidPhone(cleanPhone)) {
            return res.status(400).json({ ok: false, message: 'Phone number must be exactly 11 digits (e.g. 01012345678).' });
        }
        if (cleanDob && !isValidDateISO(cleanDob)) {
            return res.status(400).json({ ok: false, message: 'Please enter a valid date of birth (YYYY-MM-DD).' });
        }
        const pwStr = rawPass(password);
        if (!pwStr || !isValidPassword(pwStr)) {
            return res.status(400).json({ ok: false, message: 'Password must be between 6 and 30 characters.' });
        }
        const pool = await getPool();
        const result = await pool.request()
            .input('first_name', sql.VarChar(30), optStr(first_name))
            .input('middle_name', sql.VarChar(30), optStr(middle_name))
            .input('last_name', sql.VarChar(30), optStr(last_name))
            .input('username', sql.VarChar(30), optStr(username))
            .input('password', sql.VarChar(30), rawPass(password))
            .input('email', sql.VarChar(100), optStr(email))
            .input('phone', sql.Char(11), cleanPhone)
            .input('dob', sql.Date, cleanDob)
            .execute('Partner_Register');
        return sendProcResponse(res, 'Partner_Register', result.returnValue);
    } catch (err) {
        handleServerError(res, err);
    }
});

// Rider Register (4.3.c)
router.post('/register/rider', async (req, res) => {
    try {
        const {
            first_name, middle_name, last_name, username, password, email, phone, dob,
            vehicle_type, plate_no, license_no, zone_id
        } = req.body;
        const cleanPhone = optStr(phone);
        const cleanDob = optStr(dob);
        if (cleanPhone && !isValidPhone(cleanPhone)) {
            return res.status(400).json({ ok: false, message: 'Phone number must be exactly 11 digits (e.g. 01012345678).' });
        }
        if (cleanDob && !isValidDateISO(cleanDob)) {
            return res.status(400).json({ ok: false, message: 'Please enter a valid date of birth (YYYY-MM-DD).' });
        }
        const pwStr = rawPass(password);
        if (!pwStr || !isValidPassword(pwStr)) {
            return res.status(400).json({ ok: false, message: 'Password must be between 6 and 30 characters.' });
        }
        const pool = await getPool();
        const result = await pool.request()
            .input('first_name', sql.VarChar(30), optStr(first_name))
            .input('middle_name', sql.VarChar(30), optStr(middle_name))
            .input('last_name', sql.VarChar(30), optStr(last_name))
            .input('username', sql.VarChar(30), optStr(username))
            .input('password', sql.VarChar(30), rawPass(password))
            .input('email', sql.VarChar(100), optStr(email))
            .input('phone', sql.Char(11), cleanPhone)
            .input('dob', sql.Date, cleanDob)
            .input('vehicle_type', sql.VarChar(30), optStr(vehicle_type))
            .input('plate_no', sql.VarChar(15), optStr(plate_no))
            .input('license_no', sql.VarChar(20), optStr(license_no))
            .input('zone_id', sql.Int, parseId(zone_id))
            .execute('Rider_Register');
        return sendProcResponse(res, 'Rider_Register', result.returnValue);
    } catch (err) {
        handleServerError(res, err);
    }
});

// Change Password (4.3.h) - any signed-in user
router.post('/change-password', async (req, res) => {
    try {
        if (!req.session.user) {
            return res.status(401).json({ ok: false, message: 'Please sign in first.' });
        }
        const { old_password, new_password, new_password_repeat } = req.body;
        const newPwStr = rawPass(new_password);
        if (!newPwStr || !isValidPassword(newPwStr)) {
            return res.status(400).json({ ok: false, message: 'New password must be between 6 and 30 characters.' });
        }
        const pool = await getPool();
        const result = await pool.request()
            .input('user_id', sql.Int, req.session.user.userId)
            .input('old_password', sql.VarChar(30), rawPass(old_password))
            .input('new_password', sql.VarChar(30), rawPass(new_password))
            .input('new_password_repeat', sql.VarChar(30), rawPass(new_password_repeat))
            .output('success', sql.Bit)
            .execute('Change_Password');
        return sendProcResponse(res, 'Change_Password', result.returnValue);
    } catch (err) {
        handleServerError(res, err);
    }
});

// Logout
router.post('/logout', (req, res) => {
    req.session.destroy(() => {
        res.json({ ok: true, message: 'You have been signed out.' });
    });
});

module.exports = router;
