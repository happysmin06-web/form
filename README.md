# 자세

스쿼트 영상을 고르면 휴대폰 안에서 자세를 분석해 주는 홈 화면 앱이에요. [오르다](https://github.com/happysmin06-web/system0)와 한 식구예요.

**https://happysmin06-web.github.io/form/**

- 영상은 휴대폰 밖으로 나가지 않아요. 분석 결과와 설정도 휴대폰 안에만 저장돼요.
- 깊이, 상체와 무릎 각도, 바의 움직임과 속도를 재고, 다음에 고칠 점 하나를 알려 줘요.
- 처음 한 번만 관절 모델과 라이브러리(약 45MB)를 받고, 그다음부터는 인터넷 없이도 돼요.

## 홈 화면에 넣기

사파리로 위 주소를 열고, 공유 단추를 누른 다음 ‘홈 화면에 추가’를 눌러요.

## 이어서 만들 때

[HANDOFF.md](HANDOFF.md)에 구조, 시험 방법, 지킬 것이 있어요.

## 쓴 것

- 관절 모델 `model/pose_landmarker_heavy.task`: Google MediaPipe Pose Landmarker (Heavy), Apache License 2.0
- 라이브러리 `@mediapipe/tasks-vision` 0.10.32: Apache License 2.0, jsDelivr에서 받아요
- 나머지 코드는 이 저장소에서 만들었어요. `demo/`의 영상은 그림으로 만든 인형이에요.
