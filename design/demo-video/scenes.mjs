// 시연 영상의 장면들 (차명근). 이름 · ID · 메시지는 모두 지어낸 것입니다.
// 비밀번호는 찍을 때마다 새로 만들어 raw/shared.json(커밋하지 않음)에만 둡니다.
import crypto from "node:crypto";

// 찍으면서 만드는 스노우볼의 ID (찍은 뒤 DB 에서 지울 때 이 값을 씁니다)
export const ACCOUNTS = { minji: "minji-1225", junho: "junho-1225" };

const password = (data, who) => (data[`pw-${who}`] ??= crypto.randomBytes(5).toString("hex"));

export const SCENES = {
  // 1. 민지가 스노우볼을 만들고 링크를 복사합니다
  create: {
    who: "minji",
    async run(a) {
      await a.go("/new", 1500);
      await a.ready(2500);
      await a.start();
      await a.wait(1800);
      await a.tap("민트", { after: 1100 }); // 트리 색
      await a.tap("초록", { after: 900 });
      await a.tap("소품", { after: 900 });
      await a.tap("과자집", { after: 1300 });
      await a.tap("루돌프", { after: 1300 });
      await a.tap("눈사람", { after: 1300 });
      await a.tap("받침대", { after: 900 });
      await a.tap("남색", { after: 1200 });
      await a.tap("레드", { after: 1000 });
      await a.tap("눈 색깔", { after: 900 });
      await a.tap("금빛 눈", { after: 1600 });
      await a.tap("완료", { after: 2200 });
      await a.type("닉네임 입력", "민지");
      await a.type("나만의 고유 ID 설정", ACCOUNTS.minji, { delay: 70 });
      await a.type("비밀번호 (4자 이상)", password(a.data, "minji"), { delay: 60 });
      await a.blur();
      await a.wait(800);
      await a.tap("스노우볼 완성하기", { after: 1000 });
      await a.seeText("스노우볼이 완성됐어요");
      await a.wait(2500);
      await a.tap("링크 복사", { after: 2200 });
      await a.stop();
    },
  },

  // 2. 친구 하늘이 링크를 열어 오너먼트를 답니다 (빈 메시지로 누르면 막히는 장면 포함)
  attach: {
    who: "haneul",
    async run(a) {
      await a.go(`/globe/${ACCOUNTS.minji}`, 1500);
      await a.ready(2500);
      await a.start();
      await a.wait(1800);
      await a.tap("마음 달기", { after: 2500 });
      await a.tap("하트", { after: 1300 });
      await a.tap("오너먼트 색: 분홍", { after: 1200 });
      await a.tap("사탕", { after: 1300 });
      await a.tap("오너먼트 색: 빨강과 금색", { after: 1200 });
      await a.tap("선물", { after: 1300 });
      await a.tap("오너먼트 색: 파랑", { after: 1200 });
      await a.tap("별", { after: 1300 });
      await a.tap("오너먼트 색: 금색", { after: 1600 });
      await a.tap("다음", { after: 2200 });
      await a.tap("오너먼트 달기", { after: 2400 }); // 방어: 빈 칸으로는 달 수 없음
      await a.type("이름이나 별명", "하늘");
      await a.type("전하고 싶은 말을 적어 주세요", "민지야 메리 크리스마스! 올해도 고마웠어 🎄", { delay: 70 });
      await a.blur();
      await a.wait(900);
      await a.tap("오너먼트 달기", { after: 1000 });
      await a.seeText("오너먼트를 달았어요");
      await a.wait(3500);
      await a.stop();
    },
  },

  // 3. 민지가 받은 메시지를 읽습니다
  read: {
    who: "minji",
    async run(a) {
      await a.go(`/globe/${ACCOUNTS.minji}`, 1500);
      await a.ready(2500);
      await a.start();
      await a.wait(2000);
      await a.tap("스노우볼 열기", { after: 3000 });
      await a.tap("안 읽은 메시지 읽기", { after: 5000 });
      await a.stop();
    },
  },

  // 4. 하늘이 준호에게 기념 메시지(오너먼트 하나)를 먼저 보냅니다
  gift: {
    who: "haneul",
    async run(a) {
      await a.go("/gift/new", 1500);
      await a.ready(2500);
      await a.start();
      await a.wait(1500);
      await a.tap("별", { after: 1300 });
      await a.tap("오너먼트 색: 파랑", { after: 1200 });
      await a.tap("하트", { after: 1300 });
      await a.tap("오너먼트 색: 빨강", { after: 1200 });
      await a.tap("선물", { after: 1300 });
      await a.tap("오너먼트 색: 초록", { after: 1600 });
      await a.tap("다음", { after: 2200 });
      await a.type("이름이나 별명", "하늘");
      await a.type("전하고 싶은 말을 적어 주세요", "준호야, 한 해 동안 고생 많았어. 따뜻한 연말 보내!", { delay: 70 });
      await a.blur();
      await a.wait(800);
      await a.tap("보내기", { after: 1000 });
      await a.seeText("담았어요");
      await a.wait(2500);
      await a.tap("링크 복사", { after: 2000 });
      a.data.giftUrl = await a.page.evaluate(() => navigator.clipboard.readText());
      await a.stop();
    },
  },

  // 5. 준호가 받은 기념 메시지를 열고, 스노우볼을 만들어 거기에 답니다
  receive: {
    who: "junho",
    async run(a) {
      const giftPath = new URL(a.data.giftUrl).pathname;
      await a.go(giftPath, 1500);
      await a.ready(2500);
      await a.start();
      await a.wait(2000);
      const size = a.page.viewportSize();
      await a.page.touchscreen.tap(size.width / 2, size.height * 0.42); // 오너먼트를 눌러 엽니다
      await a.wait(4500);
      await a.tap("내 스노우볼에 달기", { after: 1500 });
      await a.ready(2500);
      await a.tap("소품", { after: 900 });
      await a.tap("과자집", { after: 1300 });
      await a.tap("받침대", { after: 900 });
      await a.tap("초록", { after: 1500 });
      await a.tap("완료", { after: 2200 });
      await a.type("닉네임 입력", "준호");
      await a.type("나만의 고유 ID 설정", ACCOUNTS.junho, { delay: 70 });
      await a.type("비밀번호 (4자 이상)", password(a.data, "junho"), { delay: 60 });
      await a.blur();
      await a.wait(800);
      await a.tap("스노우볼 완성하기", { after: 1500 });
      await a.wait(6500);
      await a.stop();
    },
  },

  // 6. 준호가 다시 들어와 내 스노우볼 목록(컬렉션)을 봅니다 (틀린 비밀번호가 막히는 장면 포함)
  collection: {
    async run(a) {
      await a.go("/login", 1500);
      await a.ready(2500);
      await a.start();
      await a.wait(1500);
      await a.type("ID", ACCOUNTS.junho, { delay: 70 });
      await a.type("비밀번호 (4자 이상)", "0000", { delay: 90 }); // 방어: 틀린 비밀번호
      await a.blur();
      await a.tap("들어가기", { after: 3200 });
      const field = a.page.getByPlaceholder("비밀번호 (4자 이상)").filter({ visible: true }).last();
      await field.fill("");
      await a.type("비밀번호 (4자 이상)", password(a.data, "junho"), { delay: 60 });
      await a.blur();
      await a.tap("들어가기", { after: 1000 });
      await a.seeText("같은 테마도 여러 개 만들 수 있어요");
      await a.wait(9000); // 내 스노우볼 목록을 충분히 보여 줍니다 (배속 뒤 6초)
      await a.tap("준호의 스노우볼", { exact: false, which: "first", after: 1500 });
      await a.ready(1500);
      await a.wait(4500);
      await a.stop();
    },
  },

  // 7. 마지막: 홈에서 테마를 바꿔 생일 · 새해 스노우볼을 보여 줍니다
  themes: {
    async run(a) {
      await a.go("/", 1500);
      await a.ready(3000);
      // 다른 테마의 모델을 미리 받아 두어, 찍을 때 바로 바뀌게 합니다
      for (const kind of ["생일", "새해", "크리스마스"]) {
        await a.tap("스노우볼 고르기", { exact: false, after: 700 });
        await a.tap(kind, { after: 6000 });
      }
      await a.start();
      await a.wait(1200);
      await a.tap("스노우볼 고르기", { exact: false, after: 800 });
      await a.tap("생일", { after: 5200 });
      await a.tap("스노우볼 고르기", { exact: false, after: 800 });
      await a.tap("새해", { after: 5200 });
      await a.stop();
    },
  },
};
