<?php
/**
 * Plugin Name: Cercle 127 - Pont Framework 127 (Terra, Naïa, app)
 * Description: Relie l'application et la lecture détaillée de Terra à Framework 127. Publie palm.reading.completed et emotion.submitted dans l'Event Bus (en interne, sans jeton exposé), laisse la Conscience choisir la Sœur (Naïa pour les émotions et l'apaisement, Alka pour les rêves récurrents, Terra pour l'ancrage, Ignis pour un petit pas, Irma pour les choix, Astria pour les aspirations). « Ce que le Cercle retient de moi » dans Mon Grimoire : garder ou oublier chaque souvenir ; seuls les souvenirs gardés sont transmis aux Sœurs., et propose des souvenirs (memory_candidate_emitted, à valider) uniquement avec l'accord explicite de la personne. Effacement : retirer une lecture ou supprimer son compte efface ses souvenirs. Sans Framework 127 actif, l'extension ne fait rien.
 * Version: 1.5.0
 * Author: Le Cercle 127
 * Requires PHP: 7.4
 */

if (!defined('ABSPATH')) {
    exit;
}

final class C127_Pont_F127 {
    const VERSION = '1.5.0';
    const NS = 'c127-f127/v1';
    const DAILY_LIMIT = 3;

    public static function init(): void {
        add_action('c127_palm_detailed_saved', [__CLASS__, 'on_palm_saved'], 10, 3);
        add_action('c127_palm_detailed_deleted', [__CLASS__, 'on_palm_deleted'], 10, 2);
        add_action('delete_user', [__CLASS__, 'on_user_deleted'], 10, 1);
        add_action('rest_api_init', [__CLASS__, 'routes']);
        add_action('init', [__CLASS__, 'migrate_memory_table'], 20);
        add_filter('the_content', [__CLASS__, 'widget_content'], 20);
        add_shortcode('c127_soeur', [__CLASS__, 'shortcode']);
    }

    /* ---------- 0. Migration unique : table f127_memories héritée d'un ancien schéma ---------- */

    const MEM_MIGRATION = 'c127_f127_memories_schema_v1';

    /**
     * L'ancienne table impose uuid (CHAR 36, unique, sans défaut), user_id et updated_at.
     * Le Framework 0.3.x n'écrit pas ces colonnes : MySQL met uuid à '' et la 2e écriture
     * échoue en silence (doublon). On les rend facultatives ; rien n'est supprimé.
     * Retour arrière : voir docs/f127-memories-migration.md.
     */
    public static function migrate_memory_table(): void {
        if (get_option(self::MEM_MIGRATION) === 'done' || !class_exists('F127_Runtime')) {
            return;
        }
        global $wpdb;
        $m = F127_Runtime::memories_table();
        if ($wpdb->get_var($wpdb->prepare('SHOW TABLES LIKE %s', $m)) !== $m) {
            return;
        }
        if (get_transient('c127_f127_mig_lock')) {
            return;
        }
        set_transient('c127_f127_mig_lock', 1, 120);
        $cols = [];
        foreach ((array) $wpdb->get_results("SHOW COLUMNS FROM {$m}", ARRAY_A) as $c) {
            $cols[$c['Field']] = $c;
        }
        $log = [];
        if (isset($cols['uuid'])) {
            // La ligne existante garde un identifiant réel, puis la colonne devient facultative.
            $log[] = $wpdb->query("UPDATE {$m} SET uuid = UUID() WHERE uuid = '' OR uuid IS NULL");
            $log[] = $wpdb->query("ALTER TABLE {$m} MODIFY uuid CHAR(36) NULL DEFAULT NULL");
        }
        if (isset($cols['user_id'])) {
            $log[] = $wpdb->query("ALTER TABLE {$m} MODIFY user_id BIGINT UNSIGNED NOT NULL DEFAULT 0");
        }
        if (isset($cols['updated_at'])) {
            $log[] = $wpdb->query("ALTER TABLE {$m} MODIFY updated_at DATETIME NULL DEFAULT NULL");
        }
        $ok = !in_array(false, $log, true);
        update_option(self::MEM_MIGRATION, $ok ? 'done' : 'failed:' . mb_substr((string) $wpdb->last_error, 0, 160), false);
        delete_transient('c127_f127_mig_lock');
    }

    private static function memory_schema_state(): array {
        global $wpdb;
        $state = ['migration' => (string) get_option(self::MEM_MIGRATION, 'pending')];
        if (class_exists('F127_Runtime')) {
            $m = F127_Runtime::memories_table();
            $u = $wpdb->get_row($wpdb->prepare("SHOW COLUMNS FROM {$m} LIKE %s", 'uuid'), ARRAY_A);
            $state['uuid_nullable'] = $u ? ($u['Null'] === 'YES') : null;
        }
        return $state;
    }

    /* ---------- Outils ---------- */

    public static function ready(): bool {
        return class_exists('F127_Observability') && is_callable(['F127_Observability', 'append_event']);
    }

    /** Identifiant pseudonyme stable : la mémoire F127 ne contient jamais l'identité. */
    public static function subject_ref(int $user_id): string {
        return 'u_' . substr(hash_hmac('sha256', (string) $user_id, wp_salt('auth')), 0, 24);
    }

    /** Publication interne, identique au bus : Observability puis f127_event_published. */
    public static function publish(array $event) {
        if (!self::ready()) {
            return false;
        }
        $event['timestamp'] = $event['timestamp'] ?? gmdate('c');
        $logged = F127_Observability::append_event($event);
        if (is_wp_error($logged)) {
            return false;
        }
        if (empty($logged['idempotent'])) {
            do_action('f127_event_published', $event, $logged);
        }
        return $logged;
    }

    /** Proposition de souvenir : reste « pending » jusqu'à validation humaine dans Framework 127. */
    private static function propose_memory(string $corr, string $agent, string $capability, array $candidate): void {
        self::publish([
            'event_id' => $corr . ':memory_candidate_emitted',
            'event_type' => 'memory_candidate_emitted',
            'correlation_id' => $corr,
            'agent' => $agent,
            'capability' => $capability,
            'status' => 'emitted',
            'memory_policy' => 'manual',
            'memory_origin' => 'c127_user_consent',
            'memory_candidates' => [array_merge([
                'source_id' => $corr,
                'origin' => 'c127_user_consent',
                'consent' => 'explicit',
            ], $candidate)],
            'payload_summary' => ['origin' => 'wordpress.c127_pont_f127', 'consent' => 'explicit'],
        ]);
    }

    /** Efface candidates et mémoires F127 d'une personne (et d'une corrélation précise si donnée). */
    private static function erase(string $subject_ref, string $corr = ''): int {
        global $wpdb;
        if (!class_exists('F127_Runtime')) {
            return 0;
        }
        $count = 0;
        $c = F127_Runtime::candidates_table();
        $m = F127_Runtime::memories_table();
        if ($wpdb->get_var($wpdb->prepare('SHOW TABLES LIKE %s', $m)) === $m && $wpdb->get_var($wpdb->prepare('SHOW TABLES LIKE %s', $c)) === $c) {
            // Les souvenirs gardés sont rattachés à la personne par leur proposition d'origine.
            $like0 = '%' . $wpdb->esc_like('"subject_ref":"' . $subject_ref . '"') . '%';
            $count += (int) ($corr !== ''
                ? $wpdb->query($wpdb->prepare("DELETE m FROM {$m} m INNER JOIN {$c} k ON k.candidate_id = m.candidate_id WHERE k.metadata LIKE %s AND k.correlation_id = %s", $like0, $corr))
                : $wpdb->query($wpdb->prepare("DELETE m FROM {$m} m INNER JOIN {$c} k ON k.candidate_id = m.candidate_id WHERE k.metadata LIKE %s", $like0)));
        }
        foreach ([F127_Runtime::candidates_table(), F127_Runtime::memories_table()] as $table) {
            if ($wpdb->get_var($wpdb->prepare('SHOW TABLES LIKE %s', $table)) !== $table) {
                continue;
            }
            $like = '%' . $wpdb->esc_like('"subject_ref":"' . $subject_ref . '"') . '%';
            if ($corr !== '') {
                $count += (int) $wpdb->query($wpdb->prepare("DELETE FROM {$table} WHERE correlation_id = %s AND metadata LIKE %s", $corr, $like));
            } else {
                $count += (int) $wpdb->query($wpdb->prepare("DELETE FROM {$table} WHERE metadata LIKE %s", $like));
            }
        }
        return $count;
    }

    /* ---------- 1. Terra : lecture détaillée de la main ---------- */

