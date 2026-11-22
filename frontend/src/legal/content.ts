import type { Language } from '../i18n'

export type LegalDocumentId = 'privacy' | 'terms'

export type LegalSection = { heading: string; paragraphs: string[]; items?: string[] }

export type LegalDocument = { title: string; intro: string; sections: LegalSection[] }

type LegalCatalog = {
  labels: {
    privacy: string
    terms: string
    back: string
    lastUpdated: string
    contents: string
    agreement: string
    agreementAnd: string
  }
  privacy: LegalDocument
  terms: LegalDocument
}

export const LEGAL_LAST_UPDATED = '2026-11-18'

const en: LegalCatalog = {
  labels: {
    privacy: 'Privacy Policy',
    terms: 'Terms of Service',
    back: 'Back',
    lastUpdated: 'Last updated',
    contents: 'On this page',
    agreement: 'By creating an account you agree to the',
    agreementAnd: 'and the',
  },
  privacy: {
    title: 'Privacy Policy',
    intro:
      'Rent Right is a student project built for the 42 curriculum. This policy explains which personal data the platform stores, why it stores it, how long it keeps it and how you can export or delete it.',
    sections: [
      {
        heading: 'Who is responsible',
        paragraphs: [
          'The Rent Right team (the students listed in the project README) operates this platform and is responsible for the data it processes. Contact the team through the project repository for any privacy question.',
        ],
      },
      {
        heading: 'Data we collect',
        paragraphs: ['We only store what the platform needs to work:'],
        items: [
          'Account data: your name, email address, role (guest, host, moderator or admin) and, if you choose, a profile picture URL.',
          'Your password, stored only as a salted BCrypt hash. We never store or see it in plain text.',
          'If you sign in with Google: your Google account email, name and identifier, as shared by Google.',
          'Listings you publish as a host: descriptions, prices, address, photos and availability.',
          'Bookings, their status history, reviews you write, chat messages and notifications.',
          'Technical logs (time, request path, status code and IP address) used for security and troubleshooting.',
        ],
      },
      {
        heading: 'Why we use it',
        paragraphs: [
          'Your data is used to run your account, show listings, process bookings between guests and hosts, deliver chat messages and notifications, moderate content, send password-reset and account-deletion emails, and keep the service secure. We do not sell your data, show advertising or build marketing profiles.',
        ],
      },
      {
        heading: 'Cookies and local storage',
        paragraphs: [
          'We use one essential, HttpOnly cookie that holds your refresh token so you stay signed in. Your browser also keeps your access token for the current session and your preferences (language, theme, saved stays and cached map lookups). We use no tracking or advertising cookies.',
        ],
      },
      {
        heading: 'Third-party services',
        paragraphs: [
          'Google sign-in is used only when you choose it. Maps and address lookups load data from OpenStreetMap, which receives your IP address when the map is displayed. Emails are sent through the mail provider configured by the operators.',
        ],
      },
      {
        heading: 'How long we keep data',
        paragraphs: [
          'Account data is kept until you delete your account. Application logs are kept for 7 days and database backups for 7 days, after which they are deleted automatically. Password-reset and deletion links expire after a short time.',
        ],
      },
      {
        heading: 'Your rights',
        paragraphs: [
          'Under the GDPR you can access, correct, export and delete your data. From your profile page you can download a copy of all your data across every service, and request the deletion of your account. Deletion is confirmed by email and then removes your data from every service.',
        ],
      },
      {
        heading: 'Security',
        paragraphs: [
          'All traffic is encrypted with HTTPS. Passwords are hashed and salted, access tokens are short-lived, services authenticate each other with a shared secret, and secrets are kept out of the source code.',
        ],
      },
      {
        heading: 'Changes to this policy',
        paragraphs: [
          'If this policy changes, the date at the top of this page is updated. Significant changes will be announced in the application.',
        ],
      },
    ],
  },
  terms: {
    title: 'Terms of Service',
    intro:
      'These terms govern your use of Rent Right, a property rental platform built as a 42 student project. By creating an account or using the platform you accept them.',
    sections: [
      {
        heading: 'The service',
        paragraphs: [
          'Rent Right lets hosts publish rental listings and guests search, book and message hosts. It is an educational project: no real payment is processed, and the team does not take part in agreements between guests and hosts.',
        ],
      },
      {
        heading: 'Your account',
        paragraphs: [
          'You must give accurate information, keep your password confidential and are responsible for activity on your account. One person may not impersonate another or create accounts to bypass a suspension.',
        ],
      },
      {
        heading: 'Hosts',
        paragraphs: ['If you publish a listing, you confirm that:'],
        items: [
          'you have the right to rent the property and to publish its photos;',
          'the description, price, location and availability are accurate and kept up to date;',
          'you answer booking requests in good faith and honour bookings you accept.',
        ],
      },
      {
        heading: 'Guests',
        paragraphs: [
          'Booking requests are binding once the host accepts them. Respect the property, the host and the house rules described in the listing. Reviews must reflect a real stay.',
        ],
      },
      {
        heading: 'Acceptable use',
        paragraphs: ['You must not:'],
        items: [
          'post illegal, hateful, misleading or sexually explicit content;',
          'harass, threaten or spam other users in chat or reviews;',
          'attempt to access other accounts, attack the service or bypass its security;',
          'scrape the platform or use it for unsolicited advertising.',
        ],
      },
      {
        heading: 'Moderation',
        paragraphs: [
          'New listings are reviewed by moderators before they are published. Moderators and administrators may decline or take down listings and suspend or remove accounts that break these terms.',
        ],
      },
      {
        heading: 'Your content',
        paragraphs: [
          'You keep ownership of the listings, photos, reviews and messages you post. You allow Rent Right to store and display them for the purpose of running the platform. You can delete them, or your whole account, at any time.',
        ],
      },
      {
        heading: 'Liability',
        paragraphs: [
          'The platform is provided "as is" for educational purposes, without any guarantee of availability. The team is not responsible for the condition of properties or for disputes between guests and hosts.',
        ],
      },
      {
        heading: 'Privacy and changes',
        paragraphs: [
          'Our Privacy Policy explains how your data is handled. We may update these terms; the date at the top of this page shows the latest version, and continuing to use the platform means you accept it.',
        ],
      },
    ],
  },
}

