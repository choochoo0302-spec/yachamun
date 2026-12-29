/* The game as something one keeps on the home screen.
   Android lets a page ask for that itself. An iPhone does not: there the person has to do it, so he is shown where to press. */
(() => {
  const UA = navigator.userAgent, ios = /iPhone|iPad|iPod/.test(UA) || navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1, droid = /Android/.test(UA), phone = ios || droid, $ = id => document.getElementById(id), HOME = location.origin + location.pathname;
  const alone = navigator.standalone === true || ['standalone', 'fullscreen', 'minimal-ui'].some(m => matchMedia(`(display-mode:${m})`).matches), inside = /KAKAOTALK/i.test(UA) ? 'kakao' : /\bLine\//.test(UA) ? 'line' : /NAVER\(|Instagram|FBA[NV]|Barcelona|DaumApps|BAND\/|everytimeApp/i.test(UA) ? 'app' : '', other = /CriOS|FxiOS|EdgiOS|OPT\/|Whale/.test(UA);
  const keep = { get(k) { try { return JSON.parse(localStorage.getItem('yachamun.' + k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem('yachamun.' + k, JSON.stringify(v)); } catch { } } };
  const SHARE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3.5M8 7l4-4 4 4M7 10.5H5.5v10h13v-10H17"/></svg>', PLUS = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="3.5" width="17" height="17" rx="4"/><path d="M12 8v8M8 12h8"/></svg>', DOTS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path stroke-width="4" d="M4.500 12h.01M12 12h.01M19.500 12h.01"/></svg>', ICON = '<img src="icon-192.png" alt="" width="34" height="34">';
  let ask = null, done = false;
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); ask = e; bar(); }); addEventListener('appinstalled', () => { ask = null; done = true; $('appbar').hidden = true; shut(); });

  // ---- how it is put on the home screen, for the phone and the browser it is being read on
  function steps() {
    if (inside) return { say: ios ? '지금 보는 화면은 다른 앱 안이다. 사파리로 열어야 깔 수 있다.' : '지금 보는 화면은 다른 앱 안이다. 크롬으로 열어야 깔 수 있다.', go: ios ? '사파리로 열기' : '크롬으로 열기' };
    if (ios) return { L: [[SHARE, '공유를 누른다', other ? '주소창 옆에 있다' : '화면 아래나 위에 있다. 안 보이면 점 세 개부터 누른다'], [PLUS, '홈 화면에 추가를 누른다', '목록을 조금 내리면 있다'], [ICON, '추가를 누른다', "'웹 앱으로 열기'가 보이면 켜 둔다"]], say: '홈 화면에 생긴 야차문을 눌러서 연다. 여기서 하던 대진은 앱으로 안 넘어간다.' };
    if (droid) return { L: [[DOTS, '브라우저 메뉴를 누른다', '점 세 개나 줄 세 개 모양이다'], [PLUS, '홈 화면에 추가를 누른다', "'앱 설치'라고 나오기도 한다"], [ICON, '설치를 누른다', '']], say: '홈 화면에 생긴 야차문을 눌러서 연다.' };
    return { L: [[PLUS, '주소창 오른쪽의 설치 단추를 누른다', '크롬, 엣지, 웨일에 있다'], [ICON, '설치를 누른다', '']], say: '사파리에서는 공유 단추의 Dock에 추가를 누른다.' };
  }
  const shut = () => $('app').classList.remove('show');
  async function open() {
    if (ask) { const e = ask; ask = null; e.prompt(); try { const r = await e.userChoice; if (r && r.outcome === 'accepted') { done = true; $('appbar').hidden = true; } else ask = null; } catch { } return; }
    const S = steps(), O = $('appsteps'); O.replaceChildren(...(S.L || []).map(([i, a, b]) => { const l = document.createElement('li'), t = document.createElement('div'), h = document.createElement('b'), p = document.createElement('span'); l.innerHTML = i; h.textContent = a; p.textContent = b; t.append(h, p); l.append(t); return l; })); $('appsay').textContent = S.say; $('appgo').textContent = S.go || '알겠다'; $('appcopy').hidden = $('appno').hidden = !S.go; $('app').classList.add('show');
  }
  // out of the window inside another app, into a real browser
  function out() {
    const u = encodeURIComponent(HOME); if (inside === 'kakao') location.href = 'kakaotalk://web/openExternal?url=' + u; else if (inside === 'line') location.href = HOME + '?openExternalBrowser=1'; else if (ios) location.href = HOME.replace(/^https/, 'x-safari-https'); else location.href = `intent://${location.host}${location.pathname}#Intent;scheme=https;package=com.android.chrome;end`;
  }

  // ---- a strip above the menu, on a phone where it is not there yet
  function bar() { const t = keep.get('appbar') || 0; $('appbar').hidden = !phone || alone || done || Date.now() - t < 12096e5; }
  // and a row on the page of settings
  const rows = (row, el, tick) => { if (alone || done) return []; const b = el('button', 'buy', '깔기'); b.addEventListener('click', () => { tick(); open(); }); return [row('앱으로 깔기', phone ? '홈 화면에서 바로, 화면 전체로 열린다' : '바탕 화면에서 바로 열린다', b)]; };
  window.YAPP = { ios, alone, inside, open, rows };
  $('appgo').addEventListener('click', () => { if (inside) out(); else shut(); }); $('appno').addEventListener('click', shut);
  $('appcopy').addEventListener('click', async e => { try { await navigator.clipboard.writeText(HOME); e.target.textContent = '복사했다'; } catch { prompt('이 주소를 연다', HOME); } });
  $('appdo').addEventListener('click', open); $('appx').addEventListener('click', () => { keep.set('appbar', Date.now()); $('appbar').hidden = true; });
  bar();
})();
