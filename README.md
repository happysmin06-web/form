# 근력앱

오늘 할 운동을 헬스장 지도의 길과 순서대로 안내하고, 세트를 적고, 쉬는 시간을 재는 개인용 홈 화면 앱이에요. [오르다](https://github.com/happysmin06-web/system0)와 한 식구예요.

**https://happysmin06-web.github.io/form/**

1. 앱이 알려 주는 순서대로 가서, 자세를 보고 세트를 적어요. 찍은 세트에는 카메라를 눌러 둬요.
2. ‘보낼 글’을 복사해서 영상과 함께 클로드 채팅에 보내요.
3. 분석 영상은 채팅으로 받고, 고칠 점은 다음에 그 운동을 시작할 때 앱에 떠요.

기록은 휴대폰 안에만 있어요. 저장소가 공개라서 클로드가 넣는 루틴과 고칠 점은 잠가서 올리고, 여는 열쇠는 휴대폰에만 있어요.

## 홈 화면에 넣기

사파리로 위 주소를 열고, 공유 단추를 누른 다음 ‘홈 화면에 추가’를 눌러요.

## 이어서 만들 때

- [CLAUDE.md](CLAUDE.md): 클로드가 앱에 넣는 방법
- [HANDOFF.md](HANDOFF.md): 앱의 구조, 시험 방법, 지킬 것

## 쓴 것

- 글꼴 `fonts/title.woff2`: 검은고딕(Black Han Sans), SIL Open Font License 1.1([fonts/OFL.txt](fonts/OFL.txt)). 필요한 글자만 남겼어요
- 관절 모델 `model/pose_landmarker_heavy.task`(클로드가 영상을 볼 때만 써요): Google MediaPipe Pose Landmarker (Heavy), Apache License 2.0
- 나머지 코드는 이 저장소에서 만들었어요.
