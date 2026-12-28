# Autofill Any Form

Save your answers once. Fill forms on any website with one click. You review and submit.

A Chrome extension that fills job applications, company portals, sign-up pages and Google Forms from a list of keyword → answer rules you save in the popup.

## Features

- Works on any website, including Google Forms and forms inside iframes
- Fills text, email, phone, date, textarea, dropdown, radio and checkbox fields
- Finds fields by label, placeholder, `name`, `id` and `autocomplete`
- Filled fields are highlighted in yellow so you can review them
- Auto-fill can be switched on per site, or you can fill on demand
- Never submits the form
- Skips sensitive fields: password, OTP, card number, CVV, Aadhaar, PAN, captcha
- Your data stays on your device (`chrome.storage.local`), with no server and no account

## Install

1. Download or clone this folder.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and select the `autofill-any-form` folder.
4. Pin the extension from the puzzle-piece menu.

## Use

1. Click the extension icon.
2. Add rules. The left box takes keywords separated by commas, and the right box takes your answer.

   | Keywords | Answer |
   |---|---|
   | `first name, given name` | Anushka |
   | `email, e-mail, mail id` | you@example.com |
   | `linkedin` | https://linkedin.com/in/... |

3. Click **Save**.
4. Open any form and click **Fill this page now**, or tick **Auto-fill on this site** to fill automatically whenever you visit it.
5. Check the yellow highlights, fix anything that's off, and submit yourself.

## Matching rules

- **Order matters.** The first matching rule wins. Put specific rules (`first name`) above general ones (`name`).
- **Whole words only.** `name` matches "Full Name" but not "Username".
- **Several answers:** separate checkbox answers with `;` (e.g. `Python; SQL; Power BI`).
- **Dropdowns and radios:** the answer should match the option text (e.g. `India`, `Yes`).
- **Single checkboxes** like "I agree" only tick if your answer is `yes`.
- Fields that already have a value are left alone.

## Files

| File | Purpose |
|---|---|
| `manifest.json` | Extension config (Manifest V3) |
| `popup.html` / `popup.js` | Rules editor and controls |
| `content.js` | Finds fields and fills them on each page |

## Limitations

- Fields inside closed shadow DOMs are not detected.
- Some heavily customised portals (Workday, for example) may need extra rules or tweaks.
- Auto-fill inside iframes only runs on Google Forms. Use **Fill this page now** elsewhere.
- Answers are plain text, so date fields need the format the site expects.

## Troubleshooting

- **Nothing fills:** make sure you clicked **Save** and the answer isn't empty (empty rules are discarded).
- **Wrong value in a field:** check rule order, or make the keywords more specific.
- **After editing any file:** click the refresh icon on the extension card, then reload the page.

## Privacy

Everything runs locally in your browser. Rules are stored in `chrome.storage.local` and never sent anywhere.
