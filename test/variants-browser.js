// Optional smoke test for the built page. Requires Playwright and local Chrome.
const { chromium } = require('playwright');
const { pathToFileURL } = require('url');
const assert = require('assert/strict');

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.route('https://**', route => route.abort());
    const base = pathToFileURL(require.resolve('../index.html')).href;
    const player = page.locator('#tableFilm[open]');
    const ctl = s => player.locator(s);
    const words = () => ctl('.tableCaption').textContent();
    const game = () => page.evaluate(() => JSON.stringify(window.__chessalacarte.game));
    const seek = t => ctl('input').evaluate((el, t) => {
      el.value = t === 'end' ? el.max : t;
      el.dispatchEvent(new Event('input'));
    }, t);
    await page.goto(base + '?lang=fr');
    await page.locator('#disc summary').click();
    await page.locator('#variantBtn').click();
    await player.waitFor();
    const original = await game();
    const ids = await ctl('option').evaluateAll(options => options.map(o => o.value));
    assert.deepEqual(ids, require('../src/showcase').presets.map(row => row[0]));
    for (const id of ids) {
      await ctl('select').selectOption(id);
      assert.equal(await ctl('input').inputValue(), '0');
      await seek('end');
      if (id === 'last') assert.match(await words(), /et gagner/);
      if (id === 'decks') assert.match(await words(), /Échec et mat/);
      if (id === 'match') assert.match(await words(), /pioche forcée/);
      if (id === 'hand') assert.match(await words(), /dame sauvée/);
      const end = await words();
      await seek(0);
      await seek('end');
      assert.equal(await words(), end);
      await ctl('.another').click();
      await ctl('.next').click();
      assert.ok(Number(await ctl('input').inputValue()) > 0);
      await ctl('.prev').click();
      assert.equal(await ctl('input').inputValue(), '0');
    }
    assert.equal(await ctl('.audio').count(), 0);
    assert.equal(await game(), original);
    await page.setViewportSize({ width: 390, height: 844 });
    await ctl('select').selectOption('last');
    await seek('end');
    assert.match(await words(), /et gagner/);
    assert.ok(await ctl('.tableTop').evaluate(el => el.scrollWidth <= el.clientWidth));
    await page.keyboard.press('Escape');
    await page.locator('#disc summary').click();
    await page.locator('#tableBtn').click();
    await player.waitFor();
    assert.equal(await ctl('select').isVisible(), false);
    await seek('end');
    assert.match(await words(), /Échec et mat/);
    await page.keyboard.press('Escape');
    await page.goto(base + '?lang=fr#src=separate&max=3');
    await page.locator('#variantRulesBtn').click();
    await player.waitFor();
    assert.match(await words(), /Deux pioches/);
    assert.deepEqual(await page.evaluate(() => [...window.__chessalacarte.missing]), []);
    await page.goto(base + '?lang=en#showcase=escape');
    await player.waitFor();
    await seek('end');
    assert.match(await words(), /Escaped/);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await ctl('select').selectOption('match');
    await page.waitForFunction(() => document.querySelector('#tableFilm input').valueAsNumber > .1);
    await ctl('.play').click();
    await ctl('.rate').click();
    assert.equal(await ctl('.rate').textContent(), '1.5×');
    // a game link opened in a new tab shows that game (start-up once replaced it by a new game)
    const code = await page.evaluate(() => { const E = ChessALaCarte, g = E.newGame({}, 5); for (let i = 0; i < 6; i++) E.apply(g, E.actions(g)[0]); return E.serialize(g); });
    const linked = await browser.newPage();
    linked.on('pageerror', e => errors.push(e.message));
    await linked.route('https://**', route => route.abort());
    await linked.goto(base + '?lang=fr#g=' + code);
    assert.equal(await linked.evaluate(() => ChessALaCarte.serialize(window.__chessalacarte.game)), code);
    await linked.close();
    // on a phone, with a hand of cards: whatever is played, the board and the pile stay where they are, and the cards are next to the board
    const phone = await browser.newPage({ viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce' });
    phone.on('pageerror', e => errors.push(e.message));
    await phone.route('https://**', route => route.abort());
    await phone.goto(base + '?lang=fr#src=uno&deck=fullUno&p1=random&speed=0');
    const places = await phone.evaluate(async () => {
      const C = window.__chessalacarte, E = ChessALaCarte, top = id => Math.round(document.getElementById(id).getBoundingClientRect().top + scrollY), seen = [];
      for (let i = 0; i < 400 && !C.game.result && C.game.turn < 12; i++) {
        if (E.actor(C.game) === 0) { const a = E.actions(C.game); C.act(a[(i * 7) % a.length]); }
        await new Promise(r => setTimeout(r, 10));
        seen.push(top('board') + ' ' + top('deck'));
      }
      document.getElementById('boardsec').scrollIntoView({ block: 'start' });
      const hand = [...document.querySelectorAll('.hand.mine .fan .card')].map(e => e.getBoundingClientRect());
      return { turns: C.game.turn, seen: [...new Set(seen)], hand: hand.length, width: hand.length ? Math.round(hand[0].width) : 0, pile: Math.round(document.getElementById('deck').getBoundingClientRect().bottom),
        shown: hand.slice(1).map((r, i) => r.top === hand[i].top ? (r.left - hand[i].left) / hand[i].width : 1), wide: document.documentElement.scrollWidth > innerWidth };
    });
    assert.ok(places.turns >= 4, 'the game was played');
    assert.equal(places.seen.length, 1, 'the board and the pile moved: ' + places.seen.join(' | '));
    assert.ok(places.pile <= 664, 'the pile is on the screen with the board');
    if (places.hand) { assert.ok(places.width >= 60, 'cards of the hand: ' + places.width + ' px wide'); assert.ok(Math.min(1, ...places.shown) >= .78, 'a card of the hand is hidden by the next one'); }
    assert.equal(places.wide, false);
    await phone.close();
    assert.deepEqual(errors, []);
    console.log('Passed ' + ids.length + ' tabletop configurations, both languages, mobile and desktop controls');
  } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
