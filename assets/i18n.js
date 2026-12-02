// SHOPIQ language layer: English (as written) or Korean.
//
// The page is written and rendered in English. In Korean mode this file swaps each
// rendered text node for its Korean version, as it appears:
//   1. KO: fixed interface text (menus, labels, explanations)
//   2. RULES: interface sentences that carry numbers, names or dates
//   3. data/translations.json: headlines and Weekly stories, translated by Claude
//      in GitHub Actions (scripts/translate.py), in both directions, so Korean
//      headlines also read in English in English mode.
// Product names and brand names are left as the stores write them.
'use strict';

let LANG = (() => {
  try { const v = localStorage.getItem('sq_lang'); if (v === 'ko' || v === 'en') return v; } catch { /* private mode */ }
  return (navigator.language || '').toLowerCase().startsWith('ko') ? 'ko' : 'en';
})();
document.documentElement.lang = LANG;
let LOCALE = LANG === 'ko' ? 'ko-KR' : 'en-US';
// the text each node had before it was translated, so the language can switch back without a reload
const ORIG = new WeakMap();
const TITLE0 = document.title;
const I18N = { tr: { ko: {}, en: {} } };

const KO = {
  // short page copy
  '38 official stores · Korea totals with duty included': '공식몰 38곳 · 관세까지 더한 한국 도착가',
  'Sales, new arrivals and price cuts from 38 official stores': '공식몰 38곳의 세일, 신상품, 가격 인하',
  'Shop all price cuts': '가격 인하 전체 보기',
  'Shop all new in': '신상품 전체 보기',
  'Shop all sale': '세일 전체 보기',
  'What it really costs in Korea': '한국에서 실제로 내는 금액',
  'Shipping, duty and VAT in won, store by store': '매장별 배송비, 관세, 부가세를 원화로',
  'Open the calculator': '계산기 열기',
  'Read the issue': '이번 호 읽기',
  'Price Cuts': '가격 인하',
  'At least 5% cheaper in the last 7 days': '최근 7일 사이 5% 이상 내린 상품',
  "The latest arrivals at each brand's own store": '브랜드 공식몰에 새로 들어온 상품',
  "20% or more off the store's own price": '매장 정가보다 20% 이상 할인',
  'Supreme, Palace, US streetwear and luxury collabs': 'Supreme, Palace, 미국 스트릿, 럭셔리 콜라보',
  'Fashion and retail, linked to the original story': '패션·리테일 소식, 원문으로 연결',
  'A weekly round-up of fashion news, price cuts and sales.': '한 주의 패션 뉴스, 가격 인하, 세일을 모았습니다.',
  'Korea Cost': '한국 도착가',
  'Price, shipping, duty and VAT, added up in won · 1 USD =': '상품 가격, 배송비, 관세, 부가세를 더한 원화 금액 · 1달러 =',
  'About SHOPIQ': 'SHOPIQ 소개',
  'Estimates only. Check the final price at the store before buying.': '추정치입니다. 구매 전에 매장에서 최종 가격을 확인하세요.',
  'Data from official brand stores, SupremeCommunity, PalaceCommunity and public news feeds. Not affiliated with any brand.': '데이터: 브랜드 공식몰, SupremeCommunity, PalaceCommunity, 공개 뉴스 피드. 어떤 브랜드와도 관계없습니다.',
  'Products that got at least 5% cheaper in the last 7 days.': '최근 7일 사이 5% 이상 싸진 상품입니다.',
  "The latest arrivals at each brand's own store.": '브랜드 공식몰에 새로 들어온 상품입니다.',
  "20% or more off the store's own price.": '매장 정가보다 20% 이상 싼 상품입니다.',
  "This week's Supreme and Palace drops, new pieces from US streetwear labels, and luxury collabs.": '이번 주 Supreme·Palace 발매, 미국 스트릿 브랜드 신상품, 럭셔리 콜라보 소식입니다.',
  'Fashion and retail headlines, each linked to the original story.': '패션·리테일 헤드라인입니다. 누르면 원문으로 갑니다.',
  'Price, shipping, duty and VAT, added up in won.': '상품 가격, 배송비, 관세, 부가세를 원화로 더한 금액입니다.',
  'Pick a store and enter your cart. If the store ships free above a set amount, you also see whether topping up is worth it.': '매장을 고르고 장바구니 금액을 넣으세요. 무료배송 기준이 있는 매장이면 금액을 채우는 게 나은지도 알려 줍니다.',
  'Shipping terms checked by hand on the date shown. Estimates only.': '배송 조건은 표시된 날짜에 직접 확인했습니다. 추정치입니다.',
  "For stores that don't ship to Korea.": '한국으로 보내지 않는 매장용입니다.',
  'Estimate only. Customs may decide differently.': '추정치이며 실제 통관 결과는 다를 수 있습니다.',
  'Prices from the community list; they can change on drop day.': '커뮤니티 목록 기준 가격이라 발매 당일 바뀔 수 있습니다.',
  'No price cuts in the last 7 days.': '최근 7일 동안 가격이 내린 상품이 없습니다.',
  'Headlines only this week': '이번 주는 헤드라인만',
  'Following overseas brands from Korea meant checking every store one by one. SHOPIQ puts sales, new arrivals and price cuts from 38 official stores in one place, with what each costs delivered to Korea.': '한국에서 해외 브랜드를 챙기려면 매장을 하나씩 들어가 봐야 했습니다. SHOPIQ는 공식몰 38곳의 세일, 신상품, 가격 인하를 한곳에 모으고 한국까지 받았을 때의 금액도 함께 보여 줍니다.',
  'Data': '데이터',
  'Korea cost ': '한국 도착가',
  'News and Weekly': '뉴스와 위클리',
  ': public product feeds of 38 stores, read every 3 hours by GitHub Actions.': ': 공식몰 38곳의 공개 상품 데이터를 GitHub Actions가 3시간마다 읽습니다.',
  ': 5% or more below the previous check, kept for 7 days.': ': 지난번 확인보다 5% 이상 내린 상품을 7일 동안 보여 줍니다.',
  ": 20% or more below the store's own compare-at price.": ': 매장이 표시한 정가보다 20% 이상 싼 상품입니다.',
  ': Supreme and Palace droplists from SupremeCommunity and PalaceCommunity.': ': Supreme·Palace 발매 목록은 SupremeCommunity와 PalaceCommunity에서 가져옵니다.',
  ": each store's shipping terms checked by hand; duty and VAT above the $200 (US) or $150 limit.": ': 매장별 배송 조건은 직접 확인했고, 200달러(미국) 또는 150달러 한도를 넘으면 관세와 부가세를 더합니다.',
  ': headlines from 10 publications and Google News. Claude translates them and picks the Weekly stories.': ': 매체 10곳과 구글 뉴스의 헤드라인입니다. 번역과 위클리 기사 선정은 Claude가 합니다.',
  'Check the final price at the store before buying.': '구매 전에 매장에서 최종 가격을 확인하세요.',
  // nav and shared
  'Home': '홈', 'Price cuts': '가격 인하', 'Drops': '발매', 'New In': '신상품', 'Sale': '세일', 'Releases': '발매', 'News': '뉴스', 'Weekly': '위클리',
  'KRW Cost': '원화 계산', 'About': '소개', 'Women': '여성', 'Men': '남성', 'New': '신상품', 'Release': '발매', 'KRW': '원화',
  'Light mode': '라이트 모드', 'Swim': '수영복',
  // home intro
  '38 official stores,': '공식몰 38곳을', 'checked every 3 hours.': '3시간마다 확인합니다.',
  'What got cheaper, what is new, and what an order really costs once it reaches Korea.':
    '무엇이 싸졌는지, 무엇이 새로 나왔는지, 한국까지 받으면 실제로 얼마인지 보여 줍니다.',
  'Browse new in': '신상품 보기', 'price cuts · 7 days': '가격 인하 · 7일', 'All price cuts': '가격 인하 전체', 'All drops': '발매 전체',
  'Every product shows its Korea total. Shipping, duty and VAT in won, store by store →':
    '모든 상품에 한국 도착가가 붙어 있습니다. 매장별 배송비, 관세, 부가세를 원화로 →',
  // tools, filters, cards
  'Search products or brands': '상품이나 브랜드 검색', 'All stores': '전체 매장', 'Biggest discount': '할인 폭 큰 순',
  'Lowest price': '낮은 가격 순', 'Newest': '최신 순', 'Under the duty-free limit': '면세 한도 이하',
  "Goods price under Korea's duty-free limit for that store ($200 from the US, $150 from elsewhere)":
    '상품 가격이 매장별 면세 한도(미국 200달러, 그 외 150달러) 이하',
  'Filters on:': '적용 중인 필터:', 'Clear filters': '필터 해제', 'No direct shipping to Korea': '한국 직배송 안 함',
  'Open the duty calculator with this product': '이 상품으로 관세 계산기 열기',
  'Price cuts · compared every 3 hours': '가격 인하 · 3시간마다 비교', 'Price cuts · 7 days': '가격 인하 · 7일',
  'No price cuts in the last 7 days yet.': '최근 7일 동안 가격이 내린 상품이 아직 없습니다.',
  'A price cut appears here as soon as any of these products gets 5% cheaper.': '이 상품들 중 하나라도 5% 이상 싸지면 바로 여기에 나옵니다.',
  'Price cuts cluster around big sale events such as Black Friday, end-of-season sales and holiday promotions.':
    '가격 인하는 블랙프라이데이, 시즌오프, 연말 프로모션 같은 큰 세일 때 몰립니다.',
  'No price cuts in this filter.': '이 조건에 맞는 가격 인하가 없습니다.', 'No price cuts yet.': '아직 가격 인하가 없습니다.',
  'No price cuts this week.': '이번 주에는 가격 인하가 없었습니다.', 'price cuts of 5% or more': '5% 이상 가격 인하',
  'The most relevant headlines of the week, with price cuts and sales from the stores SHOPIQ follows.':
    '이번 주 가장 중요한 헤드라인과 SHOPIQ가 추적하는 매장의 가격 인하, 세일 소식입니다.',
  // drops
  'Drops · streetwear releases and luxury collabs': '발매 · 스트릿 발매와 럭셔리 콜라보',
  'US streetwear': '미국 스트릿', 'Newest from the stores': '매장 최신 상품', 'US streetwear · Newest from the stores': '미국 스트릿 · 매장 최신 상품',
  "Straight from the brand's own store, checked every 3 hours. Each card shows the Korea total when the store ships to Korea.":
    '브랜드 공식몰에서 바로 가져오며 3시간마다 확인합니다. 한국으로 보내는 매장이면 카드마다 한국 도착가를 보여 줍니다.',
  '· Newest from the store': '· 매장 최신 상품',
  "Straight from the brands' own stores, checked every 3 hours. Each card shows the Korea total where the store ships to Korea.":
    '브랜드 공식몰에서 바로 가져오며 3시간마다 확인합니다. 한국으로 보내는 매장은 카드마다 한국 도착가를 보여 줍니다.',
  // korea page
  'Price, shipping to Korea, customs duty and VAT, in won. Every product card on SHOPIQ shows this total and opens the calculator below already filled in.':
    '상품 가격, 한국행 배송비, 관세, 부가세를 원화로 더합니다. SHOPIQ의 모든 상품 카드에 이 금액이 있고, 누르면 아래 계산기가 채워진 채로 열립니다.',
  'Other stores, through a forwarder': '다른 매장 (배송대행)',
  'For a store that does not ship to Korea: the price, a forwarding service\'s fee, and duty and VAT once the goods pass the limit.':
    '한국으로 보내지 않는 매장용입니다. 상품 가격, 배송대행비, 그리고 한도를 넘으면 관세와 부가세를 더합니다.',
  'Original price': '정가', 'Currency': '통화',
  'Estimate only. Duty and VAT apply to the whole order once the goods pass the limit, on the goods plus international shipping; actual customs decisions can differ.':
    '추정치입니다. 상품 가격이 한도를 넘으면 상품과 국제 배송비를 더한 금액 전체에 관세와 부가세가 붙고, 실제 통관 결과는 다를 수 있습니다.',
  'Enter a price above 0.': '0보다 큰 가격을 넣어 주세요.', 'Enter a discount from 0 to 90%.': '할인율은 0에서 90% 사이로 넣어 주세요.',
  'Enter a weight above 0.': '0보다 큰 무게를 넣어 주세요.', 'Enter a cart amount above 0.': '0보다 큰 장바구니 금액을 넣어 주세요.',
  'US (assumed)': '미국 (추정)', 'US store': '미국 매장',
  'Korea has its own store, kr.stussy.com (free shipping from ₩70,000)': '한국 공식몰 kr.stussy.com 별도 (7만 원 이상 무료배송)',
  'Show prices in KRW': '원화로 가격 보기', 'Dark mode': '다크 모드', 'Read ↗': '읽기 ↗', 'source ↗': '출처 ↗', 'list ↗': '목록 ↗',
  'All': '전체', 'All categories': '전체 카테고리', 'All brands': '전체 브랜드', 'All houses': '전체 하우스', 'More': '더 보기',
  'View all': '전체 보기', 'Sale →': '세일 →', 'Brands': '브랜드', 'Stores': '매장', 'Headlines': '헤드라인',
  'Tops': '상의', 'Knitwear': '니트', 'Outerwear': '아우터', 'Dresses': '원피스', 'Bottoms': '하의', 'Shoes': '신발',
  'Bags': '가방', 'Accessories': '액세서리', 'Other': '기타',
  'Designer': '디자이너', 'Street': '스트릿', 'American': '아메리칸', 'Scandi': '스칸디', 'French': '프렌치',
  'Active': '액티브', 'Multi-brand': '편집숍',
  'SHOPIQ · Fashion Price Tracker': 'SHOPIQ · 해외 패션 가격 추적',
  // home
  'Shop new in': '신상품 보기', 'price drops · 7 days': '가격 인하 · 7일', 'new arrivals': '신상품', 'items 20%+ off': '20% 이상 할인',
  'Shop by category': '카테고리별 쇼핑', 'All new in': '신상품 전체', 'Just got cheaper': '방금 내린 가격', 'All price drops': '가격 인하 전체',
  'Sale by style': '스타일별 세일', 'All sale': '세일 전체', 'No markdowns right now': '지금은 할인 없음', 'Read the issue →': '이번 호 읽기 →',
  "This week's drops": '이번 주 드롭', 'Luxury collabs': '럭셔리 콜라보', 'Brands A–Z': '브랜드 A–Z', 'Sale by store': '매장별 세일',
  'Korea cost': '한국 도착가', 'Will your order pass the $200 duty-free limit?': '이 주문, 면세 한도 200달러를 넘을까요?',
  'Shipping, duty and VAT in won, store by store →': '매장별 배송비, 관세, 부가세를 원화로 →',
  'The magazine': '매거진', 'SHOPIQ Weekly comes out every Monday.': 'SHOPIQ 위클리는 매주 월요일에 나옵니다.',
  // price drops
  'Price drops · compared every 3 hours': '가격 인하 · 3시간마다 비교', 'Cheaper than': '지난번 확인 때보다',
  'last time we looked.': '싸진 상품.', 'Drops · 7 days': '가격 인하 · 7일', 'Products tracked': '추적 중인 상품',
  "Each check compares every product's lowest price with the previous check. A drop of 5% or more is listed here for 7 days.":
    '확인할 때마다 모든 상품의 최저가를 지난번 확인 때와 비교합니다. 5% 이상 내린 상품을 7일 동안 여기에 보여 줍니다.',
  'No price drops in the last 7 days yet.': '최근 7일 동안 가격이 내린 상품이 아직 없습니다.',
  'A drop appears here as soon as any of these products gets 5% cheaper.': '이 상품들 중 하나라도 5% 이상 싸지면 바로 여기에 나옵니다.',
  'Drops cluster around big sale events such as Black Friday, end-of-season sales and holiday promotions.':
    '가격 인하는 블랙프라이데이, 시즌오프, 연말 프로모션 같은 큰 세일 때 몰립니다.',
  'Already marked down': '이미 할인 중인 상품', 'No drops in this filter.': '이 조건에 맞는 가격 인하가 없습니다.',
  'No price drops yet.': '아직 가격 인하가 없습니다.',
  // new in
  'New in · official stores': '신상품 · 공식몰', 'Just in.': '방금 들어온 상품.', 'Straight from the brand.': '브랜드 공식몰에서 바로.',
  "The newest products from each brand's own New Arrivals collection, in the order the brand shows them. Stores without such a collection show their most recently added products.":
    '각 브랜드 공식몰의 신상품 컬렉션을 브랜드가 보여 주는 순서대로 모았습니다. 신상품 컬렉션이 없는 매장은 가장 최근에 올라온 상품을 보여 줍니다.',
  'Nothing new in this filter right now.': '지금은 이 조건에 맞는 신상품이 없습니다.',
  // sale
  'Sale · official stores': '세일 · 공식몰', 'Every discount.': '모든 할인,', 'Every brand.': '모든 브랜드.', 'By kind of product.': '종류별로.',
  "Products whose current price is at least 20% below the store's own original (compare-at) price. Buck Mason does not publish an original price, so its markdowns cannot show here; its price drops still do.":
    '현재 가격이 매장이 표시한 정가보다 20% 이상 낮은 상품입니다. Buck Mason은 정가를 공개하지 않아 여기에는 나오지 않고, 가격 인하 탭에는 나옵니다.',
  'Items 20%+ off': '20% 이상 할인', 'Biggest discounts right now': '지금 할인 폭이 가장 큰 상품',
  'Nothing on sale in this filter.': '이 조건에 맞는 세일 상품이 없습니다.', 'No stores in this filter.': '이 조건에 맞는 매장이 없습니다.',
  // releases
  'Releases · streetwear drops and luxury collabs': '드롭 · 스트릿 발매와 럭셔리 콜라보', "What's dropping.": '이번에 나온 것들.',
  'Street and luxury.': '스트릿과 럭셔리.',
  'The weekly Supreme and Palace droplists, the newest pieces from 12 US streetwear stores, and news on luxury collaborations and limited editions.':
    'Supreme과 Palace의 주간 드롭 목록, 미국 스트릿 브랜드 12곳의 신상품, 럭셔리 브랜드의 콜라보와 한정판 소식입니다.',
  'Supreme + Palace this week': '이번 주 Supreme + Palace', 'Streetwear stores': '스트릿 매장', 'Luxury collab stories': '럭셔리 콜라보 기사',
  'Luxury collabs and limited editions': '럭셔리 콜라보와 한정판', 'All news': '뉴스 전체', 'Newest from the store': '매장 최신 상품',
  'Headlines that name a luxury house (Louis Vuitton, Balenciaga, Gucci, Dior, Chanel, Hermès, Prada, Miu Miu, Loewe, Bottega Veneta, Moncler and others) together with a collaboration, capsule or limited-edition release. News only, linked to the original article.':
    '제목에 럭셔리 하우스 이름(Louis Vuitton, Balenciaga, Gucci, Dior, Chanel, Hermès, Prada, Miu Miu, Loewe, Bottega Veneta, Moncler 등)과 콜라보, 캡슐, 한정판 표현이 함께 있는 기사만 모았습니다. 기사는 원문으로 연결됩니다.',
  "Straight from the brand's own store, checked every 3 hours. See Korea Cost for shipping to Korea and duty.":
    '브랜드 공식몰에서 바로 가져오며 3시간마다 확인합니다. 한국 배송과 관세는 원화 계산 탭에서 볼 수 있습니다.',
  'Supreme and Palace lists not available right now.': '지금은 Supreme·Palace 목록을 불러올 수 없습니다.',
  'No luxury collab headlines in the last two weeks.': '최근 2주 동안 럭셔리 콜라보 기사가 없습니다.',
  'No luxury collab headlines right now.': '지금은 럭셔리 콜라보 기사가 없습니다.', 'No droplists loaded.': '드롭 목록을 불러오지 못했습니다.',
  'Sweatshirts': '스웨트셔츠', 'Sweaters': '스웨터', 'Jackets': '재킷', 'Pants': '팬츠', 'Hats': '모자', 'Shirts': '셔츠',
  'Shorts': '쇼츠', 'Skate': '스케이트', 'Bags ': '가방', 'Skateboard hardware': '스케이트보드 용품', 'Tracksuits': '트랙수트',
  'T-shirts': '티셔츠', 'Footwear': '신발', 'Custom tops': '상의',
  // news
  'News · fashion and retail': '뉴스 · 패션과 리테일', "What's happening.": '지금 일어나는 일.', 'Brand by brand.': '브랜드별로.',
  'Headlines from 10 fashion and retail publications, plus Korean fashion news and luxury collab stories found through Google News. Each one links to the original article.':
    '패션·리테일 매체 10곳의 헤드라인에, 구글 뉴스로 찾은 국내 패션 기사와 럭셔리 콜라보 기사를 더했습니다. 모든 기사는 원문으로 연결됩니다.',
  'WWD · BoF · Vogue · Hypebeast · Highsnobiety · Glossy · Modern Retail · Retail Dive · Fashionista · Footwear News · Google News (Korean, luxury collabs)':
    'WWD · BoF · Vogue · Hypebeast · Highsnobiety · Glossy · Modern Retail · Retail Dive · Fashionista · Footwear News · 구글 뉴스(국내, 럭셔리 콜라보)',
  'Brands we track': '추적 중인 브랜드', 'Sale and pricing': '세일과 가격', 'Collabs and launches': '콜라보와 출시', 'Business': '비즈니스',
  'Korea': '한국', 'No headlines in this filter right now.': '지금은 이 조건에 맞는 헤드라인이 없습니다.',
  // weekly
  'From the editor': '편집자의 글', 'In this issue': '이번 호', 'The Edit': '에디트', 'Cheaper this week': '이번 주 내려간 가격',
  'What came out': '이번 주 발매', 'By the numbers': '숫자로 보기', 'The week in figures': '한 주의 숫자', 'headlines read': '읽은 헤드라인',
  'price drops of 5% or more': '5% 이상 가격 인하', 'stores whose sale changed size': '세일 규모가 바뀐 매장', 'Still on sale': '아직 세일 중',
  'Deepest discounts': '할인 폭이 큰 상품', 'Archive': '아카이브', 'Back issues': '지난 호', 'Collab': '콜라보', 'Launch': '출시',
  'Retail': '리테일', 'Cover story': '커버 스토리', 'Every Monday': '매주 월요일',
  'Could not load this issue.': '이 호를 불러오지 못했습니다.', 'Headlines only (no AI summary this week)': '헤드라인만 (이번 주는 AI 요약 없음)',
  'The most relevant headlines of the week, with price drops and sales from the stores SHOPIQ follows.':
    '이번 주 가장 중요한 헤드라인과 SHOPIQ가 추적하는 매장의 가격 인하, 세일 소식입니다.',
  'The first issue comes out on Monday.': '첫 호는 월요일에 나옵니다.', 'No price drops this week.': '이번 주에는 가격 인하가 없었습니다.',
  'No sale data.': '세일 데이터가 없습니다.', 'No big changes in sale size this week.': '이번 주에는 세일 규모에 큰 변화가 없었습니다.',
  'No luxury collab headlines that week.': '그 주에는 럭셔리 콜라보 기사가 없었습니다.', 'Sale grew:': '세일 증가:', 'Sale shrank:': '세일 감소:',
  'items': '개',
  // korea cost
  'Korea cost · live exchange rate': '원화 계산 · 실시간 환율', 'The real total.': '실제로 내는 돈을', 'In KRW.': '원화로.',
  'Sale price plus Korean customs duty, VAT and forwarding, in won.': '세일 가격에 관세, 부가세, 배송대행비를 더한 원화 총액입니다.',
  'Original price (USD)': '정가 (USD)', 'Sale discount (%)': '할인율 (%)', 'Category': '품목', 'Clothing (13%)': '의류 (13%)',
  'Shoes (13%)': '신발 (13%)', 'Bags (8%)': '가방 (8%)', 'Accessories (8%)': '액세서리 (8%)', 'Ships from': '출고 국가',
  'United States (duty-free up to $200)': '미국 (면세 200달러까지)', 'Europe (up to $150)': '유럽 (150달러까지)',
  'United Kingdom (up to $150)': '영국 (150달러까지)', 'Japan (up to $150)': '일본 (150달러까지)', 'Shipping': '배송',
  'Direct (shipping included)': '직배송 (배송비 포함)', 'Weight (lb)': '무게 (lb)',
  'Estimate only. Duty and VAT apply to the whole order once it passes the threshold; actual customs decisions can differ.':
    '추정치입니다. 면세 한도를 넘으면 주문 전체에 관세와 부가세가 붙고, 실제 통관 결과는 다를 수 있습니다.',
  'Duty calculator by store': '매장별 관세 계산',
  "Pick a store and enter your cart. It adds the store's shipping fee to Korea and, once the goods pass Korea's duty-free limit ($200 from the US, $150 from elsewhere), customs duty and VAT on the whole order. If the store ships free above a set amount, it also shows what the order would cost if you topped up to that amount.":
    '매장을 고르고 장바구니 금액을 넣으세요. 한국행 배송비를 더하고, 상품 금액이 면세 한도(미국 200달러, 그 외 150달러)를 넘으면 주문 전체의 관세와 부가세를 계산합니다. 일정 금액 이상 무료배송인 매장은 그 금액까지 채웠을 때의 총액도 함께 보여 줍니다.',
  'Store': '매장', 'Your cart': '장바구니', 'Free shipping to Korea': '한국 무료배송', 'Duty-free limit': '면세 한도', 'Note': '비고',
  'Always': '항상', 'None': '없음', 'Free': '무료', 'Goods': '상품', 'Total': '합계', 'Price': '가격', 'Sale price': '세일 가격',
  'VAT (10%)': '부가세 (10%)', 'Forwarding': '배송대행', 'Your order': '내 주문', 'Your cart + shipping': '장바구니 + 배송비',
  'Paying the shipping costs less.': '배송비를 내는 쪽이 더 쌉니다.',
  'Free shipping within the duty-free limit': '면세 한도 안에서 무료배송', 'Free shipping, store pays Korean duty': '무료배송, 관세는 매장 부담',
  'Does not ship to Korea': '한국 배송 안 함', 'No free shipping to Korea': '한국 무료배송 없음',
  'No free shipping amount published': '무료배송 기준 미공개', 'Always free shipping': '항상 무료배송', 'Exchange rate unavailable': '환율 정보 없음',
  'US (assumed: US store, origin not stated)': '미국 (추정: 미국 매장, 출고지 미기재)',
  'US store (Korea has its own store, kr.stussy.com: free shipping from ₩70,000)': '미국 매장 (한국 공식몰 kr.stussy.com 별도, 7만 원 이상 무료배송)',
  'This store ships free and pays Korean duty and VAT itself.': '이 매장은 무료로 보내고 관세와 부가세도 직접 냅니다.',
  'This store charges duty and VAT at checkout, so they appear in the checkout total.': '이 매장은 결제할 때 관세와 부가세를 함께 받으므로 결제 금액에 포함됩니다.',
  'Shipping origin is not stated, so the stricter $150 limit is used.': '출고지가 나와 있지 않아 더 엄격한 150달러 한도를 적용했습니다.',
  "Store terms checked by hand from each store's shipping page; the date is shown per store. Duty-free limits are judged on the goods price in USD. Estimate only: customs uses its own weekly exchange rate, and some stores show different prices to Korea.":
    '매장 조건은 각 매장의 배송 안내를 직접 확인한 것이고, 확인 날짜를 매장마다 적었습니다. 면세 한도는 상품 가격(달러)으로 판단합니다. 추정치이며, 세관은 주간 고시 환율을 쓰고 일부 매장은 한국에 다른 가격을 보여 줍니다.',
  'Forwarding services': '배송대행 서비스', 'Tips': '팁',
  'Oregon address (no state sales tax), Korean customer service, consolidation.': '오리건 주소(주 판매세 없음), 한국어 고객센터, 합배송.',
  'Oregon address, lower per-pound rate for heavy items like coats and boots.': '오리건 주소, 코트나 부츠처럼 무거운 상품의 파운드당 요금이 낮음.',
  'Oregon address, English interface, flexible plans.': '오리건 주소, 영어 화면, 다양한 요금제.',
  'Stay under the duty-free threshold': '면세 한도 아래로 맞추기',
  '$200 for orders shipped from the US (FTA), $150 from most other countries.': '미국 발송 주문은 200달러(FTA), 그 외 대부분 국가는 150달러.',
  'Use an Oregon forwarding address': '오리건 배송대행 주소 쓰기',
  'Oregon has no state sales tax, so US orders cost less before shipping.': '오리건은 주 판매세가 없어 배송 전 금액부터 싸집니다.',
  'Consolidate orders': '합배송하기',
  'Combining packages at the forwarder before shipping to Korea usually lowers the shipping cost per item.': '배송대행지에서 여러 상자를 합쳐 보내면 보통 상품당 배송비가 내려갑니다.',
  // about
  'One place': '한곳에서', 'to check.': '확인하기.',
  'Following overseas fashion brands from Korea meant checking each store for sales, new products and price changes one by one. SHOPIQ collects that in one place.':
    '한국에서 해외 패션 브랜드를 챙겨 보려면 매장마다 세일, 신상품, 가격 변화를 하나씩 확인해야 했습니다. SHOPIQ는 그걸 한곳에 모았습니다.',
  'How it works:': '작동 방식:', 'Price drops': '가격 인하', 'New in': '신상품', 'Weekly ': '위클리',
  'Every 3 hours, a GitHub Actions job reads the public product data of 38 brand stores, 37 of them through the standard Shopify product feed. Buck Mason does not publish the usual product feed, so its Markdown product pages for agents are read instead.':
    '3시간마다 GitHub Actions 작업이 브랜드 공식몰 38곳의 공개 상품 데이터를 읽습니다. 37곳은 Shopify 표준 상품 피드를 읽고, 이 피드를 공개하지 않는 Buck Mason은 AI용으로 공개한 상품 페이지를 읽습니다.',
  ": each product's lowest price is compared with the previous check.": ': 상품마다 최저가를 지난번 확인 때와 비교합니다.',
  ": the brand's own New Arrivals collection, or the most recently added products where a store has none.": ': 브랜드 신상품 컬렉션, 없으면 가장 최근에 올라온 상품입니다.',
  ": current price against the store's own compare-at price.": ': 현재 가격을 매장이 표시한 정가와 비교합니다.',
  ': Supreme and Palace block automated requests to their own stores, so their weekly droplists come from the community sites SupremeCommunity and PalaceCommunity, refreshed twice a week. The 12 US streetwear stores show their newest products from the same 3-hourly check. Luxury collab news is picked from Google News searches: a headline must name a luxury house and a collaboration, capsule or limited edition.':
    ': Supreme과 Palace는 공식몰이 자동 수집을 막아서 커뮤니티 사이트(SupremeCommunity, PalaceCommunity)의 주간 드롭 목록을 주 2회 받아 옵니다. 미국 스트릿 매장 12곳은 같은 3시간 주기 수집에서 최신 상품을 보여 줍니다. 럭셔리 콜라보 뉴스는 구글 뉴스 검색에서 제목에 럭셔리 하우스 이름과 콜라보·캡슐·한정판 표현이 함께 있는 기사만 고릅니다.',
  ": headlines from 10 publications' RSS feeds and Google News searches. Only the headline, the link and the address of the picture the feed provides are stored; the picture is shown from the publisher's own server.":
    ': 매체 10곳의 RSS와 구글 뉴스 검색에서 헤드라인을 모읍니다. 제목, 링크, 피드가 주는 이미지 주소만 저장하고, 이미지는 매체 서버에서 그대로 보여 줍니다.',
  ": every Monday, Claude (Anthropic's model) reads the week's headlines and picks the stories that matter, linking only to the original articles. The numbers come straight from the data.":
    ': 매주 월요일 Claude(Anthropic의 모델)가 한 주의 헤드라인을 읽고 중요한 소식을 골라 원문 링크와 함께 정리합니다. 숫자는 데이터에서 그대로 가져옵니다.',
  'Language': '언어',
  ': headlines and Weekly stories are translated between English and Korean by Claude when they are collected; menus and labels are translated by hand.':
    ': 헤드라인과 위클리 기사는 수집할 때 Claude가 한국어와 영어로 번역하고, 메뉴와 안내 문구는 따로 번역해 두었습니다.',
  "Prices are shown in each store's currency. Always check the final price on the store before buying.": '가격은 각 매장 통화로 보여 줍니다. 구매 전에는 매장에서 최종 가격을 꼭 확인하세요.',
  'An independent, non-commercial project ·': '개인 비상업 프로젝트 ·', 'source code': '소스 코드',
  'SHOPIQ · data from official brand stores, SupremeCommunity, PalaceCommunity and public news feeds · not affiliated with any brand':
    'SHOPIQ · 데이터 출처: 브랜드 공식몰, SupremeCommunity, PalaceCommunity, 공개 뉴스 피드 · 어떤 브랜드와도 관계없음',
  "Showing women's and unisex items only": '여성·공용 상품만 보는 중', "Showing men's and unisex items only": '남성·공용 상품만 보는 중', 'Show everyone': '전체 보기', 'All price drops ': '가격 인하 전체',
  'Overview': '한눈에 보기', 'All discounts': '전체 할인', '20–29% off': '20–29% 할인', '30–49% off': '30–49% 할인', '50% off or more': '50% 이상 할인',
  "Products at least 20% below the store's own original price, grouped by kind of product. Pick a discount range, then a category. Buck Mason does not publish an original price, so its markdowns cannot show here; its price drops still do.":
    '매장 정가보다 20% 이상 싼 상품을 종류별로 묶었습니다. 할인 구간을 고른 뒤 카테고리를 누르세요. Buck Mason은 정가를 공개하지 않아 여기에는 나오지 않고, 가격 인하 탭에는 나옵니다.', 'All products': '상품 전체', 'All discounted products': '할인 상품 전체',
  'e.g. 495': '예: 495', 'e.g. 40': '예: 40', 'e.g. 160': '예: 160',
};