const fr: LegalCatalog = {
  labels: {
    privacy: 'Politique de confidentialité',
    terms: "Conditions d'utilisation",
    back: 'Retour',
    lastUpdated: 'Dernière mise à jour',
    contents: 'Sur cette page',
    agreement: 'En créant un compte, vous acceptez les',
    agreementAnd: 'et la',
  },
  privacy: {
    title: 'Politique de confidentialité',
    intro:
      "Rent Right est un projet étudiant réalisé dans le cadre du cursus 42. Cette politique explique quelles données personnelles la plateforme conserve, pourquoi, pendant combien de temps, et comment vous pouvez les exporter ou les supprimer.",
    sections: [
      {
        heading: 'Responsable du traitement',
        paragraphs: [
          "L'équipe Rent Right (les étudiants listés dans le README du projet) exploite cette plateforme et est responsable des données qu'elle traite. Contactez l'équipe via le dépôt du projet pour toute question.",
        ],
      },
      {
        heading: 'Données collectées',
        paragraphs: ['Nous ne conservons que ce dont la plateforme a besoin :'],
        items: [
          "Données de compte : nom, adresse e-mail, rôle (voyageur, hôte, modérateur ou administrateur) et, si vous le souhaitez, l'URL d'une photo de profil.",
          'Votre mot de passe, uniquement sous forme de hachage BCrypt salé. Nous ne le stockons ni ne le voyons jamais en clair.',
          'Si vous vous connectez avec Google : e-mail, nom et identifiant de votre compte Google, tels que transmis par Google.',
          'Les annonces publiées en tant qu’hôte : descriptions, prix, adresse, photos et disponibilités.',
          'Les réservations et leur historique, vos avis, vos messages et vos notifications.',
          'Des journaux techniques (heure, chemin, code de réponse et adresse IP) pour la sécurité et le diagnostic.',
        ],
      },
      {
        heading: 'Finalités',
        paragraphs: [
          "Vos données servent à gérer votre compte, afficher les annonces, traiter les réservations, acheminer messages et notifications, modérer le contenu, envoyer les e-mails de réinitialisation et de suppression, et sécuriser le service. Nous ne vendons pas vos données, n'affichons aucune publicité et ne réalisons aucun profilage marketing.",
        ],
      },
      {
        heading: 'Cookies et stockage local',
        paragraphs: [
          "Nous utilisons un seul cookie essentiel HttpOnly contenant votre jeton de rafraîchissement pour rester connecté. Votre navigateur conserve aussi le jeton d'accès de la session et vos préférences (langue, thème, logements enregistrés, recherches de carte en cache). Aucun cookie de suivi ou publicitaire.",
        ],
      },
      {
        heading: 'Services tiers',
        paragraphs: [
          "La connexion Google n'est utilisée que si vous la choisissez. Les cartes et la recherche d'adresses utilisent OpenStreetMap, qui reçoit votre adresse IP à l'affichage de la carte. Les e-mails passent par le fournisseur configuré par les exploitants.",
        ],
      },
      {
        heading: 'Durée de conservation',
        paragraphs: [
          "Les données de compte sont conservées jusqu'à la suppression du compte. Les journaux sont gardés 7 jours et les sauvegardes 7 jours, puis supprimés automatiquement. Les liens de réinitialisation et de suppression expirent rapidement.",
        ],
      },
      {
        heading: 'Vos droits',
        paragraphs: [
          "Conformément au RGPD, vous pouvez accéder à vos données, les rectifier, les exporter et les supprimer. Depuis votre profil, vous pouvez télécharger une copie de toutes vos données et demander la suppression de votre compte, confirmée par e-mail puis appliquée à tous les services.",
        ],
      },
      {
        heading: 'Sécurité',
        paragraphs: [
          "Tout le trafic est chiffré en HTTPS. Les mots de passe sont hachés et salés, les jetons d'accès ont une durée de vie courte, les services s'authentifient entre eux par un secret partagé et aucun secret n'est stocké dans le code source.",
        ],
      },
      {
        heading: 'Modifications',
        paragraphs: [
          "En cas de modification, la date en haut de cette page est mise à jour. Les changements importants seront annoncés dans l'application.",
        ],
      },
    ],
  },
  terms: {
    title: "Conditions d'utilisation",
    intro:
      "Ces conditions encadrent l'utilisation de Rent Right, une plateforme de location réalisée comme projet étudiant 42. En créant un compte ou en utilisant la plateforme, vous les acceptez.",
    sections: [
      {
        heading: 'Le service',
        paragraphs: [
          "Rent Right permet aux hôtes de publier des annonces et aux voyageurs de rechercher, réserver et contacter les hôtes. C'est un projet pédagogique : aucun paiement réel n'est traité et l'équipe n'est pas partie aux accords entre voyageurs et hôtes.",
        ],
      },
      {
        heading: 'Votre compte',
        paragraphs: [
          "Vous devez fournir des informations exactes, garder votre mot de passe confidentiel et vous êtes responsable de l'activité de votre compte. Usurper l'identité d'autrui ou créer des comptes pour contourner une suspension est interdit.",
        ],
      },
      {
        heading: 'Hôtes',
        paragraphs: ['En publiant une annonce, vous confirmez que :'],
        items: [
          'vous avez le droit de louer le bien et de publier ses photos ;',
          "la description, le prix, l'emplacement et les disponibilités sont exacts et à jour ;",
          'vous répondez de bonne foi aux demandes et honorez les réservations acceptées.',
        ],
      },
      {
        heading: 'Voyageurs',
        paragraphs: [
          "Une demande de réservation engage dès son acceptation par l'hôte. Respectez le logement, l'hôte et le règlement indiqué dans l'annonce. Les avis doivent refléter un séjour réel.",
        ],
      },
      {
        heading: 'Utilisation acceptable',
        paragraphs: ['Il est interdit de :'],
        items: [
          'publier un contenu illégal, haineux, trompeur ou sexuellement explicite ;',
          'harceler, menacer ou spammer les autres utilisateurs ;',
          "tenter d'accéder à d'autres comptes, d'attaquer le service ou de contourner sa sécurité ;",
          'aspirer la plateforme ou l’utiliser pour de la publicité non sollicitée.',
        ],
      },
      {
        heading: 'Modération',
        paragraphs: [
          'Les nouvelles annonces sont vérifiées par des modérateurs avant publication. Modérateurs et administrateurs peuvent refuser ou retirer des annonces et suspendre ou supprimer les comptes qui enfreignent ces conditions.',
        ],
      },
      {
        heading: 'Votre contenu',
        paragraphs: [
          "Vous restez propriétaire de vos annonces, photos, avis et messages. Vous autorisez Rent Right à les stocker et les afficher pour faire fonctionner la plateforme. Vous pouvez les supprimer, ou supprimer votre compte, à tout moment.",
        ],
      },
      {
        heading: 'Responsabilité',
        paragraphs: [
          "La plateforme est fournie « en l'état » à des fins pédagogiques, sans garantie de disponibilité. L'équipe n'est pas responsable de l'état des logements ni des litiges entre voyageurs et hôtes.",
        ],
      },
      {
        heading: 'Confidentialité et modifications',
        paragraphs: [
          'Notre politique de confidentialité explique le traitement de vos données. Ces conditions peuvent évoluer ; la date en haut de page indique la dernière version et continuer à utiliser la plateforme vaut acceptation.',
        ],
      },
    ],
  },
}

