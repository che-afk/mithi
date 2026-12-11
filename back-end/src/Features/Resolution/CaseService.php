<?php
declare(strict_types=1);

final class CaseService
{
    public const REASONS = ['Damaged item', 'Wrong item', 'Missing parts', 'Item differs from listing', 'Other'];
    private const SELECT_CASE = "SELECT r.id,r.order_id,r.order_item_id,r.user_id,r.reason,r.status,r.refund_amount,r.requested_at,
        COALESCE(d.kind,'return') AS kind,d.description,o.order_no,o.total AS order_total,o.payment_status AS order_payment_status,
        i.product_name,u.name AS customer,
        i.size,i.color,i.quantity,i.subtotal AS item_subtotal,r.resolved_at,
        (SELECT pi.url FROM product_images pi WHERE pi.product_id=i.product_id ORDER BY pi.sort_order,pi.id LIMIT 1) AS product_image,
        s.owner_id AS seller_id,s.name AS store,ds.complaint,ds.resolution,pa.external_reference,pa.recorded_at AS refund_processed_at,
        (ds.return_id IS NOT NULL AND ds.resolution IS NULL AND EXISTS(
            SELECT 1 FROM m10_events e WHERE e.return_id=r.id AND e.event='Escalated to administrator'
            AND e.id>COALESCE((SELECT MAX(a.id) FROM m10_events a WHERE a.return_id=r.id AND a.event='Dispute opened'),0)
        )) AS escalated,
        EXISTS(SELECT 1 FROM m10_events a WHERE a.return_id=r.id AND a.event='Dispute opened') AS customer_appealed,
        (SELECT pm.method FROM payments pm WHERE pm.order_id=r.order_id ORDER BY pm.id DESC LIMIT 1) AS payment_method,
        (SELECT pm.amount FROM payments pm WHERE pm.order_id=r.order_id ORDER BY pm.id DESC LIMIT 1) AS payment_amount,
        (SELECT pm.status FROM payments pm WHERE pm.order_id=r.order_id ORDER BY pm.id DESC LIMIT 1) AS payment_status
        FROM returns r JOIN orders o ON o.id=r.order_id
        LEFT JOIN m10_details d ON d.return_id=r.id LEFT JOIN users u ON u.id=r.user_id
        LEFT JOIN order_items i ON i.id=r.order_item_id LEFT JOIN products p ON p.id=i.product_id
        LEFT JOIN stores s ON s.id=p.store_id LEFT JOIN m10_disputes ds ON ds.return_id=r.id
        LEFT JOIN m10_payouts pa ON pa.return_id=r.id";

    public function __construct(private Database $db, private array $user) {}

    private function scope(): array
    {
        return match ($this->user['role']) {
            'customer' => ['r.user_id=?', [$this->user['id']]],
            'seller' => ['s.owner_id=?', [$this->user['id']]],
            'admin','support','finance' => ['1=1', []],
            default => throw new HttpError('Unknown role.', 403),
        };
    }

