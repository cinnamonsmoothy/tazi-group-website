# Enquiries and candidate CVs

The website posts to FormSubmit using ordinary HTML forms. No private API keys or mail-server credentials are stored in the website.

| Page | Recipient | Confirmation page |
| --- | --- | --- |
| `/enquiry/` | `info@tazigroup.co.uk` | `/enquiry/thank-you/` |
| `/candidates/` | `candidates@tazigroup.co.uk` | `/candidates/thank-you/` |

Contact links and employer CTAs open the enquiry form. Employer CTAs preselect the hiring enquiry type; sector links also preselect the sector. Candidate CTAs and the footer's upload link open the CV form.

## One-time activation

1. After deployment, open `https://tazigroup.co.uk/enquiry/` and submit a clearly labelled test enquiry using an email address you control. Complete FormSubmit's security check if prompted.
2. Open `https://tazigroup.co.uk/candidates/` and submit a test using a small dummy PDF or Word document, not a real candidate's CV. Complete the security check if prompted.
3. The client opens the activation email from FormSubmit in **each** recipient inbox and clicks the activation link. Check Junk/Spam if it does not arrive.
4. After both inboxes are activated, submit a second test enquiry and a second dummy CV. Confirm that the enquiry and CV attachment arrive and that Reply addresses the email supplied in the form.
5. Only begin collecting real CVs after the attachment test succeeds. FormSubmit does not retain uploaded files for later recovery, including files submitted before activation.

No FormSubmit account, subscription, mailbox password, or API key is needed. Activation is controlled by the owner of each inbox.

## Form behaviour

- Notifications are sent by FormSubmit. The visitor's `email` field provides Reply-To.
- Spam verification is enabled. A hidden honeypot also helps reject automated submissions.
- CV submissions use native `multipart/form-data`, with the file named `attachment`.
- The CV field accepts PDF, DOC and DOCX. Browser validation rejects empty files, other extensions and files larger than 10,000,000 bytes. Client-side checks are usability checks; FormSubmit controls server-side processing.
- Forms submit with `target="_top"` so that CAPTCHA and confirmation redirects work from the website's page-transition iframe as well as direct page visits.
- The confirmation pages are excluded from indexing. Submission failure stays with the provider/browser rather than displaying a false success message on the website.
- `assets/forms.js` reads whitelisted type/sector query values and the transition frame's document URL. `assets/forms.css` supplies the shared layouts.
- If the domain changes, update the forms' absolute `_next` URLs as well as their canonical URLs.

## Verification

Browser checks intercept FormSubmit requests locally to verify destinations, fields, file attachments, validation, top-level navigation and confirmation redirects without sending email. Inbox activation and final email delivery must be verified with the recipient after the activation steps above.

References: [FormSubmit documentation](https://formsubmit.co/documentation), [activation and file retention FAQ](https://formsubmit.co/help).
