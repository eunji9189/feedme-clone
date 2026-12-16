export type ConvertErrorCode =
  | "invalid-url"
  | "blocked"
  | "fetch-failed"
  | "not-html"
  | "too-large"
  | "empty";

export const ERROR_MESSAGES: Record<ConvertErrorCode, { title: string; description: string }> = {
  "invalid-url": {
    title: "주소 형식이 올바르지 않습니다",
    description: "http:// 또는 https://로 시작하는 웹 페이지 주소를 입력해 주세요.",
  },
  blocked: {
    title: "이 주소는 가져올 수 없습니다",
    description: "공개된 웹 페이지 주소를 입력해 주세요.",
  },
  "fetch-failed": {
    title: "페이지를 가져오지 못했습니다",
    description:
      "사이트가 응답하지 않거나(시간 초과) 접근을 막았습니다. 잠시 뒤 다시 시도하거나 다른 주소를 입력해 보세요.",
  },
  "not-html": {
    title: "웹 페이지가 아닙니다",
    description: "HTML 문서가 아닌 파일은 변환할 수 없습니다. 글이 있는 웹 페이지 주소를 입력해 주세요.",
  },
  "too-large": {
    title: "페이지가 너무 큽니다",
    description: "5MB를 넘는 페이지는 변환할 수 없습니다. 다른 주소를 입력해 보세요.",
  },
  empty: {
    title: "본문을 찾지 못했습니다",
    description:
      "자바스크립트로 내용을 그리는 페이지이거나 본문이 없는 페이지일 수 있습니다. 서버에서 받은 HTML에서는 읽을 수 있는 글이 나오지 않았습니다.",
  },
};
