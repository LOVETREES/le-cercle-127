<?php
/**
 * Plugin Name: Le Cercle 127 — Grimoire
 * Description: Le tableau de bord du Grimoire : rêves, symboles et émotions qui reviennent, carte des portes (les 7 Sœurs), rêves récents, suivi émotionnel. Construit avec les vraies données de la personne connectée ; le reste de la page (dictée, labyrinthe…) est conservé.
 * Version: 1.1.0
 * Author: Le Cercle 127
 */
if (!defined('ABSPATH')) { exit; }

function c127g_on() { return is_page('grimoire') && is_user_logged_in(); }

add_action('wp_enqueue_scripts', function () {
    if (!is_page('grimoire')) { return; }
    $base = plugin_dir_url(__FILE__); $dir = plugin_dir_path(__FILE__);
    wp_enqueue_style('c127g-fonts', 'https://fonts.googleapis.com/css2?family=Cinzel:wght@500;600&family=Cormorant+Garamond:ital,wght@0,500;1,500&family=Manrope:wght@400;500;600;700;800&display=swap', [], null);
    wp_enqueue_style('c127g', $base . 'grimoire.css', [], (string) filemtime($dir . 'grimoire.css'));
    if (!is_user_logged_in()) { return; }
    $u = wp_get_current_user();
    wp_enqueue_style('c127g-livre', $base . 'grimoire-livre.css', ['c127g'], (string) filemtime($dir . 'grimoire-livre.css'));
    wp_enqueue_script('c127g-livre', $base . 'grimoire-livre.js', [], (string) filemtime($dir . 'grimoire-livre.js'), true);
    wp_enqueue_script('c127g', $base . 'grimoire.js', ['c127g-livre'], (string) filemtime($dir . 'grimoire.js'), true);
    wp_localize_script('c127g', 'C127Grim', [
        'dreams' => esc_url_raw(rest_url('cercle127/v1/dreams')),
        'memories' => esc_url_raw(rest_url('c127-f127/v1/memories')),
        'perle' => esc_url_raw(rest_url('c127-oni/v1/perle')),
        // Accès Cercle Premium (même contrôle que Terra) : ouvre Constellation, échos, récurrences et comparaison.
        'plus' => $u && function_exists('c127_is_premium') ? c127_is_premium((int) $u->ID) : ($u && function_exists('user_can') && user_can($u, 'manage_options')),
        'unlock' => $u && function_exists('c127_palm_unlock_url') ? c127_palm_unlock_url((int) $u->ID) : home_url('/application/'),
        'nonce' => wp_create_nonce('wp_rest'),
        'img' => esc_url_raw(plugin_dir_url(__FILE__) . 'soeurs/'),
        'name' => $u && $u->display_name ? $u->display_name : '',
        'links' => [
            'oni' => home_url('/lecture-de-reve/'),
            'carnet' => home_url('/carnet-vocal/'),
            'symboles' => home_url('/symboles/'),
            'terra' => home_url('/terra-gardienne-de-lancrage/'),
        ],
        'sisters' => [
            ['oni', 'Oni', 'I', home_url('/oni-gardienne-des-reves/')],
            ['alka', 'Alka', 'II', home_url('/alka-tisseuse-des-connexions/')],
            ['naia', 'Naïa', 'III', home_url('/naia-gardienne-des-emotions/')],
            ['terra', 'Terra', 'IV', home_url('/terra-gardienne-de-lancrage/')],
            ['ignis', 'Ignis', 'V', home_url('/ignis-flamme-de-la-transformation/')],
            ['astria', 'Astria', 'VI', home_url('/astria-etoile-des-aspirations/')],
            ['irma', 'Irma', 'VII', home_url('/irma-gardienne-des-choix/')],
        ],
    ]);
});

add_filter('body_class', function ($c) {
    if (is_page('grimoire')) { $c[] = is_user_logged_in() ? 'c127g-on' : 'c127g-guest'; }
    return $c;
});

// L'emplacement du tableau de bord, en tête du contenu de la page.
add_filter('the_content', function ($html) {
    if (!c127g_on() || !in_the_loop() || !is_main_query()) { return $html; }
    return '<div id="c127g" class="c127g wp-exclude-emoji"><p class="c127g-loading">Ton Grimoire s’ouvre…</p></div>' . $html;
}, 5);


/**
 * Le Grimoire dépend de la session, y compris son formulaire de connexion.
 * Un cache de page déjà présent doit être purgé une fois lors de la mise à jour.
 */
function c127g_private_headers() {
    if (!is_page('grimoire')) { return; }
    if (!defined('DONOTCACHEPAGE')) { define('DONOTCACHEPAGE', true); }
    nocache_headers();
}
add_action('template_redirect', 'c127g_private_headers', 0);

/**
 * Conserve le formulaire Core 127 déjà rendu, avec ses nonces et ses messages.
 * Aucun nouveau traitement de mot de passe n'est ajouté par ce plugin.
 */