    public static function on_palm_saved(int $user_id, array $entry, bool $remember): void {
        if (!self::ready() || empty($entry['f127_correlation_id'])) {
            return;
        }
        $corr = (string) $entry['f127_correlation_id'];
        $ref = self::subject_ref($user_id);
        $obs = is_array($entry['observations'] ?? null) ? $entry['observations'] : [];
        $lines = [];
        foreach (['heart', 'head', 'life', 'fate', 'sun'] as $k) {
            $l = $obs['lines'][$k] ?? null;
            if (is_array($l)) {
                $lines[$k] = [
                    'present' => $l['present'] ?? null,
                    'length' => $l['length'] ?? '',
                    'depth' => $l['depth'] ?? '',
                    'shape' => $l['shape'] ?? '',
                ];
            }
        }

        // Trace d'exécution (aucun texte de lecture, aucune photo).
        self::publish([
            'event_id' => $corr . ':palm.reading.completed',
            'event_type' => 'palm.reading.completed',
            'correlation_id' => $corr,
            'agent' => 'terra',
            'capability' => 'hand.symbolic_reading',
            'status' => 'completed',
            'payload_summary' => [
                'origin' => 'wordpress.c127_palm',
                'actor' => $ref,
                'sensitivity' => 'personal',
                'reading_id' => (string) ($entry['id'] ?? ''),
                'photo_kept' => false,
                'memory_consent' => $remember,
            ],
            'result_summary' => [
                'hand' => (string) ($entry['hand'] ?? ''),
                'palm_shape' => (string) ($obs['palm_shape'] ?? ''),
                'element' => (string) ($obs['element'] ?? ''),
                'lines' => $lines,
                'changes' => $entry['changes'] ?? [],
                'confidence' => $entry['confidence'] ?? null,
            ],
        ]);

        if (!$remember) {
            return;
        }

        $parts = [];
        $names = ['heart' => 'cœur', 'head' => 'tête', 'life' => 'vie', 'fate' => 'destin', 'sun' => 'soleil'];
        foreach ($lines as $k => $l) {
            $parts[] = 'ligne de ' . $names[$k] . ' ' . (($l['present'] === false) ? 'absente' : trim(($l['length'] ?: '') . ' ' . ($l['depth'] ?: '')));
        }
        $summary = sprintf(
            'Lecture de la main du %s (%s) : paume %s, élément %s ; %s.',
            wp_date('j F Y', strtotime((string) ($entry['at'] ?? 'now'))),
            'main ' . ($entry['hand'] ?? 'inconnue'),
            $obs['palm_shape'] ?? '?',
            $obs['element'] ?? '?',
            implode(', ', $parts)
        );
        self::propose_memory($corr, 'terra', 'hand.symbolic_reading', [
            'type' => 'context_fact',
            'summary' => $summary,
            'confidence' => is_numeric($entry['confidence'] ?? null) ? (float) $entry['confidence'] : 0.6,
            'sensitivity' => 'medium',
            'subject_ref' => $ref,
            'reading_id' => (string) ($entry['id'] ?? ''),
            'retention' => 'until_user_deletes',
        ]);
    }

    public static function on_palm_deleted(int $user_id, array $entry): void {
        if (!empty($entry['f127_correlation_id'])) {
            self::erase(self::subject_ref($user_id), (string) $entry['f127_correlation_id']);
        }
    }

    public static function on_user_deleted($user_id): void {
        self::erase(self::subject_ref((int) $user_id));
    }

    /* ---------- 2. Demandes aux Sœurs : la Conscience choisit ---------- */

    public static function routes(): void {
        register_rest_route(self::NS, '/emotion', [
            'methods' => 'POST',
            'callback' => [__CLASS__, 'rest_emotion'],
            'permission_callback' => '__return_true',
        ]);
        register_rest_route(self::NS, '/ask', [
            'methods' => 'POST',
            'callback' => [__CLASS__, 'rest_ask'],
            'permission_callback' => '__return_true',
        ]);
        register_rest_route(self::NS, '/chapter-light', [
            'methods' => 'POST',
            'callback' => [__CLASS__, 'rest_chapter_light'],
            'permission_callback' => '__return_true',
        ]);
        register_rest_route(self::NS, '/memories', [
            'methods' => 'GET',
            'callback' => [__CLASS__, 'rest_memories_list'],
            'permission_callback' => '__return_true',
        ]);
        register_rest_route(self::NS, '/memories/(?P<id>\\d+)', [
            'methods' => 'POST',
            'callback' => [__CLASS__, 'rest_memories_act'],
            'permission_callback' => '__return_true',
        ]);
        register_rest_route(self::NS, '/memories/all', [
            'methods' => 'DELETE',
            'callback' => function (WP_REST_Request $r) {
                $r->set_param('action', 'forget_all');
                return self::rest_memories_act($r);
            },
            'permission_callback' => '__return_true',
        ]);
        register_rest_route(self::NS, '/health', [
            'methods' => 'GET',
            'callback' => function () {
                return rest_ensure_response(['ok' => true, 'version' => self::VERSION, 'framework' => self::ready(), 'conscience' => class_exists('F127_Conscience'), 'asks' => array_keys(self::ASKS), 'memory_schema' => self::memory_schema_state()]);
            },
            'permission_callback' => '__return_true',
        ]);
    }

    /** Même authentification que l'application (jeton Bearer vérifié par /cercle127/v1/me), ou session du site. */
    private static function user_id(WP_REST_Request $request): int {
        $auth = (string) $request->get_header('authorization');
        if ($auth !== '' && stripos($auth, 'bearer ') === 0) {
            $me = new WP_REST_Request('GET', '/cercle127/v1/me');
            $me->set_header('authorization', $auth);
            $res = rest_do_request($me);
            if (!$res->is_error() && 200 === $res->get_status()) {
                $d = $res->get_data();
                return isset($d['id']) ? absint($d['id']) : 0;
            }
            return 0;
        }
        return get_current_user_id();
    }

    private const EMOTIONS = [
        'peur' => 'La peur', 'colere' => 'La colère', 'tristesse' => 'La tristesse',
        'culpabilite' => 'La culpabilité', 'confusion' => 'La confusion', 'soulagement' => 'Le soulagement',
    ];

    /**
     * Liste blanche des demandes ouvertes au public. Chaque entrée fixe le type d'événement
     * envoyé à la Conscience (qui choisit elle-même la Sœur), la source et le quota du jour.
     */
    private const ASKS = [
        'alka-motifs' => ['event_type' => 'dream.recurring.submitted', 'source' => 'site.alka', 'limit' => 3, 'fallback' => ['alka', 'dream.pattern_analysis']],
        'terra-ancrage' => ['event_type' => 'grounding.requested', 'source' => 'site.terra', 'limit' => 5, 'fallback' => ['terra', 'grounding.exercise']],
        'naia-apaisement' => ['event_type' => 'emotion.regulation.requested', 'source' => 'site.naia', 'limit' => 5, 'fallback' => ['naia', 'emotion.regulation']],
        'ignis-petit-pas' => ['event_type' => 'action.requested', 'source' => 'site.ignis', 'limit' => 3, 'fallback' => ['ignis', 'action.suggestion']],
        'irma-decision' => ['event_type' => 'decision.requested', 'source' => 'site.irma', 'limit' => 3, 'fallback' => ['irma', 'decision.analysis']],
        'astria-aspiration' => ['event_type' => 'aspiration.submitted', 'source' => 'site.astria', 'limit' => 3, 'fallback' => ['astria', 'aspiration.clarification']],
    ];

    private const BODY_PLACES = ['gorge' => 'la gorge', 'poitrine' => 'la poitrine', 'ventre' => 'le ventre', 'tete' => 'la tête', 'epaules' => 'les épaules', 'partout' => 'tout le corps', 'nulle_part' => 'un endroit encore flou'];
    private const ENERGY = ['faible' => 'faible', 'moyenne' => 'moyenne', 'haute' => 'haute'];
    private const HORIZONS = ['5min' => 'cinq minutes, aujourd’hui', 'jour' => 'dans la journée', 'semaine' => 'cette semaine'];
    private const DEADLINES = ['aucune' => 'pas d’échéance', 'semaine' => 'dans la semaine', 'mois' => 'dans le mois', 'urgent' => 'très bientôt'];

