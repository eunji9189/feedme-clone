// 저장하거나 링크로 그릴 주소는 http(s)만 허용한다. javascript: 같은 스킴은 링크로 쓰지 않는다.
export function isHttpUrl(value: string): boolean {
  try {
    const { protocol } = new URL(value);
    return protocol === "http:" || protocol === "https:";
  } catch {
    return false;
  }
}
