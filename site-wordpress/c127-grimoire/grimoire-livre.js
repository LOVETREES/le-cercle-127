/* Le Cercle 127 — Grimoire : « Le livre de mes nuits ».
 * Onglets en signets, double page de parchemin. Tout est calculé dans le navigateur à partir des rêves
 * de la personne connectée (aucune donnée envoyée ailleurs). Les relations entre rêves reposent sur des mots
 * réellement présents dans les récits : elles invitent à regarder ensemble, sans rien prouver ni diagnostiquer.
 */
(function () {
  'use strict';

  /* ---------- Lexique : lieux (en territoires), figures, motifs ---------- */
  var TERR = [
    ['foyers', 'Foyers & chambres', 'Foyers'],
    ['passages', 'Routes & passages', 'Passages'],
    ['nature', 'Nature & eaux', 'Nature'],
    ['rencontres', 'Lieux de rencontre', 'Rencontres'],
    ['hauteurs', 'Ciel & hauteurs', 'Hauteurs'],
    ['seuils', 'Épreuves & seuils', 'Seuils']
  ];
  // [clé, libellé, motif (texte sans accents, minuscules), territoire]
  var LIEUX = [
    ['maison', 'Maison', 'maisons?|demeure|foyer', 'foyers'], ['chambre', 'Chambre', 'chambres?|lit', 'foyers'],
    ['appartement', 'Appartement', 'appartements?|appart|studio', 'foyers'], ['cuisine', 'Cuisine', 'cuisines?', 'foyers'],
    ['salon', 'Salon', 'salons?', 'foyers'], ['sdb', 'Salle de bain', 'salle de bains?|baignoire|douche', 'foyers'],
    ['grenier', 'Grenier', 'greniers?', 'foyers'], ['cave', 'Cave', 'caves?|sous-sol', 'foyers'],
    ['enfance', 'Maison d’enfance', 'maison d.enfance|chez mes parents|chez ma (?:grand-mere|mamie)', 'foyers'],
    ['route', 'Route', 'routes?|autoroute|rues?|chemins?|sentiers?', 'passages'], ['couloir', 'Couloir', 'couloirs?', 'passages'],
    ['escalier', 'Escalier', 'escaliers?|marches', 'passages'], ['pont', 'Pont', 'ponts?', 'passages'],
    ['train', 'Train', 'trains?|gare|wagon|metro|tram', 'passages'], ['voiture', 'Voiture', 'voitures?|auto|conduire|conduisais', 'passages'],
    ['bus', 'Bus', 'bus|car', 'passages'], ['avion', 'Avion', 'avions?|aeroport', 'passages'], ['ascenseur', 'Ascenseur', 'ascenseurs?', 'passages'],
    ['mer', 'Mer', 'mer|ocean|vagues?|plage', 'nature'], ['lac', 'Lac', 'lacs?|etang', 'nature'], ['riviere', 'Rivière', 'rivieres?|fleuve|ruisseau', 'nature'],
    ['eau', 'Eau', 'eau|pluie|inondation|innondation', 'nature'], ['foret', 'Forêt', 'forets?|bois|arbres?', 'nature'],
    ['jardin', 'Jardin', 'jardins?|potager|fleurs?', 'nature'], ['grotte', 'Grotte', 'grottes?|caverne', 'nature'], ['neige', 'Neige', 'neige|glace', 'nature'],
    ['ville', 'Ville', 'villes?|quartier|place', 'rencontres'], ['ecole', 'École', 'ecoles?|college|lycee|classe|universite|fac', 'rencontres'],
    ['hopital', 'Hôpital', 'hopital|clinique|urgences', 'rencontres'], ['travail', 'Travail', 'travail|bureau|boulot|entreprise', 'rencontres'],
    ['magasin', 'Magasin', 'magasins?|supermarche|boutique|marche', 'rencontres'], ['hotel', 'Hôtel', 'hotels?', 'rencontres'],
    ['fete', 'Fête', 'fetes?|soiree|mariage|anniversaire', 'rencontres'], ['eglise', 'Église', 'eglises?|temple|chapelle', 'rencontres'],
    ['restaurant', 'Restaurant', 'restaurants?|cafe|bar', 'rencontres'],
    ['ciel', 'Ciel', 'ciel|nuages?|etoiles?|lune|soleil', 'hauteurs'], ['montagne', 'Montagne', 'montagnes?|sommet|colline', 'hauteurs'],
    ['toit', 'Toit', 'toits?|terrasse|balcon', 'hauteurs'], ['tour', 'Tour', 'tours?|immeuble|gratte-ciel', 'hauteurs'],
    ['porte', 'Porte', 'portes?|seuil', 'seuils'], ['fenetre', 'Fenêtre', 'fenetres?', 'seuils'], ['vide', 'Vide', 'vide|falaise|precipice|gouffre', 'seuils'],
    ['labyrinthe', 'Labyrinthe', 'labyrinthes?|dedale', 'seuils'], ['tunnel', 'Tunnel', 'tunnels?|souterrain', 'seuils'], ['mur', 'Mur', 'murs?|barriere|frontiere', 'seuils']
  ];
  var FIGURES = [
    ['mere', 'La mère', 'mere|maman'], ['pere', 'Le père', 'pere|papa'], ['frere', 'Un frère', 'freres?'], ['soeur', 'Une sœur', 'soeurs?'],
    ['enfant', 'Un enfant', 'enfants?|bebes?|petite fille|petit garcon'], ['grandmere', 'La grand-mère', 'grand-mere|grand mere|mamie'],
    ['grandpere', 'Le grand-père', 'grand-pere|grand pere|papi|papy'], ['ami', 'Un ami, une amie', 'amis?|amies?|copains?|copines?'],
    ['inconnu', 'Une personne inconnue', 'inconnue?s?|etrangere?s?|quelqu.un'], ['partenaire', 'Le ou la partenaire', 'mari|femme|compagnon|compagne|copain|amoureux|amoureuse'],
    ['ex', 'Un ex', 'ex'], ['collegue', 'Un collègue', 'collegues?|patron|cheffe?'], ['prof', 'Un professeur', 'profs?|professeure?s?|maitresse'],
    ['foule', 'Une foule', 'foule|monde|gens'], ['chien', 'Un chien', 'chiens?'], ['chat', 'Un chat', 'chats?'], ['loup', 'Un loup', 'loups?'],
    ['serpent', 'Un serpent', 'serpents?'], ['cheval', 'Un cheval', 'chevaux|cheval'], ['oiseau', 'Un oiseau', 'oiseaux?'], ['araignee', 'Une araignée', 'araignees?'],
    ['poisson', 'Un poisson', 'poissons?'], ['ombre', 'Une ombre', 'ombres?|silhouette']
  ];
  var MOTIFS = [
    ['voler', 'Voler, s’envoler', 'vol(?:er|ais|ait|e)|envol\\w*|flott\\w*'], ['tomber', 'Tomber', 'tomb\\w*|chute'],
    ['fuir', 'Fuir, être poursuivi', 'fui\\w*|fuy\\w*|poursui\\w*|courir|courais|echapp\\w*'], ['perdre', 'Se perdre, perdre', 'perd\\w*|egare\\w*'],
    ['chercher', 'Chercher', 'cherch\\w*'], ['nager', 'Nager, se noyer', 'nag\\w*|noy\\w*'], ['mort', 'La mort', 'mort\\w*|mour\\w*|deces|enterrement'],
    ['cacher', 'Se cacher', 'cach\\w*'], ['retard', 'Être en retard', 'retard|rate\\w*|manque le'], ['examen', 'Un examen', 'examens?|epreuve|controle'],
    ['dents', 'Les dents', 'dents?'], ['nu', 'Être nu·e', 'nue?s?'], ['combat', 'Se battre', 'batt\\w*|bagarre|dispute\\w*|crier|criais'],
    ['amour', 'Amour, baiser', 'embrass\\w*|baiser|amour'], ['naissance', 'Naissance', 'enceinte|accouch\\w*|naissance'],
    ['cle', 'Une clé', 'cles?|clefs?'], ['telephone', 'Un téléphone', 'telephone|portable|appel\\w*'], ['feu', 'Le feu', 'feu|incendie|brul\\w*'],
    ['manger', 'Manger, nourrir', 'mang\\w*|repas|nourri\\w*'], ['paralysie', 'Ne pas pouvoir bouger', 'paralys\\w*|bloque\\w*|immobile']
  ];
  var KIND = { lieu: 'Lieux', figure: 'Figures', motif: 'Motifs', emotion: 'Émotions' };
  var KIND_COLOR = { lieu: '#8a5a2b', figure: '#6b4f9e', motif: '#3f7a78', emotion: '#a3423b' };

  function compile(list, kind) {
    return list.map(function (x) { return { key: kind + ':' + x[0], label: x[1], re: new RegExp('(?:^|[^a-z])(?:' + x[2] + ')(?![a-z])'), kind: kind, terr: x[3] || null }; });
  }
  var LEX = compile(LIEUX, 'lieu').concat(compile(FIGURES, 'figure'), compile(MOTIFS, 'motif'));

  /* ---------- Lecture d'Oni : sections (schéma dream.reading.v1) ---------- */
  var HEADS = ['Le rêve', 'Le climat', 'Les symboles centraux', 'Ce qui se joue', 'La lecture d’Oni', 'Ce que le rêve laisse ouvert'];
  function sections(reading, title) {
    var t = String(reading || '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim().replace(/^✦\s*Lecture d[’']Oni\s*/, '');
    if (title && t.indexOf(title) === 0) t = t.slice(title.length).trim();
    var marks = [], from = 0;
    HEADS.forEach(function (h) {
      var i = t.indexOf(h, from);
      if (i >= 0) { marks.push([h, i]); from = i + h.length; }
    });
    var out = {};
    if (marks.length < 2) { out.core = t; return out; }
    marks.forEach(function (m, k) { out[m[0]] = t.slice(m[1] + m[0].length, k + 1 < marks.length ? marks[k + 1][1] : undefined).trim(); });
    out.core = out['La lecture d’Oni'] || out['Ce qui se joue'] || '';
    return out;
  }
  function firstQuestion(s) { var m = String(s || '').match(/[^.!?…]{12,220}\?/); return m ? m[0].trim() : ''; }
  function clip(s, n) { s = String(s || ''); return s.length > n ? s.slice(0, n).replace(/\s+\S*$/, '') + '…' : s; }

  /* ---------- Montage ---------- */
  window.C127Livre = function (host, data, T) {
    var C = window.C127Grim || {}, esc = T.esc, norm = T.norm, fmt = T.fmt, emo = T.emo;
    var PLUS = !!C.plus;
    var dreams = data.dreams.slice().sort(function (a, b) { return (b.date || 0) - (a.date || 0); });
    var perles = data.perles || [], memories = data.memories || [];

    // Éléments de chaque rêve (une seule fois par rêve)
    var INDEX = {}; // clé -> { key,label,kind,terr,ids:[] }
    dreams.forEach(function (d, i) {
      d.i = i;
      var txt = ' ' + norm([d.title, d.text, d.symbols.join(' ')].join(' ')).replace(/[’']/g, ' ') + ' ';
      var seen = {};
      LEX.forEach(function (x) { if (!seen[x.key] && x.re.test(txt)) seen[x.key] = x; });
      d.symbols.forEach(function (s) {
        var n = norm(s).replace(/^(?:la|le|les|un|une|l)[ ’']+/, '');
        if (!n) return;
        var hit = LEX.filter(function (x) { return x.re.test(' ' + n + ' '); })[0];
        if (!hit) { var k = 'motif:sym-' + n; seen[k] = seen[k] || { key: k, label: s.replace(/^(?:la|le|les|un|une)\s+/i, '').replace(/^l[’']/i, '').replace(/^./, function (c) { return c.toUpperCase(); }), kind: 'motif', terr: null }; }
      });
      var e = emo(d.emotion);
      if (e && e.key !== 'aucune' && e.key !== 'autre') seen['emotion:' + e.key] = { key: 'emotion:' + e.key, label: e.label, kind: 'emotion', terr: null };
      d.els = Object.keys(seen);
      d.els.forEach(function (k) { var x = seen[k]; (INDEX[k] = INDEX[k] || { key: k, label: x.label, kind: x.kind, terr: x.terr, ids: [] }).ids.push(i); });
    });

    var state = { tab: (location.hash.replace('#', '') || 'jour'), year: 'all', terr: null, focus: null, kind: 'all', sel: dreams.length ? 0 : -1, order: 'recent', page: 0, q: '', cmp: [], full: false };
    if (!/^(jour|constellation|reves|recurrences|emotions|comparer|perles)$/.test(state.tab)) state.tab = 'jour';

    function inYear(i) { return state.year === 'all' || (dreams[i].date && String(dreams[i].date.getFullYear()) === state.year); }
    function ids(k) { return (INDEX[k] ? INDEX[k].ids : []).filter(inYear); }
    function ranked(filter) {
      return Object.keys(INDEX).map(function (k) { return INDEX[k]; }).filter(filter).map(function (x) { return { x: x, n: ids(x.key).length }; })
        .filter(function (r) { return r.n > 0; }).sort(function (a, b) { return b.n - a.n || a.x.label.localeCompare(b.x.label); });
    }
    function terrCount(t) { var u = {}; ranked(function (x) { return x.terr === t; }).forEach(function (r) { ids(r.x.key).forEach(function (i) { u[i] = 1; }); }); return Object.keys(u).length; }
    function visible() { return dreams.filter(function (d) { return inYear(d.i); }); }

    /* ---------- Briques ---------- */
    var SEAL = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 4a8 8 0 1 0 5 13A7 7 0 0 1 15 4z"/></svg>';
    var TABS = [
      ['jour', 'Ma page du jour', '<path d="M15 4a8 8 0 1 0 5 13A7 7 0 0 1 15 4z"/>', 0],
      ['constellation', 'Constellation', '<circle cx="12" cy="12" r="3"/><circle cx="5" cy="6" r="2"/><circle cx="19" cy="7" r="2"/><circle cx="18" cy="19" r="2"/><path d="M7 7l3 3M17 8l-3 2M16 18l-2-4"/>', 1],
      ['reves', 'Mes rêves', '<path d="M5 4h11l3 3v13H5zM9 9h6M9 13h6M9 17h4"/>', 0],
      ['recurrences', 'Récurrences', '<path d="M4 12a8 8 0 1 0 3-6.2M4 4v4h4"/>', 1],
      ['emotions', 'Émotions & figures', '<path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.5-7 10-7 10z"/>', 0],
      ['comparer', 'Comparer', '<rect x="3" y="5" width="8" height="14" rx="1"/><rect x="13" y="5" width="8" height="14" rx="1"/>', 1],
      ['perles', 'Perles & lectures', '<circle cx="12" cy="12" r="5"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2"/>', 0]
    ];
    function payCard(title, text, compact) {
      return '<div class="c127l-pay' + (compact ? ' is-compact' : '') + '"><p class="c127l-eyebrow">✦ Cercle Premium</p><h4>' + esc(title) + '</h4>' +
        (text ? '<p>' + esc(text) + '</p>' : '') + '<a class="c127l-btn c127l-btn--gold" href="' + esc(C.unlock || '/application/') + '">Débloquer mon Grimoire</a>' +
        '<small>4,99 € par mois ou 39,99 € par an · 7 jours offerts</small></div>';
    }
    function locked(inner, title, text) { return PLUS ? inner : '<div class="c127l-lock"><div class="c127l-veil" aria-hidden="true" inert>' + inner + '</div>' + payCard(title, text) + '</div>'; }
    function chip(label, attrs, on) { return '<button type="button" class="c127l-chip' + (on ? ' is-on' : '') + '" ' + attrs + '>' + label + '</button>'; }
    function count(n, w) { return '<span class="c127l-count">' + n + ' ' + w + (n > 1 ? 's' : '') + '</span>'; }
    function date(d) { return d && d.date ? ('0' + d.date.getDate()).slice(-2) + '/' + ('0' + (d.date.getMonth() + 1)).slice(-2) + '/' + d.date.getFullYear() : ''; }
    function emoLabel(d) { var e = emo(d.emotion); return e && e.key !== 'aucune' ? e.label : ''; }

    /* ---------- Constellation ---------- */
    function constellation() {
      var counts = TERR.map(function (t) { return terrCount(t[0]); });
      var cx = 230, pos = [[118, 62], [118, 125], [118, 188], [342, 62], [342, 125], [342, 188]];
      var hex = function (x, y, r) { var p = []; for (var k = 0; k < 6; k++) { var a = Math.PI / 6 + k * Math.PI / 3; p.push((x + r * Math.cos(a)).toFixed(1) + ',' + (y + r * Math.sin(a)).toFixed(1)); } return p.join(' '); };
      var map = '<svg class="c127l-map" viewBox="0 0 460 250" role="img" aria-label="Les territoires de tes rêves"><g class="c127l-map__lines"><circle cx="230" cy="125" r="34"/><circle cx="230" cy="125" r="58" stroke-dasharray="3 5"/>' +
        pos.map(function (p) { return '<path d="M' + (p[0] < cx ? p[0] + 30 : p[0] - 30) + ' ' + p[1] + 'H' + (p[0] < cx ? 196 : 264) + '"/>'; }).join('') + '</g>';
      TERR.forEach(function (t, k) {
        var on = state.terr === t[0];
        map += '<g class="c127l-hex' + (on ? ' is-on' : '') + (counts[k] ? '' : ' is-empty') + '" data-terr="' + t[0] + '" tabindex="0" role="button" aria-pressed="' + on + '" aria-label="' + esc(t[1]) + ', ' + counts[k] + ' rêves">' +
          '<polygon points="' + hex(pos[k][0], pos[k][1], 31) + '"/><text x="' + pos[k][0] + '" y="' + (pos[k][1] + 3) + '" class="n">' + counts[k] + '</text><text x="' + pos[k][0] + '" y="' + (pos[k][1] + 17) + '" class="l">' + esc(t[2]) + '</text></g>';
      });
      map += '<g class="c127l-hex is-core"><polygon points="' + hex(230, 125, 21) + '"/><text x="230" y="123" class="n s">✦</text><text x="230" y="137" class="l">127</text></g></svg>';
      var left = '<span class="c127l-kick">Constellation psychique · carte symbolique</span><h3>Les territoires du rêve</h3>' +
        '<p class="c127l-note">Les lieux où tes nuits te conduisent. Touche un territoire pour l’ouvrir.</p>' + map +
        '<div class="c127l-terrs">' + TERR.map(function (t, k) { return '<button type="button" class="c127l-terr' + (state.terr === t[0] ? ' is-on' : '') + '" data-terr="' + t[0] + '">' + esc(t[1]) + '<small>' + counts[k] + ' rêve' + (counts[k] > 1 ? 's' : '') + '</small></button>'; }).join('') + '</div>';
      var places = ranked(function (x) { return x.kind === 'lieu' && (!state.terr || x.terr === state.terr); });
      left += places.length ? '<div class="c127l-chips">' + places.slice(0, 14).map(function (r) { return chip(esc(r.x.label) + ' · ' + r.n, 'data-focus="' + r.x.key + '"', state.focus === r.x.key); }).join('') + '</div>'
        : '<p class="c127l-empty">Note des rêves avec leurs lieux : la carte se dessinera ici.</p>';
      left += '<p class="c127l-fine">Les territoires regroupent les lieux nommés dans tes récits. Un rêve peut en traverser plusieurs.</p>';

      // Fils invisibles
      var all = ranked(function () { return true; });
      var focus = state.focus && INDEX[state.focus] ? INDEX[state.focus] : (places[0] || all[0] || {}).x;
      var right = '';
      if (!focus) {
        right = '<h3>Les fils invisibles</h3><p class="c127l-empty">Quand tes rêves se répondront, leurs fils apparaîtront ici.</p>';
      } else {
        var base = ids(focus.key), co = {};
        base.forEach(function (i) { dreams[i].els.forEach(function (k) { if (k !== focus.key) co[k] = (co[k] || 0) + 1; }); });
        var links = Object.keys(co).filter(function (k) { return state.kind === 'all' || INDEX[k].kind === state.kind; })
          .sort(function (a, b) { return co[b] - co[a]; });
        var top = links.slice(0, 8), R = 92, mx = co[top[0]] || 1;
        var g = '<svg class="c127l-web" viewBox="0 0 460 250" role="img" aria-label="Ce qui revient avec ' + esc(focus.label) + '">';
        top.forEach(function (k, n) { var a = -Math.PI / 2 + n * 2 * Math.PI / Math.max(top.length, 1), x = 230 + R * 1.75 * Math.cos(a), y = 125 + R * Math.sin(a); g += '<line x1="230" y1="125" x2="' + x.toFixed(1) + '" y2="' + y.toFixed(1) + '" stroke="' + KIND_COLOR[INDEX[k].kind] + '" stroke-width="' + (1 + 2.5 * co[k] / mx).toFixed(1) + '"/>'; });
        top.forEach(function (k, n) {
          var a = -Math.PI / 2 + n * 2 * Math.PI / Math.max(top.length, 1), x = 230 + R * 1.75 * Math.cos(a), y = 125 + R * Math.sin(a);
          g += '<g class="c127l-node" data-focus="' + k + '" tabindex="0" role="button"><circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="24"/><text x="' + x.toFixed(1) + '" y="' + (y - 2).toFixed(1) + '" class="n">' + co[k] + '</text><text x="' + x.toFixed(1) + '" y="' + (y + 10).toFixed(1) + '" class="l">' + esc(clip(INDEX[k].label, 14)) + '</text></g>';
        });
        g += '<circle cx="230" cy="125" r="46" class="c127l-web__core"/><text x="230" y="122" class="c">' + esc(clip(focus.label, 16)) + '</text><text x="230" y="140" class="l">' + base.length + ' rêve' + (base.length > 1 ? 's' : '') + '</text></svg>';
        right = count(base.length, 'rêve') + '<h3>Les fils invisibles</h3><p class="c127l-note">Ce qui revient avec « ' + esc(focus.label) + ' » dans les mêmes rêves. Touche un nœud pour suivre son fil.</p>' +
          '<div class="c127l-chips">' + ['all', 'figure', 'motif', 'emotion', 'lieu'].map(function (k) { return chip(k === 'all' ? 'Tous' : KIND[k], 'data-kind="' + k + '"', state.kind === k); }).join('') + '</div>' +
          (top.length ? g : '<p class="c127l-empty">Ce fil est encore seul : d’autres rêves viendront le relier.</p>') +
          '<div class="c127l-chips">' + links.slice(0, 12).map(function (k) { return chip('<i style="background:' + KIND_COLOR[INDEX[k].kind] + '"></i>' + esc(INDEX[k].label) + ' · ' + co[k], 'data-focus="' + k + '"'); }).join('') + '</div>' +
          '<p class="c127l-legend">' + ['lieu', 'figure', 'motif', 'emotion'].map(function (k) { return '<span><i style="background:' + KIND_COLOR[k] + '"></i>' + KIND[k] + '</span>'; }).join('') + '</p>' +
          '<div class="c127l-callout"><b>Choisis un fil pour l’approfondir</b><p>Les nombres comptent tes rêves, pas des événements ni des diagnostics.</p>' +
          '<button type="button" class="c127l-btn c127l-btn--parch" data-read="' + focus.key + '">Lire la récurrence : ' + esc(focus.label) + '</button></div>';
      }
      return book(left, locked(right, 'Suis les fils de tes rêves', 'Découvre ce qui revient avec chaque lieu, chaque figure, chaque émotion.'));
    }

    /* ---------- Mes rêves : rêves reliés + ce que le rêve a à me dire ---------- */
    function reves() {
      var list = visible();
      if (state.focus && INDEX[state.focus]) { var set = ids(state.focus); list = list.filter(function (d) { return set.indexOf(d.i) >= 0; }); }
      if (state.q) { var q = norm(state.q); list = list.filter(function (d) { return norm(d.title + ' ' + d.text + ' ' + d.symbols.join(' ') + ' ' + emoLabel(d)).indexOf(q) >= 0; }); }
      if (state.order === 'premiers') list = list.slice().reverse();
      var per = 6, pages = Math.max(1, Math.ceil(list.length / per)); state.page = Math.min(state.page, pages - 1);
      var left = count(list.length, 'rêve') + '<h3>' + (state.focus && INDEX[state.focus] ? 'Les rêves reliés' : 'Mes rêves') + '</h3>' +
        (state.focus && INDEX[state.focus] ? '<p class="c127l-note">Les nuits où revient « ' + esc(INDEX[state.focus].label) + ' ». ' + chip('× Tous mes rêves', 'data-focus=""') + '</p>' : '<p class="c127l-note">Toutes tes nuits notées, de la plus récente à la plus ancienne.</p>') +
        '<label class="c127l-search"><span class="screen-reader-text">Chercher dans mes rêves</span><input type="search" placeholder="Chercher un mot, un lieu, une émotion…" value="' + esc(state.q) + '" data-q></label>' +
        '<div class="c127l-chips">' + chip('Les plus récents', 'data-order="recent"', state.order === 'recent') + chip('Les premiers échos', 'data-order="premiers"', state.order === 'premiers') + '</div>';
      left += list.length ? list.slice(state.page * per, state.page * per + per).map(function (d) {
        return '<button type="button" class="c127l-dream' + (d.i === state.sel ? ' is-on' : '') + '" data-sel="' + d.i + '"><span class="d">' + esc(date(d)) + (emoLabel(d) ? ' · ' + esc(emoLabel(d)) : '') + '</span><b>' + esc(d.title || 'Rêve sans titre') + '</b>' + (d.text ? '<span class="x">' + esc(clip(d.text, 110)) + '</span>' : '') + '</button>';
      }).join('') + (pages > 1 ? '<div class="c127l-pager"><button type="button" data-page="-1" aria-label="Page précédente"' + (state.page ? '' : ' disabled') + '>←</button><span>' + (state.page + 1) + ' / ' + pages + '</span><button type="button" data-page="1" aria-label="Page suivante"' + (state.page < pages - 1 ? '' : ' disabled') + '>→</button></div>' : '')
        : '<p class="c127l-empty">' + (dreams.length ? 'Aucun rêve ne correspond.' : 'Ton livre attend sa première nuit.') + '</p><a class="c127l-btn c127l-btn--parch" href="' + esc((C.links || {}).oni || '/lecture-de-reve/') + '">✦ Noter un rêve</a>';
      return book(left, fiche(dreams[state.sel]));
    }
    function fiche(d) {
      if (!d) return '<h3>Ce que le rêve a à me dire</h3><p class="c127l-empty">Choisis un rêve dans la liste pour l’ouvrir.</p>';
      var S = sections(d.reading, d.title), q = firstQuestion(S['Ce que le rêve laisse ouvert']) || firstQuestion(S.core);
      var h = '<h3>Ce que le rêve a à me dire</h3><p class="c127l-meta">' + esc(date(d)) + (emoLabel(d) ? ' · ' + esc(emoLabel(d)) : '') + (d.intensity ? ' · intensité ' + esc(d.intensity) + '/5' : '') + '</p>' +
        '<p class="c127l-title">' + esc(d.title || 'Rêve sans titre') + '</p>';
      if (S.core) {
        h += '<p class="c127l-lead">Lecture d’Oni · hypothèse</p>' + (q ? '<p class="c127l-q">' + esc(q) + '</p>' : '') + '<p class="c127l-body">' + esc(clip(S.core, 420)) + '</p>';
      } else {
        h += '<p class="c127l-lead">Lecture d’Oni</p><p class="c127l-body">Oni n’a pas encore lu ce rêve. Tu peux le lui confier depuis la page de lecture.</p>';
      }
      if (d.text) h += '<blockquote class="c127l-quote">« ' + esc(state.full ? d.text : clip(d.text, 160)) + ' »</blockquote>';
      var clair = S['Ce qui se joue'] || '', obscur = (S['Ce que le rêve laisse ouvert'] || '').replace(q, '').trim() || S['Ce que le rêve laisse ouvert'] || '';
      if (clair || obscur) {
        h += locked('<div class="c127l-duo"><div class="c127l-clair"><h4>✧ Le clair · ce qui s’éclaire</h4><p>' + esc(clip(clair || S.core, 260)) + '</p></div>' +
          '<div class="c127l-obscur"><h4>☾ L’obscur · ce qui demeure dans l’ombre</h4><p>' + esc(clip(obscur || 'Ce que le rêve laisse ouvert t’appartient : garde la question avec toi quelques jours.', 260)) + '</p></div></div>',
          'Le clair et l’obscur de ton rêve', '');
      }
      // Échos : rêves qui partagent des lieux ou figures (puis motifs)
      var w = { lieu: 3, figure: 3, motif: 2, emotion: 1 }, sc = [];
      dreams.forEach(function (o) {
        if (o === d || !inYear(o.i)) return;
        var common = o.els.filter(function (k) { return d.els.indexOf(k) >= 0; });
        var s = common.reduce(function (a, k) { return a + w[INDEX[k].kind]; }, 0);
        if (s >= 3) sc.push([o, s, common]);
      });
      sc.sort(function (a, b) { return b[1] - a[1]; });
      var echoes = '<p class="c127l-lead">D’autres rêves te répondent</p>' + (sc.length ? sc.slice(0, 3).map(function (r) {
        return '<button type="button" class="c127l-echo" data-sel="' + r[0].i + '"><b>' + esc(date(r[0])) + ' · ' + esc(r[0].title || 'Rêve sans titre') + '</b><small>En commun : ' + r[2].slice(0, 5).map(function (k) { return esc(INDEX[k].label); }).join(' · ') + '</small></button>';
      }).join('') : '<p class="c127l-empty">Aucun autre rêve ne partage encore ses lieux ou ses figures.</p>');
      h += locked(echoes, 'Les rêves qui se répondent', '');
      var p = perles.filter(function (x) { return String(x.dreamId) === String(d.id); })[0];
      h += '<div class="c127l-actions">' + (d.text && d.text.length > 160 ? '<button type="button" class="c127l-btn c127l-btn--parch" data-full>' + (state.full ? 'Replier le récit' : 'Lire le récit complet') + '</button>' : '') +
        '<button type="button" class="c127l-btn c127l-btn--line" data-cmp="' + d.i + '">' + (state.cmp.indexOf(d.i) >= 0 ? '✓ Dans la comparaison' : 'Comparer ce rêve') + '</button>' +
        (p ? '<span class="c127l-btn c127l-btn--line is-static">Perle : ' + esc(perleStatus(p.status)) + '</span>' : '<a class="c127l-btn c127l-btn--line" href="' + esc((C.links || {}).oni || '/lecture-de-reve/') + '">Demander une Perle · 3,90 €</a>') + '</div>';
      return h;
    }
    function perleStatus(s) { return { en_preparation: 'en préparation', prete: 'prête', livree: 'reçue', remboursee: 'remboursée' }[s] || s || 'en préparation'; }

    /* ---------- Récurrences ---------- */
    function recurrences() {
      var rec = ranked(function (x) { return x.kind !== 'emotion'; }).filter(function (r) { return r.n >= 2; });
      var now = new Date(), months = [];
      for (var m = 11; m >= 0; m--) months.push(new Date(now.getFullYear(), now.getMonth() - m, 1));
      function spark(k) {
        var by = months.map(function (mo) { return ids(k).filter(function (i) { var d = dreams[i].date; return d && d.getFullYear() === mo.getFullYear() && d.getMonth() === mo.getMonth(); }).length; });
        var mx = Math.max.apply(null, by.concat([1]));
        return '<svg class="c127l-spark" viewBox="0 0 120 26" aria-hidden="true">' + by.map(function (v, n) { var hh = v ? 4 + 20 * v / mx : 1; return '<rect x="' + (n * 10 + 1) + '" y="' + (25 - hh).toFixed(1) + '" width="7" height="' + hh.toFixed(1) + '" rx="1"/>'; }).join('') + '</svg>';
      }
      function leaf(r) {
        var l = ids(r.x.key).map(function (i) { return dreams[i].date; }).filter(Boolean).sort(function (a, b) { return a - b; });
        return '<button type="button" class="c127l-leaf" data-read="' + r.x.key + '"><span class="k" style="color:' + KIND_COLOR[r.x.kind] + '">' + { lieu: 'Lieu', figure: 'Figure', motif: 'Motif', emotion: 'Émotion' }[r.x.kind] + '</span><b>' + esc(r.x.label) + '</b>' +
          '<span class="c">' + r.n + ' rêves</span>' + spark(r.x.key) + '<small>' + (l.length ? 'du ' + esc(fmt(l[0])) + ' au ' + esc(fmt(l[l.length - 1])) : '') + '</small></button>';
      }
      var free = PLUS ? rec.slice(0, 24) : rec.slice(0, 4), rest = PLUS ? [] : rec.slice(4, 24);
      var h = '<span class="c127l-kick">Feuillets des récurrences</span><h3>Ce qui revient</h3><p class="c127l-note">Chaque feuillet suit un lieu, une figure ou un motif présent dans au moins deux rêves, sur les douze derniers mois.</p>';
      if (!rec.length) return book(h + '<p class="c127l-empty">Il faut quelques rêves pour qu’un motif revienne. Continue à noter tes nuits.</p>', ombre());
      h += '<div class="c127l-leaves">' + free.map(leaf).join('') + '</div>';
      if (rest.length) h += locked('<div class="c127l-leaves">' + rest.map(leaf).join('') + '</div>', 'Tous tes feuillets', rec.length + ' récurrences t’attendent, avec leur rythme mois après mois.');
      return book(h, ombre());
    }
    function ombre() {
      var neg = { peur: 1, angoisse: 1, colere: 1, tristesse: 1, culpabilite: 1, confusion: 1 };
      var dark = visible().filter(function (d) { var e = emo(d.emotion); return e && neg[e.key]; });
      var co = {};
      dark.forEach(function (d) { d.els.forEach(function (k) { if (INDEX[k].kind !== 'emotion') co[k] = (co[k] || 0) + 1; }); });
      var top = Object.keys(co).sort(function (a, b) { return co[b] - co[a]; }).filter(function (k) { return co[k] >= 2; }).slice(0, 10);
      var inner = '<div class="c127l-chips">' + (top.length ? top.map(function (k) { return chip(esc(INDEX[k].label) + ' · ' + co[k], 'data-read="' + k + '"'); }).join('') : '<span class="c127l-empty">Rien ne se répète encore dans tes nuits difficiles.</span>') + '</div>';
      return '<span class="c127l-kick">Ombre et récurrences</span><h3>Ce qui demeure dans l’ombre</h3><p class="c127l-note">Les éléments qui reviennent dans tes rêves de peur, d’angoisse, de colère ou de tristesse (' + dark.length + ' rêve' + (dark.length > 1 ? 's' : '') + ').</p>' +
        locked(inner, 'Regarder l’ombre avec douceur', '') +
        '<p class="c127l-fine">Une ombre n’est pas une menace : c’est une part de toi qui demande à être vue. Si une nuit te pèse, parles-en à quelqu’un de confiance ; le 3114 répond 24 h/24.</p>';
    }

    /* ---------- Émotions & figures ---------- */
    function emotions() {
      var em = ranked(function (x) { return x.kind === 'emotion'; }), mx = em.length ? em[0].n : 1;
      var left = '<h3>Le climat de mes nuits</h3><p class="c127l-note">Les émotions de tes réveils' + (state.year === 'all' ? '' : ' en ' + state.year) + '.</p>' +
        (em.length ? '<ul class="c127l-bars">' + em.map(function (r) { var e = emo(r.x.key.split(':')[1]); var v = e ? e.val : 0; return '<li><span class="c127l-dot" style="--v:' + v + '"></span><b>' + esc(r.x.label) + '</b><span class="c127l-track"><i style="width:' + Math.max(6, Math.round(r.n / mx * 100)) + '%"></i></span><small>' + r.n + '</small></li>'; }).join('') + '</ul>'
          : '<p class="c127l-empty">Note l’émotion de tes réveils : leur climat apparaîtra ici.</p>');
      var ins = visible().filter(function (d) { return +d.intensity > 0; });
      if (ins.length) left += '<p class="c127l-fine">Intensité moyenne de tes rêves : ' + (ins.reduce(function (a, d) { return a + +d.intensity; }, 0) / ins.length).toFixed(1).replace('.', ',') + ' sur 5.</p>';
      var fig = ranked(function (x) { return x.kind === 'figure'; });
      var right = '<h3>Les figures qui m’habitent</h3><p class="c127l-note">Les personnes et les êtres qui traversent tes rêves. Touche une figure pour relire ses nuits.</p>' +
        (fig.length ? '<div class="c127l-figs">' + fig.slice(0, 16).map(function (r) { return '<button type="button" class="c127l-fig" data-read="' + r.x.key + '"><b>' + r.n + '</b><span>' + esc(r.x.label) + '</span></button>'; }).join('') + '</div>' : '<p class="c127l-empty">Les figures de tes rêves apparaîtront ici.</p>') +
        '<p class="c127l-fine">Une figure de rêve parle souvent d’une part de toi, avant de parler de la personne réelle.</p>';
      return book(left, right);
    }

    /* ---------- Comparer ---------- */
    function comparer() {
      var opts = function (cur) { return '<option value="">Choisir un rêve…</option>' + visible().map(function (d) { return '<option value="' + d.i + '"' + (cur === d.i ? ' selected' : '') + '>' + esc(date(d) + ' · ' + (d.title || 'Rêve sans titre')) + '</option>'; }).join(''); };
      var a = dreams[state.cmp[0]], b = dreams[state.cmp[1]];
      var common = a && b ? a.els.filter(function (k) { return b.els.indexOf(k) >= 0; }) : [];
      function side(d, n) {
        var h = '<label class="c127l-pick"><span>Rêve ' + (n + 1) + '</span><select data-pick="' + n + '">' + opts(d ? d.i : -1) + '</select></label>';
        if (!d) return h + '<p class="c127l-empty">Choisis un rêve, ou utilise « Comparer ce rêve » depuis Mes rêves.</p>';
        var S = sections(d.reading, d.title);
        return h + '<p class="c127l-meta">' + esc(date(d)) + (emoLabel(d) ? ' · ' + esc(emoLabel(d)) : '') + '</p><p class="c127l-title">' + esc(d.title || 'Rêve sans titre') + '</p>' +
          (d.text ? '<blockquote class="c127l-quote">« ' + esc(clip(d.text, 220)) + ' »</blockquote>' : '') +
          '<div class="c127l-chips">' + d.els.map(function (k) { return '<span class="c127l-chip' + (common.indexOf(k) >= 0 ? ' is-on' : '') + '">' + esc(INDEX[k].label) + '</span>'; }).join('') + '</div>' +
          (S.core ? '<p class="c127l-lead">Lecture d’Oni</p><p class="c127l-body">' + esc(clip(S.core, 240)) + '</p>' : '');
      }
      var head = '<p class="c127l-compare-sum">' + (a && b ? (common.length ? 'En commun : <b>' + common.map(function (k) { return esc(INDEX[k].label); }).join(' · ') + '</b>' : 'Ces deux rêves ne partagent aucun élément nommé : leur lien, s’il existe, est peut-être ailleurs.') : 'Deux rêves côte à côte : ce qu’ils partagent apparaît en rouge.') + '</p>';
      return head + book(locked(side(a, 0), 'Deux rêves côte à côte', 'Compare deux nuits et vois ce qu’elles partagent.'), PLUS ? side(b, 1) : '<h3>Comparer deux rêves</h3><p class="c127l-note">Choisis deux rêves pour les poser côte à côte.</p>');
    }

    /* ---------- Perles & lectures ---------- */
    function perlesTab() {
      var byId = {}; dreams.forEach(function (d) { byId[String(d.id)] = d; });
      var left = '<h3>Mes Perles d’Oni</h3><p class="c127l-note">Tes lectures approfondies, relues par une personne du Cercle.</p>' +
        (perles.length ? perles.slice().reverse().map(function (p) { var d = byId[String(p.dreamId)]; return '<button type="button" class="c127l-echo"' + (d ? ' data-open="' + d.i + '"' : '') + '><b>' + esc(d ? d.title || 'Rêve sans titre' : 'Rêve') + '</b><small>' + esc(p.at ? fmt(new Date(p.at)) : '') + ' · ' + esc(perleStatus(p.status)) + '</small></button>'; }).join('')
          : '<p class="c127l-empty">Aucune Perle pour l’instant. Une Perle d’Oni approfondit un rêve qui compte pour toi.</p>') +
        '<a class="c127l-btn c127l-btn--parch" href="' + esc((C.links || {}).oni || '/lecture-de-reve/') + '">Demander une Perle · 3,90 €</a>';
      var names = {}; (C.sisters || []).forEach(function (s) { names[s[0]] = [s[1], s[3]]; });
      var right = '<h3>Les mots des Sœurs</h3><p class="c127l-note">Ce que tu as gardé de tes rencontres avec les Sept Sœurs.</p>' +
        (memories.length ? memories.slice(0, 8).map(function (m) { var k = norm(m.sister).replace(/[^a-z]/g, ''), n = names[k]; return '<div class="c127l-memo"><span class="d">' + esc(n ? n[0] : m.sister || 'Le Cercle') + (m.date ? ' · ' + esc(fmt(T.parseDate(m.date))) : '') + '</span><p>' + esc(clip(m.text, 220)) + '</p></div>'; }).join('')
          : '<p class="c127l-empty">Tes notes avec les Sœurs apparaîtront ici.</p>') +
        '<div class="c127l-actions"><a class="c127l-btn c127l-btn--line" href="' + esc((C.links || {}).terra || '/terra-gardienne-de-lancrage/') + '">Mes lectures de la main avec Terra</a><a class="c127l-btn c127l-btn--line" href="' + esc((C.links || {}).carnet || '/carnet-vocal/') + '">Écrire dans mon journal</a></div>';
      return book(left, right);
    }

    function book(l, r) { return '<section class="c127l-book"><span class="c127l-ribbon" aria-hidden="true"></span><div class="c127l-page is-l">' + l + '</div><div class="c127l-page is-r">' + r + '</div></section>'; }

    /* ---------- Coque ---------- */
    var years = {}; dreams.forEach(function (d) { if (d.date) years[d.date.getFullYear()] = 1; });
    var first = (C.name || '').split(' ')[0];
    host.innerHTML =
      '<header class="c127l-head"><span class="c127l-seal">' + SEAL + '</span><div><p class="c127l-eyebrow">Le Cercle 127 · Espace privé</p><h1>Le Grimoire des rêves</h1><p class="c127l-sub">' + (first ? esc(first) + ', ton' : 'Ton') + ' chemin d’individuation, nuit après nuit</p></div>' +
      '<div class="c127l-cta"><a class="c127l-btn c127l-btn--gold" href="' + esc((C.links || {}).oni || '/lecture-de-reve/') + '">✦ Noter un rêve</a></div></header>' +
      '<nav class="c127l-tabs" role="tablist" aria-label="Les pages du Grimoire">' + TABS.map(function (t) {
        return '<button type="button" role="tab" class="c127l-tab" id="c127l-tab-' + t[0] + '" data-tab="' + t[0] + '" aria-controls="c127l-panel"><svg viewBox="0 0 24 24" aria-hidden="true">' + t[2] + '</svg>' + esc(t[1]) + (t[0] === 'comparer' ? ' <span data-cmpn>' + state.cmp.length + '/2</span>' : '') + (t[3] && !PLUS ? '<span class="c127l-tab__p" title="Cercle Premium">✦</span>' : '') + '</button>';
      }).join('') + '</nav>' +
      '<div class="c127l-bar"><div><p class="c127l-eyebrow">Cartographie intime</p><h2>Le livre de mes nuits</h2><p class="c127l-sub">Ce qui revient, ce qui se relie, ce qui cherche à se dire.</p></div>' +
      '<div class="c127l-tools"><label><span class="screen-reader-text">Période</span><select data-year><option value="all">Toutes les années</option>' + Object.keys(years).sort().reverse().map(function (y) { return '<option value="' + y + '">' + y + '</option>'; }).join('') + '</select></label>' +
      (dreams.length > 1 ? '<button type="button" class="c127l-btn c127l-btn--gold" data-hasard>✦ Une porte au hasard</button>' : '') + '</div></div>' +
      '<div id="c127l-panel" role="tabpanel"><div class="c127l-day" data-day></div><div data-body></div></div>' +
      '<p class="c127l-foot">Une relation est construite à partir de mots réellement présents dans tes rêves. Elle invite à les regarder ensemble, sans prouver ni diagnostiquer. Tes rêves restent privés.</p>';

    var body = host.querySelector('[data-body]'), day = host.querySelector('[data-day]'), dayDone = false;
    function draw(focusSel) {
      Array.prototype.forEach.call(host.querySelectorAll('[data-tab]'), function (b) { var on = b.getAttribute('data-tab') === state.tab; b.setAttribute('aria-selected', on); b.classList.toggle('is-on', on); b.tabIndex = on ? 0 : -1; });
      host.querySelector('#c127l-panel').setAttribute('aria-labelledby', 'c127l-tab-' + state.tab);
      host.querySelector('[data-cmpn]').textContent = state.cmp.length + '/2';
      var isDay = state.tab === 'jour';
      day.hidden = !isDay; body.hidden = isDay;
      if (isDay) { if (!dayDone) { T.renderDay(day); dayDone = true; } return; }
      body.innerHTML = { constellation: constellation, reves: reves, recurrences: recurrences, emotions: emotions, comparer: comparer, perles: perlesTab }[state.tab]();
      if (focusSel) { var el = body.querySelector(focusSel); if (el) el.focus(); }
    }
    function go(tab) { state.tab = tab; try { history.replaceState(null, '', '#' + tab); } catch (e) { /* rien */ } draw(); host.querySelector('.c127l-bar').scrollIntoView({ behavior: 'smooth', block: 'start' }); }

    host.addEventListener('click', function (e) {
      var t = e.target.closest('button, g[role="button"]'); if (!t || !host.contains(t)) return;
      var a = function (n) { return t.getAttribute(n); };
      if (a('data-tab')) return go(a('data-tab'));
      if (a('data-terr')) { state.terr = state.terr === a('data-terr') ? null : a('data-terr'); state.focus = null; return draw(); }
      if (t.hasAttribute('data-focus')) { state.focus = a('data-focus') || null; state.page = 0; if (state.tab === 'reves' || !state.focus) return draw(); var f = INDEX[state.focus]; if (f && f.terr) state.terr = f.terr; return draw(); }
      if (a('data-kind')) { state.kind = a('data-kind'); return draw(); }
      if (a('data-read')) { state.focus = a('data-read'); state.page = 0; var l = ids(state.focus); if (l.length) state.sel = l[0]; state.full = false; return go('reves'); }
      if (a('data-sel')) { state.sel = +a('data-sel'); state.full = false; draw(); var p = body.querySelector('.c127l-page.is-r'); if (p && window.matchMedia('(max-width:860px)').matches) p.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
      if (a('data-open')) { state.sel = +a('data-open'); state.focus = null; return go('reves'); }
      if (a('data-order')) { state.order = a('data-order'); state.page = 0; return draw(); }
      if (a('data-page')) { state.page += +a('data-page'); return draw(); }
      if (t.hasAttribute('data-full')) { state.full = !state.full; return draw(); }
      if (a('data-cmp')) { var i = +a('data-cmp'), k = state.cmp.indexOf(i); if (k >= 0) state.cmp.splice(k, 1); else { state.cmp.push(i); if (state.cmp.length > 2) state.cmp.shift(); } return state.cmp.length === 2 ? go('comparer') : draw(); }
      if (t.hasAttribute('data-hasard')) { var v = visible(); if (v.length) { state.sel = v[Math.floor(Math.random() * v.length)].i; state.focus = null; state.q = ''; state.full = false; go('reves'); } }
    });
    host.addEventListener('keydown', function (e) {
      var g = e.target.closest('g[role="button"]');
      if (g && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); g.dispatchEvent(new MouseEvent('click', { bubbles: true })); return; }
      var tab = e.target.closest('[role="tab"]');
      if (tab && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
        var all = Array.prototype.slice.call(host.querySelectorAll('[role="tab"]')), n = all.indexOf(tab) + (e.key === 'ArrowRight' ? 1 : -1);
        n = (n + all.length) % all.length; all[n].focus(); go(all[n].getAttribute('data-tab'));
      }
    });
    var qTimer;
    host.addEventListener('input', function (e) {
      if (e.target.hasAttribute('data-q')) { clearTimeout(qTimer); var v = e.target.value; qTimer = setTimeout(function () { state.q = v; state.page = 0; draw('[data-q]'); var i = body.querySelector('[data-q]'); if (i) i.setSelectionRange(v.length, v.length); }, 250); }
    });
    host.addEventListener('change', function (e) {
      if (e.target.hasAttribute('data-year')) { state.year = e.target.value; state.page = 0; return draw(); }
      if (e.target.hasAttribute('data-pick')) { var n = +e.target.getAttribute('data-pick'), v = e.target.value; state.cmp[n] = v === '' ? undefined : +v; state.cmp = state.cmp.filter(function (x) { return x !== undefined; }); return draw(); }
    });
    draw();
  };
})();
