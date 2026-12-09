const path = require('path');
const fs = require('fs');
const express = require('express');
const router = express.Router();
const { sql, getPool, formatSqlTime, localDateISO, optStr, parseId, parseNum, isValidDateISO, isValidPhone, isValidPassword } = require('../config/db');
const { sendProcResponse, handleServerError } = require('../utils/messages');

function requireAdmin(req, res, next) {
    if (!req.session.user || req.session.user.role !== 'Admin') {
        return res.status(403).json({ ok: false, message: 'Admin access required. Please sign in as an Admin.' });
    }
    next();
}

async function requireSuperAdmin(req, res, next) {
    try {
        const pool = await getPool();
        const supRes = await pool.request()
            .input('admin_id', sql.Int, req.session.user.userId)
            .query('SELECT dbo.h_IsSuperAdmin(@admin_id) AS is_super');
        if (!supRes.recordset[0] || !supRes.recordset[0].is_super) {
            return res.status(403).json({ ok: false, message: 'Super Admin privileges are required for this action.' });
        }
        next();
    } catch (err) {
        handleServerError(res, err);
    }
}

router.use(requireAdmin);

// 3.2.a & 3.3.a: Admin Home & Platform Health + Reconcile Order Totals
router.get('/dashboard', async (req, res) => {
    try {
        const pool = await getPool();
        const adminId = req.session.user.userId;

        const [profileRes, healthRes, reconcileRes, pendingRes] = await Promise.all([
            pool.request().input('admin_id', sql.Int, adminId).query('SELECT * FROM dbo.h_AdminProfile(@admin_id)'),
            pool.request().query('SELECT * FROM dbo.Platform_Health_Snapshot()'),
            pool.request().query('SELECT * FROM dbo.Reconcile_Order_Totals()'),
            pool.request().input('admin_id', sql.Int, adminId).query(`
                SELECT COUNT(*) AS total_cnt,
                       ISNULL(SUM(CASE WHEN dbo.h_AdminCanManageBusiness(@admin_id, business_id) = 1 THEN 1 ELSE 0 END), 0) AS manageable_cnt
                FROM PendingBusinessApprovals
            `)
        ]);

        const profile = profileRes.recordset[0] || {};
        req.session.user.adminRole = profile.role;
        req.session.user.adminZoneId = profile.zone_id;
        req.session.user.adminZoneName = profile.zone_name;

        const pRow = pendingRes.recordset[0] || { total_cnt: 0, manageable_cnt: 0 };

        res.json({
            ok: true,
            data: {
                profile,
                health: healthRes.recordset[0] || {},
                reconcileMismatches: reconcileRes.recordset,
                pendingCount: pRow.manageable_cnt,
                totalPendingCount: pRow.total_cnt
            }
        });
    } catch (err) {
        handleServerError(res, err);
    }
});

// 3.2.b: Pending business approvals
router.get('/businesses/pending', async (req, res) => {
    try {
        const pool = await getPool();
        const adminId = req.session.user.userId;
        const result = await pool.request()
            .input('admin_id', sql.Int, adminId)
            .query(`
                SELECT p.*,
                       dbo.h_AdminCanManageBusiness(@admin_id, p.business_id) AS can_manage
                FROM PendingBusinessApprovals p
                ORDER BY can_manage DESC, p.business_id DESC
            `);
        res.json({ ok: true, data: result.recordset });
    } catch (err) {
        handleServerError(res, err);
    }
});

router.post('/businesses/:id/approve', async (req, res) => {
    try {
        const businessId = parseId(req.params.id);
        if (!businessId) return res.status(400).json({ ok: false, message: 'Invalid business ID.' });
        const pool = await getPool();
        const result = await pool.request()
            .input('business_id', sql.Int, businessId)
            .input('admin_id', sql.Int, req.session.user.userId)
            .execute('Approve_Business');
        return sendProcResponse(res, 'Approve_Business', result.returnValue);
    } catch (err) {
        handleServerError(res, err);
    }
});