    private const DOMAINS = ['lieu' => 'un lieu de vie, une maison, un jardin', 'travail' => 'le travail, la vocation', 'liens' => 'les relations, la famille', 'corps' => 'le corps, la santé, l’énergie', 'creation' => 'la création, un projet personnel', 'communaute' => 'l’engagement, la communauté, la nature'];
    private const ASPIRATION_HORIZONS = ['6mois' => 'dans six mois', '1an' => 'dans un an', '3ans' => 'dans trois ans'];

    private const GROUNDING_CONTEXTS = [
        'cauchemar' => 'au réveil d’un cauchemar',
        'emotion' => 'submergé·e par une émotion',
        'stress' => 'stressé·e, la tête pleine',
        'dispersion' => 'dispersé·e, coupé·e de son corps',
    ];

    /** Contrôles communs : connexion, accord, Framework prêt, quota du jour. */
    private static function guard(WP_REST_Request $request, string $bucket, int $limit) {
        $user_id = self::user_id($request);
        if (!$user_id) {
            return new WP_Error('c127_f127_auth', 'Connexion requise.', ['status' => 401]);
        }
        $p = (array) $request->get_json_params();
        if (true !== ($p['consent'] ?? false)) {
            return new WP_Error('c127_f127_consent', 'Ton accord est nécessaire pour qu’une Sœur te réponde.', ['status' => 400]);
        }
        if (!self::ready() || !class_exists('F127_Conscience')) {
            return new WP_Error('c127_f127_unavailable', 'Les Sœurs se reposent un instant. Réessaie plus tard.', ['status' => 503]);
        }
        $day_key = 'c127_f127_' . $bucket . '_' . $user_id . '_' . gmdate('Ymd');
        $used = (int) get_transient($day_key);
        if ($used >= $limit) {
            return new WP_Error('c127_f127_limit', 'Les Sœurs t’ont déjà répondu plusieurs fois aujourd’hui. Reviens demain.', ['status' => 429]);
        }
        set_transient($day_key, $used + 1, DAY_IN_SECONDS);
        self::$last_quota = $day_key;
        return $user_id;
    }

    private static $last_quota = '';

    /** Une Sœur muette ne doit pas coûter une demande à la personne. */
    private static function refund(): void {
        if (self::$last_quota !== '') {
            $n = (int) get_transient(self::$last_quota);
            set_transient(self::$last_quota, max(0, $n - 1), DAY_IN_SECONDS);
        }
    }

    private static function lang(array $p): string {
        $lang = (string) ($p['lang'] ?? 'fr');
        return in_array($lang, ['fr', 'en', 'es', 'it', 'de'], true) ? $lang : 'fr';
    }

    private static function clean_list($items, int $max, int $len): array {
        $out = [];
        foreach ((array) $items as $it) {
            $it = trim(mb_substr(sanitize_text_field((string) $it), 0, $len));
            if ($it !== '' && !in_array(mb_strtolower($it), array_map('mb_strtolower', $out), true)) {
                $out[] = $it;
            }
            if (count($out) >= $max) {
                break;
            }
        }
        return $out;
    }

    /** Repères de connaissance (knowledge.php) : le rôle de la Sœur est toujours joint, puis les plus proches de la demande, 4 au plus. */
    public static function knowledge_for(string $kind, array $payload): array {
        $sister = explode('-', $kind)[0];
        $bank = include __DIR__ . '/knowledge.php';
        $items = is_array($bank[$sister] ?? null) ? $bank[$sister] : [];
        $text = mb_strtolower(wp_strip_all_tags(wp_json_encode($payload) ?: ''));
        $text = strtr($text, ['é' => 'e', 'è' => 'e', 'ê' => 'e', 'ë' => 'e', 'à' => 'a', 'â' => 'a', 'î' => 'i', 'ï' => 'i', 'ô' => 'o', 'û' => 'u', 'ù' => 'u', 'ç' => 'c', 'œ' => 'oe']);
        $chosen = [];
        $scored = [];
        foreach ($items as $it) {
            if (empty($it['mots'])) { $chosen[] = $it; continue; }
            $hits = 0;
            foreach ($it['mots'] as $m) { if (strpos($text, $m) !== false) { $hits++; } }
            if ($hits > 0) { $scored[] = [$hits, $it]; }
        }
        usort($scored, function ($a, $b) { return $b[0] <=> $a[0]; });
        foreach (array_slice($scored, 0, 3) as $pair) { $chosen[] = $pair[1]; }
        return array_map(function ($it) { return ['id' => $it['id'], 'titre' => $it['titre'], 'texte' => $it['texte']]; }, array_slice($chosen, 0, 4));
    }

    /**
     * Envoie un stimulus à la Conscience et récupère la réponse de la Sœur.
     * Le Framework ne stocke pas le texte de la Sœur (confidentialité) : on le capte au passage,
     * en mémoire seulement, dans la réponse HTTP du Master Worker à NOTRE demande (x-correlation-id).
     */
    private static function ask_conscience(array $stimulus): array {
        $corr = (string) $stimulus['correlation_id'];
        $captured = null;
        $seen = [];
        $catch = function ($response, $args, $url) use ($corr, &$captured, &$seen) {
            $headers = array_change_key_case(is_array($args['headers'] ?? null) ? $args['headers'] : [], CASE_LOWER);
            if ((string) ($headers['x-correlation-id'] ?? '') === $corr && !is_wp_error($response)) {
                $body = (string) wp_remote_retrieve_body($response);
                $seen[] = strlen($body);
                // Plusieurs appels portent cet identifiant : on ne garde que le résultat du Worker.
                if ($captured === null || (strpos($body, '"outputs"') !== false && strpos((string) $captured, '"outputs"') === false)) {
                    $captured = $body;
                }
            }
            return $response;
        };
        add_filter('http_response', $catch, 10, 3);
        $req = new WP_REST_Request('POST', '/f127/v1/conscience/ingest');
        $req->set_header('content-type', 'application/json');
        $req->set_header('x-f127-token', F127_Observability::token());
        $req->set_body(wp_json_encode($stimulus));
        $res = rest_do_request($req);
        remove_filter('http_response', $catch, 10);

        $data = $res->get_data();
        $decision = is_array($data['decision'] ?? null) ? $data['decision']
            : (is_array($data['data']['details']['decision'] ?? null) ? $data['data']['details']['decision'] : []);

        $answer = '';
        $actions = [];
        $raw = is_string($captured) ? trim($captured) : '';
        $raw = preg_replace('/^```(?:json)?\s*|\s*```$/', '', $raw); // ```json … ``` éventuel
        $worker = $raw !== '' ? json_decode($raw, true) : null;
        if (!is_array($worker) && $raw !== '' && preg_match('/\{.*\}/s', $raw, $m)) {
            $worker = json_decode($m[0], true);
        }
        if (is_array($worker)) {
            $out = $worker['data']['outputs'] ?? $worker['outputs'] ?? [];
            if (is_array($out)) {
                $answer = (string) ($out['response'] ?? '');
                if (trim($answer) === '') { // certains rôles rédigent ailleurs (reading, analysis…)
                    foreach (['reading', 'analysis', 'interpretation', 'message', 'text', 'summary'] as $k) {
                        if (is_string($out[$k] ?? null) && trim($out[$k]) !== '') { $answer = $out[$k]; break; }
                    }
                }
                if (trim($answer) === '' && !empty($out['hypotheses'])) {
                    $answer = implode("\n\n", array_filter(array_map(function ($h) { return is_string($h) ? $h : (string) ($h['text'] ?? $h['hypothesis'] ?? ''); }, (array) $out['hypotheses'])));
                }
                foreach ((array) ($out['suggested_actions'] ?? []) as $a) {
                    if (is_string($a) && trim($a) !== '') {
                        $actions[] = mb_substr(wp_strip_all_tags($a), 0, 300);
                    }
                }
            }
        }
        return [
            'ok' => !$res->is_error() && $answer !== '',
            'decision' => $decision,
            'answer' => self::clip(wp_strip_all_tags($answer), 6000),
            'suggestions' => array_slice($actions, 0, 3),
            'diagnostic' => [
                'worker_seen' => $captured !== null,
                'worker_bytes' => is_string($captured) ? strlen($captured) : 0,
                'responses_seen' => $seen,
                'worker_json' => is_array($worker),
                'worker_keys' => is_array($worker) ? array_slice(array_keys((array) ($worker['data']['outputs'] ?? $worker['outputs'] ?? $worker)), 0, 10) : [],
                'worker_status' => is_array($worker) ? (string) ($worker['data']['status'] ?? '') : '',
                'conscience_status' => $res->get_status(),
            ],
        ];
    }

