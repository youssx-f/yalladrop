-- ============================================================================
-- Team 78 — Milestone 3 Helper Views, Functions & Interactive Procedures
-- Run AFTER MS3_Database_Solution.sql and seed_data.sql
-- Does NOT modify any Milestone 2 table, procedure, function, or view.
-- Select your target database (e.g. LocalDeliveryMarketplace_Team_00 or LocalDeliveryMarketplace_Team_78) before executing.
-- ============================================================================

-- 1. Database server clock helper (prevents UTC vs local timezone drift on dates & ETAs)
IF OBJECT_ID('dbo.h_ServerNow', 'V') IS NOT NULL
    DROP VIEW dbo.h_ServerNow;
GO
CREATE VIEW dbo.h_ServerNow
AS
SELECT GETDATE() AS server_now,
       CAST(GETDATE() AS DATE) AS server_today;
GO

-- 2. Partner profile helper (parallels h_AdminProfile, h_RiderProfile, h_CustomerProfile)
IF OBJECT_ID('dbo.h_PartnerProfile', 'IF') IS NOT NULL
    DROP FUNCTION dbo.h_PartnerProfile;
GO
CREATE FUNCTION dbo.h_PartnerProfile (@partner_id INT)
RETURNS TABLE
AS
RETURN
(
    SELECT p.partner_id,
           u.first_name + ' ' + u.last_name AS partner_name,
           u.username,
           u.email
    FROM Partner p
    INNER JOIN Users u ON u.user_id = p.partner_id
    WHERE p.partner_id = @partner_id
);
GO

-- 3. Distinct available product categories for Customer category browsing
IF OBJECT_ID('dbo.h_ProductCategories', 'V') IS NOT NULL
    DROP VIEW dbo.h_ProductCategories;
GO
CREATE VIEW dbo.h_ProductCategories
AS
SELECT DISTINCT p.category
FROM Product p
INNER JOIN Business b ON b.business_id = p.business_id
WHERE p.is_available = 1 AND b.status = 'Active';
GO

-- 4. Customer's favorite businesses (complements My_Favorites which returns products)
IF OBJECT_ID('dbo.h_MyFavoriteBusinesses', 'IF') IS NOT NULL
    DROP FUNCTION dbo.h_MyFavoriteBusinesses;
GO
CREATE FUNCTION dbo.h_MyFavoriteBusinesses (@customer_id INT)
RETURNS TABLE
AS
RETURN
(
    SELECT fb.business_id,
           b.name AS business_name,
           z.zone_name,
           b.status,
           CASE WHEN b.status = 'Active' THEN 1 ELSE 0 END AS is_orderable,
           CASE WHEN b.status = 'Active'
                THEN dbo.h_IsBusinessOpen(b.opening_hour, b.closing_hour, CAST(GETDATE() AS TIME))
                ELSE CAST(0 AS BIT) END AS is_open_now,
           b.expected_delivery_time,
           CASE WHEN r.business_id IS NOT NULL THEN 'Restaurant' ELSE 'Pharmacy' END AS business_type
    FROM Favorite_Business fb
    INNER JOIN Business b ON b.business_id = fb.business_id
    INNER JOIN Zone z ON z.zone_id = b.zone_id
    LEFT JOIN Restaurant r ON r.business_id = b.business_id
    WHERE fb.customer_id = @customer_id
);
GO

-- 5. Active businesses in a zone with ratings & open status (for Customer home browsing)
IF OBJECT_ID('dbo.h_ActiveBusinessesInZone', 'IF') IS NOT NULL
    DROP FUNCTION dbo.h_ActiveBusinessesInZone;
GO
CREATE FUNCTION dbo.h_ActiveBusinessesInZone (@zone_id INT)
RETURNS TABLE
AS
RETURN
(
    SELECT b.business_id,
           b.name AS business_name,
           b.description,
           CASE WHEN r.business_id IS NOT NULL THEN 'Restaurant' ELSE 'Pharmacy' END AS business_type,
           r.cuisine_type,
           r.food_category,
           ph.pharmacy_type,
           z.zone_name,
           b.opening_hour,
           b.closing_hour,
           dbo.h_IsBusinessOpen(b.opening_hour, b.closing_hour, CAST(GETDATE() AS TIME)) AS is_open_now,
           b.expected_delivery_time,
           br.avg_rating,
           br.ratings_count
    FROM Business b
    INNER JOIN Zone z ON z.zone_id = b.zone_id
    LEFT JOIN Restaurant r ON r.business_id = b.business_id
    LEFT JOIN Pharmacy ph ON ph.business_id = b.business_id
    LEFT JOIN BusinessRatingsSummary br ON br.business_id = b.business_id
    WHERE b.zone_id = @zone_id AND b.status = 'Active'
);
GO

-- 6. Order refund preview before cancelling an order
IF OBJECT_ID('dbo.h_OrderRefundPreview', 'IF') IS NOT NULL
    DROP FUNCTION dbo.h_OrderRefundPreview;