router.post('/businesses/:id/reject', async (req, res) => {
    try {
        const businessId = parseId(req.params.id);
        if (!businessId) return res.status(400).json({ ok: false, message: 'Invalid business ID.' });
        const pool = await getPool();
        const result = await pool.request()
            .input('business_id', sql.Int, businessId)
            .input('admin_id', sql.Int, req.session.user.userId)
            .execute('Reject_Business');
        return sendProcResponse(res, 'Reject_Business', result.returnValue);
    } catch (err) {
        handleServerError(res, err);
    }
});

// 3.2.c: All business profiles + Suspended businesses
router.get('/businesses', async (req, res) => {
    try {
        const pool = await getPool();
        const adminId = req.session.user.userId;
        const [allRes, suspRes] = await Promise.all([
            pool.request()
                .input('admin_id', sql.Int, adminId)
                .query(`
                    SELECT b.*,
                           dbo.h_AdminCanManageBusiness(@admin_id, b.business_id) AS can_manage
                    FROM allBusinessProfiles b
                    ORDER BY b.business_id DESC
                `),
            pool.request().query('SELECT * FROM h_SuspendedBusinesses')
        ]);
        const suspMap = {};
        for (const s of suspRes.recordset) suspMap[s.business_id] = s.suspension_reason;

        const businesses = allRes.recordset.map(b => ({
            ...b,
            opening_hour: formatSqlTime(b.opening_hour),
            closing_hour: formatSqlTime(b.closing_hour),
            suspension_reason: suspMap[b.business_id] || null
        }));
        res.json({ ok: true, data: businesses });
    } catch (err) {
        handleServerError(res, err);
    }
});

router.post('/businesses/:id/suspend', async (req, res) => {
    try {
        const businessId = parseId(req.params.id);
        if (!businessId) return res.status(400).json({ ok: false, message: 'Invalid business ID.' });
        const { reason } = req.body;
        const pool = await getPool();
        const result = await pool.request()
            .input('business_id', sql.Int, businessId)
            .input('admin_id', sql.Int, req.session.user.userId)
            .input('reason', sql.VarChar(255), optStr(reason))
            .execute('Suspend_Business');
        return sendProcResponse(res, 'Suspend_Business', result.returnValue);
    } catch (err) {
        handleServerError(res, err);
    }
});

router.post('/businesses/:id/reinstate', requireSuperAdmin, async (req, res) => {
    try {
        const businessId = parseId(req.params.id);
        if (!businessId) return res.status(400).json({ ok: false, message: 'Invalid business ID.' });
        const pool = await getPool();
        const result = await pool.request()
            .input('business_id', sql.Int, businessId)
            .input('super_admin_id', sql.Int, req.session.user.userId)
            .execute('Reinstate_Business');
        return sendProcResponse(res, 'Reinstate_Business', result.returnValue);
    } catch (err) {
        handleServerError(res, err);
    }
});

// 3.2.d: Admins & Zone Assignment (Super Admin only)
router.get('/admins', requireSuperAdmin, async (req, res) => {
    try {
        const pool = await getPool();
        const [adminsRes, zonesRes] = await Promise.all([
            pool.request().query('SELECT * FROM h_AdminList ORDER BY admin_id'),
            pool.request().query('SELECT * FROM h_ZoneList ORDER BY zone_name')
        ]);
        res.json({ ok: true, data: { admins: adminsRes.recordset, zones: zonesRes.recordset } });
    } catch (err) {
        handleServerError(res, err);
    }
});