function c127g_login_fragment($html) {
    if (class_exists('DOMDocument') && class_exists('DOMXPath')) {
        $previous = libxml_use_internal_errors(true);
        try {
            $dom = new DOMDocument('1.0', 'UTF-8');
            $dom->loadHTML('<!DOCTYPE html><html><head><meta charset="utf-8"></head><body>' . $html . '</body></html>', LIBXML_NONET);
            $xpath = new DOMXPath($dom);
            $forms = $xpath->query('//form[contains(concat(" ", normalize-space(@class), " "), " core127-auth-form ")]');
            if ($forms && $forms->length) {
                $form = $forms->item(0);
                for ($node = $form->parentNode; $node instanceof DOMElement && 'body' !== strtolower($node->tagName); $node = $node->parentNode) {
                    if (preg_match('/(?:^|\s)core127-login(?:\s|$)/', $node->getAttribute('class'))) {
                        return (string) $dom->saveHTML($node);
                    }
                }
                return (string) $dom->saveHTML($form);
            }
        } finally {
            libxml_clear_errors();
            libxml_use_internal_errors($previous);
        }
    }

    // Repli sans extension DOM : le formulaire HTML n'est pas imbriqué.
    $pattern = <<<'REGEX'
~<form\b(?=[^>]*\bclass\s*=\s*(["'])(?:[^"']*\s)?core127-auth-form(?:\s[^"']*)?\1)[^>]*>.*?</form\s*>~is
REGEX;
    if (preg_match($pattern, $html, $match)) {
        $notice = '';
        if ('POST' === ($_SERVER['REQUEST_METHOD'] ?? '') && isset($_POST['core127_auth_action'])) {
            $notice = '<p role="alert">La connexion n’a pas abouti. Réessayez ou réinitialisez votre mot de passe.</p>';
        }
        return '<section class="core127 core127-login"><h2>Me connecter</h2>' . $notice . $match[0] . '</section>';
    }
    return '';
}

/**
 * Remplace uniquement la vue visiteur du contenu principal.
 * Après les shortcodes et les ajouts de widgets, les contrôles privés et leurs
 * emplacements disparaissent : leurs scripts s'arrêtent avant toute requête.
 */
function c127g_guest_content($html) {
    if (!is_page('grimoire') || is_user_logged_in() || !in_the_loop() || !is_main_query()) { return $html; }

    $redirect = get_permalink();
    $login = c127g_login_fragment($html);
    $registration = '';
    $signup = get_page_by_path('creer-un-compte');
    if ($signup && 'publish' === get_post_status($signup)) {
        $registration = get_permalink($signup) . '#creer-mon-compte';
    } elseif (get_option('users_can_register')) {
        $registration = wp_registration_url();
    }
    if (!$login) {
        // Formulaire de connexion WordPress directement dans la page, aux couleurs du site : plus de détour
        // par l'écran de connexion de WordPress (et son bouton « WordPress.com » qui déroutait).
        $notice = (isset($_GET['connexion']) && 'echec' === $_GET['connexion'])
            ? '<p class="c127g-entry__alert" role="alert">Adresse e-mail, pseudonyme ou mot de passe incorrect. Réessayez, ou réinitialisez votre mot de passe.</p>'
            : '';
        $form = function_exists('wp_login_form') ? wp_login_form([
            'echo' => false,
            'redirect' => $redirect,
            'form_id' => 'c127g-loginform',
            'label_username' => 'Adresse e-mail ou pseudonyme',
            'label_password' => 'Mot de passe',
            'label_remember' => 'Rester connecté(e) sur cet appareil',
            'label_log_in' => 'Me connecter',
            'remember' => true,
            'required_username' => true,
            'required_password' => true,
        ]) : '';
        $login = '<section class="core127 core127-login"><h2>Me connecter</h2><p>Retrouvez vos rêves avec l’adresse e-mail et le mot de passe de votre compte du Cercle (les mêmes que dans l’application).</p>'
            . $notice . $form
            . '<p class="c127g-entry__alt"><a href="' . esc_url(wp_login_url($redirect)) . '">Autre façon de se connecter</a></p></section>';
    }

    ob_start(); ?>
<div id="c127g-entry" class="c127g c127g-entry">
  <section class="c127g-entry__intro" aria-labelledby="c127g-entry-title">
    <p class="c127g-entry__eyebrow">Votre histoire, au fil des nuits</p>
    <h1 id="c127g-entry-title">Mon Grimoire</h1>
    <p>Un espace personnel pour conserver vos rêves, retrouver ce qui revient et poursuivre votre chemin dans le Cercle.</p>
    <div class="c127g-entry__actions">
      <?php if ($registration) : ?><a class="c127g-btn" href="<?php echo esc_url($registration); ?>">Créer mon Grimoire gratuit</a><?php endif; ?>
      <a class="c127g-entry__link" href="#c127g-entry-login">J’ai déjà un compte</a>
    </div>
  </section>
  <div id="c127g-entry-login" class="c127g-entry__login">
    <?php echo $login; // Formulaire déjà produit par Core 127 ; aucun contenu utilisateur ajouté ici. ?>
    <p class="c127g-entry__help"><a href="<?php echo esc_url(wp_lostpassword_url($redirect)); ?>">Mot de passe oublié ?</a></p>
  </div>
</div>
<?php
    return (string) ob_get_clean();
}
add_filter('the_content', 'c127g_guest_content', PHP_INT_MAX);