GO
CREATE FUNCTION dbo.h_OrderRefundPreview (@order_id INT)
RETURNS TABLE
AS
RETURN
(
    SELECT o.order_id,
           o.status AS order_status,
           p.method AS payment_method,
           ISNULL(p.amount, CAST(0.00 AS DECIMAL(10,2))) AS paid_amount,
           ISNULL(p.refunded_amount, CAST(0.00 AS DECIMAL(10,2))) AS refunded_amount,
           CASE WHEN p.method = 'Cash' OR p.payment_id IS NULL THEN CAST(0.00 AS DECIMAL(10,2))
                ELSE p.amount - p.refunded_amount END AS wallet_refund_amount,
           CASE WHEN o.status = 'Cancelled'
                  OR EXISTS (SELECT 1 FROM SubOrder s WHERE s.order_id = o.order_id AND s.status IN ('Picked Up', 'Delivered'))
                THEN 0 ELSE 1 END AS can_cancel
    FROM Orders o
    LEFT JOIN Payment p ON p.order_id = o.order_id
    WHERE o.order_id = @order_id
);
GO

-- ============================================================================
-- INTERACTIVE HELPERS (Beat the Courier Quiz & 1-Per-Customer Loyalty Voucher)
-- ============================================================================
IF OBJECT_ID('dbo.sp_GetBusinessQuizData', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_GetBusinessQuizData;
GO
CREATE PROCEDURE dbo.sp_GetBusinessQuizData
    @business_id INT,
    @customer_id INT = NULL
AS
BEGIN
    SET NOCOUNT ON;

    -- Result set 1: Active business info + zone fee (strictly Active businesses per BR-5)
    SELECT b.business_id, b.name, b.description, b.expected_delivery_time,
           z.zone_name, CAST(z.delivery_fee AS FLOAT) AS delivery_fee,
           r.cuisine_type, r.food_category,
           ph.pharmacy_type
    FROM dbo.Business b
    INNER JOIN dbo.Zone z ON b.zone_id = z.zone_id
    LEFT JOIN dbo.Restaurant r ON b.business_id = r.business_id
    LEFT JOIN dbo.Pharmacy ph ON b.business_id = ph.business_id
    WHERE b.business_id = @business_id AND b.status = 'Active';

    -- Result set 2: Available products for this business
    SELECT product_id, name, description, category,
           CAST(price AS FLOAT) AS price,
           CAST(discount_amount AS FLOAT) AS discount_amount,
           CAST(price - discount_amount AS FLOAT) AS final_price
    FROM dbo.Product
    WHERE business_id = @business_id AND is_available = 1
    ORDER BY product_id;

    -- Result set 3: Distractor products from other active businesses
    SELECT TOP 8 p.name, p.category
    FROM dbo.Product p
    INNER JOIN dbo.Business b ON p.business_id = b.business_id
    WHERE p.business_id <> @business_id AND p.is_available = 1 AND b.status = 'Active'
    ORDER BY p.product_id;

    -- Result set 4: Customer's existing Beat the Courier reward voucher (if already claimed)
    SELECT TOP 1
           promo_code,
           is_percentage,
           CAST(amount AS FLOAT) AS amount,
           CONVERT(VARCHAR(10), expiry_date, 23) AS expiry_date,
           status
    FROM dbo.Voucher
    WHERE customer_id = @customer_id
      AND (promo_code LIKE 'YALLA15[_]%' OR promo_code LIKE 'YALLA25[_]%')
    ORDER BY voucher_id DESC;
END;
GO

IF OBJECT_ID('dbo.sp_ClaimCourierVoucher', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_ClaimCourierVoucher;
GO
CREATE PROCEDURE dbo.sp_ClaimCourierVoucher
    @customer_id INT
AS
BEGIN
    SET NOCOUNT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.Customer WHERE customer_id = @customer_id)
       OR NOT EXISTS (SELECT 1 FROM dbo.Users WHERE user_id = @customer_id AND account_status = 'Active')
       OR EXISTS (SELECT 1 FROM dbo.Blacklist WHERE customer_id = @customer_id)
    BEGIN
        SELECT 0 AS ok, 0 AS already_claimed, 'Blacklisted or inactive accounts cannot claim vouchers.' AS message;
        RETURN;
    END

    -- Strict 1-voucher limit per customer for Beat the Courier
    IF EXISTS (
        SELECT 1
        FROM dbo.Voucher
        WHERE customer_id = @customer_id
          AND (promo_code LIKE 'YALLA15[_]%' OR promo_code LIKE 'YALLA25[_]%')
    )
    BEGIN
        SELECT TOP 1
               0 AS ok,
               1 AS already_claimed,
               promo_code,
               is_percentage,
               CAST(amount AS FLOAT) AS amount,
               CONVERT(VARCHAR(10), expiry_date, 23) AS expiry_date,
               status,
               'You have already claimed your Beat the Courier reward voucher!' AS message
        FROM dbo.Voucher
        WHERE customer_id = @customer_id
          AND (promo_code LIKE 'YALLA15[_]%' OR promo_code LIKE 'YALLA25[_]%')
        ORDER BY voucher_id DESC;
        RETURN;
    END

    -- Resolve an existing platform Admin ID so voucher creation delegates strictly to MS2 Issue_Voucher
    DECLARE @issuer_admin_id INT;
    SELECT TOP 1 @issuer_admin_id = admin_id
    FROM dbo.Admin
    ORDER BY CASE WHEN role = 'Super Admin' THEN 0 ELSE 1 END, admin_id ASC;

    IF @issuer_admin_id IS NULL
    BEGIN
        SELECT 0 AS ok, 0 AS already_claimed, 'No platform admin is available to issue reward vouchers.' AS message;
        RETURN;
    END

    DECLARE @is_pct BIT = CASE WHEN ABS(CHECKSUM(NEWID())) % 2 = 0 THEN 1 ELSE 0 END;
    DECLARE @amount DECIMAL(10, 2) = CASE WHEN @is_pct = 1 THEN 15.00 ELSE 25.00 END;
    DECLARE @expiry DATE = DATEADD(YEAR, 1, CAST(GETDATE() AS DATE));
    DECLARE @code VARCHAR(30);
    DECLARE @tries INT = 0;
    DECLARE @code_found BIT = 0;

    WHILE @tries < 10
    BEGIN
        SET @code = 'YALLA' + CASE WHEN @is_pct = 1 THEN '15_' ELSE '25_' END
                  + UPPER(LEFT(REPLACE(CAST(NEWID() AS VARCHAR(36)), '-', ''), 6));
        IF NOT EXISTS (SELECT 1 FROM dbo.Voucher WHERE promo_code = @code)
        BEGIN
            SET @code_found = 1;
            BREAK;
        END
        SET @tries = @tries + 1;
    END

    IF @code_found = 0
    BEGIN
        SELECT 0 AS ok, 0 AS already_claimed, 'Could not generate a unique reward promo code. Please try again.' AS message;
        RETURN;
    END

    DECLARE @rc INT;
    EXEC @rc = dbo.Issue_Voucher
        @customer_id = @customer_id,
        @promo_code = @code,
        @is_percentage = @is_pct,
        @amount = @amount,
        @expiry_date = @expiry,
        @admin_id = @issuer_admin_id;

    IF @rc <> 0
    BEGIN
        SELECT 0 AS ok,
               0 AS already_claimed,
               CASE @rc
                   WHEN -2 THEN 'Generated promo code conflicted with an existing voucher. Please try again.'
                   WHEN -3 THEN 'Blacklisted or ineligible accounts cannot claim vouchers.'
                   ELSE 'Could not issue reward voucher right now.'
               END AS message;
        RETURN;
    END

    SELECT 1 AS ok,
           0 AS already_claimed,
           @code AS promo_code,
           @is_pct AS is_percentage,
           CAST(@amount AS FLOAT) AS amount,
           CONVERT(VARCHAR(10), @expiry, 23) AS expiry_date,
           'Unused' AS status,
           'Reward voucher unlocked!' AS message;
END;
GO
-- 7. Check whether a failed Customer login matched a Blacklisted account's exact credentials
IF OBJECT_ID('dbo.h_CustomerBlacklistLoginCheck', 'IF') IS NOT NULL
    DROP FUNCTION dbo.h_CustomerBlacklistLoginCheck;
GO
CREATE FUNCTION dbo.h_CustomerBlacklistLoginCheck (@username VARCHAR(30), @password VARCHAR(30))
RETURNS TABLE
AS
RETURN
(
    SELECT u.user_id,
           u.account_status,
           bl.reason
    FROM dbo.Users u
    INNER JOIN dbo.Customer c ON c.customer_id = u.user_id
    LEFT JOIN dbo.Blacklist bl ON bl.customer_id = u.user_id
    WHERE u.username = @username
      AND u.password = @password
      AND (u.account_status = 'Blacklisted' OR bl.customer_id IS NOT NULL)
);
GO

-- 8. Customer addresses enriched with active-cart status (for smart Reorder selection)
IF OBJECT_ID('dbo.h_MyAddressesWithCartStatus', 'IF') IS NOT NULL
    DROP FUNCTION dbo.h_MyAddressesWithCartStatus;
GO
CREATE FUNCTION dbo.h_MyAddressesWithCartStatus (@customer_id INT)
RETURNS TABLE
AS
RETURN
(
    SELECT a.address_id,
           a.description,
           a.is_active,
           a.zone_id,
           z.zone_name,
           z.delivery_fee,
           CASE WHEN EXISTS (
               SELECT 1 FROM dbo.Cart c
               WHERE c.address_id = a.address_id AND c.status = 'Active'
           ) THEN CAST(1 AS BIT) ELSE CAST(0 AS BIT) END AS has_active_cart
    FROM dbo.Address a
    INNER JOIN dbo.Zone z ON z.zone_id = a.zone_id
    WHERE a.customer_id = @customer_id
);
GO
