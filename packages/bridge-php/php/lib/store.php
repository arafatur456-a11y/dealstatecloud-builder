<?php
/**
 * The bridge's local storage: the lead queue, rate-limit hits and a few status values.
 *
 * SQLite (pdo_sqlite, enabled on Hostinger and most cPanel hosts) by default; a JSON file guarded by flock()
 * when SQLite is missing. File names carry a hash of the site's secret, so even on a server that ignores
 * .htaccess (nginx without the rules in the README) they cannot be guessed.
 *
 * Lead ids are the record ids sent to the ERP, which keeps one record per (site, id) and only accepts ids
 * below 10,000,000. An id must never be reused, or an old lead would be overwritten in the ERP, so ids are
 * max(last id + 1, minutes since 2026-01-01 UTC): unique even if this storage is lost or replaced, for
 * about 19 years.
 */
if (!defined('DSB_BRIDGE')) {
    http_response_code(404);
    exit;
}

const DSB_ID_EPOCH = 1767225600; // 2026-01-01T00:00:00Z
const DSB_ID_MAX = 9999999;

function dsb_id_floor(int $now): int
{
    return max(1, intdiv($now - DSB_ID_EPOCH, 60));
}

interface DsbStore
{
    /** Next unused lead id, never below $floor. */
    public function nextId(int $floor): int;

    public function enqueue(int $id, array $lead, int $now): void;

    /** Pending leads whose next try is due, oldest first: [['id' =>, 'lead' =>, 'tries' =>], ...]. */
    public function due(int $now, int $limit): array;

    public function delivered(array $ids, int $now): void;

    public function retry(array $ids, int $nextTry, string $code): void;

    public function failed(array $ids, string $code): void;

    /** Makes every pending lead due now (after the ERP connects the site). */
    public function wake(): void;

    /** Counts a hit for $key; false when $limit hits in $window seconds are already used. */
    public function hit(string $key, int $limit, int $window, int $now): bool;

    public function meta(string $key): ?array;

    public function setMeta(string $key, array $value): void;

    /** ['pending' => n, 'failed' => n, 'delivered' => n] */
    public function counts(): array;

    /** Removes the personal data of leads delivered more than $days ago (the ERP has them). */
    public function prune(int $now, int $days): void;

    public function kind(): string;
}

final class DsbSqliteStore implements DsbStore
{
    /** @var PDO */
    private $db;