    /** Coupe un texte trop long à la fin d'une phrase, jamais au milieu d'un mot. */
    private static function clip(string $text, int $max): string {
        $text = trim($text);
        if (mb_strlen($text) <= $max) {
            return $text;
        }
        $cut = mb_substr($text, 0, $max);
        $end = max((int) mb_strrpos($cut, '. '), (int) mb_strrpos($cut, ".\n"), (int) mb_strrpos($cut, '! '), (int) mb_strrpos($cut, '? '));
        return $end > $max / 2 ? mb_substr($cut, 0, $end + 1) : rtrim(mb_substr($cut, 0, (int) mb_strrpos($cut, ' '))) . '…';
    }

    /** Réponse publique ; le diagnostic technique n'est montré qu'aux administrateurs. */
    private static function reply(string $corr, array $r, array $fallback = ['', '']) {
        if (!$r['ok']) {
            self::refund();
        }
        $out = [
            'ok' => $r['ok'],
            'correlation_id' => $corr,
            'sister' => (string) ($r['decision']['agent'] ?? $fallback[0]),
            'capability' => (string) ($r['decision']['capability'] ?? $fallback[1]),
            'reason' => (string) ($r['decision']['reason'] ?? ''),
            'answer' => $r['answer'],
            'suggestions' => $r['suggestions'],
        ];
        if (!$r['ok']) { // forme technique seulement (jamais de contenu), pour comprendre un échec
            $out['diagnostic'] = $r['diagnostic'];
        }
        return rest_ensure_response($out);
    }

    /* ---------- 2a. Émotion du jour (application, Naïa) ---------- */

    public static function rest_emotion(WP_REST_Request $request) {
        $p = (array) $request->get_json_params();
        $key = sanitize_key((string) ($p['emotion'] ?? ''));
        if (!isset(self::EMOTIONS[$key])) {
            return new WP_Error('c127_f127_emotion', 'Émotion inconnue.', ['status' => 400]);
        }
        $user_id = self::guard($request, 'emo', self::DAILY_LIMIT);
        if (is_wp_error($user_id)) {
            return $user_id;
        }
        $ref = self::subject_ref($user_id);
        $corr = 'emo-' . wp_generate_uuid4();
        $recent = [];
        foreach ((array) ($p['recent'] ?? []) as $k => $n) {
            if (isset(self::EMOTIONS[sanitize_key($k)]) && is_numeric($n)) {
                $recent[sanitize_key($k)] = max(0, min(31, (int) $n));
            }
        }
        $r = self::ask_conscience([
            'event_type' => 'emotion.submitted',
            'correlation_id' => $corr,
            'language' => self::lang($p),
            'payload' => [
                'emotion' => self::EMOTIONS[$key],
                'emotion_key' => $key,
                'recent_7_days' => $recent,
                'note' => mb_substr(sanitize_textarea_field((string) ($p['note'] ?? '')), 0, 600),
            ],
            'context' => ['source' => 'app.naia', 'actor' => $ref, 'sensitivity' => 'personal'],
            'constraints' => ['no_side_effects' => true, 'no_diagnosis' => true, 'max_support_sisters' => 2],
            'memory' => self::kept_memories($ref) ?: (object) [],
        ]);
        if (!empty($p['remember'])) {
            self::propose_memory($corr, (string) ($r['decision']['agent'] ?? 'naia'), (string) ($r['decision']['capability'] ?? 'emotion.identification'), [
                'type' => 'emotion_pattern',
                'summary' => sprintf('Émotion notée le %s : %s%s.', wp_date('j F Y'), mb_strtolower(self::EMOTIONS[$key]), !empty($recent[$key]) ? sprintf(' (%d fois sur 7 jours)', $recent[$key]) : ''),
                'confidence' => 0.9,
                'sensitivity' => 'medium',
                'subject_ref' => $ref,
                'retention' => 'until_user_deletes',
            ]);
        }
        return self::reply($corr, $r, ['naia', 'emotion.identification']);
    }

    /* ---------- 2b. Demandes en liste blanche (Alka, Terra…) ---------- */

    /** Éclairage demandé explicitement sur un extrait choisi ; aucune mémoire n'est proposée. */
    public static function rest_chapter_light(WP_REST_Request $request) {
        $p = (array) $request->get_json_params();
        $stages = [
            'oni' => ['dream.recurring.submitted', 'Voir avec douceur ce qui revient, sous forme de questions ouvertes.'],
            'naia' => ['emotion.regulation.requested', 'Accueillir ce qui est exprimé et proposer un appui doux, sans interprétation imposée.'],
            'irma' => ['decision.requested', 'Éclairer un choix possible sans décider à la place de la personne.'],
            'ignis' => ['action.requested', 'Proposer un petit geste réaliste et réversible, sans pression.'],
        ];
        $sister = sanitize_key((string) ($p['sister'] ?? ''));
        $excerpt = trim(mb_substr(sanitize_textarea_field((string) ($p['excerpt'] ?? '')), 0, 1200));
        if (!isset($stages[$sister]) || $excerpt === '') {
            return new WP_Error('c127_f127_input', 'Choisis une Sœur et un extrait à partager.', ['status' => 400]);
        }
        $safety_text = mb_strtolower(remove_accents($excerpt));
        if (preg_match('/\b(me suicider|me tuer|mettre fin a mes jours|en finir avec la vie|je veux mourir|envie de mourir|idees suicidaires)\b/u', $safety_text)) {
            return new WP_Error('c127_f127_support', 'Ne reste pas seul·e : contacte une personne de confiance ou un professionnel. En France, appelle le 3114 ; en danger immédiat, le 15 ou le 112.', ['status' => 400]);
        }
        $user_id = self::guard($request, 'chapter', self::DAILY_LIMIT);
        if (is_wp_error($user_id)) return $user_id;
        $corr = 'chapter-' . wp_generate_uuid4();
        $r = self::ask_conscience([
            'event_type' => $stages[$sister][0],
            'correlation_id' => $corr,
            'language' => self::lang($p),
            'payload' => [
                'excerpt' => $excerpt,
                'requested_sister' => $sister,
                'request' => $stages[$sister][1] . ' Répondre sans diagnostic ni prédiction, sans nommer de méthode ni de théorie, avec une seule question ouverte. Respecter la sécurité en cas de détresse.',
            ],
            'context' => ['source' => 'app.chapter', 'actor' => self::subject_ref($user_id), 'sensitivity' => 'personal'],
            'constraints' => ['no_side_effects' => true, 'no_diagnosis' => true, 'max_support_sisters' => 1],
            'memory' => (object) [],
        ]);
        // La Conscience choisit la Sœur : ne jamais attribuer une réponse à une autre.
        return self::reply($corr, $r);
    }

