<!-- /firebase/firestore.schema.md -->

# Firestore 스키마 (MVP)

인증(auth)이 없고 Rabby 지갑만 쓰는 구조라서, 프론트에서 서명 검증 없이 Firestore write를 하면 보안이 약합니다.
운영 단계에서는 반드시 서명검증 API(Cloud Run 등)로 write를 대체하세요.

## collections

### notices
- title: string
- body: string
- status: string ("PUBLISHED" | "DRAFT")
- createdAt: timestamp

### bootcamps  (docId = productId 권장)
디지털노머드 상품의 상세설명/이미지/지역 등 오프체인 데이터.
온체인 createProduct로 생성된 productId와 1:1 매핑.

- productId: number
- name: string (온체인 name 미러)
- title: string (카드/상세 표시용)
- summary: string
- description: string
- country: string
- region: string
- thumbnailUrl: string
- registrar: string (0x)
- priceWei: string
- priceHex: string
- commissionPercent: number
- status: string (예: "APPROVED" | "REJECTED"; MVP에서는 기본 APPROVED로 저장)
- active: boolean
- hidden: boolean (관리자 숨김)
- createdAt: timestamp
- updatedAt: timestamp

### mentor_applications
- applicant: string (0x)
- region: string
- snsId: string
- serviceDesc: string
- priceHex: string
- thumbnailUrl: string
- status: string ("PENDING" | "APPROVED" | "REJECTED")
- adminMemo: string
- createdAt: timestamp
- updatedAt: timestamp

### purchases
- buyer: string (0x)
- productId: number
- category: string ("BOOTCAMP" | "AUTOMATION" 등)
- selectedDate: string|null
- amountWei: string
- amountHex: string
- txHash: string
- chainId: number
- status: string ("CONFIRMED" ...)
- createdAt: timestamp
- confirmedAt: timestamp

### reviews
- productId: number
- buyer: string (0x)
- rating: number (1~5)
- comment: string
- category: string
- createdAt: timestamp

### automation_orders
- buyer: string (0x)
- productId: number
- providerType: string ("BLOGGER" | "FACEBOOK" | "INSTAGRAM")
- blogId: string
- sheetId: string
- oauthJson: string (주의: 보안상 저장 비권장)
- status: string
- txHash: string
- createdAt: timestamp