const ar: LegalCatalog = {
  labels: {
    privacy: 'سياسة الخصوصية',
    terms: 'شروط الخدمة',
    back: 'رجوع',
    lastUpdated: 'آخر تحديث',
    contents: 'في هذه الصفحة',
    agreement: 'بإنشاء حساب فإنك توافق على',
    agreementAnd: 'و',
  },
  privacy: {
    title: 'سياسة الخصوصية',
    intro:
      'Rent Right مشروع طلابي أُنجز ضمن منهج 42. توضح هذه السياسة البيانات الشخصية التي تحتفظ بها المنصة، وسبب ذلك، ومدة الاحتفاظ بها، وكيف يمكنك تصديرها أو حذفها.',
    sections: [
      {
        heading: 'الجهة المسؤولة',
        paragraphs: [
          'يدير فريق Rent Right (الطلاب المذكورون في ملف README للمشروع) هذه المنصة وهو المسؤول عن البيانات التي تعالجها. تواصل مع الفريق عبر مستودع المشروع لأي سؤال يتعلق بالخصوصية.',
        ],
      },
      {
        heading: 'البيانات التي نجمعها',
        paragraphs: ['لا نحتفظ إلا بما تحتاجه المنصة لتعمل:'],
        items: [
          'بيانات الحساب: الاسم والبريد الإلكتروني والدور (ضيف أو مضيف أو مشرف أو مدير)، ورابط صورة الملف الشخصي إن أردت.',
          'كلمة المرور، وتُحفظ فقط كقيمة مجزأة بخوارزمية BCrypt مع ملح. لا نخزنها ولا نراها أبدًا كنص واضح.',
          'عند تسجيل الدخول عبر Google: البريد الإلكتروني والاسم ومعرّف حسابك كما ترسلها Google.',
          'الإعلانات التي تنشرها كمضيف: الوصف والسعر والعنوان والصور والتوفر.',
          'الحجوزات وسجل حالاتها، والتقييمات التي تكتبها، ورسائل الدردشة والإشعارات.',
          'سجلات تقنية (الوقت والمسار ورمز الاستجابة وعنوان IP) لأغراض الأمان وتشخيص الأعطال.',
        ],
      },
      {
        heading: 'لماذا نستخدمها',
        paragraphs: [
          'تُستخدم بياناتك لإدارة حسابك وعرض الإعلانات ومعالجة الحجوزات وإيصال الرسائل والإشعارات والإشراف على المحتوى وإرسال رسائل إعادة تعيين كلمة المرور وحذف الحساب وتأمين الخدمة. لا نبيع بياناتك ولا نعرض إعلانات ولا ننشئ ملفات تسويقية.',
        ],
      },
      {
        heading: 'ملفات تعريف الارتباط والتخزين المحلي',
        paragraphs: [
          'نستخدم ملف تعريف ارتباط أساسيًا واحدًا من نوع HttpOnly يحمل رمز التحديث لإبقائك متصلًا. يحتفظ متصفحك أيضًا برمز الوصول للجلسة الحالية وبتفضيلاتك (اللغة والمظهر والإقامات المحفوظة ونتائج الخريطة المخزنة). لا نستخدم ملفات تتبع أو إعلانات.',
        ],
      },
      {
        heading: 'خدمات خارجية',
        paragraphs: [
          'لا يُستخدم تسجيل الدخول عبر Google إلا إذا اخترته. تُحمَّل الخرائط والبحث عن العناوين من OpenStreetMap الذي يتلقى عنوان IP الخاص بك عند عرض الخريطة. تُرسل الرسائل الإلكترونية عبر مزود البريد الذي يضبطه المشغلون.',
        ],
      },
      {
        heading: 'مدة الاحتفاظ',
        paragraphs: [
          'تُحفظ بيانات الحساب حتى تحذف حسابك. تُحفظ السجلات 7 أيام والنسخ الاحتياطية 7 أيام ثم تُحذف تلقائيًا. تنتهي صلاحية روابط إعادة التعيين والحذف بعد مدة قصيرة.',
        ],
      },
      {
        heading: 'حقوقك',
        paragraphs: [
          'وفقًا للائحة العامة لحماية البيانات (GDPR) يمكنك الاطلاع على بياناتك وتصحيحها وتصديرها وحذفها. من صفحة ملفك الشخصي يمكنك تنزيل نسخة من كل بياناتك وطلب حذف حسابك، ويُؤكَّد الحذف عبر البريد الإلكتروني ثم يُطبَّق على كل الخدمات.',
        ],
      },
      {
        heading: 'الأمان',
        paragraphs: [
          'كل الاتصالات مشفرة عبر HTTPS. كلمات المرور مجزأة مع ملح، ورموز الوصول قصيرة العمر، وتتحقق الخدمات من بعضها بسر مشترك، ولا تُحفظ أي أسرار في الشيفرة المصدرية.',
        ],
      },
      {
        heading: 'التغييرات على هذه السياسة',
        paragraphs: ['عند تعديل هذه السياسة يُحدَّث التاريخ في أعلى الصفحة، وسيُعلَن عن التغييرات المهمة داخل التطبيق.'],
      },
    ],
  },
  terms: {
    title: 'شروط الخدمة',
    intro:
      'تنظم هذه الشروط استخدامك لـ Rent Right، منصة تأجير عقارات أُنجزت كمشروع طلابي في 42. بإنشاء حساب أو باستخدام المنصة فإنك تقبلها.',
    sections: [
      {
        heading: 'الخدمة',
        paragraphs: [
          'تتيح Rent Right للمضيفين نشر إعلانات الإيجار وللضيوف البحث والحجز ومراسلة المضيفين. إنه مشروع تعليمي: لا تتم معالجة أي دفع حقيقي، والفريق ليس طرفًا في الاتفاقات بين الضيوف والمضيفين.',
        ],
      },
      {
        heading: 'حسابك',
        paragraphs: [
          'يجب أن تقدم معلومات صحيحة وأن تحافظ على سرية كلمة المرور، وأنت مسؤول عن النشاط في حسابك. يُمنع انتحال شخصية الآخرين أو إنشاء حسابات للتحايل على الإيقاف.',
        ],
      },
      {
        heading: 'المضيفون',
        paragraphs: ['عند نشر إعلان فإنك تؤكد أن:'],
        items: [
          'لديك الحق في تأجير العقار ونشر صوره؛',
          'الوصف والسعر والموقع والتوفر صحيحة ومحدثة؛',
          'ترد على طلبات الحجز بحسن نية وتلتزم بالحجوزات التي تقبلها.',
        ],
      },
      {
        heading: 'الضيوف',
        paragraphs: [
          'يصبح طلب الحجز ملزمًا بمجرد قبول المضيف له. احترم العقار والمضيف والقواعد المذكورة في الإعلان. يجب أن تعكس التقييمات إقامة حقيقية.',
        ],
      },
      {
        heading: 'الاستخدام المقبول',
        paragraphs: ['لا يجوز لك:'],
        items: [
          'نشر محتوى غير قانوني أو يحض على الكراهية أو مضلل أو فاضح؛',
          'مضايقة المستخدمين الآخرين أو تهديدهم أو إرسال رسائل مزعجة إليهم؛',
          'محاولة الوصول إلى حسابات أخرى أو مهاجمة الخدمة أو تجاوز حمايتها؛',
          'استخراج بيانات المنصة آليًا أو استخدامها لإعلانات غير مرغوب فيها.',
        ],
      },
      {
        heading: 'الإشراف',
        paragraphs: [
          'يراجع المشرفون الإعلانات الجديدة قبل نشرها. يمكن للمشرفين والمديرين رفض الإعلانات أو إزالتها وإيقاف الحسابات المخالفة لهذه الشروط أو حذفها.',
        ],
      },
      {
        heading: 'محتواك',
        paragraphs: [
          'تبقى مالكًا لإعلاناتك وصورك وتقييماتك ورسائلك، وتسمح لـ Rent Right بتخزينها وعرضها لتشغيل المنصة. يمكنك حذفها أو حذف حسابك بالكامل في أي وقت.',
        ],
      },
      {
        heading: 'المسؤولية',
        paragraphs: [
          'تُقدَّم المنصة "كما هي" لأغراض تعليمية دون أي ضمان للتوفر. الفريق غير مسؤول عن حالة العقارات أو عن النزاعات بين الضيوف والمضيفين.',
        ],
      },
      {
        heading: 'الخصوصية والتغييرات',
        paragraphs: [
          'توضح سياسة الخصوصية كيفية التعامل مع بياناتك. قد نحدّث هذه الشروط؛ يشير التاريخ أعلى الصفحة إلى أحدث نسخة، ومواصلة استخدام المنصة تعني قبولها.',
        ],
      },
    ],
  },
}

export const LEGAL_CONTENT: Record<Language, LegalCatalog> = { en, fr, ar }