router.post('/admins', requireSuperAdmin, async (req, res) => {
    try {
        const { first_name, middle_name, last_name, username, password, email, phone, dob, role, zone_id } = req.body;
        const cleanPhone = optStr(phone);
        const cleanDob = optStr(dob);
        if (cleanPhone && !isValidPhone(cleanPhone)) {
            return res.status(400).json({ ok: false, message: 'Phone number must be exactly 11 digits (e.g. 01012345678).' });
        }
        if (cleanDob && !isValidDateISO(cleanDob)) {
            return res.status(400).json({ ok: false, message: 'Please enter a valid date of birth (YYYY-MM-DD).' });
        }
        const pool = await getPool();
        const parsedZone = role === 'Zone Admin' ? parseId(zone_id) : null;
        const rawPass = password !== undefined && password !== null && String(password) !== '' ? String(password) : null;
        if (!rawPass || !isValidPassword(rawPass)) {
            return res.status(400).json({ ok: false, message: 'Password must be between 6 and 30 characters.' });
        }
        const result = await pool.request()
            .input('first_name', sql.VarChar(30), optStr(first_name))
            .input('middle_name', sql.VarChar(30), optStr(middle_name))
            .input('last_name', sql.VarChar(30), optStr(last_name))
            .input('username', sql.VarChar(30), optStr(username))
            .input('password', sql.VarChar(30), rawPass)
            .input('email', sql.VarChar(100), optStr(email))
            .input('phone', sql.Char(11), cleanPhone)
            .input('dob', sql.Date, cleanDob)
            .input('role', sql.VarChar(20), optStr(role) || 'Super Admin')
            .input('zone_id', sql.Int, parsedZone)
            .input('super_admin_id', sql.Int, req.session.user.userId)
            .execute('Create_Admin');
        return sendProcResponse(res, 'Create_Admin', result.returnValue);
    } catch (err) {
        handleServerError(res, err);
    }
});

router.post('/admins/assign-zone', requireSuperAdmin, async (req, res) => {
    try {
        const { admin_id, zone_id } = req.body;
        const pool = await getPool();
        const result = await pool.request()
            .input('admin_id', sql.Int, parseId(admin_id))
            .input('zone_id', sql.Int, parseId(zone_id))
            .input('super_admin_id', sql.Int, req.session.user.userId)
            .execute('Assign_Admin_Zone');
        return sendProcResponse(res, 'Assign_Admin_Zone', result.returnValue);
    } catch (err) {
        handleServerError(res, err);
    }
});

// 3.2.e: Vouchers
router.get('/vouchers', async (req, res) => {
    try {
        const pool = await getPool();
        const [vouchersRes, customersRes] = await Promise.all([
            pool.request().query('SELECT * FROM ActiveVouchers ORDER BY expiry_date ASC'),
            pool.request().query('SELECT * FROM h_CustomerList ORDER BY customer_name')
        ]);
        const custMap = {};
        for (const c of customersRes.recordset) custMap[c.customer_id] = c.customer_name;
        const vouchers = vouchersRes.recordset.map(v => ({
            ...v,
            customer_name: custMap[v.customer_id] || `Customer #${v.customer_id}`
        }));
        res.json({ ok: true, data: { vouchers, customers: customersRes.recordset } });
    } catch (err) {
        handleServerError(res, err);
    }
});

router.post('/vouchers', async (req, res) => {
    try {
        const { customer_id, promo_code, is_percentage, amount, expiry_date } = req.body;
        const custId = parseId(customer_id);
        const parsedAmount = parseNum(amount);
        const cleanExpiry = optStr(expiry_date);
        const cleanCode = optStr(promo_code);
        if (!cleanExpiry || !isValidDateISO(cleanExpiry)) {
            return res.status(400).json({ ok: false, message: 'Please enter a valid expiry date (YYYY-MM-DD).' });
        }
        const pool = await getPool();
        const result = await pool.request()
            .input('customer_id', sql.Int, custId)
            .input('promo_code', sql.VarChar(30), cleanCode)
            .input('is_percentage', sql.Bit, is_percentage === true || is_percentage === '1' || is_percentage === 1 ? 1 : 0)
            .input('amount', sql.Decimal(10, 2), parsedAmount)
            .input('expiry_date', sql.Date, cleanExpiry)
            .input('admin_id', sql.Int, req.session.user.userId)
            .execute('Issue_Voucher');

        let customMsg = null;
        if (result.returnValue === 0 && custId) {
            const cRes = await pool.request()
                .input('cid', sql.Int, custId)
                .query('SELECT customer_name FROM h_CustomerList WHERE customer_id = @cid');
            const cName = cRes.recordset[0] ? cRes.recordset[0].customer_name : `Customer #${custId}`;
            customMsg = `The voucher ${cleanCode} was issued to ${cName}.`;
        }
        return sendProcResponse(res, 'Issue_Voucher', result.returnValue, {}, customMsg);
    } catch (err) {
        handleServerError(res, err);
    }
});

