import Link from "next/link";

export const metadata = {
  title: "تواصل معنا",
  description: "تواصل مع فريق منصة Rise & Lead.",
};

export default function ContactPage() {
  return (
    <main className="policy-page">
      <article>
        <h1>تواصل معنا</h1>
        <p>للاستفسارات والدعم بخصوص الأنشطة والمنصة، يرجى إرسال طلبك عبر البريد التالي.</p>
        <a className="contact-link" href="mailto:support@rise-lead.dz">support@rise-lead.dz</a>
        <Link className="policy-home" href="/">العودة إلى الصفحة الرئيسية</Link>
      </article>
    </main>
  );
}
