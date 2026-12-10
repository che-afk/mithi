-- Run in MySQL 8+ or MariaDB 10.5+. Ranked items by recorded refunds per store.
WITH item_refunds AS (
 SELECT s.id AS store_id,s.name AS store,i.product_id,i.product_name,
        COUNT(*) AS refunds,SUM(r.refund_amount) AS refunded
 FROM returns r JOIN order_items i ON i.id=r.order_item_id
 JOIN products p ON p.id=i.product_id JOIN stores s ON s.id=p.store_id
 WHERE r.status='refunded'
 GROUP BY s.id,s.name,i.product_id,i.product_name
)
SELECT item_refunds.*,
 DENSE_RANK() OVER(PARTITION BY store_id ORDER BY refunded DESC) AS store_rank
FROM item_refunds ORDER BY store_id,store_rank,product_name;

EXPLAIN SELECT id,event,note FROM m10_events WHERE return_id=1 ORDER BY id;
