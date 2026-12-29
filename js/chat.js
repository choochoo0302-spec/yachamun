// The stream: who is watching, and what they type while you bleed.
const WHO = ['주차왕', '새벽세시', '국밥한그릇', '2층주민', '야근중', '형광등', '삼각김밥', '막차놓침', '편의점알바', '콘크리트', '붕어빵', '잠은죽어서', '배터리3퍼', '비상구', '옆자리', '대리기사'];
const SAY = {
  idle: ['자리 어디임', '조명 미쳤다', '둘 다 긴장한 듯', '거리 재는 중', '숨 고르네', '누가 이길 것 같음?', '발 계속 움직이네', '눈 안 떼는 거 봐', '공기 무겁다'],
  garage: ['지하 3층 맞지?', '소리 엄청 울린다', '전조등 누구 차임', '배기가스 냄새 여기까지 남', '관리실 아저씨 뭐 하냐'], roof: ['옥상 문 누가 열었냐', '야경 미쳤다', '장독 깨지면 큰일남', '바람 소리 들린다', '아래층 다 깨겠다', '물탱크 옆에 나 있음'],
  alley: ['비 엄청 온다', '우산 좀 내려봐', '바닥 미끄럽겠다', '분식집 아직 열었네', '신발 다 젖었겠다', '저 골목 우리 동네임'], factory: ['햇빛 들어오는 거 봐', '천장 뚫린 거 실화냐', '먼지 장난 아니네', '대낮에 이러고 있네', '안전제일 써 있는 거 웃기네', '여기 어디 공장임'],
  hanok: ['여기 누구네 집임', '눈 온다', '발 안 시리냐', '북 치는 사람 누구', '눈밭이라 미끄럽겠다', '감나무 감성 뭐임'], beach: ['노을 미쳤다', '오징어 냄새 여기까지', '파도 소리 좋다', '모래 들어가겠다', '갈매기 구경 왔네', '드럼통 불 따뜻하겠다'], pool: ['여기 수영장 맞지?', '소리 엄청 울린다', '물 언제 뺀 거임', '위에서 보니까 더 무섭네', '타일 깨지겠다', '나갈 데가 없네'],
  port: ['여기 부두 어디임', '컨테이너 위에 사람 있음', '저 안에서 돈 세는 중', '바다 냄새 난다', '크레인 불빛 미쳤다', '경비 아저씨 오는 거 아님?'], scrap: ['폐차장 새벽 감성 뭐임', '저 자석 떨어지면 끝장', '드럼통 불 따뜻하겠다', '해 뜨기 전에 끝내라', '차들 납작한 거 봐', '넘어지면 고철에 긁힌다'],
  stab: ['찔렀다', '깊이 들어갔다', '칼 박혔다', '저거 끝까지 들어간 거 아님?', '헉 방금 뭐임', '칼 안 빠진다', '피 엄청 난다'], cut: ['그었다', '베였다', '옷 찢어졌다', '손목 봐 손목', '살짝 스쳤는데 피 봐', '칼 돌리는 거 봤음?'],
  dagger: ['둘 다 칼 들었네', '손에 땀 난다', '간격 싸움이다', '칼 든 손만 봐라', '먼저 붙는 쪽이 진다', '왼손으로 막아야지', '한 번만 들어가도 큰일남'], knuckle: ['너클 낀 거 보임?', '저거 맞으면 뼈 나간다', '쇳소리 들린다', '가드 위로 맞아도 아프겠다', '한 대만 맞아도 끝이다', '손에 쇠 끼고 치네'],
  slashed: ['찔렸다', '피 나는데', '물러나 물러나', '칼 잡은 팔 잡아!!', '버텨', '상처 눌러', '빠져 빠져'], drop: ['칼 떨어뜨렸다!!', '칼 놓쳤다', '맨손 됐다'], clash: ['칼끼리 부딪쳤다', '불꽃 튀었음?', '쇳소리 뭐임'],
  hit: ['오', '들어갔다', '방금 거 봤음?', '소리 뭐임', '정확하네', '어우 아프겠다', '제대로 맞았다'],
  big: ['와', '미쳤다', '턱 돌아갔다', '방금 거 클립 따라', '소름', '주먹이 안 보였음', '저걸 맞고 서 있네', '헉'],
  hurt: ['맞았다', '정신 차려', '가드 올려!!', '위험한데', '눈 부었다', '버텨', '빠져 빠져'],
  grab: ['잡았다', '멱살 잡았다', '옷 늘어나겠다', '둘이 붙었다', '저거 못 떼어내겠는데'], throw: ['넘겼다!!', '그냥 던져버리네', '바닥 소리 들렸음?', '저렇게 넘어가면 아프지', '끌고 가서 눕혔다'],
  choke: ['목 잡았다', '숨 막히겠다', '저거 빨리 풀어야 됨', '얼굴 빨개진다'],
  block: ['막았다', '가드 좋네'], combo: ['연타 뭐냐', '손 빠르다', '계속 들어간다'], blood: ['코피 난다', '피 봐', '바닥에 다 튀었다', '옷 다 젖었네'],
  crawl: ['기어서 도망간다', '아직 움직인다', '의식은 있네', '안 끝났다 아직', '팔꿈치로 기어간다'], leg: ['다리 잡았다!!', '다리 붙들고 안 놓네', '끝까지 매달린다', '저러다 같이 넘어간다'],
  below: ['누워서 발로 찬다', '누워서도 때리네', '끝까지 발악하네', '밑에서 계속 친다', '독종이다'], slip: ['다리 풀렸다', '일어나다 주저앉았다', '무릎이 말을 안 듣네', '거의 일어났는데'], again: ['일어나는데 또 맞았다', '못 일어나게 한다', '다시 눕혔다'],
  down: ['다운!!', '일어나!!', '끝났나?', '못 일어날 듯', '쓰러졌다!!'], up: ['일어났다!!', '이걸 일어나?', '독하다'], win: ['죽었다', '숨 안 쉰다', '진짜 죽은 거임?', '...', '움직이질 않네', '아무도 말을 안 하네', '끝났다 진짜로', '눈 뜨고 있는데 안 움직여'], lose: ['아...', '죽었다', '숨이 멎었다', '끝까지 버텼는데', '저렇게 가네'],
  cold: ['기절했다!!', '아직 숨 쉰다', '눈 감겼다', '안 끝났다 아직', '숨 끊어질 때까지라며', '저러다 또 깬다', '배 움직이는 거 보임'], mecold: ['기절했다', '일어나!!', '정신 차려', '지금 맞으면 끝이다', '눈 떠 눈 떠', '빨리 깨야 됨'],
  woke: ['눈 떴다!!', '저걸 맞고 깨네', '안 죽었다', '다시 움직인다', '정신 들었다', '이걸 살아나?'], fading: ['숨이 약하다', '거의 안 쉰다', '못 일어난다 이제', '점점 느려진다'], finish: ['쓰러진 걸 계속 친다', '끝까지 가네', '못 보겠다', '인정사정없네', '저러다 죽는다'],
};
const TURN = new Set(['cold', 'mecold', 'woke', 'fading']);
export class Chat {
  constructor(list, watch, clock) { this.l = list; this.w = watch; this.c = clock; this.reset(); }
  reset() { this.l.textContent = ''; this.n = 1100 + Math.floor(Math.random() * 500); this.to = this.n; this.t = 0; this.wait = 1.2; this.q = []; this.last = ''; this.best = this.n; this.show(); }
  // k: how worked up they are
  react(kind, k = .5) { this.to += Math.round((30 + 420 * k) * (.6 + .8 * Math.random())); const end = kind === 'win' || kind === 'lose'; if (end || TURN.has(kind)) this.q.length = 0; const m = end || kind === 'down' || kind === 'cold' ? 4 : k > .6 ? 3 : 1; for (let i = 0; i < m && this.q.length < 6; i++) this.q.push([kind, (end ? 1.0 : .10) + i * ((end ? .42 : .16) + .22 * Math.random())]); }      // when it turns, nobody goes on about what was before
  post(kind) { const s = kind === 'idle' && SAY[this.kind] && Math.random() < .45 ? SAY[this.kind] : kind === 'idle' && this.place && Math.random() < .45 ? SAY[this.place] : kind === 'hurt' && this.kind === 'dagger' ? SAY.slashed : SAY[kind] || SAY.hit, li = document.createElement('li'), b = document.createElement('b'); let t; for (let i = 0; i < 5; i++) { t = s[Math.floor(Math.random() * s.length)]; if (t !== this.last) break; } this.last = t; b.textContent = WHO[Math.floor(Math.random() * WHO.length)]; li.append(b, t); this.l.append(li); while (this.l.children.length > 6) this.l.firstChild.remove(); }
  show() { this.w.textContent = this.n.toLocaleString('ko-KR') + '명 시청 중'; const s = Math.floor(this.t); this.c.textContent = String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); }
  update(dt, run) {
    if (run) this.t += dt; const was = this.n + (this.t | 0); this.n = Math.round(this.n + (this.to - this.n) * Math.min(1, dt * 1.6) + (Math.random() < dt * 2 ? Math.sign(Math.random() - .38) * (1 + Math.floor(Math.random() * 3)) : 0)); this.best = Math.max(this.best, this.n); if (this.n + (this.t | 0) !== was) this.show();
    for (const x of this.q) x[1] -= dt; while (this.q.length && this.q[0][1] <= 0) this.post(this.q.shift()[0]);
    if (run && (this.wait -= dt) <= 0) { this.wait = 1.6 + Math.random() * 2.6; if (!this.q.length) this.post('idle'); }
  }
}
