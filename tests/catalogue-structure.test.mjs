import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';

const base = fileURLToPath(new URL('../web/app.lepotager.org/', import.meta.url));
const read = path => readFileSync(join(base,path),'utf8');
const external = new Map([
  ['vevak','https://vevak.lepotager.org/'],
  ['resosoin','https://resosoin.lepotager.org/'],
  ['librairie-universelle','https://librairie.lepotager.org/'],
  ['atelier-epub','https://epub-gen.lepotager.org/'],
]);
const slugs = ['vevak','fonctions-executives','resosoin','resilience-vault','dendrila-cms','mon-manager-web','simplex-chat','verger-associations','atelier-epub','librairie-universelle','dendrila-privacy','livraison-commune','dendrila-forms','dendrila-simple-edit','dendrila-forms-wordpress','dendrila-form-sentinel','dendrila-accessibility-assistant','dendrila-age-assurance','dendrila-monitor','dendrila-visio','scrabble-scores','meds-mood','carte-terrain','communist-world-simulator'];
const types = {
  'dendrila-privacy':'wordpress',
  'dendrila-cms':'sites','mon-manager-web':'sites','resosoin':'sites',
  'vevak':'applications','fonctions-executives':'applications','resilience-vault':'applications',
  'simplex-chat':'applications','verger-associations':'applications','atelier-epub':'webapps','librairie-universelle':'webapps','livraison-commune':'webapps','dendrila-forms':'webapps','dendrila-simple-edit':'wordpress','dendrila-forms-wordpress':'wordpress','dendrila-form-sentinel':'wordpress','dendrila-accessibility-assistant':'wordpress','dendrila-age-assurance':'wordpress','dendrila-monitor':'wordpress','dendrila-visio':'webapps','scrabble-scores':'applications','meds-mood':'applications','carte-terrain':'applications','communist-world-simulator':'games'
};
const categories = ['wordpress','sites','applications','webapps','games'];
for(const lang of ['fr','en']){
  const home = read(lang==='fr'?'index.html':'en/index.html');
  const prefix = lang==='fr'?'/projets/':'/en/projects/';
  const sections=[...home.matchAll(/<section class="project-group" data-project-group="([^"]+)"/g)].map(m=>m[1]);
  assert.deepEqual(sections,categories,lang+' : cinq sections attendues');
  const cards=[...home.matchAll(/<article class="project-card[^\"]*" data-project-category="([^"]+)">([\s\S]*?)<\/article>/g)];
  assert.equal(cards.length,24,lang+' : vingt-quatre cartes requises');
  assert.equal(cards.filter(c=>c[2].includes('<h3>LettroScore</h3>')).length,1,lang+' : une seule carte LettroScore');
  assert.ok(!home.includes('data-project-categories='),lang+' : anciens tags thématiques');
  assert.ok(!home.includes('sans-effort'),lang+' : projet retiré du catalogue');
  assert.ok(!home.includes('class="project-tags"'),lang+' : anciennes étiquettes');
  for(const type of ['all',...categories]){
    assert.ok(home.includes('data-project-filter="'+type+'"'),lang+' : filtre absent '+type);
  }
  const destinations=cards.map(m=>{
    const href=m[2].match(/<a class="project-card-link" href="([^"]+)"/);
    assert.ok(href,lang+' : carte sans lien');
    return {category:m[1],href:href[1]};
  });
  assert.equal(new Set(destinations.map(x=>x.href)).size,24,lang+' : destinations dupliquées');
  for(const slug of slugs){
    const detailSlug=slug==='scrabble-scores'?'scrabble-scores-'+lang:slug;
    const wanted=external.get(slug)||prefix+detailSlug+'/';
    assert.ok(destinations.some(x=>x.href===wanted&&x.category===types[slug]),lang+' : mauvaise famille ou destination pour '+slug);
    const detail=(lang==='fr'?'projets/':'en/projects/')+detailSlug+'/index.html';
    assert.ok(existsSync(join(base,detail)),lang+' : fiche absente '+slug);
    const html=read(detail);
    assert.ok(html.includes('class="detail-section"') || html.includes('class="detail-section '),lang+' : contenu absent '+slug);
    assert.ok(html.includes(lang==='fr'?'/#projets':'/en/#projets'),lang+' : retour manquant '+slug);
    assert.ok(html.includes('class="detail-category"'),lang+' : type absent '+slug);
  }
  assert.ok(!home.includes('data-project-filter="autres"') && !home.includes('data-project-group="autres"') && !home.includes('data-project-category="autres"'),lang+' : ancienne rubrique Autres encore utilisée');
  assert.ok(home.includes('data-project-filter="webapps"'),lang+' : filtre Applis web manquant');
  assert.ok(home.includes('data-project-group="webapps"'),lang+' : rubrique Applis web manquante');
  assert.ok(home.includes('https://epub-gen.lepotager.org/'),lang+' : accès direct au générateur EPUB manquant');
  assert.ok(home.includes(lang==='fr'?'Pilote signé · validé par les utilisateurs':'Signed pilot · user-tested'),lang+' : Verger Associations non actualisé');
  assert.equal(cards.filter(c=>c[1]==='wordpress').length,7,lang+' : sept projets WordPress attendus');
  for(const [category,number] of [['sites',3],['applications',8],['webapps',5],['games',1]]){
    assert.equal(cards.filter(c=>c[1]===category).length,number,lang+' : mauvais nombre de projets '+category);
  }
  assert.ok(home.includes('Dendrila Accessibility Assistant'),lang+' : dernier plugin manquant');
  assert.ok(home.includes('/assets/style.css?v=20261207-button-contrast2'),lang+' : CSS pas actualisé');
  assert.ok(home.includes('/assets/app.js?v=20261010-families1'),lang+' : JS pas actualisé');
}
const js=read('assets/app.js');
const css=read('assets/style.css');
assert.ok(!js.includes('project-expand'),'ancien accordéon non supprimé');
assert.ok(css.includes('.project-card-link'),'CSS des cartes absent');
assert.ok(read('sitemap.xml').includes('/projets/fonctions-executives/'),'Fiches absentes du sitemap');
assert.ok(!read('sitemap.xml').includes('sans-effort'),'Projet retiré encore dans le sitemap');
assert.ok(read('sitemap.xml').includes('/projets/livraison-commune/'),'Livraison Commune absente du sitemap');
assert.ok(!existsSync(join(base,'projets/sans-effort/index.html')) && !existsSync(join(base,'en/projects/sans-effort/index.html')),'Fiches retirées encore présentes');
for (const p of ['projets/dendrila-privacy/index.html','en/projects/dendrila-privacy/index.html']) {
 const html=read(p);
 assert.ok(html.includes('privacy-offers')&&html.includes('privacy-studio')&&html.includes('privacy-agency'),p+' : cartes manquantes');
 assert.ok(html.includes('https://github.com/jasmin-abernathy/dendrila-privacy/issues'),p+' : demandes GitHub manquantes');
 assert.ok(html.includes('https://wordpress.org/support/plugin/dendrila-privacy/'),p+' : forum WordPress manquant');
 assert.ok(html.includes('https://wordpress.org/plugins/dendrila-privacy/'),p+' : installation gratuite manquante');
 assert.ok(!/solo/i.test(html),p+' : offre Solo supprimée');
 assert.ok(html.includes(p.startsWith('en/')?'€99':'99 €'),p+' : tarif Studio manquant');
 assert.ok(html.includes(p.startsWith('en/')?'€199':'199 €'),p+' : tarif Agence manquant');
 assert.ok(html.includes(p.startsWith('en/')?'€390':'390 €')&&html.includes(p.startsWith('en/')?'€890':'890 €'),p+' : tarifs à vie manquants');
 assert.ok(html.includes('https://dendrila.lepotager.org/tarifs/')&&html.includes('#agence')&&html.includes('#studio'),p+' : souscription officielle absente');
 assert.ok(!/Advanced prototype|Prototype avancé|Planning · partial features|En conception · fonctions partielles|Subscription not available|Abonnement non disponible|prix de travail non définitifs|provisional estimates/i.test(html),p+' : statut commercial obsolète');
 assert.ok(html.includes('class="privacy-detail"'),p+' : la page manque son sélecteur CSS dédié');
 assert.ok(html.includes('/assets/project-detail.css?v=20261010-mobilefix1'),p+' : cache du CSS non invalidé');
}
assert.ok(read('sitemap.xml').includes('/projets/dendrila-privacy/'),'Dendrila Privacy absente du sitemap');
const detailCss=read('assets/project-detail.css');
assert.match(detailCss,/\.privacy-offers \.project-card\s*\{\s*display:\s*flex\s*;/,'Les cartes Dendrila reprennent la grille compacte mobile du catalogue');
assert.match(detailCss,/\.privacy-detail \.site-header \.header-inner\s*\{/,'Le bandeau Dendrila doit se réorganiser sur mobile');
for(const p of ['projets/dendrila-forms/index.html','en/projects/dendrila-forms/index.html']){
  const html=read(p);
  assert.ok(html.includes('0.1.0-alpha'),p+' : état alpha absent');
  assert.ok(html.includes('https://github.com/jasmin-abernathy/dendrila-forms/issues'),p+' : issues manquantes');
}
assert.ok(read('sitemap.xml').includes('/projets/dendrila-forms/'),'Dendrila Forms absent du sitemap');
for(const lang of ['fr','en']){
  const prefix=lang==='fr'?'projets/':'en/projects/';
  const webLabel=lang==='fr'?'Applis web':'Web apps';
  const webApps=['atelier-epub','librairie-universelle','livraison-commune','dendrila-forms','dendrila-visio'];
  for(const slug of webApps) assert.ok(read(prefix+slug+'/index.html').includes('class="detail-category">'+webLabel+'</p>'), lang+' : fiche appli web mal classée '+slug);
  assert.ok(read(prefix+'verger-associations/index.html').includes('class="detail-category">Applications</p>'),lang+' : PWA Verger Associations mal classée');
  const verger=read(prefix+'verger-associations/index.html');
  assert.ok(verger.includes('2026-12-12'),lang+' : date Verger obsolète');
  assert.ok(verger.includes('SimpleX') && verger.includes('DNS TXT'),lang+' : nouvelles fonctions Verger absentes');
  assert.ok(verger.includes('verger-download.php') && verger.includes('verger-nav-preview'),lang+' : présentation des avancées Verger absente');
  assert.ok(verger.includes('https://github.com/jasmin-abernathy/verger-associations/tree/work/verger-consultations-simplex-20261105'),lang+' : suivi du prototype Verger absent');
  const epub=read(prefix+'atelier-epub/index.html');
  assert.ok(epub.includes('href="https://epub-gen.lepotager.org/"'),lang+' : lien vers le site EPUB absent de la fiche');
  assert.ok(epub.includes('2026-12-22'),lang+' : statut EPUB obsolète');
}
for (const lang of ['fr','en']) {
  const prefix=lang==='fr'?'projets/':'en/projects/';
  const home=read(lang==='fr'?'index.html':'en/index.html');
  const detail=read(prefix+'simplex-chat/index.html');
  assert.ok(!home.includes('Communication libre'),lang+' : ancien projet toujours visible');
  assert.ok(!existsSync(join(base,prefix+'communication-libre/index.html')),lang+' : ancienne fiche encore présente');
  assert.ok(home.includes('/'+prefix+'simplex-chat/'),lang+' : carte SimpleX absente');
  assert.ok(detail.includes('https://github.com/simplex-chat/simplex-chat'),lang+' : dépôt officiel absent');
  assert.ok(detail.includes('https://github.com/jasmin-abernathy/simplex-chat/pull/1'),lang+' : contribution Resilience Vault absente');
  assert.ok(detail.includes('https://github.com/jasmin-abernathy/simplex-chat/pull/2'),lang+' : contribution proximité absente');
  assert.ok(detail.includes(lang==='fr'?'Je n’en suis ni le créateur':'I am not its creator'),lang+' : rôle indépendant non explicite');
  assert.ok(detail.includes(lang==='fr'?'Applications · contribution':'Apps · contributions'),lang+' : catégorie SimpleX incorrecte');
  assert.ok(read('sitemap.xml').includes('/'+prefix+'simplex-chat/'),lang+' : nouvelle fiche absente du sitemap');
}
assert.ok(!read('sitemap.xml').includes('communication-libre'),'Ancienne fiche encore indexée');
assert.ok(js.includes('data-project-category'),'Filtrage par familles non implémenté');
for(const slug of ['dendrila-simple-edit','dendrila-forms-wordpress','dendrila-form-sentinel','dendrila-accessibility-assistant','dendrila-age-assurance','dendrila-monitor']){
  const fr=read('projets/'+slug+'/index.html');
  const en=read('en/projects/'+slug+'/index.html');
  assert.ok(fr.includes('WordPress')&&en.includes('WordPress'),slug+' : catégorie WordPress absente');
  assert.ok(fr.includes('class="detail-section"')&&en.includes('class="detail-section"'),slug+' : détails incomplets');
  const reviewDates = {'dendrila-accessibility-assistant': '2026-12-22', 'dendrila-simple-edit': '2026-12-22', 'dendrila-monitor': '2026-12-22', 'dendrila-age-assurance': '2026-12-22'};
  const reviewed = reviewDates[slug] || '2026-10-11';
  assert.ok(fr.includes(reviewed) && en.includes(reviewed), slug+' : date de révision manquante');
  assert.ok(read('sitemap.xml').includes('/projets/'+slug+'/'),slug+' : sitemap FR incomplet');
  assert.ok(read('sitemap.xml').includes('/en/projects/'+slug+'/'),slug+' : sitemap EN incomplet');
}
for(const slug of ['dendrila-form-sentinel','dendrila-age-assurance','dendrila-monitor']){
  assert.ok(!read('projets/'+slug+'/index.html').includes('href="https://github.com/jasmin-abernathy/'+slug+'"'),slug+' : faux lien vers un dépôt privé');
}
assert.ok(read('projets/dendrila-form-sentinel/index.html').includes('Aucun test de soumission réelle'), 'Form Sentinel : limite sur la livraison absente');
assert.ok(read('projets/dendrila-accessibility-assistant/index.html').includes('100 %'), 'Accessibility Assistant : ambiguïté de progression');
assert.ok(read('projets/dendrila-forms-wordpress/index.html').includes('cache partagé'), 'Dendrila Forms : avertissement cache absent');
console.log('OK : 24 cartes par langue, 50 fiches, catégories 7/3/8/5/1, contributions SimpleX et six nouveaux plugins WordPress.');

for (const prefix of ['projets/', 'en/projects/']) {
  const page = read(prefix + 'dendrila-simple-edit/index.html');
  assert.ok(page.includes('href="https://github.com/jasmin-abernathy/dendrila-simple-edit"'));
}

for(const p of ["index.html","en/index.html","projets/dendrila-monitor/index.html","en/projects/dendrila-monitor/index.html"]){const html=read(p);assert.ok(!/non commercialisé|not sold|not yet commercialized|multi-site prototypes · unavailable|ne sont pas commercialisés/i.test(html),p+" : ancienne indisponibilité Dendrila Monitor");if(p.includes("dendrila-monitor/"))assert.ok(html.includes("https://dendrila.lepotager.org/tarifs/")&&html.includes("#agence"),p+" : souscription agence absente");}

// The v2 questionnaire keeps SQL schemas beside its public entry point.
assert.ok(read('adhd-app/.htaccess').includes('sql|sqlite3?|db')&&read('adhd-app/.htaccess').includes('Require all denied'),'Questionnaire database files must not be web-accessible');

for(const path of ['projets/dendrila-visio/index.html','en/projects/dendrila-visio/index.html']){
  const html=read(path);
  const url='https://app.lepotager.org/'+path.replace('index.html','');
  assert.ok(html.includes('href="'+url+'"')&&html.includes('visio-offers')&&html.includes('20261204-visio3'));
  assert.ok(html.includes('Coturn')&&html.includes('Cloudflare')&&html.includes('mailto:contact@lepotager.org?subject='));
  assert.ok(html.includes(path.startsWith('en/')?'€150':'150 €')&&html.includes(path.startsWith('en/')?'€15':'15 €')&&html.includes(path.startsWith('en/')?'€25':'25 €'));
  assert.ok(html.includes('href="https://github.com/jasmin-abernathy/dendrila-visio"'));
  assert.match(html, /href="https:\/\/github\.com\/jasmin-abernathy\/dendrila-visio\/releases\/download\/[^"/]+\/dendrila-visio-install\.zip" download/);
  assert.ok(read('sitemap.xml').includes('<loc>'+url+'</loc>'));
  for(const match of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g))JSON.parse(match[1]);
}
assert.ok(read('accessibility.js').includes("toggle.querySelector('svg')"));
assert.ok(detailCss.includes('.visio-offers{grid-template-columns:minmax(0,1fr)}'));

for (const prefix of ['projets/','en/projects/']) { const html=read(prefix+'scrabble-scores-fr/index.html'); assert.ok(html.includes('href="/downloads/scrabble-scores-fr/Scrabble-Scores-FR.apk"')); assert.ok(html.includes('ODS 9')); }
const apk=readFileSync(join(base,'downloads/scrabble-scores-fr/Scrabble-Scores-FR.apk')); assert.equal(apk.subarray(0,2).toString(),'PK');

for (const prefix of ['projets/','en/projects/']) { const html=read(prefix+'scrabble-scores-en/index.html'); assert.ok(html.includes('href="/downloads/scrabble-scores-en/Scrabble-Scores-EN.apk"')); assert.ok(html.includes('CSW24')); }
const enApk=readFileSync(join(base,'downloads/scrabble-scores-en/Scrabble-Scores-EN.apk')); assert.equal(enApk.subarray(0,2).toString(),'PK');

// LettroScore editions: language switch selects the matching edition; a separate visible link selects the other app.
for (const prefix of ['projets/','en/projects/']) for (const edition of ['fr','en']) {
 const html=read(prefix+'scrabble-scores-'+edition+'/index.html');
 assert.ok(html.includes('data-language="fr" href="/projets/scrabble-scores-fr/"'));
 assert.ok(html.includes('data-language="en" href="/en/projects/scrabble-scores-en/"'));
 const other=edition==='en'?'fr':'en';
 assert.ok(html.includes('href="/'+prefix+'scrabble-scores-'+other+'/"'));
 assert.ok(html.includes('<h1>LettroScore '+edition.toUpperCase()+'</h1>'));
 assert.ok(html.includes('Scrabble Scores') && html.includes('LettroScore'), 'historique du nom visible');
 assert.ok(html.includes('download="LettroScore-'+edition.toUpperCase()+'.apk"'));
}

// Every catalogue page with a published APK declares its version source.
for(const prefix of ['projets/', 'en/projects/']) {
 for(const slug of ['dendrila-visio','verger-associations','mon-manager-web','vevak','scrabble-scores-fr','scrabble-scores-en']) {
  const page=read(prefix+slug+'/index.html');
  assert.ok(page.includes('data-apk-version="'+slug+'"'),slug+' : version APK absente');
  assert.ok(page.includes('/assets/apk-version.js'),slug+' : version non dynamique');
 }
 const visio=read(prefix+'dendrila-visio/index.html');
 assert.ok(visio.includes('data-apk-link="dendrila-visio"')&&visio.includes('/apk-release.php?app=dendrila-visio&amp;download=1'));
}
assert.ok(read('assets/apk-version.js').includes('/apk-release.php?app='));

// Simple Edit is published on WordPress.org, not a lab-only prototype.
for (const lang of ['fr','en']) {
 const home=read(lang==='fr'?'index.html':'en/index.html');
 const detail=read((lang==='fr'?'projets/':'en/projects/')+'dendrila-simple-edit/index.html');
 const card=[...home.matchAll(/<article class="project-card[^"]*" data-project-category="wordpress">([\s\S]*?)<\/article>/g)].find(m=>m[1].includes('<h3>Dendrila Simple Edit</h3>'));
 assert.ok(card && card[1].includes('status-active') && card[1].includes('WordPress.org'));
 assert.ok(detail.includes('href="https://wordpress.org/plugins/dendrila-simple-edit/"') && detail.includes('0.0.6'));
 assert.ok(!detail.includes('0.0.1'));
}

// December catalogue refresh: accurate pilot vs released status in both languages.
for (const lang of ['fr','en']) {
 const prefix=lang==='fr'?'projets/':'en/projects/';
 const home=read(lang==='fr'?'index.html':'en/index.html');
 assert.ok(home.includes(lang==='fr'?'Alpha · pilote WordPress validé':'Alpha · WordPress pilot tested'));
 assert.ok(!home.includes(lang==='fr'?'Ces quatre points':'These four entry points'));
 assert.ok(read(prefix+'dendrila-accessibility-assistant/index.html').includes('WordPress 7.1.5'));
 assert.ok(read(prefix+'dendrila-privacy/index.html').includes('0.0.10'));
 assert.ok(read(prefix+'mon-manager-web/index.html').includes('data-apk-link="mon-manager-web"'));
 assert.ok(read(prefix+'librairie-universelle/index.html').includes('Dropcom'));
 assert.ok(read(prefix+'dendrila-cms/index.html').includes('https://github.com/jasmin-abernathy/dendrila-cms/blob/main/docs/INSTALLATION.md'));
 assert.ok(read(prefix+'vevak/index.html').includes('0.4.0-beta.1'));
}

for(const lang of ['fr','en']){const prefix=lang==='fr'?'projets/':'en/projects/';const page=read(prefix+'carte-terrain/index.html');assert.ok(/code de synchronisation|synchronization code/i.test(page)&&page.includes('https://github.com/jasmin-abernathy/carte-terrain')&&page.includes('https://github.com/jasmin-abernathy/carte-terrain/releases'));assert.ok(read('sitemap.xml').includes('/'+prefix+'carte-terrain/'));}


test('Carte Terrain: stable APK resolver and native messaging in both languages', () => {
  for (const prefix of ['projets/', 'en/projects/']) {
    const page = read(prefix + 'carte-terrain/index.html');
    assert.ok(page.includes('data-apk-version="carte-terrain"'));
    assert.ok(page.includes('/assets/apk-version.js'));
    assert.ok(page.includes('/apk-release.php?app=carte-terrain&amp;download=1'));
    assert.ok(page.includes('https://github.com/jasmin-abernathy/carte-terrain/releases'));
    assert.ok(!page.includes('/carte-terrain/releases/download/'), 'Do not pin the download to a version');
    assert.ok(page.includes('ARM64'));
    assert.ok(!/messagerie externe|external end-to-end encrypted messaging client/.test(page));
  }
});

for(const lang of ['fr','en']){
 const prefix=lang==='fr'?'projets/':'en/projects/';
 const page=read(prefix+'communist-world-simulator/index.html');
 assert.ok(page.includes('class="detail-category">'+(lang==='fr'?'Jeux':'Games')+'</p>'));
 assert.ok(page.includes('https://www.advarp.org/jeux/communist-world-simulator/?lang='+lang));
 assert.ok(page.includes('https://github.com/jasmin-abernathy/ussr-simulator/releases/download/android-latest/communist-world-simulator.apk'));
 assert.ok(read('sitemap.xml').includes('/'+prefix+'communist-world-simulator/'));
}