    public static function rest_ask(WP_REST_Request $request) {
        $p = (array) $request->get_json_params();
        $kind = sanitize_key((string) ($p['kind'] ?? ''));
        if (!isset(self::ASKS[$kind])) {
            return new WP_Error('c127_f127_kind', 'Demande inconnue.', ['status' => 400]);
        }
        $cfg = self::ASKS[$kind];

        // Validation propre à chaque demande, avant de consommer le quota.
        if ('alka-motifs' === $kind) {
            $motifs = self::clean_list($p['motifs'] ?? [], 6, 60);
            if (!$motifs) {
                return new WP_Error('c127_f127_input', 'Indique au moins un élément qui revient dans tes rêves.', ['status' => 400]);
            }
            $freq = in_array($p['frequency'] ?? '', ['parfois', 'souvent', 'chaque_semaine', 'depuis_longtemps'], true) ? $p['frequency'] : 'souvent';
            $payload = [
                'recurring_motifs' => $motifs,
                'frequency' => $freq,
                'dream_excerpt' => mb_substr(sanitize_textarea_field((string) ($p['excerpt'] ?? '')), 0, 1200),
                'feeling' => mb_substr(sanitize_text_field((string) ($p['feeling'] ?? '')), 0, 120),
                'request' => 'Repérer la répétition de ces motifs et leurs liens avec la vie éveillée, sans les interpréter : l’interprétation des rêves relève d’Oni. Sans imposer de vérité. Tutoyer.',
            ];
        } elseif ('naia-apaisement' === $kind) {
            $key = sanitize_key((string) ($p['emotion'] ?? ''));
            if (!isset(self::EMOTIONS[$key])) {
                return new WP_Error('c127_f127_input', 'Choisis l’émotion que tu ressens.', ['status' => 400]);
            }
            $where = sanitize_key((string) ($p['body'] ?? 'nulle_part'));
            $payload = [
                'emotion' => self::EMOTIONS[$key],
                'emotion_key' => $key,
                'intensity' => max(1, min(5, (int) ($p['intensity'] ?? 3))),
                'body_location' => self::BODY_PLACES[$where] ?? 'un endroit encore flou',
                'note' => mb_substr(sanitize_textarea_field((string) ($p['note'] ?? '')), 0, 400),
                'request' => 'Aider à apaiser cette émotion maintenant : la reconnaître, la situer dans le corps, puis un geste ou une respiration simple. Tutoyer.',
            ];
        } elseif ('ignis-petit-pas' === $kind) {
            $insight = trim(mb_substr(sanitize_textarea_field((string) ($p['insight'] ?? '')), 0, 600));
            if (mb_strlen($insight) < 8) {
                return new WP_Error('c127_f127_input', 'Écris en une phrase ce que tu as compris ou ce que tu veux transformer.', ['status' => 400]);
            }
            $energy = sanitize_key((string) ($p['energy'] ?? 'moyenne'));
            $horizon = sanitize_key((string) ($p['horizon'] ?? 'jour'));
            $payload = [
                'insight' => $insight,
                'energy' => self::ENERGY[$energy] ?? 'moyenne',
                'horizon' => self::HORIZONS[$horizon] ?? 'dans la journée',
                'request' => 'Proposer UN petit pas concret, réversible et adapté à cette énergie, avec un signal simple de réussite. Tutoyer.',
            ];
        } elseif ('irma-decision' === $kind) {
            $question = trim(mb_substr(sanitize_text_field((string) ($p['question'] ?? '')), 0, 300));
            $options = self::clean_list($p['options'] ?? [], 4, 160);
            if (mb_strlen($question) < 6 || count($options) < 2) {
                return new WP_Error('c127_f127_input', 'Écris ta question et au moins deux options.', ['status' => 400]);
            }
            $deadline = sanitize_key((string) ($p['deadline'] ?? 'aucune'));
            $payload = [
                'question' => $question,
                'options' => $options,
                'what_matters' => mb_substr(sanitize_textarea_field((string) ($p['matters'] ?? '')), 0, 400),
                'deadline' => self::DEADLINES[$deadline] ?? 'pas d’échéance',
                'request' => 'Éclairer le choix sans décider à la place : ce que chaque option protège et coûte, puis une étape réversible pour tester. Tutoyer.',
            ];
        } elseif ('astria-aspiration' === $kind) {
            $grow = trim(mb_substr(sanitize_textarea_field((string) ($p['grow'] ?? '')), 0, 600));
            if (mb_strlen($grow) < 8) {
                return new WP_Error('c127_f127_input', 'Écris en une phrase ce que tu veux faire grandir.', ['status' => 400]);
            }
            $domain = sanitize_key((string) ($p['domain'] ?? 'lieu'));
            $horizon = sanitize_key((string) ($p['horizon'] ?? '1an'));
            $payload = [
                'aspiration' => $grow,
                'domain' => self::DOMAINS[$domain] ?? self::DOMAINS['lieu'],
                'why' => mb_substr(sanitize_textarea_field((string) ($p['why'] ?? '')), 0, 400),
                'horizon' => self::ASPIRATION_HORIZONS[$horizon] ?? 'dans un an',
                'request' => 'Clarifier cette aspiration : les valeurs qu’elle sert, une image concrète de l’horizon, ce qui est déjà là, et une première direction (pas une promesse). Tutoyer.',
            ];
        } else { // terra-ancrage
            $ctx = sanitize_key((string) ($p['context'] ?? ''));
            if (!isset(self::GROUNDING_CONTEXTS[$ctx])) {
                return new WP_Error('c127_f127_input', 'Choisis ce que tu traverses.', ['status' => 400]);
            }
            $payload = [
                'situation' => self::GROUNDING_CONTEXTS[$ctx],
                'situation_key' => $ctx,
                'intensity' => max(1, min(5, (int) ($p['intensity'] ?? 3))),
                'minutes' => in_array((int) ($p['minutes'] ?? 3), [1, 3, 5], true) ? (int) $p['minutes'] : 3,
                'note' => mb_substr(sanitize_textarea_field((string) ($p['note'] ?? '')), 0, 400),
                'request' => 'Un exercice d’ancrage corporel simple, guidé pas à pas, réalisable maintenant. Tutoyer.',
            ];
        }

        $user_id = self::guard($request, $kind, (int) $cfg['limit']);
        if (is_wp_error($user_id)) {
            return $user_id;
        }
        $ref = self::subject_ref($user_id);
        $corr = strtok($kind, '-') . '-' . wp_generate_uuid4();
        $r = self::ask_conscience([
            'event_type' => $cfg['event_type'],
            'correlation_id' => $corr,
            'language' => self::lang($p),
            'payload' => $payload,
            'context' => ['source' => $cfg['source'], 'actor' => $ref, 'sensitivity' => 'personal'],
            'constraints' => ['no_side_effects' => true, 'no_diagnosis' => true, 'max_support_sisters' => 2],
            'memory' => self::kept_memories($ref) ?: (object) [],
            'knowledge' => self::knowledge_for($kind, $payload),
        ]);

        if (!empty($p['remember']) && 'astria-aspiration' === $kind) {
            self::propose_memory($corr, (string) ($r['decision']['agent'] ?? 'astria'), (string) ($r['decision']['capability'] ?? 'aspiration.clarification'), [
                'type' => 'goal',
                'summary' => sprintf('Ce que je veux faire grandir (%s, %s) : %s', $payload['domain'], $payload['horizon'], $payload['aspiration']),
                'confidence' => 0.95,
                'sensitivity' => 'medium',
                'subject_ref' => $ref,
                'retention' => 'until_user_deletes',
            ]);
        }
        if (!empty($p['remember']) && 'naia-apaisement' === $kind) {
            self::propose_memory($corr, (string) ($r['decision']['agent'] ?? 'naia'), (string) ($r['decision']['capability'] ?? 'emotion.regulation'), [
                'type' => 'emotion_pattern',
                'summary' => sprintf('Le %s : %s (intensité %d/5), surtout dans %s.', wp_date('j F Y'), mb_strtolower($payload['emotion']), $payload['intensity'], $payload['body_location']),
                'confidence' => 0.9,
                'sensitivity' => 'medium',
                'subject_ref' => $ref,
                'retention' => 'until_user_deletes',
            ]);
        }
        if (!empty($p['remember']) && 'alka-motifs' === $kind) {
            self::propose_memory($corr, (string) ($r['decision']['agent'] ?? 'alka'), (string) ($r['decision']['capability'] ?? 'dream.pattern_analysis'), [
                'type' => 'dream_pattern',
                'summary' => sprintf('Motifs récurrents notés le %s : %s.', wp_date('j F Y'), implode(', ', $payload['recurring_motifs'])),
                'confidence' => 0.85,
                'sensitivity' => 'medium',
                'subject_ref' => $ref,
                'retention' => 'until_user_deletes',
            ]);
        }
        return self::reply($corr, $r, $cfg['fallback']);
    }

    /* ---------- 3. Widgets du site (pages Alka, Terra, Naïa, Ignis, Irma) ---------- */

    /** Identifiants WordPress (pages ou articles) : Irma est un article (7556). */
    const WIDGET_PAGES = [874 => 'alka-motifs', 878 => 'terra-ancrage', 872 => 'naia-apaisement', 870 => 'ignis-petit-pas', 7556 => 'irma-decision', 876 => 'astria-aspiration'];
    const MEMORY_PAGE = 8354; // Mon Grimoire (« Mon espace » y redirige)

    public static function widget_content(string $content): string {
        if (!is_singular() || !in_the_loop() || !is_main_query()) {
            return $content;
        }
        if ((int) get_the_ID() === self::MEMORY_PAGE) {
            return $content . self::memory_html();
        }
        $kind = self::WIDGET_PAGES[get_the_ID()] ?? '';
        return $kind ? $content . self::widget_html($kind) : $content;
    }

    public static function shortcode($atts): string {
        $kind = sanitize_key((string) (shortcode_atts(['type' => ''], (array) $atts)['type']));
        if ('memoire' === $kind) {
            return self::memory_html();
        }
        return isset(self::ASKS[$kind]) ? self::widget_html($kind) : '';
    }