// 3.2.f: Customers & Blacklist
router.get('/customers', async (req, res) => {
    try {
        const pool = await getPool();
        const adminId = req.session.user.userId;
        const [custRes, blRes] = await Promise.all([
            pool.request()
                .input('admin_id', sql.Int, adminId)
                .query(`
                    SELECT c.*,
                           dbo.h_AdminCanManageCustomer(@admin_id, c.customer_id) AS can_manage
                    FROM h_CustomerList c
                    ORDER BY c.customer_name
                `),
            pool.request().query('SELECT * FROM h_BlacklistedCustomers ORDER BY customer_id DESC')
        ]);
        res.json({
            ok: true,
            data: {
                customers: custRes.recordset,
                blacklisted: blRes.recordset,
                currentAdminId: adminId
            }
        });
    } catch (err) {
        handleServerError(res, err);
    }
});

router.post('/customers/:id/blacklist', async (req, res) => {
    try {
        const customerId = parseId(req.params.id);
        if (!customerId) return res.status(400).json({ ok: false, message: 'Invalid customer ID.' });
        const { reason } = req.body;
        const pool = await getPool();
        const result = await pool.request()
            .input('customer_id', sql.Int, customerId)
            .input('admin_id', sql.Int, req.session.user.userId)
            .input('reason', sql.VarChar(255), optStr(reason))
            .execute('Blacklist_Customer');
        return sendProcResponse(res, 'Blacklist_Customer', result.returnValue);
    } catch (err) {
        handleServerError(res, err);
    }
});

router.post('/customers/:id/lift-blacklist', async (req, res) => {
    try {
        const customerId = parseId(req.params.id);
        if (!customerId) return res.status(400).json({ ok: false, message: 'Invalid customer ID.' });
        const pool = await getPool();
        const result = await pool.request()
            .input('customer_id', sql.Int, customerId)
            .input('admin_id', sql.Int, req.session.user.userId)
            .execute('Lift_Customer_Blacklist');
        return sendProcResponse(res, 'Lift_Customer_Blacklist', result.returnValue);
    } catch (err) {
        handleServerError(res, err);
    }
});

// 3.3.b: Zones Management
router.get('/zones', async (req, res) => {
    try {
        const pool = await getPool();
        const result = await pool.request().query('SELECT * FROM h_ZoneList ORDER BY zone_name');
        res.json({ ok: true, data: result.recordset });
    } catch (err) {
        handleServerError(res, err);
    }
});

router.post('/zones', requireSuperAdmin, async (req, res) => {
    try {
        const { zone_name, delivery_fee } = req.body;
        const fee = parseNum(delivery_fee);
        if (fee === null) {
            return res.status(400).json({ ok: false, message: 'Please enter a valid numeric delivery fee (0 or greater).' });
        }
        const pool = await getPool();
        const result = await pool.request()
            .input('zone_name', sql.VarChar(50), optStr(zone_name))
            .input('delivery_fee', sql.Decimal(10, 2), fee)
            .input('super_admin_id', sql.Int, req.session.user.userId)
            .execute('Create_Zone');
        return sendProcResponse(res, 'Create_Zone', result.returnValue, {},
            `Zone "${optStr(zone_name)}" created successfully.`);
    } catch (err) {
        handleServerError(res, err);
    }
});

router.put('/zones/:id/fee', requireSuperAdmin, async (req, res) => {
    try {
        const zoneId = parseId(req.params.id);
        if (!zoneId) return res.status(400).json({ ok: false, message: 'Invalid zone ID.' });
        const { new_fee } = req.body;
        const fee = parseNum(new_fee);
        if (fee === null) {
            return res.status(400).json({ ok: false, message: 'Please enter a valid numeric delivery fee (0 or greater).' });
        }
        const pool = await getPool();
        const result = await pool.request()
            .input('zone_id', sql.Int, zoneId)
            .input('new_fee', sql.Decimal(10, 2), fee)
            .input('super_admin_id', sql.Int, req.session.user.userId)
            .execute('Update_Zone_Fee');
        return sendProcResponse(res, 'Update_Zone_Fee', result.returnValue);
    } catch (err) {
        handleServerError(res, err);
    }
});

