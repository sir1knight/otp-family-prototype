/* =========================================================
   ОТП Семья — Предзаданные мок-данные и начальное состояние
   Все суммы и имена условны (продуктовый концепт).
   ========================================================= */

window.OTP_DATA = (() => {
  const CATEGORY_CATALOG = [
    { id: 'gas', name: 'АЗС', rate: 5, partner: false, icon: '⛽' },
    { id: 'taxi', name: 'Такси', rate: 5, partner: false, icon: '🚕' },
    { id: 'fastfood', name: 'Фастфуд', rate: 5, partner: true, icon: '🍔' },
    { id: 'cinema', name: 'Кино', rate: 7, partner: true, icon: '🎬' },
    { id: 'travel', name: 'Путешествия', rate: 5, partner: false, icon: '✈️' },
    { id: 'beauty', name: 'Красота', rate: 5, partner: true, icon: '✨' },
    { id: 'flowers', name: 'Цветы', rate: 7, partner: true, icon: '💐' },
    { id: 'books', name: 'Книги и хобби', rate: 5, partner: false, icon: '📚' },
    { id: 'sport', name: 'Спорттовары', rate: 5, partner: false, icon: '🏃' },
    { id: 'restaurants', name: 'Рестораны', rate: 5, partner: true, icon: '🍽️' }
  ];

  const PHONEBOOK_CONTACTS = [
    { id: 'c1', name: 'Дмитрий К.', relation: 'Брат', phone: '+7 (916) 412-08-34', isClient: false, role: 'partner', avatar: 'Д', color: '#7B42F6' },
    { id: 'c2', name: 'Сергей Петрович', relation: 'Папа', phone: '+7 (903) 745-19-20', isClient: false, role: 'senior', avatar: 'С', color: '#FF7D32' },
    { id: 'c3', name: 'София', relation: 'Дочь, 9 лет', phone: '+7 (925) 310-44-12', isClient: false, role: 'child', avatar: 'С', color: '#22C55E' },
    { id: 'c4', name: 'Нина Ивановна', relation: 'Бабушка', phone: '+7 (910) 882-51-09', isClient: true, role: 'senior', avatar: 'Н', color: '#9E6FC3' }
  ];

  const INCOMING_SBP_POOL = [
    { name: 'Марина П.', bank: 'Сбер', amount: 800, time: 'Только что' },
    { name: 'Дмитрий К.', bank: 'Т-Банк', amount: 800, time: 'Только что' },
    { name: 'Ольга В.', bank: 'ВТБ', amount: 800, time: 'Только что' },
    { name: 'Алексей Н.', bank: 'Альфа', amount: 800, time: 'Только что' },
    { name: 'Татьяна С.', bank: 'Сбер', amount: 800, time: 'Только что' },
    { name: 'Игорь М.', bank: 'ОТП', amount: 800, time: 'Только что' },
    { name: 'Светлана Р.', bank: 'ВТБ', amount: 800, time: 'Только что' }
  ];

  function createInitialState() {
    return {
      // Навигация и демо-режим
      role: 'guardian', // 'guardian' | 'child' | 'senior'
      horizon: '2026',  // '2026' | '2031'
      screen: 'S-01',   // 'S-01' .. 'S-08'
      activeTab: 'family',
      demoSheetOpen: false,

      // Участники семьи (S-01)
      members: [
        {
          id: 'spouse',
          name: 'Супруга',
          subtitle: 'Пул кэшбэка активен',
          avatar: 'С',
          avatarBg: '#7B42F6',
          avatarColor: '#FFFFFF',
          targetScreen: 'S-02',
          badge: '5%'
        },
        {
          id: 'son',
          name: 'Сын, 12 лет',
          subtitle: 'Баланс 2 450 ₽',
          avatar: 'А',
          avatarBg: '#C1FF05',
          avatarColor: '#0D0E10',
          targetScreen: 'S-06',
          badge: null
        },
        {
          id: 'mom',
          name: 'Мама, 68 лет',
          subtitle: 'Под защитой ✓',
          avatar: 'М',
          avatarBg: '#FF7D32',
          avatarColor: '#FFFFFF',
          targetScreen: 'S-04',
          badge: '🛡️'
        }
      ],

      // S-02: Пул кэшбэка
      cashback: {
        monthlyEarned: 4350,
        monthlyCap: 5000,
        familySpend: 68400,
        freeThreshold: 30000,
        mgmInvited: false,
        mgmBonus: 0,
        groups: [
          {
            ownerId: 'me',
            owner: 'Я',
            editable: true,
            categories: [
              { id: 'gas', name: 'АЗС', rate: 5, partner: false, icon: '⛽' },
              { id: 'taxi', name: 'Такси', rate: 5, partner: false, icon: '🚕' },
              { id: 'fastfood', name: 'Фастфуд', rate: 5, partner: true, icon: '🍔' }
            ]
          },
          {
            ownerId: 'spouse',
            owner: 'Супруга',
            editable: false,
            categories: [
              { id: 'super', name: 'Супермаркеты', rate: 5, partner: false, icon: '🛒' },
              { id: 'kids', name: 'Детские товары', rate: 5, partner: false, icon: '🧸' },
              { id: 'clothes', name: 'Одежда', rate: 5, partner: true, icon: '🧥' }
            ]
          },
          {
            ownerId: 'mom',
            owner: 'Мама',
            editable: false,
            categories: [
              { id: 'pharma', name: 'Аптеки', rate: 5, partner: false, icon: '💊' },
              { id: 'jkh', name: 'ЖКХ', rate: 3, partner: false, icon: '🏠' },
              { id: 'home', name: 'Дом', rate: 5, partner: false, icon: '🛋️' }
            ]
          }
        ]
      },

      // S-03: Честные сборы (без 115-ФЗ)
      collection: {
        title: 'Подарок учителю 3Б',
        collected: 14400,
        target: 20000,
        paidCount: 18,
        totalCount: 25,
        perPerson: 800,
        receiptAttached: false,
        filter: 'all', // 'all' | 'paid' | 'unpaid'
        sbpCursor: 0,
        participants: [
          { id: 'p1', name: 'Елена М.', paid: true, amount: 800, bank: 'Сбер', via: 'СБП', time: 'Сегодня, 11:42' },
          { id: 'p2', name: 'Андрей К.', paid: true, amount: 800, bank: 'Т-Банк', via: 'СБП', time: 'Сегодня, 10:15' },
          { id: 'p3', name: 'Ирина В.', paid: true, amount: 800, bank: 'ВТБ', via: 'СБП', time: 'Вчера, 21:08' },
          { id: 'p4', name: 'Максим Л.', paid: true, amount: 800, bank: 'ОТП', via: 'Внутри банка', time: 'Вчера, 19:30' },
          { id: 'p5', name: 'Наталья Д.', paid: true, amount: 800, bank: 'Сбер', via: 'СБП', time: 'Вчера, 18:04' },
          { id: 'p6', name: 'Марина П.', paid: false, amount: 800, bank: null, via: null, time: 'Ожидается' },
          { id: 'p7', name: 'Дмитрий К.', paid: false, amount: 800, bank: null, via: null, time: 'Ожидается' },
          { id: 'p8', name: 'Ольга В.', paid: false, amount: 800, bank: null, via: null, time: 'Ожидается' }
        ]
      },

      // S-04 & S-05: Семейный щит / Мама 65+
      shield: {
        active: true,
        threshold: 10000,
        controls: {
          newRecipients: true,
          earlyDepositClose: true,
          loanApplications: true
        },
        attackState: 'idle', // 'idle' | 'alert' | 'blocked' | 'confirmed'
        momBalance: 46200,
        momUtilityPaid: false,
        momHelpRequested: false
      },

      // S-06: Детский контур и «Умная ставка»
      child: {
        name: 'Сын, 12 лет',
        balance: 2450,
        goalName: 'Велосипед мечты',
        goalSaved: 8500,
        goalTarget: 15000,
        weeklyPlan: 500,     // 300 | 500 | 1000
        baseRate: 10,        // 10% от банка
        parentBonus: 20,     // 10 | 20 | 30
        grandmaConnected: false,
        limits: {
          games: 300,
          online: 500
        },
        task: {
          title: 'Убрать в комнате',
          reward: 300,
          status: 'pending' // 'pending' | 'submitted' | 'paid'
        }
      },

      // S-07: Антистресс-радар (Safe-to-Spend)
      radar: {
        daysToSalary: 11,
        cardBalance: 70900,
        safeToSpend: 28400,
        totalBills: 42500,
        bills: [
          { id: 'b1', name: 'Ипотека', source: 'БКИ · 15 дек', amount: 25000, reserved: false, icon: '🏡' },
          { id: 'b2', name: 'ЖКХ', source: 'Автопоиск · 18 дек', amount: 9500, reserved: false, icon: '💡' },
          { id: 'b3', name: 'Секция сына', source: 'Регулярный · 14 дек', amount: 5000, reserved: false, icon: '⚽' },
          { id: 'b4', name: 'Связь и интернет', source: 'Регулярный · 20 дек', amount: 3000, reserved: false, icon: '📶' }
        ]
      },

      // S-08: ОТП Семейный Автопилот (2031)
      autopilot: {
        banks: [
          { id: 'otp', name: 'ОТП Банк', role: 'Основной', balance: '70 900 ₽', accent: '#C1FF05', textDark: true },
          { id: 'sber', name: 'Сбер', role: 'Зарплата супруги', balance: '182 400 ₽', accent: '#21A038', textDark: false },
          { id: 'vtb', name: 'ВТБ', role: 'Ипотека', balance: '25 000 ₽/мес', accent: '#0062FF', textDark: false },
          { id: 'alfa', name: 'Альфа', role: 'Резерв', balance: '95 000 ₽', accent: '#EF3124', textDark: false }
        ],
        privacy: {
          jkh: true,
          groceries: true,
          kids: true,
          personal: false
        },
        actions: {
          sweep: false,
          subs: false,
          tax: false
        }
      }
    };
  }

  return {
    CATEGORY_CATALOG,
    PHONEBOOK_CONTACTS,
    INCOMING_SBP_POOL,
    createInitialState
  };
})();