    public function overview(): array
    {
        [$scope,$args] = $this->scope();
        $rows = $this->db->query(self::SELECT_CASE." WHERE $scope ORDER BY r.id DESC", $args)->fetchAll();
        $items = [];
        if ($this->user['role'] === 'customer') {
            $deadline = RefundRequestWindow::deadlineSql();
            $items = $this->db->query("SELECT i.id,i.product_name,o.order_no FROM order_items i JOIN orders o ON o.id=i.order_id
                WHERE o.user_id=? AND o.status='delivered' AND o.payment_status='paid'
                AND UTC_TIMESTAMP() < $deadline
                AND o.total>0 AND TRUNCATE(i.subtotal*(o.subtotal-o.discount)/NULLIF(o.subtotal,0),2)>0
                AND NOT EXISTS(SELECT 1 FROM returns r WHERE r.order_id=o.id AND (r.order_item_id=i.id OR r.order_item_id IS NULL))
                ORDER BY o.id DESC,i.id", [$this->user['id']])->fetchAll();
        }
        return ['cases'=>$rows,'items'=>$items,'reasons'=>self::REASONS];
    }

    private function caseRecord(int $id): array
    {
        [$scope,$args] = $this->scope();
        $row = $this->db->query(self::SELECT_CASE." WHERE r.id=? AND $scope", [$id,...$args])->fetch();
        if (!$row) throw new HttpError('Case unavailable.',404);
        $row['actions'] = $this->actions($row);
        return $row;
    }

    public function detail(int $id): array
    {
        $row = $this->caseRecord($id);
        $row['history'] = $this->db->query("SELECT e.event,e.note,e.created_at,u.name FROM m10_events e
            JOIN users u ON u.id=e.actor_id WHERE e.return_id=? ORDER BY e.id",[$id])->fetchAll();
        $row['evidence'] = $this->db->query('SELECT id FROM m10_evidence WHERE return_id=?',[$id])->fetchAll(PDO::FETCH_COLUMN);
        if (in_array('record', $row['actions'], true)) {
            $row['payout_review'] = $this->payoutReview($row)['details'];
        }
        return $row;
    }

    private function actions(array $r): array
    {
        $role = $this->user['role'];
        if ($r['complaint'] !== null && $r['resolution'] === null) {
            return match ($role) {
                'support' => $r['escalated'] ? ['support-note'] : ['support-note','escalate'],
                'admin' => $r['escalated'] ? ['approve','reject'] : [],
                default => [],
            };
        }
        return match ($r['status']) {
            'requested' => match ($role) {
                'seller' => ['respond'],
                'support' => ['support-note','escalate'],
                default => [],
            },
            'rejected' => $role === 'customer' && !$r['customer_appealed'] ? ['dispute'] : [],
            'approved' => $role === 'finance' ? ['record'] : [],
            default => [],
        };
    }

    private function event(int $id,string $event,string $note): void
    {
        $this->db->query('INSERT INTO m10_events(return_id,actor_id,event,note) VALUES (?,?,?,?)',
            [$id,$this->user['id'],$event,$note]);
    }

    private function insertRecord(string $table, array $fields): int
    {
        $columns = implode(',', array_keys($fields));
        $parameters = implode(',', array_fill(0, count($fields), '?'));
        $values = array_values($fields);
        $column = $this->db->query("SHOW COLUMNS FROM $table LIKE 'id'")->fetch();
        if (str_contains($column['Extra'] ?? '', 'auto_increment')) {
            $this->db->query("INSERT INTO $table ($columns) VALUES ($parameters)", $values);
            return $this->db->id();
        }

        // The TiDB reference tables for returns and notifications require explicit IDs.
        for ($attempt = 1; ; $attempt++) {
            $latest = $this->db->query("SELECT id FROM $table ORDER BY id DESC LIMIT 1 FOR UPDATE")->fetchColumn();
            $id = (int) $latest + 1;
            try {
                $this->db->query("INSERT INTO $table (id,$columns) VALUES (?,$parameters)", [$id, ...$values]);
                return $id;
            } catch (PDOException $error) {
                if ((int) ($error->errorInfo[1] ?? 0) !== 1062 || $attempt >= 3) {
                    throw $error;
                }
            }
        }
    }

    private function notify(int $id, mixed $recipient,string $action): void
    {
        if ($recipient && $recipient != $this->user['id']) {
            $this->insertRecord('notifications', [
                'user_id' => $recipient,
                'title' => "Case #$id",
                'message' => "Case #$id · $action",
                'kind' => 'return',
            ]);
        }
    }

    public static function note(mixed $value,int $max=1000): string
    {
        $note = is_string($value) ? trim($value) : '';
        if ($note === '' || strlen($note)>$max) throw new HttpError("Enter a note of 1–$max bytes.",422);
        return $note;
    }

    public function submit(array $input,?array $photo): int
    {
        if ($this->user['role'] !== 'customer') throw new HttpError('Customer access required.',403);
        if ($photo === null) {
            throw new HttpError('Attach a JPEG or PNG evidence photo to file a request.', 422);
        }
        // Leave room for the other statement parameters in MySQL's packet.
        $packetLimit = (int)$this->db->query('SELECT @@SESSION.max_allowed_packet')->fetchColumn();
        if (strlen($photo[1]) + 1024 > $packetLimit) {
            throw new HttpError('This photo exceeds the server upload limit. Try a smaller JPEG or PNG.', 422);
        }
        $kind = $input['kind'] ?? '';
        $reason = $input['reason'] ?? '';
        if (!in_array($kind,['return','refund'],true) || !in_array($reason,self::REASONS,true))
            throw new HttpError('Select a request type and reason.',422);
        $note = self::note($input['note'] ?? '');
        return $this->db->transaction(function () use ($input,$kind,$reason,$note,$photo) {
            $deadline = RefundRequestWindow::deadlineSql();
            $item = $this->db->query("SELECT i.id,i.order_id,o.status,o.payment_status,s.owner_id,
                UTC_TIMESTAMP() >= $deadline AS refund_window_expired,
                LEAST(o.total,GREATEST(0,TRUNCATE(i.subtotal*(o.subtotal-o.discount)/NULLIF(o.subtotal,0),2))) AS amount
                FROM order_items i JOIN orders o ON o.id=i.order_id LEFT JOIN products p ON p.id=i.product_id
                LEFT JOIN stores s ON s.id=p.store_id WHERE i.id=? AND o.user_id=? FOR UPDATE",
                [(int)($input['item'] ?? 0),$this->user['id']])->fetch();
            if (!$item || $item['status']!=='delivered' || $item['payment_status']!=='paid' || $item['amount']<=0)
                throw new HttpError('Choose a delivered, paid item with refundable value.',422);
            if ($this->db->query('SELECT id FROM returns WHERE order_id=? AND (order_item_id=? OR order_item_id IS NULL) FOR UPDATE',
                [$item['order_id'],$item['id']])->fetch()) throw new HttpError('This purchase already has a case.',409);
            if ($item['refund_window_expired']) {
                $days = RefundRequestWindow::DAYS;
                throw new HttpError("The $days-day window to request a return or refund has closed.", 422);
            }
            $id = $this->insertRecord('returns', [
                'order_id' => $item['order_id'],
                'order_item_id' => $item['id'],
                'user_id' => $this->user['id'],
                'reason' => $reason,
                'refund_amount' => $item['amount'],
            ]);
            $this->db->query('INSERT INTO m10_details VALUES (?,?,?)',[$id,$kind,$note]);
            $this->db->query('INSERT INTO m10_evidence(return_id,mime,image_data) VALUES (?,?,?)',[$id,...$photo]);
            $this->event($id,'Request submitted',$note);
            $this->notify($id,$item['owner_id'],'Request filed');
            return $id;
        });
    }

    public function transition(int $id,string $action,array $input): void
    {
        $note = self::note($input['note'] ?? '');
        $this->db->transaction(function () use ($id,$action,$input,$note) {
            // All writers acquire the order lock first, including concurrent line-item refunds.
            $this->db->query('SELECT o.id FROM orders o JOIN returns r ON r.order_id=o.id WHERE r.id=? FOR UPDATE',[$id])->fetch();
            $r = $this->caseRecord($id);
            if (!in_array($action,$r['actions'],true)) throw new HttpError('Action unavailable for this role or case state.',409);
            $state = $r['status'];
            $label = match ($action) {
                'respond'=>'Seller response','approve'=>'Request approved','reject'=>'Request rejected',
                'dispute'=>'Dispute opened','record'=>'Refund recorded',
                'support-note'=>'Support response added','escalate'=>'Escalated to administrator',
            };
            if ($action==='dispute') {
                $this->db->query("INSERT INTO m10_disputes(return_id,complaint) VALUES (?,?)
                    ON DUPLICATE KEY UPDATE complaint=VALUES(complaint),opened_at=NOW(),resolution=NULL,resolved_at=NULL",[$id,$note]);
            }
            if ($action==='escalate' && $r['complaint'] === null) {
                $this->db->query('INSERT INTO m10_disputes(return_id,complaint) VALUES (?,?)',[$id,$note]);
            }
            if (in_array($action,['approve','reject'],true) && $r['complaint']!==null) {
                $this->db->query('UPDATE m10_disputes SET resolution=?,resolved_at=NOW() WHERE return_id=?',[$note,$id]);
            }
            if ($action==='approve') $state='approved';
            if ($action==='reject') $state='rejected';
            if ($action==='record') {
                $this->recordRefund($r);
                $state='refunded';
            }
            if ($state!==$r['status']) {
                $this->db->query("UPDATE returns SET status=?,resolved_at=IF(? IN ('refunded','rejected'),NOW(),NULL) WHERE id=?",[$state,$state,$id]);
            }
            $this->event($id,$label,$note);
            $this->notify($id,$r['user_id'],$label);
            $this->notify($id,$r['seller_id'],$label);
        });
    }

    private function payoutReview(array $case, bool $lock = false): array
    {
        $sql = "SELECT p.id,p.amount,o.total AS order_total,o.payment_status AS order_payment_status
            FROM payments p JOIN orders o ON o.id=p.order_id WHERE p.order_id=? AND p.status='paid'";
        $payments = $this->db->query($sql.($lock ? ' FOR UPDATE' : ''), [$case['order_id']])->fetchAll();
        $paidCount = count($payments);
        $capture = $paidCount === 1 ? $payments[0] : null;
        $orderTotal = $capture['order_total'] ?? $case['order_total'];
        $orderPaymentStatus = $capture['order_payment_status'] ?? $case['order_payment_status'];
        $refundSql = "SELECT refund_amount FROM returns WHERE order_id=? AND status='refunded'";
        $refunds = $this->db->query($refundSql.($lock ? ' FOR UPDATE' : ''), [$case['order_id']])->fetchAll(PDO::FETCH_COLUMN);

        $cents = static fn($amount) => (int)round((float)$amount*100);
        $previous = array_sum(array_map($cents, $refunds));
        $approved = $cents($case['refund_amount']);
        $paid = $capture === null ? null : $cents($capture['amount']);
        $totalRefunded = $previous + $approved;
        $blocker = match (true) {
            $paidCount === 0 => 'No paid payment record was found for this order. Check Payment verification and reconcile the original payment.',
            $paidCount > 1 => 'This order has multiple paid payment records. Reconcile them before recording the refund.',
            $orderPaymentStatus !== 'paid' => 'The order must have a Paid payment status before Finance can record this refund.',
            $paid !== $cents($orderTotal) => 'The recorded paid amount differs from the order total. Reconcile the original payment.',
            $approved <= 0 => 'The approved refund amount must be greater than zero. Review the case amount.',
            $totalRefunded > $paid => 'This refund plus previous refunds exceeds the recorded paid amount. Review the refund amounts.',
            default => null,
        };

        return [
            'payment_id' => $capture['id'] ?? null,
            'fully_refunded' => $paid !== null && $totalRefunded === $paid,
            'details' => [
                'order_total' => $orderTotal,
                'order_payment_status' => $orderPaymentStatus,
                'captured_amount' => $capture['amount'] ?? null,
                'previous_refund_amount' => $previous / 100,
                'approved_refund_amount' => $case['refund_amount'],
                'blocker' => $blocker,
            ],
        ];
    }

    private function recordRefund(array $r): void
    {
        // The order is already locked. Check the live payment before writing a payout.
        $review = $this->payoutReview($r, true);
        if ($review['details']['blocker'] !== null) {
            throw new HttpError($review['details']['blocker'],409);
        }
        $reference = 'MITHI-PAYOUT-'.$r['id'].'-'.strtoupper(bin2hex(random_bytes(6)));
        try {
            $this->db->query('INSERT INTO m10_payouts(return_id,external_reference,recorded_by) VALUES (?,?,?)',[$r['id'],$reference,$this->user['id']]);
        } catch (PDOException $error) {
            if (($error->errorInfo[1] ?? 0)===1062) throw new HttpError('This refund reference has already been recorded.',409);
            throw $error;
        }
        if ($review['fully_refunded']) {
            $this->db->query("UPDATE payments SET status='refunded' WHERE id=?",[$review['payment_id']]);
            $this->db->query("UPDATE orders SET payment_status='refunded' WHERE id=?",[$r['order_id']]);
        }
    }

    public function photo(int $case,int $photo): array
    {
        $this->caseRecord($case);
        return $this->db->query('SELECT mime,image_data FROM m10_evidence WHERE id=? AND return_id=?',[$photo,$case])->fetch()
            ?: throw new HttpError('Evidence unavailable.',404);
    }
}