// 3.3.c: Zone Comparison
router.get('/insights/zones', async (req, res) => {
    try {
        const today = localDateISO();
        const fromDate = optStr(req.query.from_date) || '2020-01-01';
        const toDate = optStr(req.query.to_date) || today;
        if (!isValidDateISO(fromDate) || !isValidDateISO(toDate)) {
            return res.status(400).json({ ok: false, message: 'Please provide valid dates in YYYY-MM-DD format.' });
        }
        if (fromDate > toDate) {
            return res.status(400).json({ ok: false, message: 'Start date must be on or before end date.' });
        }

        const pool = await getPool();
        const [bizRes, perfRes] = await Promise.all([
            pool.request().query('SELECT * FROM BusinessesPerZone ORDER BY zone_id'),
            pool.request().query('SELECT * FROM ZoneDeliveryPerformance ORDER BY zone_id')
        ]);

        const perfMap = {};
        for (const p of perfRes.recordset) perfMap[p.zone_id] = p;

        const comparisons = [];
        for (const z of bizRes.recordset) {
            const repRes = await pool.request()
                .input('zone_id', sql.Int, z.zone_id)
                .input('from_date', sql.Date, fromDate)
                .input('to_date', sql.Date, toDate)
                .query('SELECT * FROM dbo.ZoneOrderReport(@zone_id, @from_date, @to_date)');
            const rep = repRes.recordset[0] || {};
            const perf = perfMap[z.zone_id] || {};
            comparisons.push({
                zone_id: z.zone_id,
                zone_name: z.zone_name,
                business_count: z.business_count || 0,
                delivery_count: perf.delivery_count || 0,
                avg_tracking_time: perf.avg_tracking_time !== null && perf.avg_tracking_time !== undefined ? Number(perf.avg_tracking_time) : null,
                number_of_orders: rep.number_of_orders || 0,
                avg_order_total: rep.avg_order_total !== null && rep.avg_order_total !== undefined ? Number(rep.avg_order_total) : 0,
                platform_commission: rep.platform_commission !== null && rep.platform_commission !== undefined ? Number(rep.platform_commission) : 0
            });
        }

        res.json({ ok: true, data: { fromDate, toDate, comparisons } });
    } catch (err) {
        handleServerError(res, err);
    }
});

// 3.3.d: Daily Revenue Report
router.get('/insights/revenue', async (req, res) => {
    try {
        const reportDate = optStr(req.query.report_date) || localDateISO();
        if (!isValidDateISO(reportDate)) {
            return res.status(400).json({ ok: false, message: 'Please provide a valid date in YYYY-MM-DD format.' });
        }
        const pool = await getPool();
        const result = await pool.request()
            .input('report_date', sql.Date, reportDate)
            .query('SELECT * FROM dbo.Daily_Revenue_Report(@report_date)');
        res.json({ ok: true, data: { reportDate, rows: result.recordset } });
    } catch (err) {
        handleServerError(res, err);
    }
});

// 3.3.e: Riders Insights
router.get('/insights/riders', async (req, res) => {
    try {
        const today = localDateISO();
        const fromDate = optStr(req.query.from_date) || '2020-01-01';
        const toDate = optStr(req.query.to_date) || today;
        if (!isValidDateISO(fromDate) || !isValidDateISO(toDate)) {
            return res.status(400).json({ ok: false, message: 'Please provide valid dates in YYYY-MM-DD format.' });
        }
        if (fromDate > toDate) {
            return res.status(400).json({ ok: false, message: 'Start date must be on or before end date.' });
        }

        const pool = await getPool();
        const [topRes, summaryRes] = await Promise.all([
            pool.request()
                .input('from_date', sql.Date, fromDate)
                .input('to_date', sql.Date, toDate)
                .query('SELECT * FROM dbo.TopRiders(@from_date, @to_date)'),
            pool.request().query('SELECT * FROM RiderPerformanceSummary ORDER BY completed_deliveries DESC, avg_rating DESC')
        ]);
        res.json({
            ok: true,
            data: { fromDate, toDate, topRiders: topRes.recordset, allRiders: summaryRes.recordset }
        });
    } catch (err) {
        handleServerError(res, err);
    }
});

