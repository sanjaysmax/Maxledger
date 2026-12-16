# MaxLedger legal and accessibility review (16 December 2026)

This is a technical review, not legal advice. Please have a lawyer in India read the policies before you rely on them.

## What was added or changed

- **Four legal documents**, shown in the app (sign-in screen and Settings) and as web pages (`privacy.html`, `terms.html`, `cookies.html`, `refunds.html`). Edit `src/services/legalContent.ts` only, then run `npm run legal:pages`. CI fails if the web pages fall out of date (`npm run legal:check`).
- **Business details** at the end of every document (operator, country, contact, grievance officer, reply time).
- **Form consent**: the problem-report form needs a ticked box before it sends. The sign-in screen says "you confirm you are 18 or older and agree to the Terms and Privacy Policy", with links.
- **Crash reports are now opt-in** (off until turned on in Settings > Security). The Android build also switches Crashlytics off at launch (new workflow step). To go back to opt-out, revert `crashReporting.ts` and that step.
- **Unsupported claims softened**: "Cloud protected", "Your data, backed up.", "safe", "private to your sign-in".

## Findings

| Check                    | Result                                                                                                 |
| ------------------------ | ------------------------------------------------------------------------------------------------------ |
| Cookies / consent banner | The app sets no cookies. It stores only strictly necessary data on the device. **No banner needed.**   |
| Analytics / tracking     | None. The only tool was Crashlytics, now opt-in.                                                       |
| Third-party embeds       | None. Fonts are bundled, with no CDN, maps, videos or social widgets.                                  |
| Fake reviews             | None found.                                                                                            |
| Images and alt text      | No `<img>` tags. Every SVG is decorative (`aria-hidden`) and sits beside text. No alt text needed.     |
| Contrast                 | All text and surface pairs in `tokens.css` are at least 4.5:1 (lowest 4.79:1).                         |
| Forms and buttons        | All 139 inputs are labelled, icon buttons have names, focus rings exist, tap targets are 44px or more. |
| Data minimisation        | Report form sends email, type, message and platform, all disclosed. Nothing else needed removing.      |

## You need to do or confirm

1. **Run `npm ci && npm run check`.** I had no network and no `node_modules`, so I could not run the type check, lint, full tests or build. I checked the new pure modules with TypeScript and Node only.
2. **Host the four pages at a public URL.** Vite does not copy root HTML files into `dist/`. Google Play needs a public privacy URL that also explains account deletion (now included).
3. **Confirm the promises in the text**: 30-day replies, "Sanjay S." as Grievance Officer, the 90-day Crashlytics retention, and that your Supabase region is acceptable (the policy says data may be processed outside India).
4. **No postal address or company registration** is shown, because I had none. Add them if you have them.
5. **Logo ownership**: `public/brand.svg` carries C2PA (content-credential) metadata, which usually means it came from an AI or design tool. Confirm you own or are licensed to use it. Inter (OFL), lucide (ISC) and the MIT libraries need their licence notices kept.
6. **Trademark**: I did not search whether "MaxLedger" is already registered.
7. **Play Console**: make the Data safety form match the privacy policy.

## Legal risks to know about (India)

- **DPDP Act 2023 and Rules 2025**: notified Nov 2025 and reported as phasing in over 12 to 18 months. Notice, consent, security, breach notification and children's rules matter. Under-18s need verifiable parental consent, and the app only asks for a self-declaration of 18+.
- **IT Act s.43A and SPDI Rules 2011**: financial information such as UPI or bank details is "sensitive personal data". You need written consent, a privacy policy, a grievance officer and reasonable security practices.
- **CERT-In 2022 directions**: security incidents must be reported within 6 hours.
- **Cloud ledgers are not end-to-end encrypted**, so you can technically read users' financial data. This is disclosed, but it is your biggest practical privacy risk.
- **Problem reports outlive account deletion** (the email is kept). Optional fix: delete a user's `feedback` rows inside `delete_my_account()` in SQL. Not applied, because it needs a database change.
- **Business users** enter their customers' details. The terms now say they must have the right to do so.
- **Receipts and PDFs are not tax invoices.** The terms now say so (GST).
- **EU/UK users** would bring GDPR transfer and representative duties. Accessibility laws (India RPwD Act, EU Accessibility Act) were not tested with a screen reader.
- Keep `google-services.json`'s Android API key restricted to your package name and signing key, as the README says.