    public function __construct(string $file)
    {
        $this->db = new PDO('sqlite:' . $file, null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
        $this->db->exec('PRAGMA busy_timeout = 5000');
        $this->db->exec('CREATE TABLE IF NOT EXISTS leads (
            id INTEGER PRIMARY KEY,
            lead TEXT NOT NULL,
            status TEXT NOT NULL,
            tries INTEGER NOT NULL DEFAULT 0,
            next_try INTEGER NOT NULL,
            created_at INTEGER NOT NULL,
            delivered_at INTEGER,
            code TEXT NOT NULL DEFAULT \'\'
        )');
        $this->db->exec('CREATE INDEX IF NOT EXISTS leads_due ON leads (status, next_try)');
        $this->db->exec('CREATE TABLE IF NOT EXISTS hits (k TEXT NOT NULL, at INTEGER NOT NULL)');
        $this->db->exec('CREATE INDEX IF NOT EXISTS hits_k ON hits (k, at)');
        $this->db->exec('CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL)');
        @chmod($file, 0600);
    }

    public function kind(): string
    {
        return 'sqlite';
    }

    public function nextId(int $floor): int
    {
        $this->db->exec('BEGIN IMMEDIATE');
        try {
            $last = $this->meta('last_id');
            $id = max((int) ($last['id'] ?? 0) + 1, $floor);
            $this->setMeta('last_id', ['id' => $id]);
            $this->db->exec('COMMIT');
            return $id;
        } catch (Throwable $error) {
            $this->db->exec('ROLLBACK');
            throw $error;
        }
    }

    public function enqueue(int $id, array $lead, int $now): void
    {
        $this->db->prepare('INSERT INTO leads (id, lead, status, next_try, created_at) VALUES (?, ?, \'pending\', ?, ?)')
            ->execute([$id, json_encode($lead, JSON_UNESCAPED_UNICODE), $now, $now]);
    }

    public function due(int $now, int $limit): array
    {
        $query = $this->db->prepare('SELECT id, lead, tries FROM leads WHERE status = \'pending\' AND next_try <= ? ORDER BY id LIMIT ?');
        $query->bindValue(1, $now, PDO::PARAM_INT);
        $query->bindValue(2, $limit, PDO::PARAM_INT);
        $query->execute();
        $rows = [];
        foreach ($query->fetchAll(PDO::FETCH_ASSOC) as $row) {
            $rows[] = ['id' => (int) $row['id'], 'lead' => json_decode((string) $row['lead'], true), 'tries' => (int) $row['tries']];
        }
        return $rows;
    }

    private function update(string $sql, array $ids, array $params): void
    {
        if (!$ids) {
            return;
        }
        $marks = implode(',', array_fill(0, count($ids), '?'));
        $this->db->prepare(str_replace(':ids', $marks, $sql))->execute(array_merge($params, array_map('intval', $ids)));
    }

    public function delivered(array $ids, int $now): void
    {
        $this->update('UPDATE leads SET status = \'delivered\', delivered_at = ?, code = \'\' WHERE id IN (:ids)', $ids, [$now]);
    }

    public function retry(array $ids, int $nextTry, string $code): void
    {
        $this->update('UPDATE leads SET tries = tries + 1, next_try = ?, code = ? WHERE id IN (:ids)', $ids, [$nextTry, $code]);
    }

    public function failed(array $ids, string $code): void
    {
        $this->update('UPDATE leads SET status = \'failed\', tries = tries + 1, code = ? WHERE id IN (:ids)', $ids, [$code]);
    }

    public function wake(): void
    {
        $this->db->exec('UPDATE leads SET next_try = 0 WHERE status = \'pending\'');
    }

    public function hit(string $key, int $limit, int $window, int $now): bool
    {
        $this->db->prepare('DELETE FROM hits WHERE at <= ?')->execute([$now - 86400]);
        $query = $this->db->prepare('SELECT COUNT(*) FROM hits WHERE k = ? AND at > ?');
        $query->execute([$key, $now - $window]);
        if ((int) $query->fetchColumn() >= $limit) {
            return false;
        }
        $this->db->prepare('INSERT INTO hits (k, at) VALUES (?, ?)')->execute([$key, $now]);
        return true;
    }

    public function meta(string $key): ?array
    {
        $query = $this->db->prepare('SELECT v FROM meta WHERE k = ?');
        $query->execute([$key]);
        $value = $query->fetchColumn();
        return $value === false ? null : json_decode((string) $value, true);
    }

    public function setMeta(string $key, array $value): void
    {
        $this->db->prepare('INSERT OR REPLACE INTO meta (k, v) VALUES (?, ?)')->execute([$key, json_encode($value, JSON_UNESCAPED_UNICODE)]);
    }

    public function counts(): array
    {
        $counts = ['pending' => 0, 'failed' => 0, 'delivered' => 0];
        foreach ($this->db->query('SELECT status, COUNT(*) AS n FROM leads GROUP BY status')->fetchAll(PDO::FETCH_ASSOC) as $row) {
            $counts[(string) $row['status']] = (int) $row['n'];
        }
        return $counts;
    }

    public function prune(int $now, int $days): void
    {
        $this->db->prepare('UPDATE leads SET lead = \'{}\' WHERE status = \'delivered\' AND delivered_at < ? AND lead <> \'{}\'')
            ->execute([$now - $days * 86400]);
    }
}

/** The same storage in one JSON file, for hosts without pdo_sqlite. Every change holds an exclusive lock. */
final class DsbJsonStore implements DsbStore
{
    /** @var string */
    private $file;

    public function __construct(string $file)
    {
        $this->file = $file;
        if (!is_file($file)) {
            $this->write(['meta' => [], 'leads' => [], 'hits' => []]);
        }
    }

    public function kind(): string
    {
        return 'json';
    }

    private function read(): array
    {
        $data = json_decode((string) @file_get_contents($this->file), true);
        return is_array($data) ? $data + ['meta' => [], 'leads' => [], 'hits' => []] : ['meta' => [], 'leads' => [], 'hits' => []];
    }

    private function write(array $data): void
    {
        $tmp = $this->file . '.' . bin2hex(random_bytes(4)) . '.tmp';
        if (file_put_contents($tmp, json_encode($data, JSON_UNESCAPED_UNICODE)) === false || !rename($tmp, $this->file)) {
            @unlink($tmp);
            throw new RuntimeException('storage is not writable');
        }
        @chmod($this->file, 0600);
    }

    /** Runs $change on the data under an exclusive lock and saves what it returns. */
    private function change(callable $change)
    {
        $lock = fopen($this->file . '.lock', 'c');
        if ($lock === false || !flock($lock, LOCK_EX)) {
            throw new RuntimeException('storage lock failed');
        }
        try {
            $data = $this->read();
            $result = $change($data);
            $this->write($data);
            return $result;
        } finally {
            flock($lock, LOCK_UN);
            fclose($lock);
        }
    }

    public function nextId(int $floor): int
    {
        return $this->change(function (array &$data) use ($floor) {
            $id = max((int) ($data['meta']['last_id']['id'] ?? 0) + 1, $floor);
            $data['meta']['last_id'] = ['id' => $id];
            return $id;
        });
    }

