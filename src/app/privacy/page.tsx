import type { Metadata } from "next";

export const metadata: Metadata = { title: "Privacy policy" };

export default function PrivacyPage() {
  return <main><section className="page-intro"><div className="container"><span className="eyebrow">YOUR INFORMATION</span><h1>Privacy <em>policy</em></h1><p>How Rent Rooms Dehradun handles information submitted through this website.</p></div></section>
    <section className="page-section container page-content"><h2>Information we collect</h2><p>Names, mobile numbers, room listing details and renter requirements are collected when you submit the forms on this website. Saved room IDs are stored locally in your browser and are not linked to an account.</p><h2>Private listing information</h2><p>Owner names, owner mobile numbers and exact addresses are for broker and administrator use. They are never included in public listing pages. Pending and cancelled listing images are served only to authorized administrators through this website.</p><h2>How information is used</h2><p>We use the details you submit to review room listings, respond to requirements and contact you about the service. When you choose to continue to WhatsApp, your device opens a message addressed to Rent Rooms Dehradun.</p><h2>Data storage and security</h2><p>Submitted information is stored in the application database. Private administrator tools use access controls and secure cookies. Existing account records, if any, are not automatically deleted by the removal of customer sign-in features. No internet service can guarantee absolute security.</p><h2>Your choices</h2><p>For questions about information you submitted or existing account records, contact the broker using the details on our Contact page.</p></section>
  </main>;
}
