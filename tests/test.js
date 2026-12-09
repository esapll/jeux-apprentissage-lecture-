// Tests de bout en bout (Playwright + Chromium) : node tests/test.js
// Vérifie : chargement sans erreur, contenu sans voyelles accentuées, niveaux tous ouverts,
// consignes des modes, glisser-déposer TACTILE (vrais événements touch via CDP), profils par prénom,
// écran des étoiles, sauvegarde localStorage après rechargement, mode parent (appui long), IndexedDB.
const { chromium, devices } = require('playwright');
const path = require('path');
const fs = require('fs');

const URL = 'file://' + path.resolve(__dirname, '..', 'index.html');
const OUT = process.env.SHOTS || path.resolve(__dirname, 'captures');
fs.mkdirSync(OUT, { recursive: true });
let echecs = 0;
const ok = (cond, msg) => { console.log((cond ? '  ✔ ' : '  ✘ ') + msg); if(!cond) echecs++; };

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices['iPad Pro 11 landscape'] });
  const page = await ctx.newPage();
  const erreurs = [];
  page.on('pageerror', e => erreurs.push(e.message));
  page.on('console', m => { if(m.type() === 'error') erreurs.push(m.text()); });
  const cdp = await ctx.newCDPSession(page);

  // Glisser au doigt : touchStart / touchMove / touchEnd réels
  async function glisserDoigt(from, to){
    const pt = (x, y) => [{ x, y, id: 1, radiusX: 5, radiusY: 5, force: 1 }];
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(from.x, from.y) });
    const n = 12;
    for(let i = 1; i <= n; i++){
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove',
        touchPoints: pt(from.x + (to.x - from.x) * i / n, from.y + (to.y - from.y) * i / n) });
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForTimeout(700);   // délai humain avant le geste suivant (sinon Chromium fusionne les gestes)
  }
  const centre = async loc => { const b = await loc.boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
  // Démarre une partie sans passer par la bulle de consigne
  const lancer = (niv, mode, carte) => page.evaluate(([niv, mode, carte]) => {
    demarrerSession(niveauParId(niv), mode); ACTIONS.commencer();
    if(carte){ G.file[0] = carte; rendreCarte(); }
  }, [niv, mode, carte]);

  console.log('1. Accueil et contenu');
  await page.goto(URL);
  await page.waitForSelector('.frise .medaille');
  ok(await page.locator('.medaille').count() === 8, '8 niveaux affichés sur la frise');
  ok(await page.locator('.medaille .verrou').count() === 0, 'aucun niveau verrouillé');
  const accents = await page.evaluate(() => NIVEAUX.flatMap(n => n.items).filter(c => /[éèêëàâîïôûù]/i.test(c.texte)).map(c => c.texte));
  ok(accents.length === 0, 'aucune voyelle accentuée dans les cartes' + (accents.length ? ' : ' + accents.join(', ') : ''));
  await page.screenshot({ path: OUT + '/1-accueil.png' });

  console.log('2. Choix du mode et consigne');
  await page.tap('[data-niv="n1"]');            // un niveau lointain est accessible directement
  await page.waitForSelector('.carte-mode');
  ok(await page.locator('.carte-mode').count() === 3, '3 cartes de mode illustrées');
  await page.screenshot({ path: OUT + '/2-modes.png' });
  await page.tap('[data-niv="n1"]').catch(() => {});
  await page.tap('.carte-mode.mode-construire');
  await page.waitForSelector('.consigne');
  ok(await page.locator('.bulle-consigne.mode-construire').count() === 1, 'bulle de consigne affichée avant de jouer');
  await page.screenshot({ path: OUT + '/3-consigne.png' });
  await page.tap('[data-act="commencer"]');
  await page.waitForSelector('.tuile');
  ok(await page.locator('.consigne').count() === 0, 'la consigne se ferme avec ▶');
  await page.waitForTimeout(1500);
  ok(await page.locator('.main-demo').count() === 1, 'une main montre le geste à faire');
  await page.screenshot({ path: OUT + '/4-demo-main.png' });
  await page.tap('[data-act="aide"]');
  ok(await page.locator('.consigne').count() === 1, '❓ réaffiche la consigne');
  await page.tap('[data-act="commencer"]');

  console.log('3. CONSTRUIRE — glisser-déposer tactile (lettres)');
  await lancer('e2', 'construire', 'e2:ma');
  await page.waitForSelector('#plateau .tuile');
  await page.waitForTimeout(3000);   // laisse passer la démonstration
  const nbTuiles = await page.locator('#plateau .tuile').count();
  ok(nbTuiles >= 4 && nbTuiles <= 6, `nombre de tuiles entre 4 et 6 (${nbTuiles})`);
  const attendu = await page.evaluate(() => G.unites.map(u => u.cle));
  let jFaux = null;
  for(let j = 0; j < nbTuiles; j++){
    const t = page.locator('#plateau .tuile').nth(j);
    if(!attendu.includes(await t.getAttribute('data-cle'))){ jFaux = await t.getAttribute('data-j'); break; }
  }
  // Mauvaise tuile puis la bonne dans l'autre case : l'erreur est signalée doucement
  await glisserDoigt(await centre(page.locator(`.tuile[data-j="${jFaux}"]`)), await centre(page.locator('.slot').nth(0)));
  ok(await page.locator(`.slot .tuile[data-j="${jFaux}"]`).count() === 1, 'la tuile glissée au doigt est arrivée dans la case');
  await glisserDoigt(await centre(page.locator(`#plateau .tuile[data-cle="${attendu[1]}"]`).first()), await centre(page.locator('.slot').nth(1)));
  await page.waitForTimeout(1000);
  ok(await page.locator(`.maison[data-j="${jFaux}"] .tuile`).count() === 1, 'mauvaise tuile revenue doucement à sa place');
  ok(await page.evaluate(() => G.erreurs) === 1, 'erreur comptée (sans pénalité visible)');
  await glisserDoigt(await centre(page.locator(`#plateau .tuile[data-cle="${attendu[0]}"]`).first()), await centre(page.locator('.slot').nth(0)));
  await page.waitForTimeout(400);
  ok(await page.locator('.slot .tuile.fixe').count() === 2, 'syllabe reconstruite au doigt');
  ok((await page.evaluate(() => G.res))[0] === 'presque', 'réussite au 2e essai notée « presque »');
  await page.screenshot({ path: OUT + '/5-construire.png' });
  await page.waitForFunction(() => G.i === 1 && !G.verrou && document.querySelector('.slot'));
  for(const cle of await page.evaluate(() => G.unites.map(u => u.cle))) await page.tap(`#plateau .tuile[data-cle="${cle}"]`);
  await page.waitForTimeout(500);
  ok((await page.evaluate(() => G.res))[1] === 'ok', 'réussite au premier essai par simple toucher');
  ok(await page.evaluate(() => etatNiveau('e2').pieces) === 1, 'une pièce du trésor révélée');

  console.log('4. Mots par syllabes et phrases');
  await lancer('n1', 'construire');
  await page.waitForSelector('.tuile.t-s'); await page.waitForTimeout(3000);
  const att3 = await page.evaluate(() => G.unites.map(u => u.cle));
  for(let i = 0; i < att3.length; i++)
    await glisserDoigt(await centre(page.locator(`#plateau .tuile[data-cle="${att3[i]}"]`).first()), await centre(page.locator('.slot').nth(i)));
  await page.waitForTimeout(400);
  ok((await page.evaluate(() => G.res))[0] === 'ok', `mot reconstruit par syllabes (${att3.join('-')})`);
  await lancer('n2', 'construire');
  await page.waitForSelector('.tuile.t-m');
  ok(await page.locator('.slot').count() >= 3, 'phrase découpée en mots');
  await page.screenshot({ path: OUT + '/6-construire-phrase.png' });

  console.log('5. LIRE');
  await lancer('e2', 'lire', 'e2:ma');
  await page.tap('[data-act="etirer"]');
  ok(await page.locator('#carte .etire1').count() === 1, 'son allongé affiché (mmm‿a)');
  await page.screenshot({ path: OUT + '/7-lire.png' });
  for(let i = 0; i < 10; i++){
    await page.waitForFunction(() => !G || !G.verrou);
    if(await page.evaluate(() => ecranActuel) !== 'jeu') break;
    await page.tap('[data-act="ok"]');
    await page.waitForTimeout(1600);
  }
  ok(await page.evaluate(() => ecranActuel) === 'fin', 'écran de fin après 10 cartes');
  ok(await page.evaluate(() => etatNiveau('e2').bonnes) === 1, 'session 10/10 comptée comme bonne (1 étoile)');
  await page.screenshot({ path: OUT + '/8-fin.png' });

  console.log('6. ÉCRIRE');
  await lancer('e2', 'ecrire', 'e2:ma-mi(e)');
  await page.waitForTimeout(2500);
  const enc = await centre(page.locator('.cv-encre'));
  await glisserDoigt({ x: enc.x - 150, y: enc.y }, { x: enc.x + 150, y: enc.y + 40 });
  const encre = await page.evaluate(() => { const cv = document.querySelector('.cv-encre'); const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; let n = 0; for(let i = 3; i < d.length; i += 4) if(d[i]) n++; return n; });
  ok(encre > 500, 'tracé au doigt sur le canvas');
  await page.screenshot({ path: OUT + '/9-ecrire.png' });
  await page.tap('[data-act="ko"]');
  await page.waitForTimeout(300);
  ok(await page.locator('[data-act="suivant"]').count() === 1, 'après ✗ : modèle montré + bouton suivant');

  console.log('7. Profils par prénom et écran des étoiles');
  await page.evaluate(() => ecranAccueil());
  await page.tap('[data-act="profils"]');
  await page.waitForSelector('.carte-profil');
  await page.tap('[data-act="nouveauProfil"]');
  await page.fill('#nvPrenom', 'Inès');
  await page.tap('[data-nvavatar="🦊"]');
  await page.tap('[data-act="creerProfil"]');
  await page.waitForSelector('.frise');
  ok((await page.textContent('.pilule')).includes('Inès'), 'nouvel enfant créé et actif');
  ok(await page.evaluate(() => nbEtoiles(S)) === 0, 'progression séparée : 0 étoile pour le nouvel enfant');
  await page.tap('[data-act="etoiles"]');
  await page.waitForSelector('.et-enfant');
  ok(await page.locator('.et-enfant').count() === 2, 'les 2 enfants sont listés par prénom');
  const autre = await page.evaluate(() => Object.keys(BASE.profils).find(id => id !== BASE.actif));
  await page.tap(`[data-etprofil="${autre}"]`);
  ok((await page.textContent('.et-chiffres')).includes('1'), 'les étoiles du premier enfant s’affichent');
  ok(await page.locator('.et-partie').count() >= 1, 'historique des parties visible');
  await page.screenshot({ path: OUT + '/10-etoiles.png' });

  console.log('8. Sauvegarde après rechargement');
  const avant = await page.evaluate(() => JSON.stringify(BASE));
  await page.reload();
  await page.waitForSelector('.carte-profil');      // plusieurs enfants → « Qui joue ? »
  ok(await page.evaluate(() => JSON.stringify(BASE)) === avant, 'profils, progression et scores identiques après rechargement');
  await page.screenshot({ path: OUT + '/11-qui-joue.png' });
  await page.tap(`[data-profil="${autre}"]`);
  await page.waitForSelector('.frise');
  ok(await page.evaluate(() => nbEtoiles(S)) === 1, 'retour au premier enfant avec son étoile');

  console.log('9. Résistance : localStorage corrompu');
  const reprise = await page.evaluate(() => {
    const sauve = localStorage.getItem('champollion.v2');
    localStorage.setItem('champollion.v2', '{pas du json');
    chargerEtat();                                   // relit la sauvegarde illisible
    const okLecture = !!S && Object.keys(BASE.profils).length === 1;
    localStorage.setItem('champollion.v2', sauve); chargerEtat();
    return okLecture;
  });
  ok(reprise, 'une sauvegarde illisible ne bloque pas l’appli (profil neuf)');
  await page.evaluate(() => ecranAccueil());

  console.log('9 bis. Maths');
  await page.evaluate(() => ecranAccueil());
  await page.tap('[data-monde="maths"]');
  await page.waitForSelector('.frise.maths');
  ok(await page.locator('.frise.maths .medaille').count() === 4, '4 niveaux de maths sur la frise Compter');
  await page.screenshot({ path: OUT + '/13-accueil-maths.png' });
  const calc = await page.evaluate(() => {
    const t = id => niveauParId(id).items;
    return {
      m1: t('m1').every(c => c.op === '+' && c.r <= 10 && c.a >= 1 && c.b >= 1),
      m2: t('m2').every(c => c.op === '-' && c.a <= 10 && c.r >= 1),
      m3: t('m3').every(c => c.op === '+' && c.r >= 11 && c.r <= 20),
      m4: t('m4').every(c => c.op === '-' && c.a >= 11 && c.a <= 20 && c.r >= 1),
      n: ['m1','m2','m3','m4'].map(id => t(id).length)
    };
  });
  ok(calc.m1 && calc.m2 && calc.m3 && calc.m4, 'calculs dans les bornes (+/− jusqu’à 10, puis jusqu’à 20) : ' + calc.n.join('/'));
  await page.tap('[data-niv="m1"]');
  await page.waitForSelector('.carte-mode');
  ok(await page.locator('.carte-mode').count() === 2 && await page.locator('.carte-mode.mode-choisir').count() === 1, '2 modes de maths (CHOISIR, TAPER)');
  await page.screenshot({ path: OUT + '/14-modes-maths.png' });
  await lancer('m1', 'choisir', 'm1:3+4');
  await page.waitForSelector('.reponse');
  ok(await page.locator('.reponse').count() === 4 && await page.locator('.reponse[data-val="7"]').count() === 1, '4 réponses dont la bonne');
  ok(await page.locator('.case-j, .cadre10, [data-act="jetons"]').count() === 0, 'pas de jetons : calcul en autonomie');
  await page.screenshot({ path: OUT + '/15-choisir.png' });
  const faux = await page.locator('.reponse:not([data-val="7"])').first();
  await faux.tap(); await page.waitForTimeout(200);
  ok(await page.locator('.reponse.eteint').count() === 1 && await page.evaluate(() => G.i) === 0, 'mauvaise réponse : bouton éteint, on reste sur le calcul');
  await page.tap('.reponse[data-val="7"]');
  await page.waitForTimeout(300);
  ok(await page.locator('#trou.juste').count() === 1 && await page.evaluate(() => G.res[0]) === 'presque', 'bonne réponse au 2e essai notée « presque »');
  await page.waitForFunction(() => G.i === 1, null, { timeout: 4000 });
  ok(true, 'passage automatique au calcul suivant');
  await lancer('m4', 'taper', 'm4:15-7');
  await page.waitForSelector('.clavier');
  ok(/15\s*−\s*7/.test(await page.textContent('.operation')), 'soustraction jusqu’à 20 affichée (15 − 7)');
  await page.tap('[data-act="chiffre"][data-val="8"]');
  ok(await page.textContent('#trou') === '8', 'pavé numérique : le chiffre s’affiche');
  await page.screenshot({ path: OUT + '/16-taper.png' });
  await page.tap('[data-act="validerNombre"]');
  await page.waitForTimeout(300);
  ok(await page.locator('#trou.juste').count() === 1, 'résultat tapé validé (15 − 7 = 8)');
  await page.waitForFunction(() => G.i === 1, null, { timeout: 4000 });
  await page.evaluate(() => { G.file[G.i] = 'm4:12-5'; rendreCarte(); });
  await page.keyboard.press('3'); await page.keyboard.press('Enter'); await page.waitForTimeout(150);
  await page.keyboard.press('4'); await page.keyboard.press('Enter'); await page.waitForTimeout(300);
  ok(await page.locator('#trou.solution').count() === 1 && await page.locator('[data-act="suivant"]').count() === 1, 'après 2 erreurs : solution montrée et bouton suivant');
  await page.screenshot({ path: OUT + '/17-solution.png' });
  // Session complète → fin, avec étoiles
  await page.evaluate(() => { demarrerSession(niveauParId('m2'), 'choisir'); ACTIONS.commencer(); });
  for(let k = 0; k < 10; k++){
    await page.waitForSelector('.reponse');
    const r = await page.evaluate(() => carteCourante().r);
    await page.tap(`.reponse[data-val="${r}"]`);
    if(k < 9) await page.waitForFunction(i => G && G.i === i, k + 1, { timeout: 5000 });
  }
  await page.waitForFunction(() => ecranActuel !== 'jeu', null, { timeout: 6000 }); await page.waitForTimeout(400);
  ok(await page.evaluate(() => S.historique.some(h => h.niv === 'm2')), 'session de maths terminée et enregistrée');
  await page.screenshot({ path: OUT + '/18-fin-maths.png' });
  await page.evaluate(() => ecranEtoiles());
  await page.waitForTimeout(300);
  await page.screenshot({ path: OUT + '/19-etoiles.png' });
  await page.evaluate(() => { BASE.reglages.monde = 'lecture'; sauver(); ecranAccueil(); });

  console.log('9 ter. Choix de la voix la plus naturelle');
  const ordre = await page.evaluate(() => {
    const f = (name, lang, localService = true) => ({ name, lang, localService, voiceURI: name });
    const vs = [f('Grandma (French (France))', 'fr-FR'), f('Thomas', 'fr-FR'), f('Amélie (Premium)', 'fr-CA'), f('Thomas (Enhanced)', 'fr-FR'),
      f('Microsoft Denise Online (Natural) - French (France)', 'fr-FR', false), f('Google français', 'fr-FR', false)];
    return vs.sort((a, b) => Voix.note(b) - Voix.note(a)).map(v => v.name);
  });
  ok(/Premium|Natural/.test(ordre[0]) && ordre[ordre.length - 1].startsWith('Grandma'), 'voix Premium/Natural en tête, voix gadget en dernier : ' + ordre[0]);

  console.log('10. Mode parent (appui long 3 s) + IndexedDB');
  const cad = await centre(page.locator('#cadenas'));
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: cad.x, y: cad.y, id: 2 }] });
  await page.waitForTimeout(1200);
  ok(await page.locator('.parent').count() === 0, 'pas d’ouverture sur appui court');
  await page.waitForTimeout(2100);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  ok(await page.locator('.parent').count() === 1, 'espace parent ouvert après 3 s');
  const idb = await page.evaluate(async () => {
    await SonsDB.mettre('ma', new Blob([new Uint8Array(200)], { type: 'audio/webm' }));
    return !!SonsDB.urls['ma'];
  });
  ok(idb, 'enregistrement stocké dans IndexedDB');
  await page.reload(); await page.waitForSelector('.carte-profil'); await page.waitForTimeout(300);
  ok(await page.evaluate(() => !!SonsDB.urls['ma']), 'enregistrement rechargé depuis IndexedDB');
  await page.evaluate(() => ouvrirParent('reglages'));
  await page.screenshot({ path: OUT + '/12-parent-reglages.png' });
  // Suppression d'un enfant via la boîte de confirmation intégrée (sans confirm())
  const nb0 = await page.evaluate(() => Object.keys(BASE.profils).length);
  await page.locator('[data-psupprprofil]').last().tap();
  await page.waitForSelector('.voile-conf');
  await page.tap('.voile-conf [data-rep="1"]');
  await page.waitForTimeout(300);
  ok(await page.evaluate(() => Object.keys(BASE.profils).length) === nb0 - 1, 'suppression d’un enfant confirmée dans une boîte intégrée');

  ok(erreurs.length === 0, 'aucune erreur JavaScript' + (erreurs.length ? ' : ' + erreurs.join(' | ') : ''));
  await browser.close();
  console.log(echecs ? `\n${echecs} échec(s)` : '\nTous les tests passent.');
  process.exit(echecs ? 1 : 0);
})();