const season = s => s.replace(/Fall Winter/i, '가을·겨울').replace(/Spring Summer/i, '봄·여름').replace(/^Holiday/i, '홀리데이');
const T = s => KO[s] || s;
const DUTY_NOTE = { ' · duty paid at checkout': ' · 결제 시 관세 포함', ' · store pays duty': ' · 관세 매장 부담', ' · duty paid on delivery': ' · 수령 시 관세 납부' };

// [pattern, replacement]: the pattern matches the whole trimmed text of one node
const RULES = [
  [/^· $/, '· '],
  [/^(.+) stores only ✕$/, (m, x) => `${T(x)} 매장만 ✕`],
  [/^Supreme and Palace lists checked (.+)$/, 'Supreme·Palace 목록 $1 확인'],
  [/^Up to (\d+)% off$/, '최대 $1% 할인'],
  [/^Up to (\d+)% cheaper$/, '최대 $1% 인하'],
  [/^([\d,]+) price drops?$/, '가격 인하 $1개'],
  [/^([\d,]+) newest products$/, '최신 상품 $1개'],
  [/^([\d,]+) items$/, '$1개'],
  [/^(Fall Winter|Spring Summer|Holiday|.+?) (\d{4})? ?week (\d+) · (.+)$/, (m, s, y, n, d) => `${season(s)}${y ? ' ' + y : ''} ${n}주차 · ${d}`],
  [/^Checked (.+) · ([\d,]+) products in (\d+) stores$/, '$1 확인 · 매장 $3곳, 상품 $2개'],
  [/^([\d,]+) new · ([\d,]+) on sale$/, '신상품 $1 · 세일 $2'],
  [/^([\d,]+) new$/, '신상품 $1'],
  [/^Dropped (.+)$/, '$1 인하'],
  [/^Price cut (.+)$/, '$1 인하'],
  [/^Updated (.+)$/, '$1 업데이트'],
  [/^Checking ([\d,]+) products every 3 hours\.$/, '상품 $1개를 3시간마다 확인합니다.'],
  [/^Showing the deepest ([\d,]+) of ([\d,]+)$/, '$2개 중 할인 폭이 큰 $1개 표시'],
  [/^Picked and summarized by Claude \((.+)\)$/, 'Claude($1)가 고르고 요약'],
  [/^Korea ≈ (₩[\d,]+)$/, '한국 도착 ≈ $1'],
  [/^(\+ shipping, )?(duty incl\.|duty-free|store pays duty)$/, (m, s, t) =>
    `${s ? '+ 배송비, ' : ''}${{ 'duty incl.': '관세 포함', 'duty-free': '면세', 'store pays duty': '관세 매장 부담' }[t]}`],
  [/^Show more · ([\d,]+) of ([\d,]+)$/, '더 보기 · $2개 중 $1개'],
  [/^([\d,]+) price cuts?$/, '가격 인하 $1개'],
  [/^([\d,]+) of ([\d,]+) shown: the deepest discounts in each store$/, '$2개 중 매장별로 할인 폭이 큰 $1개 표시'],
  [/^(\d+) stores$/, '매장 $1곳'],
  [/^(\d+) more stores: no free-shipping amount, or no shipping to Korea$/, '나머지 $1곳: 무료배송 기준 없음 또는 한국 배송 안 함'],
  [/^Newest products from (\d+) US streetwear stores · checked every 3 hours$/, '미국 스트릿 매장 $1곳 최신 상품 · 3시간마다 확인'],
  [/^US streetwear checked (.+)$/, '미국 스트릿 · $1 확인'],
  [/^([\d,]+) products are compared every 3 hours; price cuts show up here first\.$/, '상품 $1개를 3시간마다 비교하며, 가격 인하는 여기에 가장 먼저 나옵니다.'],
  [/^([\d,]+) on sale · up to (\d+)% off$/, '세일 $1개 · 최대 $2% 할인'],
  [/^No\. (\d+)$/, '$1호'],
  [/^The magazine · (.+)$/, '매거진 · $1'],
  [/^(.+) · ([-\d,]+) votes$/, (m, c, n) => `${T(c)} · 추천 ${n}`],
  [/^([-\d,]+) votes$/, '추천 $1'],
  [/^Last compared (.+)$/, '$1 비교'],
  [/^Tracking since (.+)$/, '$1부터 추적'],
  [/^Last checked (.+) · up to (\d+) items per brand$/, '$1 확인 · 브랜드당 최대 $2개'],
  [/^Last checked (.+) · (\d+) store\(s\) did not answer$/, '$1 확인 · 매장 $2곳 응답 없음'],
  [/^Last checked (.+)$/, '$1 확인'],
  [/^Collected (.+)$/, '$1 수집'],
  [/^Published (.+)$/, '$1 발행'],
  [/^([\d,]+) of ([\d,]+) items 20%\+ off · median (\d+)%$/, '상품 $2개 중 $1개 20% 이상 할인 · 중간값 $3%'],
  [/^No 20%\+ markdowns in ([\d,]+) items$/, '상품 $1개 중 20% 이상 할인 없음'],
  [/^Droplist from (.+) · US retail prices · ranked by community votes$/, '$1 드롭 목록 · 미국 정가 · 커뮤니티 추천순'],
  [/^Newest products from (.+) · checked every 3 hours$/, '$1 최신 상품 · 3시간마다 확인'],
  [/^Latest · (.+)$/, '최신 · $1'],
  [/^Previous · (.+)$/, '이전 · $1'],
  [/^(.+) · Newest from the store · (.+)$/, '$1 · 매장 최신 상품 · $2'],
  [/^(.+) · (.+?) week (\d+) · (.+)$/, (m, b, s, n, d) => `${b} · ${season(s)} ${n}주차 · ${d}`],
  [/^Full droplist on (.+)$/, '$1에서 전체 목록 보기'],
  [/^Open on (.+)$/, '$1에서 보기'],
  [/^Release on (.+)\. Items and prices come from the community list before the drop and can change on the day\.$/,
    '$1에서 발매합니다. 상품과 가격은 발매 전 커뮤니티 목록 기준이라 당일 바뀔 수 있습니다.'],
  [/^(.+) checked (.+)$/, '$1 · $2 확인'],
  [/^On the cover: (.+), (\d+)% cheaper this week$/, '표지: $1, 이번 주 $2% 인하'],
  [/^Cover story: (.+)$/, '커버 스토리: $1'],
  [/^Stories picked and summarized by Claude \((.+)\) from headlines only$/, 'Claude($1)가 헤드라인만 보고 고르고 요약한 기사'],
  [/^(\d\d) · (.+)$/, (m, n, s) => `${n} · ${T(s)}`],
  [/^\((\d+) → (\d+) items 20%\+ off\)$/, '(20% 이상 할인 $1 → $2개)'],
  [/^from (.+)$/, '$1 이상'],
  [/^otherwise (.+?)( \(checkout quote\))?$/, (m, v, q) => `그 외 ${v}${q ? ' (결제 화면 견적)' : ''}`],
  [/^(.+) \(checkout quote\)$/, '$1 (결제 화면 견적)'],
  [/^Free shipping only above the duty-free limit \(\+\$(\d+)\)$/, '면세 한도를 넘어야 무료배송 (+$$$1)'],
  [/^checked ([\d-]+)( · .+)?$/, (m, d, n) => `${d} 확인${n ? DUTY_NOTE[n] || n : ''}`],
  [/^\$([\d.]+) at ₩([\d,]+)\/USD$/, '$$$1 (₩$2/USD 기준)'],
  [/^Your cart \((\w+)\)$/, '장바구니 ($1)'],
  [/^Topped up to (.+) \(free shipping\)$/, '$1까지 채운 경우 (무료배송)'],
  [/^Customs duty \((\d+)%\)$/, '관세 ($1%)'],
  [/^Duty \((\d+)%\)$/, '관세 ($1%)'],
  [/^([₩$])0 · under \$(\d+)$/, '$10 · $$$2 미만'],
  [/^Topping up to (.+) passes the \$(\d+) limit: (.+) of duty and VAT to save (.+) of shipping, plus (.+) of extra goods\.$/,
    '$1까지 채우면 $$$2 한도를 넘어, 배송비 $4를 아끼려다 관세와 부가세 $3을 내고 상품도 $5어치 더 사게 됩니다.'],
  [/^Topping up passes the \$(\d+) limit, but the duty and VAT \((.+)\) are less than the (.+) shipping fee\.$/,
    '채우면 $$$1 한도를 넘지만, 관세와 부가세($2)가 배송비 $3보다 적습니다.'],
  [/^(.+) is still under the \$(\d+) limit, so topping up only saves shipping \((.+)\) if you want (.+) more anyway\.$/,
    '$1도 아직 $$$2 한도 아래라, 어차피 $4어치 더 살 생각이면 배송비($3)만 아낍니다.'],
  [/^The cart is already over the \$(\d+) limit, so duty applies either way\.$/, '장바구니가 이미 $$$1 한도를 넘어 어느 쪽이든 관세가 붙습니다.'],
  [/^Topping up saves (.+) of shipping and adds (.+) of duty and VAT on the extra goods\.$/, '채우면 배송비 $1를 아끼고, 더 산 상품에 관세와 부가세 $2가 붙습니다.'],
  [/^Under the \$(\d+) duty-free limit: no duty or VAT\.$/, '면세 한도 $$$1 미만: 관세와 부가세 없음.'],
  [/^Over the \$(\d+) duty-free limit, so duty and VAT apply to the whole order\.$/, '면세 한도 $$$1을 넘어 주문 전체에 관세와 부가세가 붙습니다.'],
  [/^The shipping fee is the rate the store quoted for Seoul on (.+)\.$/, '배송비는 $1에 서울 주소로 받은 결제 화면 견적입니다.'],
  [/^([\d,]+) products are compared every 3 hours\.$/, '상품 $1개를 3시간마다 비교합니다.'],
  [/^Price tracking started (.+), and the last check was (.+)\.$/, '가격 추적은 $1에 시작했고, 마지막 확인은 $2입니다.'],
  [/^([\d,]+) products are compared every 3 hours; drops show up here first\.$/, '상품 $1개를 3시간마다 비교하며, 가격 인하는 여기에 가장 먼저 나옵니다.'],
];

