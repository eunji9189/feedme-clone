import { ConvertError, convertUrl } from "@/lib/convert";
import { ERROR_MESSAGES, type ConvertErrorCode } from "@/lib/errors";

const STATUS: Record<ConvertErrorCode, number> = {
  "invalid-url": 400,
  blocked: 422,
  "fetch-failed": 502,
  "not-html": 422,
  "too-large": 422,
  empty: 422,
};

function errorResponse(code: ConvertErrorCode, status = STATUS[code]) {
  return Response.json({ error: { code, ...ERROR_MESSAGES[code] } }, { status });
}

export async function POST(request: Request): Promise<Response> {
  let url: unknown;
  try {
    ({ url } = await request.json());
  } catch {
    return errorResponse("invalid-url");
  }
  if (typeof url !== "string") return errorResponse("invalid-url");

  try {
    return Response.json(await convertUrl(url));
  } catch (error) {
    if (error instanceof ConvertError) return errorResponse(error.code);
    return errorResponse("fetch-failed", 500);
  }
}
