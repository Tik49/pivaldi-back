export const folderPublicName = 'public/'
export const domainForImg = 'https://pivaldi.ru/'

/** WooCommerce product_cat term_id in pivaldi_mysql */
export const wooTermIds = {
    main: 116,  // Спец блюда → /menu/main
    stock: 69,  // Акции → /menu/stock/*
}

/** PIVALDI CITY menu source; idOffset keeps its category ids apart from pivaldi.ru ones */
export const cityMenu = {
    siteUrl: 'https://pivaldi.city',
    idOffset: 1_000_000,
    barCategoryId: 89,
    stockCategoryId: 108,
    barLayoutId: 14883,
} as const

/** WP front page: https://pivaldi.ru/ (Главная) */
export const wooHomePageId = 7651

/** WP page: https://pivaldi.ru/3d-tur-adresa-kontakty/ */
export const wooContactsPageId = 17463

/** WP page: https://pivaldi.ru/bronirovanie/ */
export const wooBookingPageId = 17447

/** WP cms_block IDs for https://pivaldi.ru/afisha/ by Nest restaurantId */
export const wooAfficheBlockIds: Record<number, number> = {
    1: 18785, // Юрлово
    2: 18794, // Одинцово
    3: 18799, // Зеленоград
    4: 18801, // Мытищи
}

/** Logos from https://pivaldi.ru/pivaldi-dostavka/ (Elementor / media library) */
export const wooDeliveryLogos = {
    yandex: 'https://pivaldi.ru/wp-content/uploads/2026/01/yandeks-eda-copy.jpg',
    deliveryClub: 'https://pivaldi.ru/wp-content/uploads/2026/01/delivery-club.jpg',
    kuper: 'https://pivaldi.ru/wp-content/uploads/2026/01/kuper.jpg',
} as const

/** Gallery from https://pivaldi.ru/franshiza/ (Elementor page 10661), index = order-1 */
export const wooFranchisePhotos = [
    'https://pivaldi.ru/wp-content/uploads/2026/06/franchiza_Page_1.jpg',
    'https://pivaldi.ru/wp-content/uploads/2026/06/franchiza_Page_2.jpg',
    'https://pivaldi.ru/wp-content/uploads/2026/06/franchiza_Page_3.jpg',
    'https://pivaldi.ru/wp-content/uploads/2026/06/franchiza_Page_4.jpg',
    'https://pivaldi.ru/wp-content/uploads/2026/06/franchiza_Page_5.jpg',
    'https://pivaldi.ru/wp-content/uploads/2026/06/franchiza_Page_6.jpg',
] as const
