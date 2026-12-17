# 주식비서 Releases (`kiwoom-auto-trader-releases`)

키움증권·토스증권 Open API 연동 주식 자동매매 프로그램 **주식비서**의 **공식 Windows · macOS 릴리스 및 자동 업데이트 배포 전용 저장소**입니다.
*(본 프로그램은 특정 증권사의 공식 제휴·제작 프로그램이 아닌 독립 소프트웨어입니다.)*

- **공식 다운로드 페이지**: https://yongjin-jo.github.io/kiwoom-auto-trader-releases/
- 이 저장소에는 소스코드를 포함하지 않으며, 검증된 실행 패키지와 무결성 체크섬(`SHA256SUMS.txt`)만 [Releases](https://github.com/YongJin-Jo/kiwoom-auto-trader-releases/releases) 탭에 게시됩니다.
- 프로그램 실행에는 개발자가 발급한 **PC 전용 라이선스 키(`KIWOOM-...`)**가 필요합니다.

## 원격 라이선스 차단 목록(`revoked.json`) 운영 안내

- 환불 또는 키 유출이 발생하면 `license-gen`이 출력한 **차단용 SHA-256** 해시를 `revoked_key_hashes` 배열에 추가하거나, 차단할 PC 고유번호(`WIN-...`)를 `revoked_machine_ids` 배열에 추가합니다.
- `reason_by_hash` 객체에 해시별 정지 사유 안내 문구를 선택적으로 등록할 수 있습니다.
- **보안 주의**: 원본 라이선스 키(`KIWOOM-...`)는 절대 이 공개 저장소에 올리지 않으며, 반드시 SHA-256 해시만 등록합니다.

