# Desktop Pet newsletter: Kit

New signups use the Kit inline form on the homepage, with a fallback to the hosted form. The form ID is `88425e321b`. The sender is Desktop Pet <support@desktoppet.app>. Double opt-in is enabled; auto-confirm and Creator Network recommendations are disabled.

- Manage the embed in Kit under Audience growth → Landing pages & forms → Desktop Pet App Newsletter.
- Set the confirmation redirect to https://desktoppet.app/newsletter/success/ only after verifying that page is live.
- Preserve the existing domain authentication and mailing address/footer. Test with a fresh address you control and verify the confirmation in Kit.
- Keep the previous MailerLite data until migration has been verified. Import only active, permissioned, confirmed newsletter subscribers; exclude unsubscribed, unconfirmed, bounced and complaint contacts. Preserve consent and suppression records privately. Kit imports can confirm contacts without an opt-in email; never import an unpermissioned list.
- Reconcile late signups and unsubscribes from MailerLite before the first broadcast. Do not automatically send a campaign after importing.
- Before V2 goes live, update its separate newsletter form and privacy disclosure, retaining the verified Kit setup and the route above.

No subscriber data or credentials belong in this repository.
