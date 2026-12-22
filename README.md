# E2P.AI – Video Prompt Generator (Chrome Extension)

**English** · [한국어](#한국어)

Turn an image and a short request into a ready-to-use image-to-video prompt for **MiniMax H3** or **Wan 2.2**, right from Chrome's side panel.

[**Install from the Chrome Web Store**](https://chromewebstore.google.com/detail/mplnicohbnkdgjliepencgbhgfmiamjk) · [Website](https://e2pai.app/en)

![E2P.AI side panel](docs/screenshot-en.png)

> E2P.AI writes prompt text only. It does not generate images or videos. Paste the prompt into the video tool you already use.

## Features

- Add an image by choosing a file, dragging it in, or pasting it (JPG, PNG, WEBP, up to 20 MB)
- Describe the motion in one line (up to 300 characters)
- Get a prompt in the format of the model you picked, plus a negative prompt when there is one
- Continue on the web with the same image and request for camera, duration and field-by-field control
- English and Korean, light and dark mode

## How to use

1. Install the extension and click its toolbar icon to open the side panel.
2. Connect your E2P.AI account. A tab opens for sign-in and closes by itself when it is done.
3. Pick a model, add an image, and write what should happen.
4. Generate and copy the prompt.

Each prompt costs 1 credit. The extension uses the same account and credits as [e2pai.app](https://e2pai.app/en).

## Permissions and privacy

| Permission | Why it is needed |
|---|---|
| `sidePanel` | Shows the extension in Chrome's side panel |
| `storage` | Keeps the connection token and your settings on this device |
| Access to `e2pai.app` | Connects your account, sends generation requests, and hands your input over to the web generator |

- The extension runs only on `e2pai.app`. It does not read other sites or your browsing history.
- An image is sent to the server only when you generate, or when you choose to continue on the web and generate there. It is first resized and re-encoded in your browser, which removes metadata such as location.
- Uploaded images are kept encrypted for a limited time to prevent abuse. See the [Privacy Policy](https://e2pai.app/en/privacy).
- Only use photos of yourself or of people who gave their consent. See the [Acceptable Use Policy](https://e2pai.app/en/policy).

## Development

Built with TypeScript, React, Tailwind CSS and Vite (Manifest V3). Requires Node.js 22.12 or later.

```bash
npm install
npm run build
```

Then open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked**, and select the `dist` folder.

| Command | What it does |
|---|---|
| `npm run build` | Builds to `dist/`, connected to e2pai.app |
| `npm run dev` | Rebuilds on change, connected to `http://localhost:3000` (needs the E2P.AI server running locally) |
| `npm run build:dev` | Same as `dev`, built once |
| `npm run package` | Builds the store version and zips it as `e2p-extension-<version>.zip` |
| `npm run typecheck` | Type check only |

```text
src/background.ts      Service worker: side panel, account connection (PKCE), handoff to the web
src/sidepanel/         Side panel UI and texts (en, ko)
src/lib/               API client, auth, image resizing, result stream
public/handoff.js      Content script for e2pai.app
public/_locales/       Extension name and description
vite.config.ts         Build settings and manifest generation
```

All prompt writing and safety checks run on the E2P.AI server. This repository contains only the extension.

## Contact

Questions and bug reports: [e2pai.app/en/contact](https://e2pai.app/en/contact)

---

# 한국어

[English](#e2pai--video-prompt-generator-chrome-extension) · **한국어**

이미지 한 장과 짧은 요청으로 **MiniMax H3**·**Wan 2.2**용 영상 프롬프트를 크롬 사이드패널에서 바로 만들어 주는 익스텐션입니다.

[**Chrome 웹 스토어에서 설치**](https://chromewebstore.google.com/detail/mplnicohbnkdgjliepencgbhgfmiamjk?hl=ko) · [웹사이트](https://e2pai.app/ko)

![E2P.AI 사이드패널](docs/screenshot-ko.png)

> E2P.AI는 프롬프트 텍스트만 만들며, 이미지·영상은 생성하지 않습니다. 만든 프롬프트를 쓰시는 영상 도구에 붙여 넣으세요.

## 기능

- 파일 선택, 끌어다 놓기, 붙여넣기로 이미지 추가 (JPG·PNG·WEBP, 최대 20MB)
- 원하는 움직임을 한 줄로 입력 (최대 300자)
- 고른 모델의 형식에 맞는 프롬프트 생성, 부정 프롬프트가 있으면 함께 제공
- 이미지와 요청을 그대로 웹으로 옮겨 카메라·길이·항목별로 세밀하게 조절
- 한국어·영어, 라이트·다크 모드

## 사용 방법

1. 익스텐션을 설치하고 툴바 아이콘을 눌러 사이드패널을 엽니다.
2. E2P.AI 계정을 연결합니다. 로그인용 탭이 열리고, 끝나면 자동으로 닫힙니다.
3. 모델을 고르고 이미지를 넣은 뒤 원하는 움직임을 적습니다.
4. 프롬프트를 생성하고 복사합니다.

프롬프트 하나에 1크레딧을 씁니다. 계정과 크레딧은 [e2pai.app](https://e2pai.app/ko)과 같습니다.

## 권한과 개인정보

| 권한 | 필요한 이유 |
|---|---|
| `sidePanel` | 크롬 사이드패널에 화면 표시 |
| `storage` | 연결 토큰과 설정을 이 기기에 저장 |
| `e2pai.app` 접근 | 계정 연결, 생성 요청, 입력한 내용을 웹 생성기로 옮기기 |

- 익스텐션은 `e2pai.app`에서만 동작합니다. 다른 사이트의 내용이나 방문 기록을 읽지 않습니다.
- 이미지는 생성할 때, 또는 웹에서 이어서 생성할 때만 서버로 보냅니다. 보내기 전에 브라우저에서 크기를 줄이고 다시 인코딩해 위치 정보 같은 메타데이터를 없앱니다.
- 올린 이미지는 부정 이용 방지를 위해 정해진 기간 동안 암호화해 보관합니다. 자세한 내용은 [개인정보처리방침](https://e2pai.app/ko/privacy)에 있습니다.
- 본인 또는 사용 동의를 받은 인물의 사진만 사용해 주세요. [허용 가능 이용 정책](https://e2pai.app/ko/policy)

## 개발

TypeScript, React, Tailwind CSS, Vite로 만들었습니다(Manifest V3). Node.js 22.12 이상이 필요합니다.

```bash
npm install
npm run build
```

`chrome://extensions`에서 **개발자 모드**를 켜고 **압축해제된 확장 프로그램을 로드합니다**를 눌러 `dist` 폴더를 고릅니다. 명령어와 폴더 구조는 위 [Development](#development)를 참고하세요.

프롬프트 작성과 안전 검사는 모두 E2P.AI 서버에서 이루어지며, 이 저장소에는 익스텐션 코드만 있습니다.

## 문의

질문·버그 제보: [e2pai.app/ko/contact](https://e2pai.app/ko/contact)
