# 근력앱

헬스장 지도에서 기구를 눌러 방법과 촬영 자리를 보고, 세트를 적고, 쉬는 시간을 재고, 영상 분석을 보는 개인용 홈 화면 앱이에요. [오르다](https://github.com/happysmin06-web/system0)와 한 식구예요.

**https://happysmin06-web.github.io/form/**

1. 앱에서 세트를 적고 쉬면서, 찍은 세트에는 카메라를 눌러 둬요.
2. ‘보낼 글’을 복사해서 영상과 함께 클로드 채팅에 보내요.
3. 클로드가 분석해서 앱에 바로 넣어요. 앱을 열면 그 세트 옆에 분석이 떠 있어요.

기록은 휴대폰 안에만 있어요. 저장소가 공개라서 클로드가 넣는 분석과 루틴은 잠가서 올리고, 여는 열쇠는 휴대폰에만 있어요.

## 홈 화면에 넣기

사파리로 위 주소를 열고, 공유 단추를 누른 다음 ‘홈 화면에 추가’를 눌러요.

## 이어서 만들 때

- [CLAUDE.md](CLAUDE.md): 영상을 분석해서 앱에 넣는 방법
- [HANDOFF.md](HANDOFF.md): 앱의 구조, 시험 방법, 지킬 것

## 쓴 것

- 글꼴 `fonts/title.woff2`: 검은고딕(Black Han Sans), SIL Open Font License 1.1([fonts/OFL.txt](fonts/OFL.txt)). 필요한 글자만 남겼어요
- 관절 모델 `model/pose_landmarker_heavy.task`: Google MediaPipe Pose Landmarker (Heavy), Apache License 2.0
- 라이브러리 `@mediapipe/tasks-vision` 0.10.32: Apache License 2.0, jsDelivr에서 받아요
- 나머지 코드는 이 저장소에서 만들었어요. `demo/`의 영상은 그림으로 만든 인형이에요.