    private static function assets(): void {
        $base = plugin_dir_url(__FILE__);
        wp_enqueue_style('c127-soeurs-ask', $base . 'soeurs-ask.css', [], self::VERSION);
        wp_enqueue_script('c127-soeurs-ask', $base . 'soeurs-ask.js', [], self::VERSION, true);
        $pages = [];
        foreach (self::WIDGET_PAGES as $id => $k) {
            $pages[$k] = (string) get_permalink($id);
        }
        wp_localize_script('c127-soeurs-ask', 'C127Ask', [
            'rest' => esc_url_raw(rest_url(self::NS . '/ask')),
            'memories' => esc_url_raw(rest_url(self::NS . '/memories')),
            'nonce' => wp_create_nonce('wp_rest'),
            'loggedIn' => is_user_logged_in(),
            'login' => esc_url_raw(wp_login_url(get_permalink())),
            'pages' => $pages,
        ]);
    }

    private static function widget_html(string $kind): string {
        self::assets();
        ob_start();
        if ('alka-motifs' === $kind) { ?>
<section class="c127ask c127ask--alka" id="c127-ask-alka-motifs" data-c127-ask="alka-motifs" style="--ask-accent:#c8a6f0">
  <p class="c127ask__eyebrow">Alka · Tisseuse des connexions</p>
  <h2 class="c127ask__title">Ce qui revient dans tes rêves</h2>
  <p class="c127ask__lead">Un lieu, une personne, un animal, une sensation qui reviennent ? Alka cherche le fil qui les relie, et ce qu’il dit peut-être de ta vie éveillée.</p>
  <form class="c127ask__form" novalidate>
    <label class="c127ask__label" for="c127ask-motifs">Les éléments qui reviennent <small>(séparés par des virgules)</small></label>
    <input class="c127ask__input" id="c127ask-motifs" name="motifs" type="text" maxlength="300" placeholder="ex. l’eau, une maison inconnue, être en retard" required>
    <fieldset class="c127ask__chips"><legend class="c127ask__label">Depuis quand ?</legend>
      <label><input type="radio" name="frequency" value="parfois"> De temps en temps</label>
      <label><input type="radio" name="frequency" value="souvent" checked> Souvent</label>
      <label><input type="radio" name="frequency" value="chaque_semaine"> Chaque semaine</label>
      <label><input type="radio" name="frequency" value="depuis_longtemps"> Depuis des années</label>
    </fieldset>
    <label class="c127ask__label" for="c127ask-excerpt">Un rêve où ils apparaissent <small>(facultatif)</small></label>
    <textarea class="c127ask__input" id="c127ask-excerpt" name="excerpt" rows="3" maxlength="1200" placeholder="Quelques lignes suffisent…"></textarea>
    <?php self::consent_fields('ces motifs'); ?>
    <button class="c127ask__send" type="submit">Demander à la Sœur la plus juste</button>
  </form>
  <div class="c127ask__out" aria-live="polite"></div>
</section>
<script>/* Dans l'application, ces demandes passeront par le compte de l'app (version 1.1) : on masque ici. */(function(s){if(window.ReactNativeWebView&&s){s.hidden=true;s.style.display='none';}})(document.currentScript&&document.currentScript.previousElementSibling);</script>
<?php } elseif ('terra-ancrage' === $kind) { ?>
<section class="c127ask c127ask--terra" id="c127-ask-terra-ancrage" data-c127-ask="terra-ancrage" style="--ask-accent:#9fcf8f">
  <p class="c127ask__eyebrow">Terra · Gardienne de l’ancrage</p>
  <h2 class="c127ask__title">Revenir dans ton corps, maintenant</h2>
  <p class="c127ask__lead">Dis ce que tu traverses : la Sœur la plus juste te guide pas à pas dans un exercice d’ancrage court.</p>
  <form class="c127ask__form" novalidate>
    <fieldset class="c127ask__chips"><legend class="c127ask__label">En ce moment, je suis…</legend>
      <label><input type="radio" name="context" value="cauchemar"> Au réveil d’un cauchemar</label>
      <label><input type="radio" name="context" value="emotion"> Submergé·e par une émotion</label>
      <label><input type="radio" name="context" value="stress" checked> Stressé·e, la tête pleine</label>
      <label><input type="radio" name="context" value="dispersion"> Dispersé·e, ailleurs</label>
    </fieldset>
    <label class="c127ask__label" for="c127ask-intensity">Intensité : <output data-intensity-out>3</output> / 5</label>
    <input class="c127ask__range" id="c127ask-intensity" name="intensity" type="range" min="1" max="5" value="3">
    <fieldset class="c127ask__chips"><legend class="c127ask__label">J’ai…</legend>
      <label><input type="radio" name="minutes" value="1"> 1 minute</label>
      <label><input type="radio" name="minutes" value="3" checked> 3 minutes</label>
      <label><input type="radio" name="minutes" value="5"> 5 minutes</label>
    </fieldset>
    <?php self::consent_fields(''); ?>
    <button class="c127ask__send" type="submit">Recevoir mon exercice d’ancrage</button>
  </form>
  <div class="c127ask__out" aria-live="polite"></div>
  <p class="c127ask__notice">Un exercice de bien-être, pas un soin. En cas de détresse, appelle le 3114 (gratuit, 24 h/24).</p>
</section>
<script>/* Dans l'application, ces demandes passeront par le compte de l'app (version 1.1) : on masque ici. */(function(s){if(window.ReactNativeWebView&&s){s.hidden=true;s.style.display='none';}})(document.currentScript&&document.currentScript.previousElementSibling);</script>
<?php } elseif ('naia-apaisement' === $kind) { ?>
<section class="c127ask c127ask--naia" id="c127-ask-naia-apaisement" data-c127-ask="naia-apaisement" style="--ask-accent:#8fdad3">
  <p class="c127ask__eyebrow">Naïa · Gardienne des émotions</p>
  <h2 class="c127ask__title">Apaiser une émotion qui déborde</h2>
  <p class="c127ask__lead">Quand c’est trop fort pour en parler : choisis l’émotion, son intensité et où tu la sens. La Sœur la plus juste t’aide à la laisser redescendre.</p>
  <form class="c127ask__form" novalidate>
    <fieldset class="c127ask__chips"><legend class="c127ask__label">Ce que je ressens</legend>
      <label><input type="radio" name="emotion" value="peur" checked> La peur</label>
      <label><input type="radio" name="emotion" value="colere"> La colère</label>
      <label><input type="radio" name="emotion" value="tristesse"> La tristesse</label>
      <label><input type="radio" name="emotion" value="culpabilite"> La culpabilité</label>
      <label><input type="radio" name="emotion" value="confusion"> La confusion</label>
      <label><input type="radio" name="emotion" value="soulagement"> Le soulagement</label>
    </fieldset>
    <label class="c127ask__label" for="c127ask-naia-intensity">Intensité : <output data-intensity-out>3</output> / 5</label>
    <input class="c127ask__range" id="c127ask-naia-intensity" name="intensity" type="range" min="1" max="5" value="3">
    <fieldset class="c127ask__chips"><legend class="c127ask__label">Je la sens surtout dans…</legend>
      <label><input type="radio" name="body" value="gorge"> Gorge</label>
      <label><input type="radio" name="body" value="poitrine" checked> Poitrine</label>
      <label><input type="radio" name="body" value="ventre"> Ventre</label>
      <label><input type="radio" name="body" value="tete"> Tête</label>
      <label><input type="radio" name="body" value="epaules"> Épaules</label>
      <label><input type="radio" name="body" value="partout"> Partout</label>
      <label><input type="radio" name="body" value="nulle_part"> Je ne sais pas</label>
    </fieldset>
    <?php self::consent_fields('cette émotion'); ?>
    <button class="c127ask__send" type="submit">M’aider à m’apaiser</button>
  </form>
  <div class="c127ask__out" aria-live="polite"></div>
  <p class="c127ask__notice">Un accompagnement de bien-être, pas un soin. En cas de détresse, appelle le 3114 (gratuit, 24 h/24).</p>
</section>
<script>/* Dans l'application, ces demandes passeront par le compte de l'app (version 1.1) : on masque ici. */(function(s){if(window.ReactNativeWebView&&s){s.hidden=true;s.style.display='none';}})(document.currentScript&&document.currentScript.previousElementSibling);</script>
<?php } elseif ('ignis-petit-pas' === $kind) { ?>
<section class="c127ask c127ask--ignis" id="c127-ask-ignis-petit-pas" data-c127-ask="ignis-petit-pas" style="--ask-accent:#f0a66b">
  <p class="c127ask__eyebrow">Ignis · Flamme de la transformation</p>
  <h2 class="c127ask__title">Un petit pas pour aujourd’hui</h2>
  <p class="c127ask__lead">Tu as compris quelque chose (un rêve, une émotion, une situation) ? Ignis le transforme en un geste concret, à ta mesure.</p>
  <form class="c127ask__form" novalidate>
    <label class="c127ask__label" for="c127ask-insight">Ce que j’ai compris, ou ce que je veux transformer</label>
    <textarea class="c127ask__input" id="c127ask-insight" name="insight" rows="3" maxlength="600" placeholder="ex. Je repousse toujours la conversation avec ma sœur, et ça revient dans mes rêves." required></textarea>
    <fieldset class="c127ask__chips"><legend class="c127ask__label">Mon énergie</legend>
      <label><input type="radio" name="energy" value="faible"> Faible</label>
      <label><input type="radio" name="energy" value="moyenne" checked> Moyenne</label>
      <label><input type="radio" name="energy" value="haute"> Haute</label>
    </fieldset>
    <fieldset class="c127ask__chips"><legend class="c127ask__label">Je peux agir…</legend>
      <label><input type="radio" name="horizon" value="5min"> En 5 minutes</label>
      <label><input type="radio" name="horizon" value="jour" checked> Aujourd’hui</label>
      <label><input type="radio" name="horizon" value="semaine"> Cette semaine</label>
    </fieldset>
    <?php self::consent_fields(''); ?>
    <button class="c127ask__send" type="submit">Trouver mon petit pas</button>
  </form>
  <div class="c127ask__out" aria-live="polite"></div>
</section>
<script>/* Dans l'application, ces demandes passeront par le compte de l'app (version 1.1) : on masque ici. */(function(s){if(window.ReactNativeWebView&&s){s.hidden=true;s.style.display='none';}})(document.currentScript&&document.currentScript.previousElementSibling);</script>
<?php } elseif ('irma-decision' === $kind) { ?>
<section class="c127ask c127ask--irma" id="c127-ask-irma-decision" data-c127-ask="irma-decision" style="--ask-accent:#e2c37a">
  <p class="c127ask__eyebrow">Irma · Gardienne des choix</p>
  <h2 class="c127ask__title">J’hésite entre…</h2>
  <p class="c127ask__lead">Irma ne décide pas à ta place : elle éclaire ce que chaque option protège et coûte, puis te propose une étape réversible pour tester.</p>
  <form class="c127ask__form" novalidate>
    <label class="c127ask__label" for="c127ask-question">Ma question</label>
    <input class="c127ask__input" id="c127ask-question" name="question" type="text" maxlength="300" placeholder="ex. Dois-je accepter ce nouveau poste ?" required>
    <label class="c127ask__label" for="c127ask-opt1">Option 1</label>
    <input class="c127ask__input" id="c127ask-opt1" name="option" type="text" maxlength="160" placeholder="ex. Accepter" required>
    <label class="c127ask__label" for="c127ask-opt2">Option 2</label>
    <input class="c127ask__input" id="c127ask-opt2" name="option" type="text" maxlength="160" placeholder="ex. Rester où je suis" required>
    <label class="c127ask__label" for="c127ask-opt3">Option 3 <small>(facultatif)</small></label>
    <input class="c127ask__input" id="c127ask-opt3" name="option" type="text" maxlength="160">
    <label class="c127ask__label" for="c127ask-matters">Ce qui compte vraiment pour moi <small>(facultatif)</small></label>
    <textarea class="c127ask__input" id="c127ask-matters" name="matters" rows="2" maxlength="400" placeholder="ex. du temps pour mes enfants, la sécurité financière"></textarea>
    <fieldset class="c127ask__chips"><legend class="c127ask__label">Je dois décider…</legend>
      <label><input type="radio" name="deadline" value="urgent"> Très bientôt</label>
      <label><input type="radio" name="deadline" value="semaine"> Cette semaine</label>
      <label><input type="radio" name="deadline" value="mois"> Ce mois-ci</label>
      <label><input type="radio" name="deadline" value="aucune" checked> Pas d’échéance</label>
    </fieldset>
    <?php self::consent_fields(''); ?>
    <button class="c127ask__send" type="submit">Éclairer mon choix</button>
  </form>
  <div class="c127ask__out" aria-live="polite"></div>
  <p class="c127ask__notice">Un éclairage, jamais un verdict : la décision t’appartient.</p>
</section>
<script>/* Dans l'application, ces demandes passeront par le compte de l'app (version 1.1) : on masque ici. */(function(s){if(window.ReactNativeWebView&&s){s.hidden=true;s.style.display='none';}})(document.currentScript&&document.currentScript.previousElementSibling);</script>
<?php } elseif ('astria-aspiration' === $kind) { ?>
<section class="c127ask c127ask--astria" id="c127-ask-astria-aspiration" data-c127-ask="astria-aspiration" style="--ask-accent:#b9b3f5">
  <p class="c127ask__eyebrow">Astria · Étoile des aspirations</p>
  <h2 class="c127ask__title">Ce que je veux faire grandir</h2>
  <p class="c127ask__lead">Une maison avec un jardin, un métier qui a du sens, plus de temps pour toi… Astria t’aide à clarifier ce qui compte, sans promesse ni prédiction.</p>
  <form class="c127ask__form" novalidate>
    <fieldset class="c127ask__chips"><legend class="c127ask__label">Dans quel domaine ?</legend>
      <label><input type="radio" name="domain" value="lieu" checked> Lieu de vie, maison, jardin</label>
      <label><input type="radio" name="domain" value="travail"> Travail, vocation</label>
      <label><input type="radio" name="domain" value="liens"> Relations, famille</label>
      <label><input type="radio" name="domain" value="corps"> Corps, énergie</label>
      <label><input type="radio" name="domain" value="creation"> Création, projet</label>
      <label><input type="radio" name="domain" value="communaute"> Engagement, nature</label>
    </fieldset>
    <label class="c127ask__label" for="c127ask-grow">Ce que je veux faire grandir</label>
    <textarea class="c127ask__input" id="c127ask-grow" name="grow" rows="3" maxlength="600" placeholder="ex. Vivre dans une maison avec un jardin où je cultive mes légumes, près d’une association locale." required></textarea>
    <label class="c127ask__label" for="c127ask-why">Pourquoi c’est important pour moi <small>(facultatif)</small></label>
    <textarea class="c127ask__input" id="c127ask-why" name="why" rows="2" maxlength="400"></textarea>
    <fieldset class="c127ask__chips"><legend class="c127ask__label">Mon horizon</legend>
      <label><input type="radio" name="horizon" value="6mois"> 6 mois</label>
      <label><input type="radio" name="horizon" value="1an" checked> 1 an</label>
      <label><input type="radio" name="horizon" value="3ans"> 3 ans</label>
    </fieldset>
    <?php self::consent_fields('cette aspiration'); ?>
    <button class="c127ask__send" type="submit">Clarifier mon aspiration</button>
  </form>
  <div class="c127ask__out" aria-live="polite"></div>
</section>
<script>/* Dans l'application, ces demandes passeront par le compte de l'app (version 1.1) : on masque ici. */(function(s){if(window.ReactNativeWebView&&s){s.hidden=true;s.style.display='none';}})(document.currentScript&&document.currentScript.previousElementSibling);</script>
<?php }
        return (string) ob_get_clean();
    }