function trOne(t) {
  if (LANG !== 'ko') return I18N.tr.en[t] || null;
  if (KO[t]) return KO[t];
  if (I18N.tr.ko[t]) return I18N.tr.ko[t];
  for (const [re, to] of RULES) if (re.test(t)) return t.replace(re, to);
  return null;
}
function trText(t) {
  const one = trOne(t);
  if (one || LANG !== 'ko') return one;
  // several sentences in one node (calculator verdicts, empty states): translate each
  const parts = t.split(/(?<=\.)\s+(?=[A-Z])/);
  if (parts.length < 2) return null;
  const out = parts.map(p => trOne(p) || p);
  return out.some((o, i) => o !== parts[i]) ? out.join(' ') : null;
}
function trNode(n) {
  const v = n.nodeValue, t = v.trim();
  if (!t || n.parentElement?.closest('script,style,.no-tr')) return;
  const r = trText(t);
  if (r && r !== t) { if (!ORIG.has(n)) ORIG.set(n, v); n.nodeValue = v.replace(t, r); }
}
function trAttrs(el) {
  for (const a of ['placeholder', 'title']) {
    const v = el.getAttribute?.(a);
    if (v) {
      const r = trText(v.trim());
      if (r) { if (!el.hasAttribute('data-o-' + a)) el.setAttribute('data-o-' + a, v); el.setAttribute(a, r); }
    }
  }
}
function trTree(root) {
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let n;
  while ((n = w.nextNode())) trNode(n);
  if (root.querySelectorAll) { trAttrs(root); root.querySelectorAll('[placeholder],[title]').forEach(trAttrs); }
}
function trTitle() { document.title = trText(TITLE0) || TITLE0; }