// 3.3.f: Market Insights
router.get('/insights/market', async (req, res) => {
    try {
        const pool = await getPool();
        const [topProdRes, ratingsRes] = await Promise.all([
            pool.request().query('SELECT * FROM TopSellingProducts'),
            pool.request().query('SELECT * FROM BusinessRatingsSummary ORDER BY avg_rating DESC, ratings_count DESC')
        ]);
        res.json({
            ok: true,
            data: { topProducts: topProdRes.recordset, businessRatings: ratingsRes.recordset }
        });
    } catch (err) {
        handleServerError(res, err);
    }
});

// Super Admin Demo Tools: Read-only Milestone 3 Self-Test Runner
router.post('/dev/self-test', requireSuperAdmin, async (req, res) => {
    try {
        const pool = await getPool();
        const checks = [];
        async function runCheck(section, name, fn) {
            const t0 = Date.now();
            try {
                const detail = await fn();
                checks.push({ section, name, ok: true, ms: Date.now() - t0, detail: String(detail || 'OK') });
            } catch (e) {
                checks.push({ section, name, ok: false, ms: Date.now() - t0, detail: e.message || 'Failed' });
            }
        }

        await runCheck('3.1 Auth', 'Login validation functions (Admin/Customer/Partner/Rider)', async () => {
            const r = await pool.request().query(`
                SELECT dbo.AdminLoginValidation('mona.hassan', 'Pass@001') AS a_ok,
                       dbo.AdminLoginValidation('mona.hassan', 'Wrong!') AS a_bad,
                       dbo.CustomerLoginValidation('ahmed.salem', 'Pass@017') AS c_ok,
                       dbo.CustomerLoginValidation('youssef.amin', 'Pass@021') AS c_bl,
                       dbo.PartnerLoginValidation('tarek.fouad', 'Pass@004') AS p_ok,
                       dbo.RiderLoginValidation('ali.ibrahim', 'Pass@012') AS r_ok
            `);
            const x = r.recordset[0];
            if (!x.a_ok || x.a_bad || !x.c_ok || x.c_bl || !x.p_ok || !x.r_ok) {
                throw new Error('Unexpected login validation result');
            }
            return 'Valid logins=1, wrong password=0, blacklisted customer=0';
        });

        await runCheck('3.2 Admin', 'Governance views & Zone Admin scope (BR-3)', async () => {
            const [p, b, v, bl, sc] = await Promise.all([
                pool.request().query('SELECT COUNT(*) AS c FROM PendingBusinessApprovals'),
                pool.request().query('SELECT COUNT(*) AS c FROM allBusinessProfiles'),
                pool.request().query('SELECT COUNT(*) AS c FROM ActiveVouchers'),
                pool.request().query('SELECT COUNT(*) AS c FROM h_BlacklistedCustomers'),
                pool.request().query('SELECT dbo.h_AdminCanManageBusiness(2, 1) AS m_maadi, dbo.h_AdminCanManageBusiness(2, 5) AS m_zamalek')
            ]);
            if (!sc.recordset[0].m_maadi || sc.recordset[0].m_zamalek) throw new Error('Zone Admin scope check failed');
            return `${b.recordset[0].c} businesses, ${p.recordset[0].c} pending, ${v.recordset[0].c} active vouchers, ${bl.recordset[0].c} blacklisted`;
        });

        await runCheck('3.3 Insights', 'Platform_Health_Snapshot & Reconcile_Order_Totals', async () => {
            const [h, rec] = await Promise.all([
                pool.request().query('SELECT * FROM dbo.Platform_Health_Snapshot()'),
                pool.request().query('SELECT * FROM dbo.Reconcile_Order_Totals()')
            ]);
            const snap = h.recordset[0];
            return `${snap.active_businesses} active biz, ${snap.available_riders} avail riders, ${rec.recordset.length} total mismatches`;
        });

        await runCheck('3.3 Insights', 'Zones, Daily Revenue, TopRiders, Market Views', async () => {
            const [z, rev, tr, tp, br] = await Promise.all([
                pool.request().query("SELECT * FROM dbo.ZoneOrderReport(1, '2026-01-01', '2026-12-31')"),
                pool.request().query("SELECT * FROM dbo.Daily_Revenue_Report('2026-09-01')"),
                pool.request().query("SELECT * FROM dbo.TopRiders('2026-01-01', '2026-12-31')"),
                pool.request().query('SELECT * FROM TopSellingProducts'),
                pool.request().query('SELECT * FROM BusinessRatingsSummary')
            ]);
            return `Maadi orders=${z.recordset[0]?.number_of_orders ?? 0}, Sep 1 rows=${rev.recordset.length}, TopRiders=${tr.recordset.length}, TopProducts=${tp.recordset.length}, RatedBiz=${br.recordset.length}`;
        });

        await runCheck('3.4 Partner', 'Partner Profile, Business, Products, Sales & Feedback', async () => {
            const [pp, mb, mp, sr, fb] = await Promise.all([
                pool.request().query('SELECT * FROM dbo.h_PartnerProfile(4)'),
                pool.request().query('SELECT * FROM dbo.h_MyBusiness(4)'),
                pool.request().query('SELECT * FROM dbo.h_MyProducts(4)'),
                pool.request().query("SELECT * FROM dbo.BusinessSalesReport(1, '2026-01-01', '2026-12-31')"),
                pool.request().query('SELECT * FROM dbo.BusinessFeedbackOverview(1)')
            ]);
            return `${pp.recordset[0]?.partner_name} • ${mb.recordset[0]?.business_name} (${mp.recordset.length} products, ${sr.recordset.length} sold, avg ${fb.recordset[0]?.avg_rating ?? '—'}★)`;
        });

        await runCheck('3.4 Rider', 'Rider Profile, Active Deliveries, Earnings, Ratings & History', async () => {
            const [rp, ad, ea, rs, dh] = await Promise.all([
                pool.request().query('SELECT * FROM dbo.h_RiderProfile(12)'),
                pool.request().query('SELECT * FROM dbo.My_Active_Deliveries(12)'),
                pool.request().query("SELECT * FROM dbo.My_Earnings(12, '2026-01-01', '2026-12-31')"),
                pool.request().query('SELECT * FROM dbo.My_Rating_Summary(12)'),
                pool.request().query("SELECT * FROM dbo.My_Delivery_History(12, '2026-01-01', '2026-12-31')")
            ]);
            return `${rp.recordset[0]?.rider_name}: ${ad.recordset.length} active, ${ea.recordset[0]?.completed_deliveries ?? 0} completed (EGP ${ea.recordset[0]?.total_earnings ?? 0}), ${rs.recordset[0]?.avg_rating ?? '—'}★, ${dh.recordset.length} history`;
        });

        await runCheck('3.5 Customer', 'Profile, Addresses, Masked Cards, Active Cart & Vouchers', async () => {
            const [cp, ad, cd, cid, vc, vd] = await Promise.all([
                pool.request().query('SELECT * FROM dbo.h_CustomerProfile(17)'),
                pool.request().query('SELECT * FROM dbo.h_MyAddresses(17)'),
                pool.request().query('SELECT * FROM dbo.h_MyCards(17)'),
                pool.request().query('SELECT dbo.h_MyActiveCart(17) AS cart_id'),
                pool.request().query('SELECT * FROM dbo.h_MyVouchers(17)'),
                pool.request().query('SELECT dbo.Calculate_Voucher_Discount(3, 120) AS d')
            ]);
            if (cd.recordset.some(c => c.card_no !== undefined)) throw new Error('Full card_no leaked');
            return `${cp.recordset[0]?.customer_name}: ${ad.recordset.length} addresses, ${cd.recordset.length} masked cards, cart #${cid.recordset[0]?.cart_id ?? 'none'}, ${vc.recordset.length} vouchers, calc=${vd.recordset[0]?.d}`;
        });

        await runCheck('3.6 Customer', 'Search, Category Browse, Favorites, Recommendations & Orders', async () => {
            const [sp, nb, fv, rc, oh, sub, ref] = await Promise.all([
                pool.request().query("SELECT * FROM dbo.Search_Platform(17, 'Koshary')"),
                pool.request().query("SELECT * FROM dbo.Nearby_Businesses_By_Category(1, 'Pizza')"),
                pool.request().query('SELECT * FROM dbo.My_Favorites(17)'),
                pool.request().query('SELECT * FROM dbo.Recommended_Products(17)'),
                pool.request().query('SELECT * FROM dbo.My_Order_History(17)'),
                pool.request().query('SELECT * FROM dbo.h_OrderSubOrders(1)'),
                pool.request().query('SELECT * FROM dbo.h_OrderRefundPreview(7)')
            ]);
            return `Search=${sp.recordset.length}, NearbyPizza=${nb.recordset.length}, Favs=${fv.recordset.length}, Recs=${rc.recordset.length}, Orders=${oh.recordset.length}, SubOrders=${sub.recordset.length}, CancelPreview=${ref.recordset[0]?.can_cancel}`;
        });

        await runCheck('Helpers', 'Team_78.sql helpers, Blacklist Login Check, Nour Cart & Quiz SPs', async () => {
            const [sn, pc, q, bl, nourCart] = await Promise.all([
                pool.request().query('SELECT * FROM h_ServerNow'),
                pool.request().query('SELECT COUNT(*) AS c FROM h_ProductCategories'),
                pool.request().input('business_id', sql.Int, 1).input('customer_id', sql.Int, 17).execute('dbo.sp_GetBusinessQuizData'),
                pool.request().query("SELECT * FROM dbo.h_CustomerBlacklistLoginCheck('youssef.amin', 'Pass@021')"),
                pool.request().query('SELECT dbo.h_MyActiveCart(22) AS cart_id')
            ]);
            const nc = nourCart.recordset[0]?.cart_id;
            return `Clock OK (${new Date(sn.recordset[0].server_today).toISOString().slice(0, 10)}), ${pc.recordset[0].c} cats, quiz prods=${q.recordsets[1]?.length ?? 0}, Youssef BL=${bl.recordset.length}, Nour cart=#${nc ?? 'none'}`;
        });

        const passed = checks.filter(c => c.ok).length;
        res.json({ ok: true, data: { passed, total: checks.length, checks } });
    } catch (err) {
        handleServerError(res, err);
    }
});

