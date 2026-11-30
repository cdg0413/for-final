# 기말 대비 셀프 테스트

강의자료 범위의 문제를 풀고 채점하는 사이트입니다. 빌드 없이 **HTML + CSS + JavaScript**만으로 동작합니다.

```
index.html          화면 뼈대
style.css           스타일 (다크 모드 지원)
app.js              문제지 로드, 풀이, 채점 로직
problems/
  index.json        ← 사이트에 표시할 문제지 파일 목록
  00-sample.json    샘플 문제지
images/             문제에 첨부할 이미지
```

## 실행 / 배포

- **GitHub Pages**: Settings → Pages → Source를 `Deploy from a branch`, 브랜치 `main` / 폴더 `/ (root)`로 지정하면
  `https://<사용자명>.github.io/for-final/` 에서 열립니다.
- **로컬 실행**: `index.html`을 더블클릭해서 열면 브라우저 보안 정책 때문에 JSON을 못 읽습니다. 간단한 서버로 여세요.

  ```bash
  python3 -m http.server 8000   # http://localhost:8000
  ```

## 문제지 추가하기

1. `problems/` 폴더에 JSON 파일을 넣습니다. (예: `01-week1.json`)
2. `problems/index.json` 목록에 파일명을 추가합니다. 셀렉트박스에 이 순서대로 표시됩니다.

   ```json
   ["00-sample.json", "01-week1.json"]
   ```

정적 사이트에서는 브라우저가 폴더 안 파일 목록을 읽을 수 없어서 `index.json` 목록이 필요합니다.

### 문제지 형식

```json
{
  "title": "문제지 제목 (셀렉트박스에 표시)",
  "description": "문제지 설명 (선택)",
  "questions": [
    {
      "id": 1,
      "type": "short",
      "question": "단답형 문제",
      "answer": ["정답1", "정답2"],
      "explanation": "해설 (선택)"
    },
    {
      "id": 2,
      "type": "choice",
      "question": "객관식 문제",
      "choices": ["선지1", "선지2", "선지3", "선지4"],
      "answer": 2,
      "explanation": "answer는 정답 선지의 인덱스 (0부터 시작)"
    },
    {
      "id": 3,
      "type": "essay",
      "question": "서술형 문제",
      "answer": "모범 답안",
      "keywords": ["핵심 키워드1", "핵심 키워드2"]
    }
  ]
}
```

| type | 채점 방식 |
| --- | --- |
| `short` (단답형) | `answer` 중 하나와 일치하면 정답. 대소문자·공백 무시 |
| `choice` (객관식) | `answer` 인덱스의 선지를 고르면 정답 |
| `essay` (서술형) | 모범 답안·키워드를 보고 "맞았어요 / 틀렸어요"로 자가채점 |

### 이미지 첨부

모든 유형에 다음 항목을 넣을 수 있습니다. (모두 선택)

| 항목 | 설명 |
| --- | --- |
| `image` | 문제 글 아래에 표시할 이미지. 문자열 하나 또는 **배열(여러 장)** |
| `imageAlt` | 이미지 대체 텍스트. `image`가 배열이면 같은 순서의 배열로 |
| `explanationImage` | 채점 후 해설 아래에 표시할 이미지 (문자열 또는 배열) |
| `explanationImageAlt` | 해설 이미지 대체 텍스트 |

이미지 파일은 `images/` 아래에 두고 **사이트 루트 기준 상대 경로**로 적습니다. 외부 URL도 됩니다.
GitHub Pages는 `/for-final/` 하위 경로에서 열리므로 `/images/...`처럼 `/`로 시작하지 않게 적어 주세요.
(`/`로 시작해도 자동으로 상대 경로로 바꿔 처리합니다.)

```json
{
  "id": 4,
  "type": "short",
  "question": "그림에서 pop()을 하면 나오는 원소는?",
  "image": ["images/week1/stack.png", "images/week1/stack-2.png"],
  "imageAlt": ["스택 그림", "pop 이후 그림"],
  "answer": ["C"]
}
```

이미지는 흰 배경 위에 표시되므로(다크 모드 포함) 투명 배경 PNG/SVG도 잘 보입니다.
이미지를 누르면 새 탭에서 원본 크기로 열립니다.

## 기능

- 풀이 모드: **한 문제씩**(즉시 채점·해설) / **시험 모드**(전부 푼 뒤 한 번에 채점)
- 출제 옵션: 단답형만 보기, 20문제 랜덤 (함께 사용 가능)
- 주소 뒤에 `#파일명`(예: `#01-week1`)을 붙이면 그 문제지로 바로 열림
- 단답형에서 Enter: 채점 → 다음 문제
- 입력 요소 font-size 16px → iPhone에서 포커스 시 화면 확대 방지