// switch language in place: put back every original text, let the app redraw dates, translate again
function setLangBtn() {
  const btn = document.getElementById('lang-btn');
  if (!btn) return;
  btn.textContent = LANG === 'ko' ? 'EN' : 'KO';
  btn.title = LANG === 'ko' ? 'English' : '한국어';
  btn.removeAttribute('data-o-title');
}
function setLang(l) {
  try { localStorage.setItem('sq_lang', l); } catch { /* private mode */ }
  LANG = l; LOCALE = l === 'ko' ? 'ko-KR' : 'en-US';
  document.documentElement.lang = l;
  i18nObserver.disconnect();
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let n;
  while ((n = w.nextNode())) if (ORIG.has(n)) { n.nodeValue = ORIG.get(n); ORIG.delete(n); }
  for (const a of ['placeholder', 'title'])
    document.querySelectorAll(`[data-o-${a}]`).forEach(el => { el.setAttribute(a, el.getAttribute('data-o-' + a)); el.removeAttribute('data-o-' + a); });
  setLangBtn();
  if (typeof window.onLangChange === 'function') window.onLangChange();
  trTitle();
  trTree(document.body);
  i18nObserver.observe(document.body, { subtree: true, childList: true, characterData: true });
}

const i18nObserver = new MutationObserver(ms => {
  for (const m of ms) {
    if (m.type === 'characterData') trNode(m.target);
    else m.addedNodes.forEach(n => n.nodeType === 3 ? trNode(n) : n.nodeType === 1 && trTree(n));
  }
});

document.addEventListener('DOMContentLoaded', () => {
  setLangBtn();
  const btn = document.getElementById('lang-btn');
  if (btn) btn.onclick = () => setLang(LANG === 'ko' ? 'en' : 'ko');
  trTitle();
  trTree(document.body);
  i18nObserver.observe(document.body, { subtree: true, childList: true, characterData: true });
  fetch('data/translations.json', { cache: 'no-store' }).then(r => r.ok ? r.json() : null).then(tr => {
    if (!tr) return;
    I18N.tr = { ko: tr.ko || {}, en: tr.en || {} };
    trTree(document.body);
  }).catch(() => { /* headlines stay in their own language */ });
});