// Super Admin Demo Tools: Reset database back to clean Milestone 2 seed_data.sql
router.post('/dev/reset-seed', requireSuperAdmin, async (req, res) => {
    try {
        const pool = await getPool();
        const seedPath = path.join(__dirname, '..', 'seed_data.sql');
        if (!fs.existsSync(seedPath)) {
            return res.status(404).json({ ok: false, message: 'seed_data.sql not found in project root.' });
        }

        // Use official Milestone 2 procedures dropAllTables & createAllTables
        await pool.request().execute('dropAllTables');
        await pool.request().execute('createAllTables');

        const rawSeed = fs.readFileSync(seedPath, 'utf8');
        const batches = rawSeed
            .split(/^\s*GO\s*$/gim)
            .map(b => b.trim())
            .filter(b => b && !/^(?:\/\*[\s\S]*?\*\/\s*|--[^\r\n]*\r?\n\s*)*USE\s+/i.test(b) && !/^SET\s+NOEXEC/i.test(b));

        for (const batch of batches) {
            await pool.request().batch(batch);
        }

        try { require('./interactive').resetQuizAttempts(); } catch (_) {}
        res.json({ ok: true, message: 'Database reset cleanly to original Milestone 2 seed_data.sql!' });
    } catch (err) {
        handleServerError(res, err, 'Could not reset seed data. Check server logs.');
    }
});

module.exports = router;