    private static function memory_html(): string {
        self::assets();
        ob_start(); ?>
<section class="c127ask c127ask--memoire" id="c127-memoire" data-c127-memoire style="--ask-accent:#dfc27d">
  <p class="c127ask__eyebrow">Mémoire du Cercle</p>
  <h2 class="c127ask__title">Ce que le Cercle retient de moi</h2>
  <p class="c127ask__lead">Rien n’est retenu sans toi. Quand tu coches « garder en mémoire », la Sœur te <em>propose</em> un souvenir. Il n’est utilisé que si tu le gardes ici, et tu peux l’oublier à tout moment.</p>
  <div class="c127mem" aria-live="polite"><p class="c127ask__wait">Chargement…</p></div>
</section>
<?php echo "<script>(function(s){if(window.ReactNativeWebView&&s){s.hidden=true;s.style.display='none';}})(document.currentScript&&document.currentScript.previousElementSibling);</script>\n";
        return (string) ob_get_clean();
    }

    /* ---------- 4. Mémoire : voir, garder, oublier ---------- */

    private static function mem_tables(): array {
        global $wpdb;
        if (!class_exists('F127_Runtime')) {
            return [];
        }
        $c = F127_Runtime::candidates_table();
        $m = F127_Runtime::memories_table();
        if ($wpdb->get_var($wpdb->prepare('SHOW TABLES LIKE %s', $c)) !== $c) {
            return [];
        }
        return [$c, $m];
    }

