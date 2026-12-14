-- DBA template: create a dedicated account first; adapt database, username and host.
GRANT SELECT, INSERT, UPDATE (password_hash,status) ON mithi_v2.users TO 'module10_app'@'localhost';
GRANT SELECT, INSERT ON mithi_v2.m10_staff TO 'module10_app'@'localhost';
GRANT SELECT, UPDATE (name,description,status) ON mithi_v2.stores TO 'module10_app'@'localhost';
GRANT SELECT, UPDATE (brand) ON mithi_v2.products TO 'module10_app'@'localhost';
GRANT SELECT ON mithi_v2.order_items TO 'module10_app'@'localhost';
GRANT SELECT, UPDATE (payment_status) ON mithi_v2.orders TO 'module10_app'@'localhost';
GRANT SELECT, UPDATE (status,reference,paid_at) ON mithi_v2.payments TO 'module10_app'@'localhost';
GRANT SELECT, INSERT, UPDATE (status,resolved_at,approval_source,payout_status,payout_attempt) ON mithi_v2.returns TO 'module10_app'@'localhost';
GRANT SELECT, INSERT ON mithi_v2.m10_details TO 'module10_app'@'localhost';
GRANT SELECT, INSERT ON mithi_v2.m10_evidence TO 'module10_app'@'localhost';
GRANT SELECT, INSERT ON mithi_v2.m10_events TO 'module10_app'@'localhost';
GRANT SELECT, INSERT, UPDATE (complaint,opened_at,resolution,resolved_at) ON mithi_v2.m10_disputes TO 'module10_app'@'localhost';
GRANT SELECT, INSERT ON mithi_v2.m10_payouts TO 'module10_app'@'localhost';
GRANT SELECT, INSERT, UPDATE (is_read) ON mithi_v2.notifications TO 'module10_app'@'localhost';
GRANT SELECT, INSERT, UPDATE, DELETE ON mithi_v2.login_attempts TO 'module10_app'@'localhost';

GRANT SELECT, UPDATE ON mithi_v2.m10_refund_settings TO 'module10_app'@'localhost';
GRANT SELECT, INSERT, UPDATE, DELETE ON mithi_v2.m10_refund_category_rules TO 'module10_app'@'localhost';
GRANT SELECT, INSERT ON mithi_v2.m10_refund_evaluations TO 'module10_app'@'localhost';

-- Staff portal tables and catalog access.
GRANT SELECT, INSERT, UPDATE ON mithi_v2.categories TO 'module10_app'@'localhost';
GRANT SELECT, INSERT, UPDATE (is_active) ON mithi_v2.coupons TO 'module10_app'@'localhost';
GRANT SELECT, INSERT ON mithi_v2.portal_announcements TO 'module10_app'@'localhost';
GRANT SELECT, INSERT, UPDATE (user_id) ON mithi_v2.portal_announcement_reads TO 'module10_app'@'localhost';
GRANT SELECT, INSERT, UPDATE ON mithi_v2.portal_tickets TO 'module10_app'@'localhost';
GRANT SELECT, INSERT ON mithi_v2.portal_commissions TO 'module10_app'@'localhost';
GRANT SELECT, INSERT, UPDATE ON mithi_v2.portal_marketing_events TO 'module10_app'@'localhost';
GRANT SELECT, INSERT, UPDATE ON mithi_v2.portal_review_reports TO 'module10_app'@'localhost';
GRANT SELECT, INSERT, UPDATE ON mithi_v2.portal_catalog_terms TO 'module10_app'@'localhost';