/** Un échec de connexion lancé depuis le Grimoire revient au Grimoire, avec un message clair. */
add_action('wp_login_failed', function () {
    $referer = wp_get_referer();
    if (!$referer || false === strpos((string) $referer, '/grimoire/') || !isset($_POST['log'])) { return; }
    wp_safe_redirect(add_query_arg('connexion', 'echec', home_url('/grimoire/')) . '#c127g-entry-login');
    exit;
});


/**
 * Core 127 peut ajouter son shortcode de secours à la priorité 18, après que
 * WordPress a déjà rendu les shortcodes. On vérifie donc la source brute ET le
 * rendu existant, au lieu de chercher un shortcode dans du HTML déjà produit.
 */
function c127g_has_grimoire_surface($html) {
    $pattern = <<<'REGEX'
~<(?:section|div|form)\b[^>]*\bclass\s*=\s*(["'])(?:[^"']*\s)?(?:core127-grimoire|core127-auth-form)(?:\s[^"']*)?\1~is
REGEX;
    return 1 === preg_match($pattern, $html);
}

function c127g_surface_fallback($html) {
    if (!is_page('grimoire') || !in_the_loop() || !is_main_query() || !shortcode_exists('core127_grimoire')) {
        return $html;
    }
    $source = (string) get_post_field('post_content', get_queried_object_id(), 'raw');
    if (has_shortcode($source, 'core127_grimoire') || c127g_has_grimoire_surface($html)) {
        return $html;
    }
    return $html . do_shortcode('[core127_grimoire]');
}

function c127g_guard_surface_fallback() {
    if (!is_page('grimoire')) { return; }
    $priority = has_filter('the_content', 'core127_surface_fallback');
    if (false === $priority) { return; }
    remove_filter('the_content', 'core127_surface_fallback', $priority);
    add_filter('the_content', 'c127g_surface_fallback', $priority);
}
add_action('wp', 'c127g_guard_surface_fallback', 20);


/**
 * Cohérence visuelle de l'entrée visiteur (habillage « grimoire ») : bouton Google intégré à la page de parchemin,
 * séparateur « ou », lien « Mot de passe oublié » remis dans le livre, doublons de « Créer un compte » retirés.
 * Imprimé en pied de page pour passer après l'habillage déjà présent dans l'en-tête. Apparence seule.
 */
add_action('wp_footer', function () {
    if (!is_page('grimoire') || is_user_logged_in()) { return; }
    ?>
<style id="c127g-coherence">
#c127g-entry .googlesitekit-sign-in-with-google__frontend-output-button{display:flex!important;flex-direction:column;align-items:center;width:100%!important;max-width:none!important;box-sizing:border-box;margin:20px 0 18px!important;min-height:44px}
#c127g-entry .googlesitekit-sign-in-with-google__frontend-output-button>div{display:flex;justify-content:center;width:100%}
#c127g-entry .googlesitekit-sign-in-with-google__frontend-output-button::after{content:"ou avec votre adresse e-mail";display:flex;align-items:center;gap:12px;width:100%;margin-top:18px;color:#7a5530;font:italic 500 18px/1.3 "Cormorant Garamond",Georgia,serif;white-space:nowrap}
#c127g-entry .googlesitekit-sign-in-with-google__frontend-output-button::after{background:linear-gradient(rgb(58 40 23 / .28),rgb(58 40 23 / .28)) left center/calc(50% - 112px) 1px no-repeat,linear-gradient(rgb(58 40 23 / .28),rgb(58 40 23 / .28)) right center/calc(50% - 112px) 1px no-repeat;justify-content:center}
#c127g-entry .googlesitekit-sign-in-with-google__frontend-output-button iframe{border-radius:6px;box-shadow:0 0 0 1px rgb(58 40 23 / .25),0 3px 10px rgb(58 40 23 / .12)}
#c127g-entry #c127g-loginform label{font-weight:500!important;color:#5b4530!important}
#c127g-entry .c127g-entry__login{position:relative}
#c127g-entry .core127-login{padding-bottom:86px!important}
#c127g-entry .core127-login .c127g-entry__alt{opacity:1!important;margin-top:16px!important}
#c127g-entry .c127g-entry__help{position:absolute!important;left:0;right:0;bottom:30px!important;top:auto!important;margin:0!important;text-align:center}
#c127g-entry .c127g-entry__help a,#c127g-entry .core127-login .c127g-entry__alt a{color:#7d2f2a!important;font:italic 500 18px/1.4 "Cormorant Garamond",Georgia,serif!important;text-decoration:underline;text-decoration-color:rgb(125 47 42 / .35);text-underline-offset:4px}
@media (min-width:900px){#c127g-entry .c127g-entry__link{display:none!important}}
body.c127g-guest .c127-app__account{display:none!important}
</style>
<?php
}, 99);