    private static function like_ref(string $ref): string {
        global $wpdb;
        return '%' . $wpdb->esc_like('"subject_ref":"' . $ref . '"') . '%';
    }

    /** Souvenirs que la personne a choisi de garder : seuls ceux-là sont donnés aux Sœurs. */
    public static function kept_memories(string $ref): array {
        global $wpdb;
        $t = self::mem_tables();
        if (!$t) {
            return [];
        }
        $rows = $wpdb->get_results($wpdb->prepare("SELECT m.memory_type, m.content, m.created_at FROM {$t[1]} m INNER JOIN {$t[0]} c ON c.candidate_id = m.candidate_id WHERE c.metadata LIKE %s ORDER BY m.id DESC LIMIT 8", self::like_ref($ref)), ARRAY_A);
        return array_map(function ($r) {
            return ['type' => $r['memory_type'], 'summary' => $r['content'], 'kept_on' => substr((string) $r['created_at'], 0, 10), 'origin' => 'user_validated'];
        }, (array) $rows);
    }

    public static function rest_memories_list(WP_REST_Request $request) {
        $user_id = self::user_id($request);
        if (!$user_id) {
            return new WP_Error('c127_f127_auth', 'Connexion requise.', ['status' => 401]);
        }
        global $wpdb;
        $t = self::mem_tables();
        if (!$t) {
            return rest_ensure_response(['pending' => [], 'kept' => []]);
        }
        $like = self::like_ref(self::subject_ref($user_id));
        $pending = $wpdb->get_results($wpdb->prepare("SELECT id, agent, memory_type, content, created_at FROM {$t[0]} WHERE status = 'pending' AND metadata LIKE %s ORDER BY id DESC LIMIT 50", $like), ARRAY_A);
        $kept = $wpdb->get_results($wpdb->prepare("SELECT c.id, m.agent, m.memory_type, m.content, m.created_at FROM {$t[1]} m INNER JOIN {$t[0]} c ON c.candidate_id = m.candidate_id WHERE c.metadata LIKE %s ORDER BY m.id DESC LIMIT 50", $like), ARRAY_A);
        $fmt = function ($r) {
            return ['id' => (int) $r['id'], 'sister' => (string) $r['agent'], 'type' => (string) $r['memory_type'], 'text' => (string) $r['content'], 'date' => substr((string) $r['created_at'], 0, 10)];
        };
        return rest_ensure_response(['pending' => array_map($fmt, (array) $pending), 'kept' => array_map($fmt, (array) $kept)]);
    }

    /**
     * Garde un souvenir proposé : même écriture que la validation de l'admin Framework 127
     * (ligne dans la table des mémoires, proposition « accepted », événement memory_written),
     * adaptée aux colonnes réellement présentes sur le serveur.
     */
    private static function ref_from_metadata(string $json): string {
        $m = json_decode($json, true);
        return is_array($m) ? (string) ($m['subject_ref'] ?? '') : '';
    }

    private static function keep_candidate(array $row, array $t) {
        global $wpdb;
        // 1) Chemin officiel du Framework (le même que « Accepter » dans son admin).
        if (is_callable(['F127_Runtime', 'memories_table']) && method_exists('F127_Runtime', 'commit_candidate_by_db_id')) {
            $rm = new ReflectionMethod('F127_Runtime', 'commit_candidate_by_db_id');
            $rm->setAccessible(true);
            $res = $rm->invoke(null, (int) $row['id'], false);
            $n = (int) $wpdb->get_var($wpdb->prepare("SELECT COUNT(*) FROM {$t[1]} WHERE candidate_id = %s", $row['candidate_id']));
            if (!is_wp_error($res) && $n > 0) {
                return rest_ensure_response(['ok' => true, 'path' => 'framework']);
            }
            // Échec silencieux du Framework : on remet la proposition en attente avant le secours.
            $wpdb->update($t[0], ['status' => 'pending'], ['id' => (int) $row['id']], ['%s'], ['%d']);
        }
        // 2) Secours : écriture directe, compatible avec l'ancien schéma.
        $memory_id = 'MEM:' . $row['candidate_id'];
        $now = gmdate('Y-m-d H:i:s');
        $already = (int) $wpdb->get_var($wpdb->prepare("SELECT COUNT(*) FROM {$t[1]} WHERE candidate_id = %s", $row['candidate_id']));
        if (!$already) {
            $cols = array_flip((array) $wpdb->get_col("DESCRIBE {$t[1]}", 0));
            $data = array_intersect_key([
                'memory_id' => $memory_id,
                'candidate_id' => (string) $row['candidate_id'],
                'correlation_id' => (string) $row['correlation_id'],
                'agent' => (string) $row['agent'],
                'memory_type' => (string) $row['memory_type'],
                'content' => (string) $row['content'],
                'confidence' => $row['confidence'] === null ? null : (float) $row['confidence'],
                'metadata' => (string) $row['metadata'],
                'created_at' => $now,
                // Colonnes de l'ancien schéma encore présentes sur le serveur (uuid unique obligatoire).
                'uuid' => wp_generate_uuid4(),
                'subject_uuid' => self::ref_from_metadata((string) $row['metadata']),
                'consent_scope' => 'user_explicit',
                'updated_at' => $now,
            ], $cols);
            if (array_key_exists('confidence', $data) && $data['confidence'] === null) {
                unset($data['confidence']);
            }
            if (false === $wpdb->insert($t[1], $data)) {
                return new WP_Error('c127_f127_memory_write', 'Le souvenir n’a pas pu être gardé pour le moment.', ['status' => 500, 'db' => mb_substr((string) $wpdb->last_error, 0, 200), 'columns' => array_keys($cols)]);
            }
        }
        $wpdb->update($t[0], ['status' => 'accepted', 'updated_at' => $now], ['id' => (int) $row['id']], ['%s', '%s'], ['%d']);
        self::publish([
            'event_id' => $row['correlation_id'] . ':memory:' . $row['candidate_id'] . ':memory_written',
            'event_type' => 'memory_written',
            'correlation_id' => (string) $row['correlation_id'],
            'agent' => (string) $row['agent'],
            'capability' => (string) $row['capability'],
            'status' => 'success',
            'result_summary' => ['memory_id' => $memory_id, 'candidate_id' => $row['candidate_id'], 'memory_type' => $row['memory_type'], 'validated_by' => 'user'],
        ]);
        return rest_ensure_response(['ok' => true, 'path' => 'fallback']);
    }

    public static function rest_memories_act(WP_REST_Request $request) {
        $user_id = self::user_id($request);
        if (!$user_id) {
            return new WP_Error('c127_f127_auth', 'Connexion requise.', ['status' => 401]);
        }
        $t = self::mem_tables();
        if (!$t) {
            return new WP_Error('c127_f127_unavailable', 'Mémoire indisponible.', ['status' => 503]);
        }
        global $wpdb;
        $ref = self::subject_ref($user_id);
        $action = sanitize_key((string) ($request->get_param('action') ?? ''));
        if ('forget_all' === $action) {
            return rest_ensure_response(['ok' => true, 'erased' => self::erase($ref)]);
        }
        $id = absint($request['id']);
        $row = $wpdb->get_row($wpdb->prepare("SELECT * FROM {$t[0]} WHERE id = %d AND metadata LIKE %s", $id, self::like_ref($ref)), ARRAY_A);
        if (!$row) {
            return new WP_Error('c127_f127_memory', 'Souvenir introuvable.', ['status' => 404]);
        }
        if ('keep' === $action) {
            if ('pending' !== $row['status']) {
                return rest_ensure_response(['ok' => true]);
            }
            return self::keep_candidate($row, $t);
        }
        if ('reject' === $action || 'forget' === $action) {
            $wpdb->delete($t[1], ['candidate_id' => $row['candidate_id']], ['%s']);
            $wpdb->delete($t[0], ['id' => $id], ['%d']);
            return rest_ensure_response(['ok' => true]);
        }
        return new WP_Error('c127_f127_memory', 'Action inconnue.', ['status' => 400]);
    }

    private static function consent_fields(string $memory): void { ?>
    <label class="c127ask__check"><input type="checkbox" name="consent" required> J’accepte que ma demande soit transmise à une Sœur (IA) pour me répondre. Rien n’est conservé sans mon accord.</label>
    <?php if ($memory !== '') { ?><label class="c127ask__check"><input type="checkbox" name="remember"> Proposer de garder <?php echo esc_html($memory); ?> en mémoire (je pourrai l’effacer).</label><?php } ?>
<?php }
}

C127_Pont_F127::init();
