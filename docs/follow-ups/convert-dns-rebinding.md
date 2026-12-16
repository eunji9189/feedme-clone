# 변환 API가 DNS 재바인딩으로 내부망 검사를 우회할 수 있다

**Symptom**: `POST /api/convert`는 호스트 이름이 공개 주소로 풀리는지 확인한 뒤 요청하지만, 실제 요청은 이름을 다시 풀기 때문에 두 번째 응답이 사설 주소(예: 127.0.0.1, 169.254.169.254)이면 그대로 접속한다.

**Observed evidence**: `lib/convert.ts`의 `assertPublicHost`가 `lookup`으로 주소를 검사하고, 이어지는 `fetch(current, ...)`는 Node 내부 DNS 해석을 따로 수행한다. 두 해석 사이에 연결이 없다는 것을 코드 리뷰(`code-review medium`)에서 확인했다. 재현용 DNS 서버로는 실제로 시험하지 않았다.

**Suspected cause**: 검사와 접속이 서로 다른 DNS 응답을 쓰는 TOCTOU 구조다. TTL이 0인 이름이 호출마다 다른 주소를 돌려주면 성립한다(추정).

**What was tried**: 리다이렉트마다 다시 검사하고, IPv4와 IPv6(IPv4-mapped, NAT64, 6to4 포함) 사설 대역을 막았다. 이름 해석 자체의 우회는 막지 못했다.

**Proposed next step**: 검사한 IP로만 접속하도록 고정한다. 예를 들어 `undici`의 `Agent`를 `connect.lookup`으로 구성해 `fetch`의 `dispatcher`로 넘기고, 이 lookup 안에서 사설 주소를 거절한다. 이름을 풀 때마다 거절하는 테스트를 `lib/convert.test.ts`에 추가한다.
