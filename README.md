# مبادر

منصة متطوعين مبنية بـNext.js App Router وFirebase وTailwind CSS وLucide React.

## التشغيل المحلي

```powershell
npm install
npm run dev
```

يفتح المشروع على `http://localhost:3000`.

بدون Firebase يعمل الموقع في وضع تجريبي باستخدام التخزين المحلي، ويمكن إنشاء حساب تجريبي وإكمال ملفه واختبار الفرص ولوحة الأدمن.

## إعداد Firebase

1. أنشئ مشروع Firebase وفعّل Authentication بالطريقة Email/Password.
2. فعّل Cloud Firestore وFirebase Storage.
3. انسخ `.env.example` إلى `.env.local`.
4. ضع قيم مشروع Firebase، عنوان النشر، وبريد الأدمن مفصولاً بفواصل.

```text
NEXT_PUBLIC_FIREBASE_API_KEY=
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=
NEXT_PUBLIC_FIREBASE_PROJECT_ID=
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=
NEXT_PUBLIC_FIREBASE_APP_ID=
NEXT_PUBLIC_ADMIN_EMAILS=
NEXT_PUBLIC_SITE_URL=https://your-domain.com
```

شغّل قواعد الأمان:

```powershell
npm install -g firebase-tools
firebase login
firebase deploy --only firestore:rules,storage
```

لمنع صلاحيات الأدمن من الاعتماد على عنوان البريد وحده، عيّن Custom Claim باسم `admin` بقيمة `true` لحساب الأدمن عبر Firebase Admin SDK أو Cloud Function.

## الإنتاج

```powershell
npm run build
npm start
```