    public function enqueue(int $id, array $lead, int $now): void
    {
        $this->change(function (array &$data) use ($id, $lead, $now) {
            $data['leads'][(string) $id] = ['lead' => $lead, 'status' => 'pending', 'tries' => 0, 'next_try' => $now, 'created_at' => $now, 'delivered_at' => null, 'code' => ''];
        });
    }

    public function due(int $now, int $limit): array
    {
        $rows = [];
        foreach ($this->read()['leads'] as $id => $row) {
            if ($row['status'] === 'pending' && (int) $row['next_try'] <= $now) {
                $rows[] = ['id' => (int) $id, 'lead' => $row['lead'], 'tries' => (int) $row['tries']];
            }
        }
        usort($rows, static function (array $a, array $b): int {
            return $a['id'] <=> $b['id'];
        });
        return array_slice($rows, 0, $limit);
    }

    private function each(array $ids, callable $apply): void
    {
        $this->change(function (array &$data) use ($ids, $apply) {
            foreach ($ids as $id) {
                if (isset($data['leads'][(string) $id])) {
                    $apply($data['leads'][(string) $id]);
                }
            }
        });
    }

    public function delivered(array $ids, int $now): void
    {
        $this->each($ids, static function (array &$row) use ($now) {
            $row['status'] = 'delivered';
            $row['delivered_at'] = $now;
            $row['code'] = '';
        });
    }

    public function retry(array $ids, int $nextTry, string $code): void
    {
        $this->each($ids, static function (array &$row) use ($nextTry, $code) {
            $row['tries'] = (int) $row['tries'] + 1;
            $row['next_try'] = $nextTry;
            $row['code'] = $code;
        });
    }

    public function failed(array $ids, string $code): void
    {
        $this->each($ids, static function (array &$row) use ($code) {
            $row['status'] = 'failed';
            $row['tries'] = (int) $row['tries'] + 1;
            $row['code'] = $code;
        });
    }

    public function wake(): void
    {
        $this->change(static function (array &$data) {
            foreach ($data['leads'] as &$row) {
                if ($row['status'] === 'pending') {
                    $row['next_try'] = 0;
                }
            }
        });
    }

    public function hit(string $key, int $limit, int $window, int $now): bool
    {
        return $this->change(static function (array &$data) use ($key, $limit, $window, $now) {
            foreach ($data['hits'] as $k => $times) {
                $data['hits'][$k] = array_values(array_filter($times, static function ($at) use ($now) {
                    return $at > $now - 86400;
                }));
                if (!$data['hits'][$k]) {
                    unset($data['hits'][$k]);
                }
            }
            $recent = array_filter($data['hits'][$key] ?? [], static function ($at) use ($now, $window) {
                return $at > $now - $window;
            });
            if (count($recent) >= $limit) {
                return false;
            }
            $data['hits'][$key][] = $now;
            return true;
        });
    }

    public function meta(string $key): ?array
    {
        $value = $this->read()['meta'][$key] ?? null;
        return is_array($value) ? $value : null;
    }

    public function setMeta(string $key, array $value): void
    {
        $this->change(static function (array &$data) use ($key, $value) {
            $data['meta'][$key] = $value;
        });
    }

    public function counts(): array
    {
        $counts = ['pending' => 0, 'failed' => 0, 'delivered' => 0];
        foreach ($this->read()['leads'] as $row) {
            $counts[$row['status']] = ($counts[$row['status']] ?? 0) + 1;
        }
        return $counts;
    }

    public function prune(int $now, int $days): void
    {
        $this->change(static function (array &$data) use ($now, $days) {
            foreach ($data['leads'] as &$row) {
                if ($row['status'] === 'delivered' && (int) $row['delivered_at'] < $now - $days * 86400) {
                    $row['lead'] = [];
                }
            }
        });
    }
}

/** Opens the configured storage; null when the storage folder cannot be written. */
function dsb_open_store(array $config): ?DsbStore
{
    $dir = (string) ($config['storage_dir'] ?? '');
    if ($dir === '') {
        $dir = dirname(__DIR__) . '/storage';
    }
    if (!is_dir($dir) && !@mkdir($dir, 0700, true)) {
        return null;
    }
    if (!is_writable($dir)) {
        return null;
    }
    $name = 'bridge-' . substr(hash('sha256', 'dsb-storage|' . (string) ($config['secret'] ?? '')), 0, 20);
    $kind = (string) ($config['storage'] ?? 'auto');
    try {
        if ($kind !== 'json' && extension_loaded('pdo_sqlite')) {
            return new DsbSqliteStore($dir . '/' . $name . '.sqlite');
        }
        return new DsbJsonStore($dir . '/' . $name . '.json');
    } catch (Throwable $error) {
        error_log('[dsb-bridge] storage: ' . $error->getMessage());
        return null;
    }
}
